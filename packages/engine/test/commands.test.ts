import { describe, expect, it } from 'vitest';
import { rng, apply, botGoals, createGame, hashState, validate, type Command, type GameState } from '../src';
import { C, act, edit, evs, ids, opts, player, run, runC, salt, started as startedRaw, variant, week, weekC, go } from './util';
import type { CreateOpts } from '../src';

const [A, B, D] = ids(3) as [string, string, string];
const idle = (...p: string[]) => Object.fromEntries(p.map((x) => [x, []]));
const started = (n = 2, o: Partial<CreateOpts> = {}) => startedRaw(n, { ...o, config: { personalEventPct: 0, catchUpCredits: 0, catchUpNudgePct: 0, catchUpXp: 0, catchUpClasses: 0, catchUpNudges: 0, headStart: {}, ...(o.config ?? {}) } });
const rej = (s: GameState, cmd: any) => { const r = apply(s, cmd); expect(r.state).toBe(s); expect(r.events).toHaveLength(1); expect(r.events[0]).toMatchObject({ e: 'cmd-rejected' }); return (r.events[0] as any).why as string; };

describe('createGame and the goal draft', () => {
  it('starts in goal-draft, week 0, offers dealt, everyone at home with starting stats', () => {
    const s = createGame(C, opts(3));
    expect(s).toMatchObject({ v: 3, week: 0, phase: 'goal-draft', mode: 'simultaneous', seed: 'test-seed' });
    for (const p of s.players) {
      expect(p.offered).toHaveLength(5);
      expect(new Set(p.offered).size).toBe(5);
      expect(p).toMatchObject({ location: 'moms-basement', housing: 'moms-basement', goals: [], met: [], stats: { cash: 200, vibes: 60, savings: 0, clout: 0, experience: 0 } });
    }
    expect(s.assets['gourd-coin']!.price).toBe(20);
    expect(Object.keys(s.pools).sort()).toEqual(['nightlife', 'personal', 'roommates', 'van-life', 'world']);
    expect(s.config.maxWeeks).toBe(16);
  });
  it('offers are independent per player, identical across runs, different across seeds', () => {
    const a = createGame(C, opts(4)), b = createGame(C, opts(4));
    expect(a.players.map((p) => p.offered)).toEqual(b.players.map((p) => p.offered));
    expect(new Set(a.players.map((p) => p.offered.join())).size).toBeGreaterThan(1);
    expect(createGame(C, opts(4, { seed: 'other' })).players[0]!.offered).not.toEqual(a.players[0]!.offered);
  });
  it('every offer is family-legal and duplicate-free, across many seeds', () => {
    for (let i = 0; i < 300; i++) {
      const s = createGame(C, opts(6, { seed: 'seed-' + i }));
      for (const p of s.players) {
        const gs = p.offered.map((id) => C.goals.find((g) => g.id === id)!);
        expect(new Set(p.offered).size).toBe(5);
        expect(gs.filter((g) => !g.family).length + new Set(gs.map((g) => g.family).filter(Boolean)).size).toBeGreaterThanOrEqual(3);
      }
    }
  });
  it('redraws with the next attempt when an offer is not family-legal', () => {
    const c = variant((x) => { x.goals = x.goals.filter((g: any) => g.family === 'wealth').concat(x.goals.filter((g: any) => !g.family).slice(0, 2)); });
    const draw = (seed: string, attempt: number) => {
      const r = rng(seed, '', 0, 'goals', A, attempt);
      const pool = c.goals.map((g) => g.id);
      const offer: string[] = [];
      for (let k = 0; k < 5; k++) offer.push(pool.splice(r.next() % pool.length, 1)[0]!);
      return offer;
    };
    const legal = (offer: string[]) => { const gs = offer.map((id) => c.goals.find((g) => g.id === id)!); return gs.filter((g) => !g.family).length + new Set(gs.map((g) => g.family).filter(Boolean)).size >= 3; };
    let redraws = 0;
    for (let i = 0; i < 100; i++) {
      const seed = 'r' + i;
      let attempt = 0;
      while (!legal(draw(seed, attempt))) attempt++;
      if (attempt > 0) redraws++;
      expect(createGame(c, opts(1, { seed })).players[0]!.offered).toEqual(draw(seed, attempt));
    }
    expect(redraws).toBeGreaterThan(5);
  });
  it('pick-goals validity: count, duplicates, offered, one per family, once', () => {
    const s = createGame(C, opts(2));
    const p = s.players[0]!;
    const fam = (id: string) => C.goals.find((g) => g.id === id)!.family;
    const legal = botGoals(s, p.id, C);
    expect(legal).toHaveLength(3);
    expect(rej(s, { t: 'pick-goals', p: p.id, goals: legal.slice(0, 2) })).toBe('rule');
    expect(rej(s, { t: 'pick-goals', p: p.id, goals: [legal[0], legal[0], legal[1]] })).toBe('rule');
    const outsider = C.goals.find((g) => !p.offered.includes(g.id))!.id;
    expect(rej(s, { t: 'pick-goals', p: p.id, goals: [legal[0], legal[1], outsider] })).toBe('rule');
    const sameFam = p.offered.filter((id) => fam(id)).find((id) => p.offered.some((o) => o !== id && fam(o) === fam(id)));
    if (sameFam) {
      const twin = p.offered.find((o) => o !== sameFam && fam(o) === fam(sameFam))!;
      const third = p.offered.find((o) => o !== sameFam && o !== twin)!;
      expect(validate(s, { t: 'pick-goals', p: p.id, goals: [sameFam, twin, third] }, C)?.why).toBe('rule');
    }
    expect(rej(s, { t: 'pick-goals', p: 'ghost', goals: legal })).toBe('player');
    expect(rej(s, { t: 'pick-goals', p: p.id, goals: 'x' })).toBe('shape');
    const r = apply(s, { t: 'pick-goals', p: p.id, goals: legal });
    expect(r.state.players[0]!.goals).toEqual(legal);
    expect(r.state.phase).toBe('goal-draft');
    expect(rej(r.state, { t: 'pick-goals', p: p.id, goals: legal })).toBe('rule');
  });
  it('week 1 starts when every seat has goals; close-draft fills the rest with botGoals', () => {
    let s = createGame(C, opts(3));
    s = apply(s, { t: 'pick-goals', p: A, goals: botGoals(s, A, C) }).state;
    s = apply(s, { t: 'pick-goals', p: B, goals: botGoals(s, B, C) }).state;
    expect(s.phase).toBe('goal-draft');
    const r = apply(s, { t: 'close-draft' });
    expect(r.state).toMatchObject({ phase: 'planning', week: 1 });
    expect(player(r.state, D).goals).toEqual(botGoals(s, D, C));
    expect(rej(r.state, { t: 'close-draft' })).toBe('phase');
    expect(rej(r.state, { t: 'pick-goals', p: A, goals: [] })).toBe('phase');
    const all = apply(apply(createGame(C, opts(1)), { t: 'pick-goals', p: A, goals: botGoals(createGame(C, opts(1)), A, C) }).state, { t: 'next-week' });
    expect(all.events[0]).toMatchObject({ why: 'phase' });
  });
  it('botGoals: legal set with the lowest Σ difficulty, ties by content order', () => {
    for (let i = 0; i < 40; i++) {
      const s = createGame(C, opts(1, { seed: 'bg' + i }));
      const mine = botGoals(s, A, C);
      expect(validate(s, { t: 'pick-goals', p: A, goals: mine }, C)).toBeNull();
      const diff = (ids: string[]) => ids.reduce((a, id) => a + C.goals.find((g) => g.id === id)!.difficulty, 0);
      const off = s.players[0]!.offered;
      for (const x of off) for (const y of off) for (const z of off) {
        if (x < y && y < z && validate(s, { t: 'pick-goals', p: A, goals: [x, y, z] }, C) === null) expect(diff([x, y, z])).toBeGreaterThanOrEqual(diff(mine));
      }
    }
  });
  it('bot seats get goals at once; an all-bot table starts at week 1; set-bot during the draft', () => {
    const s = createGame(C, { ...opts(2), players: opts(2).players.map((p) => ({ ...p, bot: 'easy' as const })) });
    expect(s).toMatchObject({ phase: 'planning', week: 1 });
    let d = createGame(C, opts(2));
    d = apply(d, { t: 'set-bot', p: A, bot: 'sharp' }).state;
    expect(player(d, A).bot).toBe('sharp');
    expect(player(d, A).goals).toHaveLength(3);
    expect(d.phase).toBe('goal-draft');
    d = apply(d, { t: 'set-bot', p: B, bot: 'autopilot' }).state;
    expect(d.phase).toBe('planning');
    d = apply(d, { t: 'set-bot', p: B, bot: null }).state;
    expect(player(d, B).bot).toBeUndefined();
    expect(rej(d, { t: 'set-bot', p: B, bot: 'genius' })).toBe('shape');
    expect(rej(d, { t: 'set-bot', p: 'ghost', bot: null })).toBe('player');
  });
  it('createGame rejects bad options', () => {
    expect(() => createGame(C, { ...opts(2), seed: '' })).toThrow();
    expect(() => createGame(C, { ...opts(2), seed: 'a|b' })).toThrow();
    expect(() => createGame(C, { ...opts(2), mode: 'x' as any })).toThrow();
    expect(() => createGame(C, { ...opts(2), players: [] })).toThrow();
    expect(() => createGame(C, { ...opts(2), players: [opts(2).players[0]!, opts(2).players[0]!] })).toThrow();
    expect(() => createGame(C, { ...opts(2), config: { maxWeeks: 1.5 } })).toThrow();
    expect(() => createGame(C, { ...opts(2), config: { goalKeep: 9 } })).toThrow();
    expect(() => createGame(variant((x) => { x.housing = x.housing.filter((h: any) => h.tier > 1); }), opts(2))).toThrow();
  });
});

describe('command validation', () => {
  const s = started(2);
  it('garbage is rejected as shape and never throws', () => {
    for (const g of [null, undefined, 5, 'x', [], {}, { t: 5 }, { t: 'nope' }, { t: 'submit-plan' }, { t: 'close-week', salt: 5 }]) {
      const r = apply(s, g as any);
      expect(r.state).toBe(s);
      expect(r.events).toMatchObject([{ e: 'cmd-rejected', why: 'shape' }]);
    }
    expect((apply(s, { t: 'x'.repeat(100) } as any).events[0] as any).cmd.length).toBeLessThanOrEqual(32);
    expect((apply(s, null as any).events[0] as any).cmd).toBe('?');
  });
  it('phase and player errors', () => {
    expect(rej(s, { t: 'next-week' })).toBe('phase');
    expect(rej(s, { t: 'submit-plan', p: 'ghost', plan: [] })).toBe('player');
    expect(rej(s, { t: 'close-week' })).toBe('shape');
    expect(rej(s, { t: 'close-week', salt: 'xyz' })).toBe('shape');
    const d = createGame(C, opts(2));
    expect(rej(d, { t: 'submit-plan', p: A, plan: [] })).toBe('phase');
    expect(rej(d, { t: 'close-week', salt: salt(1) })).toBe('phase');
    expect(rej(d, { t: 'propose-deal', p: A, deal: 'd1', interaction: 'collab-video', target: B })).toBe('phase');
    expect(rej(d, { t: 'answer-deal', p: A, deal: 'd1', accept: true })).toBe('phase');
  });
  it('a game that is over only accepts set-bot', () => {
    const o = edit(started(2), (x) => { x.phase = 'game-over'; });
    for (const cmd of [{ t: 'close-draft' }, { t: 'next-week' }, { t: 'close-week', salt: salt(1) }, { t: 'submit-plan', p: A, plan: [] }]) expect(rej(o, cmd)).toBe('phase');
    expect(apply(o, { t: 'set-bot', p: A, bot: null }).events).toEqual([]);
  });
  it('validate agrees with apply', () => {
    expect(validate(s, { t: 'next-week' }, C)).toMatchObject({ why: 'phase' });
    expect(validate(s, { t: 'submit-plan', p: A, plan: [] }, C)).toBeNull();
  });
});

describe('deals', () => {
  const d1 = (s: GameState, id = 'd1', p = A, t = B, i = 'collab-video') => apply(s, { t: 'propose-deal', p, deal: id, interaction: i, target: t });
  it('propose → accept → settle at week end: cost, effects, owed hours', () => {
    let s = started(3);
    let r = d1(s);
    expect(r.events).toMatchObject([{ e: 'deal-offered', deal: 'd1', p: A }]);
    r = apply(r.state, { t: 'answer-deal', p: B, deal: 'd1', accept: true });
    expect(r.events).toMatchObject([{ e: 'deal-answered', accept: true, p: B }]);
    const w = weekC(variant((x) => { x.events = x.events.filter((e: any) => e.pool !== 'world').concat([{ id: 'q', pool: 'world', weight: 1, headline: { spicy: 'h' }, body: { spicy: 'b' }, target: 'all', effects: [] }]); }), r.state, idle(A, B, D));
    expect(evs(w.events, 'deal-settled')).toMatchObject([{ deal: 'd1', ok: true, p: A }]);
    expect(player(w.state, A).stats).toMatchObject({ cash: 190, clout: 200 });
    expect(player(w.state, B).stats.clout).toBe(200);
    expect(player(w.state, B).stats.cash).toBe(200);
    expect(player(w.state, A).owedHours).toBe(3);
    expect(w.state.pending.deals[0]!.status).toBe('settled');
    const n = run(w.state, { t: 'next-week' }).state;
    expect(player(n, A).hours).toBe(57);
    expect(player(n, B).hours).toBe(57);
    expect(player(n, D).hours).toBe(60);
    expect(n.pending.deals).toEqual([]);
  });
  it('bot seats propose and answer like any seat (v0.3.3: drivers send the commands)', () => {
    let s = started(3);
    s = apply(s, { t: 'set-bot', p: B, bot: 'sharp' }).state;
    const r = d1(s, 'd9', B, A);
    expect(r.events).toMatchObject([{ e: 'deal-offered', deal: 'd9', p: B }]);
    const a = apply(r.state, { t: 'answer-deal', p: A, deal: 'd9', accept: true });
    expect(a.events).toMatchObject([{ e: 'deal-answered', accept: true, p: A }]);
    const back = d1(a.state, 'd8', A, B);
    const b = apply(back.state, { t: 'answer-deal', p: B, deal: 'd8', accept: true });
    expect(b.events).toMatchObject([{ e: 'deal-answered', accept: true, p: B }]);
  });
  it('decline, open deals lapse, failed settlement when cash is short', () => {
    let s = started(3);
    s = d1(s).state; s = d1(s, 'd2', A, D).state; s = d1(s, 'd3', B, D).state;
    s = apply(s, { t: 'answer-deal', p: B, deal: 'd1', accept: false }).state;
    s = apply(s, { t: 'answer-deal', p: D, deal: 'd2', accept: true }).state;
    s = edit(s, (x) => { player(x, A).stats.cash = 5; });
    const w = week(s, idle(A, B, D));
    expect(w.state.pending.deals.map((d) => d.status)).toEqual(['declined', 'lapsed', 'failed']);
    expect(evs(w.events, 'deal-settled')).toMatchObject([{ deal: 'd2', ok: false }]);
    expect(player(w.state, D).owedHours).toBe(0);
  });
  it('rules: self, duplicates, requires, id uniqueness, not-a-deal, answering', () => {
    const s = started(3);
    expect(rej(s, { t: 'propose-deal', p: A, deal: 'd1', interaction: 'collab-video', target: A })).toBe('rule');
    expect(rej(s, { t: 'propose-deal', p: A, deal: 'd1', interaction: 'wallet-lift', target: B })).toBe('rule');
    expect(rej(s, { t: 'propose-deal', p: A, deal: 'd1', interaction: 'nope', target: B })).toBe('rule');
    expect(rej(s, { t: 'propose-deal', p: A, deal: 'd1', interaction: 'rent-split', target: B })).toBe('rule');
    expect(rej(s, { t: 'propose-deal', p: A, deal: 'd1', interaction: 'collab-video', target: 'ghost' })).toBe('player');
    expect(rej(s, { t: 'propose-deal', p: 'ghost', deal: 'd1', interaction: 'collab-video', target: A })).toBe('player');
    expect(rej(s, { t: 'propose-deal', p: A, deal: 'bad id!', interaction: 'collab-video', target: B })).toBe('shape');
    const ok = edit(s, (x) => { for (const p of x.players) p.housing = 'studio-flat'; });
    expect(validate(ok, { t: 'propose-deal', p: A, deal: 'd1', interaction: 'rent-split', target: B }, C)).toBeNull();
    let t = d1(s).state;
    expect(rej(t, { t: 'propose-deal', p: A, deal: 'd1', interaction: 'collab-video', target: D })).toBe('rule');
    expect(rej(t, { t: 'propose-deal', p: A, deal: 'd9', interaction: 'collab-video', target: B })).toBe('rule');
    expect(validate(t, { t: 'propose-deal', p: B, deal: 'd9', interaction: 'collab-video', target: A }, C)).toBeNull();
    expect(rej(t, { t: 'answer-deal', p: A, deal: 'd1', accept: true })).toBe('rule');
    expect(rej(t, { t: 'answer-deal', p: B, deal: 'nope', accept: true })).toBe('rule');
    expect(rej(t, { t: 'answer-deal', p: 'ghost', deal: 'd1', accept: true })).toBe('player');
    expect(rej(t, { t: 'answer-deal', p: B, deal: 'd1', accept: 'yes' })).toBe('shape');
    t = apply(t, { t: 'answer-deal', p: B, deal: 'd1', accept: false }).state;
    expect(rej(t, { t: 'answer-deal', p: B, deal: 'd1', accept: true })).toBe('rule'); // only open deals
    expect(validate(t, { t: 'propose-deal', p: A, deal: 'd2', interaction: 'collab-video', target: B }, C)).toBeNull(); // declined doesn't block
  });
  it('at most 2 accepted deals per party; accepted deals settle in acceptance order', () => {
    let s = started(4);
    const [, , , E] = ids(4) as string[];
    s = d1(s, 'x1', A, B).state; s = d1(s, 'x2', A, D).state; s = d1(s, 'x3', A, E!).state; s = d1(s, 'x4', D, B).state;
    s = apply(s, { t: 'answer-deal', p: D, deal: 'x2', accept: true }).state;
    s = apply(s, { t: 'answer-deal', p: B, deal: 'x1', accept: true }).state;
    expect(s.pending.deals.filter((d) => d.status === 'accepted').map((d) => d.id)).toEqual(['x2', 'x1']);
    expect(rej(s, { t: 'answer-deal', p: E, deal: 'x3', accept: true })).toBe('rule'); // A has 2
    expect(validate(s, { t: 'answer-deal', p: E, deal: 'x3', accept: false }, C)).toBeNull();
    expect(validate(s, { t: 'answer-deal', p: B, deal: 'x4', accept: true }, C)).toBeNull();
  });
});

describe('sabotage', () => {
  const lift = { do: 'interact', interaction: 'wallet-lift', target: B } as const;
  it('travels to the interaction location, pays hours, applies self and target effects', () => {
    const r = week(started(2), { [A]: [lift], [B]: [] });
    expect(player(r.state, A).location).toBe('club-velvet-hangover');
    expect(player(r.state, A).stats).toMatchObject({ cash: 350, vibes: 55 - 2 });
    expect(player(r.state, B).stats.cash).toBe(0);
    expect(evs(r.events, 'interacted')).toMatchObject([{ p: A, interaction: 'wallet-lift', target: B, blocked: false, hour: 0 }]);
  });
  it('a counter item blocks: actor still pays hours and cost, no effects', () => {
    const s = edit(started(2), (x) => { player(x, B).items.push({ id: 'padlock-wallet' }); });
    let r = week(s, { [A]: [lift], [B]: [] });
    expect(player(r.state, A).stats.cash).toBe(200);
    expect(player(r.state, B).stats.cash).toBe(200);
    expect(evs(r.events, 'interacted')[0]).toMatchObject({ blocked: true });
    const noise = edit(started(2), (x) => { player(x, B).items.push({ id: 'noise-cancelling-headphones' }); });
    r = week(noise, { [A]: [{ do: 'interact', interaction: 'noise-complaint', target: B }], [B]: [] });
    expect(player(r.state, A).stats.cash).toBe(190);
    expect(evs(r.events, 'interacted')[0]).toMatchObject({ blocked: true });
  });
  it('once per interaction per week per actor; self-target, unknown, deals, and money are checked', () => {
    let r = week(started(2), { [A]: [lift, lift], [B]: [] });
    expect(evs(r.events, 'step-failed')).toMatchObject([{ step: 1, why: 'limit' }]);
    r = week(started(2), { [A]: [{ do: 'interact', interaction: 'wallet-lift', target: A }, { do: 'interact', interaction: 'collab-video', target: B }, { do: 'interact', interaction: 'nope', target: B }, { do: 'interact', interaction: 'wallet-lift', target: 'ghost' }], [B]: [] });
    expect(evs(r.events, 'step-failed').map((e: any) => e.why)).toEqual(['invalid', 'invalid', 'invalid', 'invalid']);
    const poor = edit(started(2), (x) => { player(x, A).stats.cash = 5; });
    r = week(poor, { [A]: [{ do: 'interact', interaction: 'slander-post', target: B }], [B]: [] });
    expect(evs(r.events, 'step-failed')).toMatchObject([{ why: 'broke' }]);
  });
  it('one sabotage per target per week per actor (blocked attempts count); other targets stay open; resets next week', () => {
    const rich = edit(started(3), (x) => { player(x, A).stats.cash = 2000; });
    const slander = (t: string) => ({ do: 'interact', interaction: 'slander-post', target: t }) as const;
    let r = week(rich, { [A]: [lift, slander(B), slander(D)], [B]: [], [D]: [] });
    expect(evs(r.events, 'step-failed')).toMatchObject([{ step: 1, why: 'limit' }]);
    expect(evs(r.events, 'interacted').map((e: any) => e.target)).toEqual([B, D]);
    const guarded = edit(rich, (x) => { player(x, B).items.push({ id: 'padlock-wallet' }); });
    r = week(guarded, { [A]: [lift, slander(B)], [B]: [], [D]: [] });
    expect(evs(r.events, 'interacted')).toMatchObject([{ blocked: true }]);
    expect(evs(r.events, 'step-failed')).toMatchObject([{ step: 1, why: 'limit' }]);
    r = week(r.state, { [A]: [slander(B)], [B]: [], [D]: [] });
    expect(evs(r.events, 'step-failed')).toEqual([]);
  });
  it('target effects floor savings/clout/xp at 0 and can send cash negative', () => {
    const s = edit(started(2), (x) => { player(x, B).stats.cash = 10; });
    const r = week(s, { [A]: [lift], [B]: [] });
    expect(player(r.state, B).stats.cash).toBe(-190);
    const t = weekC(variant((x) => { x.events = x.events.filter((e: any) => e.pool !== 'world').concat([{ id: 'q', pool: 'world', weight: 1, headline: { spicy: 'h' }, body: { spicy: 'b' }, target: 'all', effects: [] }]); }), started(2), { [A]: [{ do: 'interact', interaction: 'slander-post', target: B }], [B]: [] });
    expect(player(t.state, B).stats.clout).toBe(0);
    expect(player(t.state, A).stats.clout).toBe(300);
  });
});

describe('sequential mode', () => {
  const mk = (n = 3) => started(n, { mode: 'sequential' });
  it('submit-plan resolves at once, in priority order; close-week needs no salt', () => {
    let s = mk();
    expect(rej(s, { t: 'submit-plan', p: A, plan: [] })).toBe('rule'); // week 1 → B first
    let r = apply(s, { t: 'submit-plan', p: B, plan: [act('apply-job', 'fry-cook')] });
    expect(evs(r.events, 'hired')).toHaveLength(1);
    expect(player(r.state, B).job).toBe('fry-cook');
    expect(rej(r.state, { t: 'submit-plan', p: B, plan: [] })).toBe('rule'); // already played
    expect(rej(r.state, { t: 'submit-plan', p: A, plan: [] })).toBe('rule'); // D goes next (week 1: B, D, A)
    r = apply(r.state, { t: 'submit-plan', p: D, plan: [act('apply-job', 'fry-cook'), act('work-shift')] });
    r = apply(r.state, { t: 'submit-plan', p: A, plan: [] });
    r = apply(r.state, { t: 'close-week' });
    expect(r.state.phase).toBe('week-end');
    expect(evs(r.events, 'week-summary')).toHaveLength(1);
  });
  it('later players see earlier results (job slots); unplayed seats are botted in order at close', () => {
    let s = edit(mk(), (x) => { x.jobs['fry-cook']!.filled = ['1', '2', '3', '4', '5']; });
    let r = run(s, { t: 'submit-plan', p: B, plan: [act('apply-job', 'fry-cook')] });
    r = run(r.state, { t: 'submit-plan', p: D, plan: [act('apply-job', 'fry-cook')] });
    expect(evs(r.events, 'step-failed')).toMatchObject([{ p: D, why: 'job-full' }]);
    const c = apply(r.state, { t: 'close-week' });
    expect(player(c.state, A).job).toBe('stock-shelver'); // autopilot: best open job it qualifies for (fry-cook full)... highest tier open
    expect(Object.keys(c.state.pending.plans).sort()).toEqual([A, B, D].sort());
  });
  it('bot seats ahead in priority are played automatically when a human submits', () => {
    let s = mk();
    s = apply(s, { t: 'set-bot', p: B, bot: 'autopilot' }).state;
    const r = apply(s, { t: 'submit-plan', p: D, plan: [] });
    expect(r.state.pending.plans[B]!.length).toBeGreaterThan(0);
    expect(player(r.state, B).job).toBeDefined();
    expect(mk().players.length).toBe(3);
  });
  it('is deterministic and independent of any salt given', () => {
    const go1 = (salt_: string | undefined) => {
      let s = mk(2);
      s = apply(s, { t: 'submit-plan', p: B, plan: [act('apply-job', 'fry-cook')] }).state;
      s = apply(s, { t: 'submit-plan', p: A, plan: [] }).state;
      return hashState(apply(s, { t: 'close-week', salt: salt_ }).state);
    };
    expect(go1(undefined)).toBe(go1(undefined));
    expect(go1(undefined)).toBe(go1(salt(9)));
  });
});

describe('fairness and views', () => {
  it('reordering submit-plan commands within a week changes nothing', () => {
    const s = started(3);
    const plans = [
      { t: 'submit-plan', p: A, plan: [act('apply-job', 'fry-cook'), act('work-shift')] },
      { t: 'submit-plan', p: B, plan: [act('apply-job', 'fry-cook'), act('work-shift')] },
      { t: 'submit-plan', p: D, plan: [go('megamart'), act('apply-job', 'stock-shelver')] },
    ] as Command[];
    const close = { t: 'close-week', salt: salt(77) } as Command;
    const h = (order: number[]) => hashState(run(s, ...order.map((i) => plans[i]!), close).state);
    expect(h([0, 1, 2])).toBe(h([2, 1, 0]));
    expect(h([0, 1, 2])).toBe(h([1, 2, 0]));
  });
  it('last submit wins (simultaneous)', () => {
    const s = started(2);
    const r = run(s, { t: 'submit-plan', p: A, plan: [go('megamart')] }, { t: 'submit-plan', p: A, plan: [] });
    expect(r.state.pending.plans[A]).toEqual([]);
  });
  it('viewFor hides other players\' goals/offers/met and plans until game over; eventsFor strips goal-met', () => {
    const s = edit(started(2), (x) => { player(x, B).met = ['x']; });
    const r = run(s, { t: 'submit-plan', p: A, plan: [go('megamart')] }, { t: 'submit-plan', p: B, plan: [go('bank-of-mild-regret')] });
    const v = viewFor(r.state, A);
    expect(v.players[0]!.goals).toHaveLength(3);
    expect(v.players[1]).not.toHaveProperty('goals');
    expect(v.players[1]).not.toHaveProperty('offered');
    expect(v.players[1]).not.toHaveProperty('met');
    expect(v.players[1]!.stats.cash).toBe(200);
    expect(Object.keys(v.pending.plans)).toEqual([A]);
    const sp = viewFor(r.state, 'spectator');
    expect(sp.players.every((p) => !('goals' in p))).toBe(true);
    expect(sp.pending.plans).toEqual({});
    expect(viewFor(r.state, A)).not.toBe(r.state);
    const over = viewFor(edit(r.state, (x) => { x.phase = 'game-over'; }), 'spectator');
    expect(over.players[1]).toHaveProperty('goals');
    expect(Object.keys(over.pending.plans).sort()).toEqual([A, B].sort());
    const ev = [{ week: 1, e: 'goal-met', goal: 'g', p: A }, { week: 1, e: 'say', p: A, text: { spicy: 's' } }] as any[];
    expect(eventsFor(ev, A)[0]).toHaveProperty('goal');
    expect(eventsFor(ev, B)[0]).not.toHaveProperty('goal');
    expect(eventsFor(ev, 'spectator')[0]).toMatchObject({ e: 'goal-met', p: A });
    expect(eventsFor(ev, B)[1]).toEqual(ev[1]);
  });
});
import { eventsFor, viewFor } from '../src';
