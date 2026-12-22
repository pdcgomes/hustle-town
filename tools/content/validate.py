#!/usr/bin/env python3
"""Validate packages/content/data/*.json against docs/contracts/game-data.md (v0.3).

Standard library only. Checks: known fields only, required fields present, integers only
(no floats anywhere), every Txt has `spicy`, ids resolve, event pools are wired, bark
triggers exist, and the life-goal list can always deal a family-legal offer.

Usage: python3 tools/content/validate.py [data_dir]     exit 0 = valid, 1 = errors
"""
import json, os, re, sys

DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'packages', 'content', 'data')
ERR = []
def err(where, msg): ERR.append(f'{where}: {msg}')

KEBAB = re.compile(r'^[a-z0-9]+(-[a-z0-9]+)*$')
PLACEHOLDERS = {'player', 'target', 'amount', 'place', 'item'}
STORED = {'cash', 'savings', 'vibes', 'clout', 'experience'}
STATS = STORED | {'education', 'career', 'netWorth'}
TAGS = {'work', 'study', 'social', 'post', 'sabotage', 'deal', 'rest', 'shop'}
TARGETS = {'all', 'drawer', 'richest', 'poorest', 'most-clout'}
FAMILIES = {'wealth', 'education', 'career', 'clout'}
CATEGORIES = {'food', 'outfit', 'gadget', 'vehicle', 'appliance', 'luxury'}
SERVICES = {'bank', 'pawn', 'exchange', 'lettings'}
BUILTINS = {'work-shift', 'apply-job', 'take-class', 'buy-item', 'sell-item', 'deposit', 'withdraw', 'trade-asset', 'move-in', 'gig'}
CONFIG_KEYS = {'jobCentre', 'hoursPerWeek', 'hoursPerStep', 'startCash', 'startVibes', 'maxWeeks', 'burnoutThreshold', 'burnoutHoursPct',
               'goalOffer', 'goalKeep', 'savingsInterestBp', 'assetFeePct', 'personalEventPct', 'catchUpFromWeek',
               'catchUpCredits', 'catchUpCreditCap', 'catchUpNudgePct', 'catchUpXp', 'catchUpClasses', 'catchUpNudges', 'catchUpCash', 'catchUpVibes', 'headStart',
               'hungerHours', 'hungerVibes', 'spoiledVibes', 'foodWeeks', 'doctorHungryPct', 'doctorSpoiledPct', 'doctorHours', 'doctorCost', 'doctorVibes', 'wearWarnWeeks',
               'weekTimerSec', 'weekTimerLateSec', 'weekTimerLateFromWeek'}
ENGINE_EVENTS = {'cmd-rejected', 'moved', 'action', 'rolled', 'stat', 'item', 'hired', 'fired', 'course-done', 'step-failed',
                 'burnout', 'interacted', 'deal-offered', 'deal-answered', 'deal-settled', 'world-event', 'pool-event',
                 'modifier-ended', 'asset-moved', 'rent-paid', 'say', 'goal-met', 'catch-up', 'head-start', 'free-class-used', 'hungry', 'food-spoiled', 'doctor', 'wearing-out', 'week-summary', 'game-won'}
QUALIFIERS = {'asset-moved': {'moon', 'crash'}, 'interacted': {'landed', 'blocked'}, 'deal-answered': {'accepted', 'declined'},
              'step-failed': {'broke', 'unqualified', 'closed', 'no-time', 'job-full', 'limit', 'invalid'}}
CLIENT_TRIGGERS = {'game-start', 'player-last', 'job-board'}


def load(name):
    with open(os.path.join(DATA, name + '.json')) as f:
        return json.load(f)


# ---------------------------------------------------------------- primitive checks
def is_int(v): return isinstance(v, int) and not isinstance(v, bool)

def chk_int(w, v, lo=None, hi=None):
    if not is_int(v): return err(w, f'expected integer, got {v!r}')
    if lo is not None and v < lo: err(w, f'{v} < {lo}')
    if hi is not None and v > hi: err(w, f'{v} > {hi}')

def chk_id(w, v):
    if not isinstance(v, str) or not KEBAB.match(v): err(w, f'bad id {v!r}')

def chk_txt(w, v):
    if not isinstance(v, dict): return err(w, f'expected Txt, got {v!r}')
    fields(w, v, {'spicy'}, {'mild'})
    for k in ('spicy', 'mild'):
        s = v.get(k)
        if k in v and (not isinstance(s, str) or not s.strip()): err(f'{w}.{k}', 'empty or not a string')
        if isinstance(s, str):
            if 'TODO' in s: err(f'{w}.{k}', 'TODO text')
            for ph in re.findall(r'\{([^}]*)\}', s):
                if ph not in PLACEHOLDERS: err(f'{w}.{k}', f'unknown placeholder {{{ph}}}')

def fields(w, obj, req, opt=()):
    if not isinstance(obj, dict): return err(w, f'expected object, got {type(obj).__name__}') or False
    for k in req:
        if k not in obj: err(w, f'missing field {k}')
    for k in obj:
        if k not in req and k not in opt: err(w, f'unknown field {k}')
    return True

def chk_list(w, v, fn, nonempty=False):
    if not isinstance(v, list): return err(w, f'expected list, got {v!r}')
    if nonempty and not v: err(w, 'empty list')
    for i, x in enumerate(v): fn(f'{w}[{i}]', x)

def no_floats(w, v):
    if isinstance(v, float): err(w, f'non-integer number {v}')
    elif isinstance(v, dict): [no_floats(f'{w}.{k}', x) for k, x in v.items()]
    elif isinstance(v, list): [no_floats(f'{w}[{i}]', x) for i, x in enumerate(v)]


# ---------------------------------------------------------------- content
files = ['config', 'locations', 'jobs', 'gigs', 'courses', 'items', 'housing', 'assets', 'events', 'goals', 'interactions', 'barks']
C = {f: load(f) for f in files}
for f in files: no_floats(f, C[f])

def ids_of(f):
    out = {}
    for i, r in enumerate(C[f]):
        rid = r.get('id') if isinstance(r, dict) else None
        chk_id(f'{f}[{i}].id', rid)
        if rid in out: err(f'{f}[{i}]', f'duplicate id {rid}')
        out[rid] = r
    return out

LOC, JOB, GIG, CRS, ITEM, HOUSE, ASSET, EVT, GOAL, INTER = (ids_of(f) for f in
    ['locations', 'jobs', 'gigs', 'courses', 'items', 'housing', 'assets', 'events', 'goals', 'interactions'])
# ids sharing the engine's per-week `used` counters are one id space; none may be a built-in or an Object.prototype name
_claimed = {}
for _kind, _ids in [('action', [a.get('id') for l in LOC.values() for a in l.get('actions', []) if isinstance(a, dict)]),
                    ('gig', list(GIG)), ('course', list(CRS)), ('interaction', list(INTER))]:
    for _id in _ids:
        if _kind != 'action' and _id in BUILTINS: err(f'{_kind}.{_id}', f'{_id} is a built-in action id')
        if _id in _claimed and _claimed[_id] != _kind: err(f'{_kind}.{_id}', f'id {_id} is also a {_claimed[_id]} (actions, gigs, courses and interactions share one id space)')
        _claimed[_id] = _kind
JS_PROTO = {'constructor', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString', '__proto__',
            '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__'}
for _id in list(_claimed) + [e.get('pool') for e in EVT.values()]:
    if _id in JS_PROTO: err('ids', f'{_id} is an Object.prototype name')
POOLS_WITH_EVENTS = {e.get('pool') for e in EVT.values()}
POOLS_DRAWN = {'world'}                       # engine draws one world event per week
POOLS_REFERENCED = set()
FLAGS_SET, FLAGS_READ = set(), set()

def ref(w, v, table, what):
    if v not in table: err(w, f'unknown {what} {v!r}')

# ---------------------------------------------------------------- conditions and effects
def cond(w, c):
    if not isinstance(c, dict) or len(c) == 0: return err(w, f'bad condition {c!r}')
    if 'stat' in c:
        fields(w, c, {'stat'}, {'gte', 'lte'})
        if c['stat'] not in STATS: err(w, f'unknown stat {c["stat"]}')
        if 'gte' not in c and 'lte' not in c: err(w, 'stat condition needs gte or lte')
        for k in ('gte', 'lte'):
            if k in c: chk_int(f'{w}.{k}', c[k])
    elif 'hasItem' in c: fields(w, c, {'hasItem'}); ref(w, c['hasItem'], ITEM, 'item')
    elif 'lacksItem' in c: fields(w, c, {'lacksItem'}); ref(w, c['lacksItem'], ITEM, 'item')
    elif 'completedCourse' in c: fields(w, c, {'completedCourse'}); ref(w, c['completedCourse'], CRS, 'course')
    elif 'did' in c:
        fields(w, c, {'did', 'times'}); chk_int(f'{w}.times', c.get('times'), 1)
        if _claimed.get(c['did']) != 'action': err(w, f'unknown action {c["did"]}')
    elif 'housingTierGte' in c: fields(w, c, {'housingTierGte'}); chk_int(w, c['housingTierGte'], 1)
    elif 'housingIs' in c: fields(w, c, {'housingIs'}); ref(w, c['housingIs'], HOUSE, 'housing')
    elif 'flag' in c:
        fields(w, c, {'flag'}, {'is'}); chk_id(w, c['flag']); FLAGS_READ.add(c['flag'])
        if 'is' in c and not isinstance(c['is'], bool): err(w, 'is must be boolean')
    elif 'any' in c: fields(w, c, {'any'}); chk_list(f'{w}.any', c['any'], cond, True)
    elif 'all' in c: fields(w, c, {'all'}); chk_list(f'{w}.all', c['all'], cond, True)
    else: err(w, f'unknown condition {c!r}')

def conds(w, v): chk_list(w, v, cond)

def outcome(w, o, text_required=True):
    fields(w, o, {'weight', 'effects'} | ({'text'} if text_required else set()), set() if text_required else {'text'})
    chk_int(f'{w}.weight', o.get('weight'), 1)
    effects(f'{w}.effects', o.get('effects', []))
    if 'text' in o: chk_txt(f'{w}.text', o['text'])

def effect(w, e):
    if not isinstance(e, dict) or not e: return err(w, f'bad effect {e!r}')
    if 'stat' in e:
        fields(w, e, {'stat', 'add'})
        if e['stat'] not in STORED: err(w, f'effect on non-stored stat {e["stat"]}')
        chk_int(f'{w}.add', e.get('add'))
    elif 'eat' in e: fields(w, e, {'eat'}); chk_int(f'{w}.eat', e['eat'], 0)
    elif 'groceries' in e: fields(w, e, {'groceries'}); chk_int(f'{w}.groceries', e['groceries'], 1)
    elif 'giveItem' in e: fields(w, e, {'giveItem'}); ref(w, e['giveItem'], ITEM, 'item')
    elif 'takeItem' in e: fields(w, e, {'takeItem'}); ref(w, e['takeItem'], ITEM, 'item')
    elif 'setFlag' in e:
        fields(w, e, {'setFlag'}, {'value', 'weeks'}); chk_id(w, e['setFlag']); FLAGS_SET.add(e['setFlag'])
        if 'weeks' in e: chk_int(f'{w}.weeks', e['weeks'], 1)
        if 'value' in e and not isinstance(e['value'], bool): err(w, 'value must be boolean')
    elif 'roll' in e: fields(w, e, {'roll'}); chk_list(f'{w}.roll', e['roll'], outcome, True)
    elif 'drawEvent' in e:
        fields(w, e, {'drawEvent'}, {'chancePct'})
        POOLS_DRAWN.add(e['drawEvent']); POOLS_REFERENCED.add(e['drawEvent'])
        if 'chancePct' in e: chk_int(f'{w}.chancePct', e['chancePct'], 1, 100)
    elif 'assetPrice' in e: fields(w, e, {'assetPrice', 'pct'}); ref(w, e['assetPrice'], ASSET, 'asset'); chk_int(f'{w}.pct', e.get('pct'), -100)
    elif 'say' in e: fields(w, e, {'say'}); chk_txt(f'{w}.say', e['say'])
    else: err(w, f'unknown effect {e!r}')

def effects(w, v): chk_list(w, v, effect)

# ---------------------------------------------------------------- config
cfg = C['config']
if fields('config', cfg, CONFIG_KEYS):
    for k, v in cfg.items():
        if k == 'jobCentre':
            if v not in {l.get('id') for l in C['locations']}: err('config.jobCentre', f'no such location: {v!r}')
        elif k != 'headStart': chk_int(f'config.{k}', v, 0)
    if not 1 <= cfg.get('catchUpFromWeek', 1): err('config.catchUpFromWeek', 'must be >= 1')
    if not 0 <= cfg.get('catchUpNudgePct', 0) <= 100: err('config.catchUpNudgePct', 'must be 0..100')
    hs = cfg.get('headStart')
    if not isinstance(hs, dict): err('config.headStart', 'must be an object keyed by difficulty "1".."3"')
    else:
        for dk, grant in hs.items():
            if dk not in ('1', '2', '3'): err(f'config.headStart.{dk}', 'key must be a difficulty "1".."3"')
            if not isinstance(grant, dict): err(f'config.headStart.{dk}', 'must be an object'); continue
            for gk, gv in grant.items():
                if gk not in ('cash', 'vibes', 'clout', 'experience', 'freeClasses'): err(f'config.headStart.{dk}.{gk}', 'unknown grant')
                else: chk_int(f'config.headStart.{dk}.{gk}', gv, 0)
    if cfg.get('goalKeep', 0) > cfg.get('goalOffer', 0): err('config', 'goalKeep > goalOffer')
    if cfg.get('maxWeeks', 0) < 1: err('config.maxWeeks', 'must be >= 1')
    if not 0 <= cfg.get('personalEventPct', 0) <= 100: err('config.personalEventPct', 'must be 0..100')
    if cfg.get('personalEventPct', 0) > 0: POOLS_DRAWN.add('personal'); POOLS_REFERENCED.add('personal')

# ---------------------------------------------------------------- locations
rings = []
action_ids = {}
for lid, l in LOC.items():
    w = f'locations.{lid}'
    fields(w, l, {'id', 'name', 'blurb', 'ring', 'keeper', 'actions'}, {'tagline', 'jobs', 'shop', 'courses', 'services'})
    chk_txt(f'{w}.name', l.get('name')); chk_txt(f'{w}.blurb', l.get('blurb'))
    if 'tagline' in l: chk_txt(f'{w}.tagline', l['tagline'])
    chk_int(f'{w}.ring', l.get('ring'), 0, len(LOC) - 1); rings.append(l.get('ring'))
    k = l.get('keeper', {})
    if fields(f'{w}.keeper', k, {'name', 'greeting'}):
        chk_txt(f'{w}.keeper.name', k.get('name')); chk_list(f'{w}.keeper.greeting', k.get('greeting', []), chk_txt, True)
    for j in l.get('jobs', []):
        ref(f'{w}.jobs', j, JOB, 'job')
        if j in JOB and JOB[j].get('location') != lid: err(f'{w}.jobs', f'{j} is hired at {JOB[j].get("location")}')
    for i in l.get('shop', []): ref(f'{w}.shop', i, ITEM, 'item')
    for sv in l.get('services', []):
        if sv not in SERVICES: err(f'{w}.services', f'unknown service {sv}')
    for c in l.get('courses', []):
        ref(f'{w}.courses', c, CRS, 'course')
        if c in CRS and CRS[c].get('location') != lid: err(f'{w}.courses', f'{c} is taught at {CRS[c].get("location")}')
    for i, a in enumerate(l.get('actions', [])):
        aw = f'{w}.actions[{i}]'
        fields(aw, a, {'id', 'label', 'hours', 'effects'}, {'cost', 'requires', 'limitPerWeek', 'tags'})
        chk_id(f'{aw}.id', a.get('id'))
        if a.get('id') in BUILTINS: err(aw, f'{a["id"]} is a built-in action id')
        if a.get('id') in action_ids: err(aw, f'action id {a["id"]} also at {action_ids[a["id"]]}')
        action_ids[a.get('id')] = lid
        chk_txt(f'{aw}.label', a.get('label')); chk_int(f'{aw}.hours', a.get('hours'), 0)
        if 'cost' in a: chk_int(f'{aw}.cost', a['cost'], 0)
        if 'limitPerWeek' in a: chk_int(f'{aw}.limitPerWeek', a['limitPerWeek'], 1)
        conds(f'{aw}.requires', a.get('requires', [])); effects(f'{aw}.effects', a.get('effects', []))
        for t in a.get('tags', []):
            if t not in TAGS: err(f'{aw}.tags', f'unknown tag {t}')
if sorted(rings) != list(range(len(LOC))): err('locations', f'rings must be 0..{len(LOC) - 1} once each, got {sorted(rings)}')
for sv in sorted(SERVICES):
    at = [lid for lid, l in LOC.items() if sv in l.get('services', [])]
    if len(at) != 1: err('locations', f'service {sv} must be at exactly one location, found {at}')
sold = {}
for lid, l in LOC.items():
    for i in l.get('shop', []):
        if i in sold: err(f'locations.{lid}.shop', f'{i} also sold at {sold[i]}')
        sold[i] = lid

# ---------------------------------------------------------------- jobs, gigs, courses, items
for jid, j in JOB.items():
    w = f'jobs.{jid}'
    fields(w, j, {'id', 'title', 'location', 'tier', 'wage', 'shiftHours', 'xpPerShift', 'vibesPerShift', 'requires', 'openings'})
    chk_txt(f'{w}.title', j.get('title')); ref(f'{w}.location', j.get('location'), LOC, 'location')
    if j.get('location') in LOC and jid not in LOC[j['location']].get('jobs', []): err(w, 'not listed in its location.jobs')
    chk_int(f'{w}.tier', j.get('tier'), 1, 6)
    for k in ('wage', 'shiftHours', 'openings'): chk_int(f'{w}.{k}', j.get(k), 1)
    chk_int(f'{w}.xpPerShift', j.get('xpPerShift'), 0); chk_int(f'{w}.vibesPerShift', j.get('vibesPerShift'))
    conds(f'{w}.requires', j.get('requires', []))

for gid, g in GIG.items():
    w = f'gigs.{gid}'
    fields(w, g, {'id', 'label', 'hours', 'basePay', 'surge'}, {'requires', 'vibes', 'xp', 'limitPerWeek'})
    chk_txt(f'{w}.label', g.get('label')); chk_int(f'{w}.hours', g.get('hours'), 1); chk_int(f'{w}.basePay', g.get('basePay'), 0)
    for k in ('vibes', 'xp'):
        if k in g: chk_int(f'{w}.{k}', g[k])
    if 'limitPerWeek' in g: chk_int(f'{w}.limitPerWeek', g['limitPerWeek'], 1)
    conds(f'{w}.requires', g.get('requires', []))
    def surge(sw, s):
        fields(sw, s, {'weight', 'pct'}, {'text'}); chk_int(f'{sw}.weight', s.get('weight'), 1); chk_int(f'{sw}.pct', s.get('pct'), 0)
        if 'text' in s: chk_txt(f'{sw}.text', s['text'])
    chk_list(f'{w}.surge', g.get('surge'), surge, True)

for cid, c in CRS.items():
    w = f'courses.{cid}'
    fields(w, c, {'id', 'name', 'location', 'cost', 'classHours', 'classesNeeded'}, {'requires', 'limitPerWeek'})
    chk_txt(f'{w}.name', c.get('name')); ref(f'{w}.location', c.get('location'), LOC, 'location')
    if c.get('location') in LOC and cid not in LOC[c['location']].get('courses', []): err(w, 'not listed in its location.courses')
    chk_int(f'{w}.cost', c.get('cost'), 0); chk_int(f'{w}.classHours', c.get('classHours'), 1); chk_int(f'{w}.classesNeeded', c.get('classesNeeded'), 1)
    if 'limitPerWeek' in c: chk_int(f'{w}.limitPerWeek', c['limitPerWeek'], 1)
    conds(f'{w}.requires', c.get('requires', []))

for iid, it in ITEM.items():
    w = f'items.{iid}'
    fields(w, it, {'id', 'name', 'price', 'category', 'resale'}, {'passive', 'consumable', 'lastsWeeks', 'keepsFood'})
    if it.get('keepsFood', True) is not True: err(w, 'keepsFood can only be true')
    chk_txt(f'{w}.name', it.get('name')); chk_int(f'{w}.price', it.get('price'), 0); chk_int(f'{w}.resale', it.get('resale'), 0)
    if it.get('category') not in CATEGORIES: err(w, f'unknown category {it.get("category")}')
    if iid not in sold: err(w, 'not sold at any location')
    if 'passive' in it:
        p = it['passive']
        if fields(f'{w}.passive', p, set(), {'travelDiscount', 'vibesPerWeek', 'cloutPerWeek'}):
            if 'travelDiscount' in p: chk_int(f'{w}.passive.travelDiscount', p['travelDiscount'], 1, 100)
            for k in ('vibesPerWeek', 'cloutPerWeek'):
                if k in p: chk_int(f'{w}.passive.{k}', p[k])
    if 'consumable' in it:
        if fields(f'{w}.consumable', it['consumable'], {'effects'}): effects(f'{w}.consumable.effects', it['consumable']['effects'])
        if 'passive' in it or 'lastsWeeks' in it: err(w, 'a consumable has no passive or lastsWeeks')
    if 'lastsWeeks' in it: chk_int(f'{w}.lastsWeeks', it['lastsWeeks'], 1)

# ---------------------------------------------------------------- housing, assets
for hid, h in HOUSE.items():
    w = f'housing.{hid}'
    fields(w, h, {'id', 'name', 'tier', 'rent', 'deposit', 'vibesPerWeek', 'homeLocation'}, {'equity', 'eventPool', 'eventChancePct'})
    chk_txt(f'{w}.name', h.get('name')); chk_int(f'{w}.tier', h.get('tier'), 1)
    for k in ('rent', 'deposit'): chk_int(f'{w}.{k}', h.get(k), 0)
    chk_int(f'{w}.vibesPerWeek', h.get('vibesPerWeek')); ref(f'{w}.homeLocation', h.get('homeLocation'), LOC, 'location')
    if 'equity' in h: chk_int(f'{w}.equity', h['equity'], 0)
    if ('eventPool' in h) != ('eventChancePct' in h): err(w, 'eventPool and eventChancePct go together')
    if 'eventPool' in h:
        POOLS_DRAWN.add(h['eventPool']); POOLS_REFERENCED.add(h['eventPool'])
        chk_int(f'{w}.eventChancePct', h.get('eventChancePct'), 1, 100)
if HOUSE and min(h.get('tier', 0) for h in HOUSE.values()) != 1: err('housing', 'needs a tier-1 starting home')
if sorted(h.get('tier') for h in HOUSE.values()) != sorted({h.get('tier') for h in HOUSE.values()}): err('housing', 'tiers must be unique')

for aid, a in ASSET.items():
    w = f'assets.{aid}'
    fields(w, a, {'id', 'name', 'startPrice', 'weeklyMove', 'crashFloor'})
    chk_txt(f'{w}.name', a.get('name')); chk_int(f'{w}.startPrice', a.get('startPrice'), 1); chk_int(f'{w}.crashFloor', a.get('crashFloor'), 1)
    chk_list(f'{w}.weeklyMove', a.get('weeklyMove'), outcome, True)
    for i, o in enumerate(a.get('weeklyMove', [])):
        for e in o.get('effects', []):
            if e.get('assetPrice') != aid: err(f'{w}.weeklyMove[{i}]', 'outcomes may only move this asset (assetPrice)')

# ---------------------------------------------------------------- events
MODS = {'rentPct', 'wagePct', 'wageJobs', 'gigPayPct', 'gigsOff', 'closed', 'blockedTags', 'hoursDelta', 'vibesPerWeek'}
for eid, e in EVT.items():
    w = f'events.{eid}'
    fields(w, e, {'id', 'pool', 'weight', 'headline', 'body', 'target', 'effects'}, {'requires', 'durationWeeks', 'modifiers'})
    chk_id(f'{w}.pool', e.get('pool')); chk_int(f'{w}.weight', e.get('weight'), 1)
    chk_txt(f'{w}.headline', e.get('headline')); chk_txt(f'{w}.body', e.get('body'))
    if e.get('target') not in TARGETS: err(w, f'unknown target {e.get("target")}')
    if e.get('pool') != 'world' and e.get('target') != 'drawer': err(w, 'non-world events target the drawer')
    if e.get('pool') == 'world' and e.get('target') == 'drawer': err(w, 'world events have no drawer')
    if e.get('pool') == 'world':
        def _in_roll(effs, nested):
            for x in effs if isinstance(effs, list) else []:
                if isinstance(x, dict) and ('assetPrice' in x and nested): return True
                if isinstance(x, dict) and 'roll' in x and any(_in_roll(o.get('effects'), True) for o in x['roll'] if isinstance(o, dict)): return True
            return False
        if _in_roll(e.get('effects'), False): err(w, 'world events may not put assetPrice inside a roll')
    conds(f'{w}.requires', e.get('requires', [])); effects(f'{w}.effects', e.get('effects', []))
    if 'modifiers' in e:
        if e.get('pool') != 'world': err(w, 'only world events carry modifiers')
        if 'durationWeeks' not in e: err(w, 'modifiers need durationWeeks')
        m = e['modifiers']
        if fields(f'{w}.modifiers', m, set(), MODS):
            for k in ('rentPct', 'wagePct', 'gigPayPct', 'hoursDelta', 'vibesPerWeek'):
                if k in m: chk_int(f'{w}.modifiers.{k}', m[k])
            for j in m.get('wageJobs', []): ref(f'{w}.modifiers.wageJobs', j, JOB, 'job')
            for l in m.get('closed', []): ref(f'{w}.modifiers.closed', l, LOC, 'location')
            for t in m.get('blockedTags', []):
                if t not in TAGS: err(f'{w}.modifiers.blockedTags', f'unknown tag {t}')
            if 'gigsOff' in m and m['gigsOff'] is not True: err(f'{w}.modifiers.gigsOff', 'must be true when present')
            if 'wageJobs' in m and 'wagePct' not in m: err(f'{w}.modifiers', 'wageJobs without wagePct')
    if 'durationWeeks' in e:
        chk_int(f'{w}.durationWeeks', e['durationWeeks'], 1)
        if 'modifiers' not in e: err(w, 'durationWeeks without modifiers does nothing')

# ---------------------------------------------------------------- life goals
for gid, g in GOAL.items():
    w = f'goals.{gid}'
    fields(w, g, {'id', 'name', 'flavor', 'target', 'difficulty'}, {'family'})
    chk_txt(f'{w}.name', g.get('name')); chk_txt(f'{w}.flavor', g.get('flavor'))
    conds(f'{w}.target', g.get('target', []))
    if not g.get('target'): err(w, 'empty target')
    for c in g.get('target', []):
        if 'stat' in c and 'gte' not in c: err(w, 'goal stat conditions use gte (progress is measured toward it)')
    chk_int(f'{w}.difficulty', g.get('difficulty'), 1, 3)
    if 'family' in g and g['family'] not in FAMILIES: err(w, f'unknown family {g["family"]}')
fams = {g.get('family') for g in GOAL.values() if g.get('family')}
free = sum(1 for g in GOAL.values() if not g.get('family'))
if len(GOAL) < cfg.get('goalOffer', 0): err('goals', 'fewer life goals than goalOffer')
if free + len(fams) < cfg.get('goalKeep', 0): err('goals', 'no family-legal set of goalKeep exists')

# ---------------------------------------------------------------- interactions
for iid, i in INTER.items():
    w = f'interactions.{iid}'
    fields(w, i, {'id', 'kind', 'label', 'location', 'hours', 'targetEffects', 'selfEffects'}, {'cost', 'requires', 'counteredBy'})
    if i.get('kind') not in ('sabotage', 'deal'): err(w, f'unknown kind {i.get("kind")}')
    chk_txt(f'{w}.label', i.get('label')); ref(f'{w}.location', i.get('location'), LOC, 'location')
    chk_int(f'{w}.hours', i.get('hours'), 0)
    if 'cost' in i: chk_int(f'{w}.cost', i['cost'], 0)
    conds(f'{w}.requires', i.get('requires', []))
    effects(f'{w}.targetEffects', i.get('targetEffects', [])); effects(f'{w}.selfEffects', i.get('selfEffects', []))
    if 'counteredBy' in i:
        ref(f'{w}.counteredBy', i['counteredBy'], ITEM, 'item')
        if i.get('kind') == 'deal': err(w, 'deals are countered by declining, not by an item')

# ---------------------------------------------------------------- barks
seen = set()
for n, b in enumerate(C['barks']):
    w = f'barks[{n}]'
    fields(w, b, {'trigger', 'lines'}, {'weight'})
    t = b.get('trigger', '')
    if t in seen: err(w, f'duplicate trigger {t}')
    seen.add(t)
    e, _, q = t.partition(':')
    if t in CLIENT_TRIGGERS: pass
    elif e not in ENGINE_EVENTS: err(w, f'unknown trigger {t}')
    elif q and q not in QUALIFIERS.get(e, ()): err(w, f'unknown qualifier {t}')
    chk_list(f'{w}.lines', b.get('lines', []), chk_txt, True)
    if 'weight' in b: chk_int(f'{w}.weight', b['weight'], 1)

# ---------------------------------------------------------------- pools and flags
for p in sorted(POOLS_WITH_EVENTS - POOLS_DRAWN): err('pools', f'pool {p} has events but nothing draws it')
for p in sorted(POOLS_REFERENCED - POOLS_WITH_EVENTS): err('pools', f'pool {p} is drawn but has no events')
if 'world' not in POOLS_WITH_EVENTS: err('pools', 'world pool is empty')
for f in sorted(FLAGS_READ - FLAGS_SET): err('flags', f'flag {f} is read but never set')
for f in sorted(FLAGS_SET - FLAGS_READ): err('flags', f'flag {f} is set but never read')

# ---------------------------------------------------------------- report
n = sum(len(C[f]) for f in files if isinstance(C[f], list))
if ERR:
    print(f'content INVALID: {len(ERR)} error(s)')
    for e in ERR: print('  ' + e)
    sys.exit(1)
print(f'content OK: {len(files)} files, {n} records, pools {sorted(POOLS_WITH_EVENTS)} all drawn')
