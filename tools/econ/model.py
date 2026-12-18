#!/usr/bin/env python3
"""Hustle Town economy model (standard library only).

Loads packages/content/data/*.json and simulates scripted single-player
strategies week by week.  Other players and world events are ignored; rolls use
expected values (fractions are kept internally).  Asset prices are the one
exception: an expected-value price path hides the real risk of a volatile coin,
so --mc N re-runs every strategy on N sampled price paths.

Usage:
  python3 tools/econ/model.py                # table of strategies (EV prices) + Monte Carlo on prices
  python3 tools/econ/model.py --mc 0         # skip Monte Carlo
  python3 tools/econ/model.py --hands        # also test every 3-goal hand with the goal-seeker bot
  python3 tools/econ/model.py --verbose NAME # week-by-week trace of one strategy
  python3 tools/econ/model.py --weeks 20     # simulate past maxWeeks (diagnostic)
"""
import argparse, itertools, json, math, os, random, statistics

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'packages', 'content', 'data')

# ---- rules from docs/contracts (v0.3); balance numbers come from config.json, set in World()
CLASS_LIMIT_DEFAULT = 2        # CourseDef.limitPerWeek default: classes per course per week
APPLY_HOURS = 1                # built-in apply-job
MOVE_HOURS = 2                 # built-in move-in
START_VIBES = SAVINGS_INTEREST_BP = TRADE_FEE_PCT = BURNOUT_PCT = None
W = None


def load(name):
    with open(os.path.join(DATA, name)) as f:
        return json.load(f)


class World:
    def __init__(self):
        global START_VIBES, SAVINGS_INTEREST_BP, TRADE_FEE_PCT, BURNOUT_PCT
        self.cfg = load('config.json')
        START_VIBES = self.cfg['startVibes']; SAVINGS_INTEREST_BP = self.cfg['savingsInterestBp']
        TRADE_FEE_PCT = self.cfg['assetFeePct']; BURNOUT_PCT = self.cfg['burnoutHoursPct']
        self.weeks = int(os.environ.get('ECON_WEEKS') or self.cfg['maxWeeks'])   # --weeks: look past maxWeeks
        self.locs = {l['id']: l for l in load('locations.json')}
        self.jobs = {j['id']: j for j in load('jobs.json')}
        self.gigs = {g['id']: g for g in load('gigs.json')}
        self.courses = {c['id']: c for c in load('courses.json')}
        self.items = {i['id']: i for i in load('items.json')}
        self.housing = {h['id']: h for h in load('housing.json')}
        self.assets = {a['id']: a for a in load('assets.json')}
        self.goals = {g['id']: g for g in load('goals.json')}
        self.inter = {i['id']: i for i in load('interactions.json')}
        self.N = len(self.locs)
        self.shop_of = {it: l['id'] for l in self.locs.values() for it in l.get('shop', [])}
        self.hbytier = sorted(self.housing.values(), key=lambda h: h['tier'])
        self.rest_opts = [(l['id'], a) for l in self.locs.values() for a in l['actions'] if 'rest' in a.get('tags', [])]

    def dist(self, a, b):
        d = abs(self.locs[a]['ring'] - self.locs[b]['ring'])
        return min(d, self.N - d)


def asset_pct(a, rng=None):
    outs = a['weeklyMove']
    if rng is None:
        return sum(o['weight'] * o['effects'][0]['pct'] for o in outs) / sum(o['weight'] for o in outs)
    r = rng.uniform(0, sum(o['weight'] for o in outs))
    for o in outs:
        r -= o['weight']
        if r <= 0: return o['effects'][0]['pct']
    return outs[-1]['effects'][0]['pct']


def price_paths(rng=None, weeks=40):
    paths = {}
    for aid, a in W.assets.items():
        p = [float(a['startPrice'])]
        for _ in range(weeks):
            p.append(max(a['crashFloor'], p[-1] * (1 + asset_pct(a, rng) / 100)))
        paths[aid] = p
    return paths


# --------------------------------------------------------------------------- state
class S:
    def __init__(self):
        self.cash = float(W.cfg['startCash']); self.savings = 0.0; self.vibes = float(START_VIBES)
        self.clout = 0.0; self.xp = 0.0
        self.courses = set(); self.prog = {}; self.items = {}
        self.housing = 'moms-basement'; self.job = None; self.pos = 'moms-basement'
        self.units = {a: 0.0 for a in W.assets}
        self.week = 0; self.prices = None; self.income = 0.0

    def copy(self):
        c = S.__new__(S)
        c.__dict__ = {k: (v.copy() if isinstance(v, (dict, set)) else v) for k, v in self.__dict__.items()}
        return c

    def price(self, aid): return self.prices[aid][self.week]
    def education(self): return len(self.courses)
    def career(self): return W.jobs[self.job]['tier'] if self.job else 0
    def net_worth(self):
        return self.cash + self.savings + sum(self.units[a] * self.price(a) for a in W.assets) \
            + sum(W.items[i]['resale'] for i in self.items) + W.housing[self.housing].get('equity', 0)
    def travel_disc(self):
        return max([W.items[i].get('passive', {}).get('travelDiscount', 0) for i in self.items] or [0])
    def tier(self): return W.housing[self.housing]['tier']

    def stat(self, k):
        return {'cash': self.cash, 'savings': self.savings, 'vibes': self.vibes, 'clout': self.clout,
                'experience': self.xp, 'education': self.education(), 'career': self.career(),
                'netWorth': self.net_worth()}[k]

    def ok(self, c):
        if 'stat' in c:
            v = self.stat(c['stat'])
            return c.get('gte', -1e18) <= v <= c.get('lte', 1e18)
        if 'hasItem' in c: return c['hasItem'] in self.items
        if 'lacksItem' in c: return c['lacksItem'] not in self.items
        if 'completedCourse' in c: return c['completedCourse'] in self.courses
        if 'housingTierGte' in c: return self.tier() >= c['housingTierGte']
        if 'housingIs' in c: return self.housing == c['housingIs']
        if 'flag' in c: return not c.get('is', True)      # no flags are set in the model
        if 'any' in c: return any(self.ok(x) for x in c['any'])
        if 'all' in c: return all(self.ok(x) for x in c['all'])
        raise ValueError(c)

    def all_ok(self, cs): return all(self.ok(c) for c in (cs or []))

    def effects(self, effs, scale=1.0):
        for e in effs:
            if 'stat' in e:
                k, d = e['stat'], e['add'] * scale
                if k == 'cash': self.cash += d
                elif k == 'savings': self.savings = max(0, self.savings + d)
                elif k == 'vibes': self.vibes = min(100, max(0, self.vibes + d))
                elif k == 'clout': self.clout = max(0, self.clout + d)
                elif k == 'experience': self.xp = max(0, self.xp + d)
            elif 'roll' in e:
                tot = sum(o['weight'] for o in e['roll'])
                for o in e['roll']: self.effects(o['effects'], scale * o['weight'] / tot)
            elif 'giveItem' in e and scale > 0.99: self.items[e['giveItem']] = None
            elif 'takeItem' in e and scale > 0.99: self.items.pop(e['takeItem'], None)


def tdist(s, a, b):
    return math.ceil(W.dist(a, b) * W.cfg['hoursPerStep'] * (100 - s.travel_disc()) / 100 - 1e-9)


def ahours(s, h):
    return -(-h * BURNOUT_PCT // 100) if s.vibes < W.cfg['burnoutThreshold'] else h


# --------------------------------------------------------------------------- executor
class Ex:
    """Runs plan steps for one week against state s with the weekly hour budget."""
    def __init__(self, s):
        self.s = s; self.left = W.cfg['hoursPerWeek']; self.used = {}
        self.minv = s.vibes; self.overrun = False; self.earned = 0.0; self.hours = {}

    def spend(self, h, cat):
        if h > self.left: self.overrun = True; return False
        self.left -= h; self.hours[cat] = self.hours.get(cat, 0) + h
        return True

    def go(self, loc):
        s = self.s
        if s.pos == loc: return True
        if not self.spend(tdist(s, s.pos, loc), 'travel'): return False
        s.pos = loc; return True

    def track(self): self.minv = min(self.minv, self.s.vibes)

    def buy(self, item):
        s, it = self.s, W.items[item]
        if item in s.items or s.cash < it['price'] or not self.go(W.shop_of[item]): return
        s.cash -= it['price']; s.items[item] = it.get('lastsWeeks')

    def apply(self, jid):
        s, j = self.s, W.jobs[jid]
        if s.job == jid or not s.all_ok(j['requires']): return
        if not self.go(j['location']) or not self.spend(APPLY_HOURS, 'apply'): return
        s.job = jid

    def work(self, n):
        s = self.s
        if not s.job: return
        j = W.jobs[s.job]
        if not self.go(j['location']): return
        for _ in range(n):
            if not self.spend(ahours(s, j['shiftHours']), 'work'): break
            pay = j['wage'] * j['shiftHours']
            s.cash += pay; self.earned += pay; s.xp += j['xpPerShift']
            s.vibes = min(100, max(0, s.vibes + j['vibesPerShift'])); self.track()

    def klass(self, cid, n):
        s, c = self.s, W.courses[cid]
        if cid in s.courses or not s.all_ok(c.get('requires')) or not self.go(c['location']): return
        for _ in range(min(n, c.get('limitPerWeek', CLASS_LIMIT_DEFAULT))):
            if cid in s.courses: break
            first = s.prog.get(cid, 0) == 0
            if first and s.cash < c['cost']: break
            if not self.spend(ahours(s, c['classHours']), 'study'): break
            if first: s.cash -= c['cost']
            s.prog[cid] = s.prog.get(cid, 0) + 1
            if s.prog[cid] >= c['classesNeeded']: s.courses.add(cid)

    def act(self, loc, aid, n, cat=None):
        s = self.s
        a = next(x for x in W.locs[loc]['actions'] if x['id'] == aid)
        if not s.all_ok(a.get('requires')) or not self.go(loc): return
        for _ in range(n):
            if self.used.get(aid, 0) >= a.get('limitPerWeek', 99): break
            if s.cash < a.get('cost', 0): break
            if not self.spend(ahours(s, a['hours']), cat or ('rest' if 'rest' in a.get('tags', []) else 'act')): break
            before = s.cash
            s.cash -= a.get('cost', 0); s.effects(a['effects'])
            self.earned += max(0, s.cash - before)
            self.used[aid] = self.used.get(aid, 0) + 1; self.track()

    def gig(self, budget):
        s = self.s
        c = []
        for g in W.gigs.values():
            if not s.all_ok(g.get('requires')): continue
            ev = g['basePay'] * sum(x['weight'] * x['pct'] for x in g['surge']) / sum(x['weight'] for x in g['surge']) / 100
            c.append((ev / g['hours'], g, ev))
        c.sort(key=lambda x: -x[0])
        budget = min(budget, self.left)
        for _, g, ev in c:
            for _ in range(g.get('limitPerWeek', 99)):
                h = ahours(s, g['hours'])
                if h > budget or h > self.left: break
                self.left -= h; budget -= h; self.hours['gig'] = self.hours.get('gig', 0) + h
                s.cash += ev; self.earned += ev

    def move(self, hid):
        s, h = self.s, W.housing[hid]
        if s.housing == hid or s.cash < h['deposit'] or not self.go('rent-a-hovel') or not self.spend(MOVE_HOURS, 'move'): return
        s.cash += W.housing[s.housing].get('equity', 0) - h['deposit']; s.housing = hid

    def trade(self, aid, target):
        s = self.s
        delta = target - s.units[aid] * s.price(aid)
        if abs(delta) < 80 or not self.go('crypto-kiosk'): return
        if delta > 0:
            delta = min(delta, max(0, s.cash)); s.cash -= delta
            s.units[aid] += delta * (100 - TRADE_FEE_PCT) / 100 / s.price(aid)
        else:
            sell = min(-delta, s.units[aid] * s.price(aid))
            s.units[aid] -= sell / s.price(aid); s.cash += sell * (100 - TRADE_FEE_PCT) / 100

    def deposit(self, amount):
        s = self.s
        if amount < 60 or not self.go('bank-of-mild-regret'): return
        amount = min(amount, max(0, s.cash)); s.cash -= amount; s.savings += amount


def end_week(s):
    h = W.housing[s.housing]
    s.cash -= h['rent']; s.vibes += h['vibesPerWeek']
    for i in list(s.items):
        p = W.items[i].get('passive', {})
        s.vibes += p.get('vibesPerWeek', 0); s.clout += p.get('cloutPerWeek', 0)
        if s.items[i] is not None:
            s.items[i] -= 1
            if s.items[i] <= 0: del s.items[i]
    s.vibes = min(100, max(0, s.vibes))
    s.savings += s.savings * SAVINGS_INTEREST_BP / 10000
    s.week += 1


# --------------------------------------------------------------------------- planning helpers
def sweep(s, locs):
    locs = list(dict.fromkeys(locs)); best = None
    for d in (1, -1):
        order = sorted(locs, key=lambda l: ((W.locs[l]['ring'] - W.locs[s.pos]['ring']) * d) % W.N)
        cost, p = 0, s.pos
        for l in order: cost += W.dist(p, l); p = l
        if best is None or cost < best[0]: best = (cost, order)
    return best[1]


def closure(cid, have):
    out = []
    def rec(c):
        if c in have or c in out: return
        for r in W.courses[c].get('requires', []):
            if 'completedCourse' in r: rec(r['completedCourse'])
        out.append(c)
    rec(cid); return out


def left_classes(s, c): return W.courses[c]['classesNeeded'] - s.prog.get(c, 0)
def req_items(j): return [r['hasItem'] for r in j['requires'] if 'hasItem' in r]
def req_stat(j, st): return max([r['gte'] for r in j['requires'] if r.get('stat') == st] or [0])
def cur_wage(s): return W.jobs[s.job]['wage'] if s.job else 0
def wage_eff(s): return cur_wage(s) or 12


def pick_target_job(s, pref, weeks_left):
    cur = cur_wage(s); best = None
    for j in W.jobs.values():
        if j['wage'] <= cur: continue
        miss = []
        for r in j['requires']:
            if 'completedCourse' in r:
                for c in closure(r['completedCourse'], s.courses):
                    if c not in miss: miss.append(c)
        if not miss: continue
        if req_stat(j, 'clout') > s.clout + 300 * weeks_left and pref != 'clout': continue
        cost = sum(W.courses[c]['cost'] for c in miss) + sum(W.items[i]['price'] for i in req_items(j) if i not in s.items)
        hrs = sum(W.courses[c]['classHours'] * left_classes(s, c) for c in miss)
        gain = (j['wage'] - max(cur, 12)) * 36
        score = gain * max(1, weeks_left - hrs / 8) / (cost + hrs * wage_eff(s) + 1)
        if pref == 'tier': score *= 1 + j['tier'] * 0.15
        if best is None or score > best[0]: best = (score, j, miss)
    return best


def study_list(s, p, weeks_left):
    mode = p['study']; out = []
    if mode in ('career', 'mixed'):
        t = pick_target_job(s, p['job_pref'], weeks_left)
        if t: out += t[2]
    if mode in ('edu', 'mixed'):
        left = [c for c in W.courses if c not in s.courses and c not in out]
        left.sort(key=lambda c: (s.prog.get(c, 0) == 0, W.courses[c]['cost'] + 40 * W.courses[c]['classHours'] * left_classes(s, c)))
        out += left
    if mode == 'list':
        for c in p['courses']:
            for x in closure(c, s.courses):
                if x not in out: out.append(x)
    return out


def rest_plan(s, pos, r, cash_ok, weff):
    """greedy list of r rest actions with best effective-hours-per-vibe"""
    used, picks, spent = {}, [], 0
    for _ in range(r):
        best = None
        for loc, a in W.rest_opts:
            if not s.all_ok(a.get('requires')) or used.get(a['id'], 0) >= a.get('limitPerWeek', 99): continue
            v = sum(e['add'] for e in a['effects'] if e.get('stat') == 'vibes')
            cost = a.get('cost', 0)
            if v <= 0 or spent + cost > cash_ok: continue
            eff = (a['hours'] + tdist(s, pos, loc) * 0.5 + cost / max(weff, 6)) / v
            if best is None or eff < best[0]: best = (eff, loc, a)
        if not best: break
        _, loc, a = best; used[a['id']] = used.get(a['id'], 0) + 1; spent += a.get('cost', 0)
        picks.append((loc, a['id']))
    return picks


# --------------------------------------------------------------------------- strategy + weekly planner
DEFAULT = dict(job_pref='wage', max_shifts=5, min_shifts=0, study='none', study_hrs=0, post=0, selfies=False, gig=False,
               invest=None, invest_frac=0.0, bank=None, house=1, house_skip=(), house_force=False, rent_frac=0.35,
               shop=(), vmin=40, reserve=100, courses=(), reckless=False, rest_cash=True)


class Strat:
    def __init__(self, name, hand, desc='', **kw):
        self.name, self.hand, self.desc = name, list(hand), desc
        self.p = dict(DEFAULT); self.p.update(kw)


def want_housing(s, p):
    cands = [h for h in W.hbytier if h['tier'] > s.tier() and h['tier'] <= p['house'] and h['id'] not in p['house_skip']]
    best = None
    for h in cands:
        if p['house_force'] or h['rent'] <= s.income * p['rent_frac']:
            if s.cash >= h['deposit'] + p['reserve'] + (4 * h['rent'] if p['house_force'] else 2 * h['rent']):
                if p.get('house_ready') and s.week < p.get('house_by', 15) and not p['house_ready'](s, h): continue
                best = h['id']
    return best


def build(strat, s, shifts, study_hrs, posts, rests, final):
    """Run a candidate week on s. returns Ex."""
    p = strat.p; ex = Ex(s)
    reserve = p['reserve'] + 2 * W.housing[s.housing]['rent']
    weeks_left = W.weeks - s.week
    errands = []                       # (loc, fn)
    # housing
    hid = want_housing(s, p)
    if hid: errands.append(('rent-a-hovel', lambda e, h=hid: e.move(h)))
    budget = s.cash - reserve
    shop = list(p['shop'])
    if p.get('late_items'):
        oth = [c for g in strat.hand for c in W.goals[g]['target'] if 'hasItem' not in c and 'housingTierGte' not in c]
        if s.week >= 14 or all(s.ok(c) for c in oth): shop += p['late_items']
    for it in shop:
        if it not in s.items and W.items[it]['price'] <= budget:
            errands.append((W.shop_of[it], lambda e, i=it: e.buy(i))); budget -= W.items[it]['price']
    # job choice
    job = None
    if p['job_pref'] != 'none':
        el = [j for j in W.jobs.values() if s.all_ok(j['requires'])]
        # a job that only lacks affordable outfits
        for j in W.jobs.values():
            miss = [i for i in req_items(j) if i not in s.items]
            rest = [r for r in j['requires'] if 'hasItem' not in r]
            if miss and s.all_ok(rest) and sum(W.items[i]['price'] for i in miss) <= budget:
                el.append(j)
        if el:
            sl = [W.courses[c]['location'] for c in study_list(s, p, weeks_left)[:1]] if p['study_hrs'] else []
            def score(j):
                trav = (0 if j['id'] == s.job else tdist(s, s.pos, j['location'])) + (2 * tdist(s, j['location'], sl[0]) if sl else 0)
                sh = min(p['max_shifts'], max(0, (58 - trav - p['study_hrs'] - 8) // j['shiftHours']))
                pay = j['wage'] * j['shiftHours'] * sh
                return (j['tier'], pay) if p['job_pref'] == 'tier' else (pay, j['tier'])
            job = max(el, key=score)
            if s.job:
                if job['id'] == s.job: job = None
                elif p['job_pref'] == 'tier':
                    if job['tier'] <= s.career(): job = None
                elif score(job)[0] < 1.2 * score(W.jobs[s.job])[0]: job = None
        if job:
            for i in req_items(job):
                if i not in s.items and budget >= W.items[i]['price']:
                    errands.append((W.shop_of[i], lambda e, i=i: e.buy(i))); budget -= W.items[i]['price']
    for loc in sweep(s, [l for l, _ in errands]):
        for l, fn in errands:
            if l == loc: fn(ex)
    if job: ex.apply(job['id'])
    jid = s.job
    tasks = []
    if shifts and jid: tasks.append((W.jobs[jid]['location'], 4, lambda e, n=shifts: e.work(n)))
    nclass = study_hrs // 4
    if nclass:
        sp = s.copy(); remain = nclass
        for cid in study_list(s, p, weeks_left):
            if remain <= 0: break
            c = W.courses[cid]
            if not sp.all_ok(c.get('requires')): continue
            if s.prog.get(cid, 0) == 0 and s.cash < c['cost'] + reserve: continue
            n = min(remain, left_classes(s, cid), c.get('limitPerWeek', CLASS_LIMIT_DEFAULT))
            tasks.append((c['location'], 3, lambda e, cid=cid, n=n: e.klass(cid, n)))
            remain -= n
            if n == left_classes(s, cid): sp.courses.add(cid)
    if posts:
        aid = 'film-polished-video' if 'ring-light' in s.items else 'film-a-video'
        tasks.append(('content-house', 5, lambda e, n=posts, a=aid: e.act('content-house', a, n, 'post')))
        for a in W.locs['content-house']['actions']:
            if a['id'].startswith('sponsored-post') and s.all_ok(a.get('requires')):
                tasks.append(('content-house', 6, lambda e, a=a: e.act('content-house', a['id'], a.get('limitPerWeek', 1), 'post')))
    if p['selfies']:
        tasks.append(('club-velvet-hangover', 7, lambda e: e.act('club-velvet-hangover', 'club-selfie', 2, 'post')))
    if rests:
        anchor = W.jobs[jid]['location'] if jid else s.pos
        cash_ok = max(0, s.cash - reserve) if p['rest_cash'] else 0
        for loc, aid in rest_plan(s, anchor, rests, cash_ok, wage_eff(s)):
            tasks.append((loc, 8, lambda e, loc=loc, aid=aid: e.act(loc, aid, 1)))
    if p['invest']:
        aid = p['invest']
        def inv(e, aid=aid):
            held = e.s.units[aid] * e.s.price(aid)
            e.trade(aid, max(0, (held + e.s.cash - reserve) * p['invest_frac']))
        tasks.append(('crypto-kiosk', 9, inv))
    if p['bank'] is not None and s.week >= p.get('bank_from', 0):
        nxt = [h for h in W.hbytier if h['tier'] > s.tier() and h['tier'] <= p['house']][::-1]
        hold = (nxt[0]['deposit'] + 4 * nxt[0]['rent'] if nxt and p['house_force'] else 0) + sum(W.items[i]['price'] for i in p.get('late_items', []) if i not in s.items)
        tasks.append(('bank-of-mild-regret', 9, lambda e, hold=hold: e.deposit(e.s.cash - p['bank'] - hold - reserve)))
    done = set()
    while len(done) < len(tasks):
        rem = [t for t in tasks if id(t) not in done]
        loc = sweep(s, [t[0] for t in rem])[0]
        for t in sorted([t for t in rem if t[0] == loc], key=lambda t: t[1]):
            t[2](ex); done.add(id(t))
    if p['gig'] and ex.left > 0: ex.gig(p.get('gig_hours', 60))
    if not final:
        t = s.copy(); end_week(t); ex.end_vibes = t.vibes
    return ex


def study_cap(p, s): return p['study_hrs']


def plan_week(strat, s):
    p = strat.p
    pm = p['max_shifts']
    shrs = p['study_fn'](s) if p.get('study_fn') else p['study_hrs']
    nposts = p['post_fn'](s) if p.get('post_fn') else p['post']
    # candidate ladder: trim shifts first (down to min_shifts), then study, then posts
    ladders = []
    for sf in (1.0, 0.5, 0.0):
        for pf in (1.0, 0.5, 0.0):
            ladders.append((int(shrs * sf) // 4 * 4, int(math.ceil(nposts * pf)) if pf else 0))
    seen = set()
    for study_hrs, posts in ladders:
        if (study_hrs, posts) in seen: continue
        seen.add((study_hrs, posts))
        for shifts in range(pm, max(p['min_shifts'], 0) - 1, -1):
            rests = 0
            for _ in range(10):
                ex = build(strat, s.copy(), shifts, study_hrs, posts, rests, False)
                if ex.overrun: break
                if p['reckless'] or (ex.end_vibes >= (p['vmin_fn'](s) if p.get('vmin_fn') else p['vmin']) and ex.minv >= 8):
                    return build(strat, s, shifts, study_hrs, posts, rests, True)
                rests += 1
    return build(strat, s, 0, 0, 0, 3, True)


def run(strat, prices):
    s = S(); s.prices = prices; snaps = []
    for _ in range(W.weeks):
        ex = plan_week(strat, s)
        s.income = 0.5 * s.income + 0.5 * ex.earned
        end_week(s)
        t = s.copy(); t.trace = dict(ex.hours); t.job_id = s.job
        snaps.append(t)
    return snaps


def reached(snaps):
    out = {}
    for i, t in enumerate(snaps, 1):
        for gid, g in W.goals.items():
            if gid not in out and t.all_ok(g['target']): out[gid] = i
    return out


def win_week(snaps, hand):
    for i, t in enumerate(snaps, 1):
        if all(t.all_ok(W.goals[g]['target']) for g in hand): return i
    return None


# --------------------------------------------------------------------------- strategies
def strategies():
    return [
     Strat('career-grinder', ['corner-office', 'comfortable', 'out-of-the-basement'], 'tier-first jobs, study toward the next promotion, climb housing',
           job_pref='tier', max_shifts=5, min_shifts=2, study='career', study_hrs=12, house=3, vmin=40, bank=400, bank_from=10),
     Strat('gig-hustler', ['first-stack', 'cheap-thrills', 'out-of-the-basement'], 'phone + laptop + bike, gig-board all week, no job',
           job_pref='none', gig=True, shop=['burner-phone', 'laptop', 'rusty-bike'], house=3, vmin=40, bank=600),
     Strat('influencer', ['influencer', 'first-stack', 'bling-thing'], 'ring light, filming and sponsorships, part-time job',
           job_pref='wage', max_shifts=2, post=3, selfies=True, shop=['burner-phone', 'ring-light', 'streetwear-drip', 'designer-sunglasses', 'gold-chain', 'espresso-machine'],
           study='list', courses=['marketing-cert'], study_hrs=4, house=3, gig=True, vmin=40),
     Strat('crypto-degenerate', ['tycoon', 'quant-bro', 'bling-thing'], 'job + trading course, 95% of spare cash in GourdCoin',
           job_pref='wage', max_shifts=4, min_shifts=2, study='list', courses=['trading-101'], study_hrs=4, invest='gourd-coin', invest_frac=0.95,
           shop=['interview-outfit', 'laptop', 'gold-chain', 'designer-sunglasses', 'espresso-machine'], house=1, vmin=40),
     Strat('balanced', ['renaissance', 'micro-famous', 'first-stack'], 'job + steady study + a little posting + savings',
           job_pref='wage', max_shifts=4, min_shifts=2, study='career', study_hrs=8, post=1, selfies=True,
           shop=['burner-phone', 'ring-light'], house=3, bank=400, bank_from=8, vmin=55),
     Strat('autopilot', ['first-stack', 'steady-paycheck', 'out-of-the-basement'], 'bot default: best job it qualifies for, never studies or rests',
           job_pref='wage', max_shifts=5, reckless=True, vmin=0, house=1),
    ]


def seeker(hand):
    """goal-directed bot derived from a hand of goal ids"""
    need = dict(career=0, edu=0, clout=0, nw=0, sav=0, tier=1, vibes=0, items=set(), courses=set())
    for g in hand:
        for c in W.goals[g]['target']:
            walk(c, need)
    p = dict(job_pref='tier' if need['career'] >= 4 else 'wage', max_shifts=5, min_shifts=1, vmin=40, shop=[], house=max(1, min(need['tier'], 5)),
             study='career', study_hrs=8, post=0, selfies=False, gig=True, reserve=100)
    if need['career'] and need['edu']: p['study'] = 'mixed'; p['study_hrs'] = 12
    elif need['edu']: p['study'] = 'edu'; p['study_hrs'] = 12 if need['edu'] >= 8 else 8
    base_hrs = p['study_hrs']
    def study_fn(s, need=need, base=base_hrs):
        c_ok = not need['career'] or s.career() >= need['career']
        e_ok = not need['edu'] or s.education() >= need['edu']
        k_ok = all(c in s.courses for c in need['courses'])
        if c_ok and e_ok and k_ok and (need['nw'] < 7000 or s.week >= 10): return 0
        return base
    p['study_fn'] = study_fn
    if need['courses']:
        p['courses'] = tuple(need['courses'])
        if p['study'] == 'career': p['study'] = 'list'; p['study_hrs'] = 8
    if need['clout']:
        p['post'] = 3 if need['clout'] >= 6000 else 2 if need['clout'] >= 2500 else 1
        p['selfies'] = True; p['shop'] += ['burner-phone', 'ring-light']
        if p['post'] >= 2: p['study_hrs'] = 4
        base_post = p['post']
        p['post_fn'] = lambda s, n=need['clout'], b=base_post: 0 if s.clout >= n else b
    p['shop'] += sorted(need['items'], key=lambda i: W.items[i]['price'])
    if need['nw'] >= 8000: p['invest'] = 'stonkr-index'; p['invest_frac'] = 0.3
    if need['sav'] or any(c.get('stat') == 'savings' for g in hand for c in W.goals[g]['target']): p['bank'] = 0; p['bank_from'] = 9
    p['house_force'] = need['tier'] >= 3
    if need['vibes']:
        oth_v = [c for g in hand for c in W.goals[g]['target'] if c.get('stat') != 'vibes' and 'housingTierGte' not in c]
        p['vmin_fn'] = lambda s, oth_v=oth_v, v=need['vibes'] + 2: v if (s.week >= 12 or all(s.ok(c) for c in oth_v)) else 45
    others = [(g, c) for g in hand for c in W.goals[g]['target'] if 'housingTierGte' not in c]
    def ready(s, h, others=others):
        t = s.copy(); t.cash -= h['deposit'] + 2 * h['rent']; t.housing = h['id']
        return all(t.ok(c) for _, c in others)
    p['house_ready'] = ready
    # luxury items are bought last: only once the non-item goals are in hand
    if need['items']:
        p['shop'] = [i for i in p['shop'] if i not in need['items']]
        p['late_items'] = sorted(need['items'], key=lambda i: W.items[i]['price'])
    return Strat('seeker:' + '+'.join(hand), hand, **p)


def walk(c, need):
    if 'stat' in c:
        k, v = c['stat'], c.get('gte', 0)
        key = {'career': 'career', 'education': 'edu', 'clout': 'clout', 'netWorth': 'nw', 'savings': 'sav', 'vibes': 'vibes'}.get(k)
        if key: need[key] = max(need[key], v)
    elif 'hasItem' in c: need['items'].add(c['hasItem'])
    elif 'completedCourse' in c: need['courses'].add(c['completedCourse'])
    elif 'housingTierGte' in c: need['tier'] = max(need['tier'], c['housingTierGte'])
    elif 'all' in c or 'any' in c:
        for x in c.get('all', c.get('any')): walk(x, need)


# --------------------------------------------------------------------------- data checks
def validate():
    errs = []
    ids = set(W.locs)
    ref = lambda what, i, pool: errs.append(f'{what}: unknown id {i}') if i not in pool else None
    for h in W.housing.values(): ref('housing.home', h['homeLocation'], ids)
    for j in W.jobs.values():
        ref('job.location', j['location'], ids)
        if j['id'] not in W.locs[j['location']].get('jobs', []): errs.append(f"job {j['id']} not listed at its location")
    for c in W.courses.values():
        ref('course.location', c['location'], ids)
        if c['id'] not in W.locs[c['location']].get('courses', []): errs.append(f"course {c['id']} not listed at its location")
    for l in W.locs.values():
        for it in l.get('shop', []): ref('shop', it, W.items)
    for g in W.goals.values():
        def walk_c(c):
            if 'hasItem' in c: ref('goal.item', c['hasItem'], W.items)
            if 'completedCourse' in c: ref('goal.course', c['completedCourse'], W.courses)
            for k in ('all', 'any'):
                for x in c.get(k, []): walk_c(x)
        for c in g['target']: walk_c(c)
    for j in list(W.jobs.values()) + list(W.gigs.values()) + list(W.courses.values()):
        for c in j.get('requires', []) or []:
            if 'completedCourse' in c: ref('requires.course', c['completedCourse'], W.courses)
            if 'hasItem' in c: ref('requires.item', c['hasItem'], W.items)
    for i in W.inter.values():
        ref('interaction.location', i['location'], ids)
        if i.get('counteredBy'): ref('interaction.counter', i['counteredBy'], W.items)
    per = {}
    for j in W.jobs.values(): per.setdefault(j['location'], []).append(j['tier'])
    for l, t in per.items():
        if not 2 <= len(t) <= 3: errs.append(f'{l} has {len(t)} jobs')
    tiers = {j['tier'] for j in W.jobs.values()}
    if tiers != set(range(1, 7)): errs.append(f'job tiers {sorted(tiers)}')
    if len(W.goals) < 10: errs.append('fewer than 10 goals')
    if len(W.inter) < 4 or len(W.inter) > 6: errs.append('interactions must be 4-6')
    if sum(1 for _ in W.locs) > 14: errs.append('more than 12+2 locations')
    return errs


# --------------------------------------------------------------------------- reporting
def fmt(x): return '  -' if x is None else f'{x:3d}'


def _hand_worker(hand):
    global W
    if W is None: W = World()
    sn = run(seeker(hand), price_paths(None))
    return win_week(sn, hand), hand


def fam_ok(h):
    """draft rule: at most one goal per family in a hand (goals without a family are unrestricted)"""
    fs = [W.goals[g].get('family') for g in h if W.goals[g].get('family')]
    return len(fs) == len(set(fs))


def main():
    global W
    ap = argparse.ArgumentParser()
    ap.add_argument('--mc', type=int, default=100)
    ap.add_argument('--hands', action='store_true')
    ap.add_argument('--verbose')
    ap.add_argument('--weeks', type=int, help='simulate this many weeks instead of maxWeeks (diagnostic)')
    a = ap.parse_args()
    if a.weeks: os.environ['ECON_WEEKS'] = str(a.weeks)
    W = World()
    errs = validate()
    print('data checks:', 'OK' if not errs else errs)
    ev = price_paths(None)
    strats = strategies()
    results = {}
    print('== Strategies on expected-value prices (hand = 3 life goals the bot plays for) ==')
    H = W.weeks; cols = sorted({4, 8, 12, min(16, H), H})
    print(f'maxWeeks {W.cfg["maxWeeks"]}, horizon {H} weeks; "-" = not won within the horizon')
    print(f"{'strategy':18s} {'hand':50s} win  " + ' '.join(f'nw@{c:<3d}' for c in cols))
    for st in strats:
        sn = run(st, ev); results[st.name] = sn
        ww = win_week(sn, st.hand)
        nws = [sn[i - 1].net_worth() for i in cols]
        print(f"{st.name:18s} {','.join(st.hand):50s} {fmt(ww)}  " + ' '.join(f'{int(v):6d}' for v in nws))
    print('\n== Fastest 3-goal hand each strategy happens to satisfy (any hand, not just its own) ==')
    for st in strategies():
        sn = results[st.name]
        best = min(((win_week(sn, h) or 99, h) for h in itertools.combinations(W.goals, 3)), key=lambda x: x[0])
        print(f"{st.name:18s} week {best[0] if best[0] < 99 else '-':>2}  {' + '.join(best[1]) if best[0] < 99 else ''}")
    print('\n== Average weekly hours, weeks 5-12 (of 60) ==')
    cats = ['work', 'gig', 'study', 'post', 'rest', 'travel', 'act', 'apply', 'move']
    print(f"{'strategy':18s} " + ' '.join(f'{c:>6s}' for c in cats))
    for st in strategies():
        sn = results[st.name][4:12]
        print(f"{st.name:18s} " + ' '.join(f"{sum(t.trace.get(c, 0) for t in sn)/len(sn):6.1f}" for c in cats))
    print('\n== First week each life goal holds at a week end (all life goals, per strategy) ==')
    gids = list(W.goals)
    print(f"{'strategy':18s} " + ' '.join(f'{g[:7]:>7s}' for g in gids))
    for st in strats:
        r = reached(results[st.name])
        print(f"{st.name:18s} " + ' '.join(f"{(r.get(g) or '-')!s:>7s}" for g in gids))
    print('\n   difficulty         ' + ' '.join(f"{W.goals[g]['difficulty']!s:>7s}" for g in gids))
    if a.mc:
        print(f'\n== Monte Carlo over {a.mc} sampled asset-price paths (win week of own hand) ==')
        print(f"{'strategy':18s} p10  p50  p90  win<={H:<3d}  nw@12 p10/p50/p90")
        for st in strats:
            wins, nw12 = [], []
            for k in range(a.mc):
                sn = run(st, price_paths(random.Random(1000 + k)))
                wins.append(win_week(sn, st.hand)); nw12.append(sn[11].net_worth())
            ok = sorted(w for w in wins if w)
            pct = lambda q: ok[min(len(ok) - 1, int(q * len(ok)))] if ok else None
            nw12.sort()
            print(f"{st.name:18s} {fmt(pct(.1))}  {fmt(pct(.5))}  {fmt(pct(.9))}   {100*len(ok)//a.mc:3d}%     "
                  f"{int(nw12[int(.1*a.mc)]):6d}/{int(nw12[a.mc//2]):6d}/{int(nw12[int(.9*a.mc)]):6d}")
    if a.verbose:
        st = next(x for x in strats if x.name == a.verbose)
        print(f'\n== trace {st.name} ==')
        for i, t in enumerate(results[st.name], 1):
            print(f"w{i:2d} cash {t.cash:7.0f} sav {t.savings:6.0f} nw {t.net_worth():7.0f} vib {t.vibes:3.0f} clout {t.clout:6.0f} xp {t.xp:4.0f} "
                  f"edu {t.education():2d} job {t.job_id} home {t.housing} hrs {t.trace}")
    if a.hands:
        print('\n== Every 3-goal hand, played by the goal-seeker bot (EV prices) ==')
        import concurrent.futures as cf
        with cf.ProcessPoolExecutor() as pool:
            res = list(pool.map(_hand_worker, [h for h in itertools.combinations(W.goals, 3) if fam_ok(h)], chunksize=8))
        wk = [w for w, _ in res if w]
        print(f"{len(res)} hands; reachable by week {H}: {len(wk)}; median win week {statistics.median(wk) if wk else '-'}; "
              f"mean {statistics.mean(wk):.1f}; fastest {min(wk)}; slowest {max(wk)}")
        bad = sorted([h for w, h in res if not w], key=lambda h: sum(W.goals[g]['difficulty'] for g in h))
        print('unreachable:', len(bad), '(easiest 15 shown)'); [print('  ', ' + '.join(h)) for h in bad[:15]]
        print(f'per goal: share of the hands containing it that the bot wins by week {H} (median win week)')
        for g in W.goals:
            hs = [(w, h) for w, h in res if g in h]
            ok = [w for w, _ in hs if w]
            print(f"  {g:20s} d{W.goals[g]['difficulty']}  {100*len(ok)//len(hs):3d}%  median {statistics.median(ok) if ok else '-'}")
        table = {h: (w or 99) for w, h in res}
        best = []
        for offer in itertools.combinations(W.goals, 5):      # offers with no family-legal triple are redrawn
            ts = [tuple(t) for t in itertools.combinations(offer, 3) if fam_ok(t)]
            if ts: best.append(min(table[t] for t in ts))
        best.sort(); n = len(best)
        print(f'best-hand win week over all {n} possible 5-goal offers (player keeps the best triple): '
              f'p10 {best[n//10]}  p50 {best[n//2]}  p90 {best[9*n//10]}  worst {best[-1]}; '
              f'offers with a hand winning by wk12: {100*sum(b<=12 for b in best)//n}%, by wk{H}: {100*sum(b<=H for b in best)//n}%')
        by = {}
        for w, h in res:
            d = sum(W.goals[g]['difficulty'] for g in h)
            by.setdefault(d, []).append(w or H + 1)
        print(f'difficulty-sum -> hands, median win week ({H + 1} = not by wk{H})')
        for d in sorted(by): print(f'  {d}: {len(by[d]):3d} hands, median {statistics.median(by[d])}, worst {max(by[d])}')


if __name__ == '__main__':
    main()
