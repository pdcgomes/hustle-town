import type { GameRec } from './play';

const q = (a: number[], p: number) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]!; };
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const pc = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);

export interface Report {
  games: number; players: number; seats: string[]; maxWeeks: number;
  winWeek: { p10: number | null; p50: number | null; p90: number | null; mean: number; pctAtMax: number; pctByGoals: number };
  byKind: Record<string, { seats: number; wins: number; winPct: number; meanWinWeek: number | null }>;
  bySeat: { seat: number; kind: string; winPct: number }[];
  goals: { id: string; offered: number; kept: number; keepPct: number; won: number; winPctWhenKept: number; metPct: number }[];
  family: { family: string; kept: number; winPctWhenKept: number }[];
  underdog: { /** catch-up */ gamesWithAny: number; seatsReceiving: number; winPctReceiving: number; winPctNot: number; winPctBottomOfWeek8?: number };
  social: {
    /** per game */
    dealsProposed: number; dealsAccepted: number; dealsSettled: number; dealCashTransferred: number; dealCloutTransferred: number;
    interactionsLanded: number; interactionsBlocked: number; sabotageCashMoved: number;
    /** win% of seats by what they did (confounded by seat type; see byKind) */
    winPctUsedInteraction: number; winPctNoInteraction: number; winPctVictim: number; winPctNotVictim: number;
    winPctInDeals: number; winPctNoDeals: number;
    byKind: Record<string, { dealsProposed: number; dealsSettled: number; dealCash: number; dealClout: number; ixLanded: number; ixCash: number; winPct: number }>;
  };
  burnout: { pctSeatWeeks: number; pctSeatsEver: number };
  /** % of seat-weeks that ended hungry / with a doctor's visit / that opened with groceries at home */
  food: { hungry: number; doctor: number; stocked: number };
  stepFailPerSeatWeek: number;
  netWorthByWeek: { week: number; mean: number; p10: number | null; p90: number | null }[];
}

export function aggregate(recs: GameRec[], familyOf: (g: string) => string | undefined, maxWeeks: number): Report {
  const G = recs.length, n = recs[0]?.seats.length ?? 0;
  const weeks = recs.map((r) => r.weeks);
  const byKind: Report['byKind'] = {}, bySeatW: number[] = Array(n).fill(0);
  const gs = new Map<string, { off: number; kept: number; won: number; met: number }>();
  const fs = new Map<string, { kept: number; won: number }>();
  let hu = 0, dv = 0, gw = 0;
  let udAny = 0, udSeats = 0, udWin = 0, noUdSeats = 0, noUdWin = 0, bw = 0, sw = 0, seatsEver = 0, fails = 0, seatCount = 0;
  const kindWins: Record<string, number[]> = {};
  const sc = { dp: 0, da: 0, ds: 0, dc: 0, dl: 0, il: 0, ib: 0, ic: 0 };
  const split = { used: [0, 0], none: [0, 0], vic: [0, 0], nvic: [0, 0], deal: [0, 0], nodeal: [0, 0] } as Record<string, number[]>;
  const sk: Record<string, { n: number; dp: number; ds: number; dc: number; dl: number; il: number; ic: number; w: number }> = {};
  const bump = (k: string, win: boolean) => { split[k]![0]!++; if (win) split[k]![1]!++; };
  const nwW: number[][] = [];
  for (const r of recs) {
    const won = new Set(r.won);
    r.seats.forEach((st, i) => {
      const k = (byKind[st.kind] ??= { seats: 0, wins: 0, winPct: 0, meanWinWeek: null });
      k.seats++; seatCount++;
      const w = won.has(i);
      if (w) { k.wins += 1 / Math.max(1, won.size); bySeatW[i]! += 1 / Math.max(1, won.size); (kindWins[st.kind] ??= []).push(r.weeks); }
      sc.dp += st.dealsProposed; sc.da += st.dealsAccepted; sc.ds += st.dealsSettled; sc.dc += st.dealCash; sc.dl += st.dealClout; sc.il += st.ixLanded; sc.ib += st.ixBlocked; sc.ic += st.ixCash;
      bump(st.ixLanded + st.ixBlocked > 0 ? 'used' : 'none', w); bump(st.ixVictim > 0 ? 'vic' : 'nvic', w); bump(st.dealsSettled > 0 ? 'deal' : 'nodeal', w);
      const e = (sk[st.kind] ??= { n: 0, dp: 0, ds: 0, dc: 0, dl: 0, il: 0, ic: 0, w: 0 });
      e.n++; e.dp += st.dealsProposed; e.ds += st.dealsSettled; e.dc += st.dealCash; e.dl += st.dealClout; e.il += st.ixLanded; e.ic += st.ixCash; if (w) e.w += 1 / Math.max(1, won.size);
      for (const g of st.offered) { const e = gs.get(g) ?? { off: 0, kept: 0, won: 0, met: 0 }; e.off++; gs.set(g, e); }
      for (const g of st.kept) {
        const e = gs.get(g)!; e.kept++; if (w) e.won++; if (st.met.includes(g)) e.met++;
        const f = familyOf(g) ?? 'none'; const x = fs.get(f) ?? { kept: 0, won: 0 }; x.kept++; if (w) x.won++; fs.set(f, x);
      }
      if (st.underdog > 0) { udSeats++; if (w) udWin++; } else { noUdSeats++; if (w) noUdWin++; }
      hu += st.hungryWeeks; dv += st.doctorVisits; gw += st.groceryWeeks;
      bw += st.burnoutWeeks; sw += st.nw.length; if (st.burnoutWeeks > 0) seatsEver++;
      fails += st.stepFails;
      st.nw.forEach((x, wi) => { (nwW[wi] ??= []).push(x); });
    });
    if (r.seats.some((x) => x.underdog > 0)) udAny++;
  }
  for (const [k, v] of Object.entries(byKind)) { v.winPct = pc(v.wins, v.seats); const w = kindWins[k] ?? []; v.meanWinWeek = w.length ? r1(w.reduce((a, b) => a + b, 0) / w.length) : null; v.wins = r1(v.wins); }
  // kind of first seat for the position table (assumes the same layout each game, or reports the mode)
  const seatKind = (i: number) => { const m = new Map<string, number>(); for (const r of recs) m.set(r.seats[i]!.kind, (m.get(r.seats[i]!.kind) ?? 0) + 1); return m.size > 1 ? 'mixed' : [...m.keys()][0]!; };
  const winners = recs.filter((r) => r.won.length);
  return {
    games: G, players: n, seats: Array.from({ length: n }, (_, i) => seatKind(i)), maxWeeks,
    winWeek: {
      p10: q(weeks, 0.1), p50: q(weeks, 0.5), p90: q(weeks, 0.9), mean: r1(weeks.reduce((a, b) => a + b, 0) / (G || 1)),
      pctAtMax: pc(recs.filter((r) => r.weeks >= maxWeeks).length, G), pctByGoals: pc(winners.filter((r) => r.byGoals).length, G),
    },
    byKind,
    bySeat: bySeatW.map((w, i) => ({ seat: i, kind: seatKind(i), winPct: pc(w, G) })),
    goals: [...gs.entries()].map(([id, e]) => ({ id, offered: e.off, kept: e.kept, keepPct: pc(e.kept, e.off), won: e.won, winPctWhenKept: pc(e.won, e.kept), metPct: pc(e.met, e.kept) })).sort((a, b) => b.winPctWhenKept - a.winPctWhenKept),
    family: [...fs.entries()].map(([family, e]) => ({ family, kept: e.kept, winPctWhenKept: pc(e.won, e.kept) })),
    underdog: { gamesWithAny: pc(udAny, G), seatsReceiving: pc(udSeats, seatCount), winPctReceiving: pc(udWin, udSeats), winPctNot: pc(noUdWin, noUdSeats) },
    social: {
      dealsProposed: r2(sc.dp / G), dealsAccepted: r2(sc.da / G), dealsSettled: r2(sc.ds / 2 / G), dealCashTransferred: r2(sc.dc / G), dealCloutTransferred: r2(sc.dl / G),
      interactionsLanded: r2(sc.il / G), interactionsBlocked: r2(sc.ib / G), sabotageCashMoved: r2(sc.ic / G),
      winPctUsedInteraction: pc(split.used![1]!, split.used![0]!), winPctNoInteraction: pc(split.none![1]!, split.none![0]!),
      winPctVictim: pc(split.vic![1]!, split.vic![0]!), winPctNotVictim: pc(split.nvic![1]!, split.nvic![0]!),
      winPctInDeals: pc(split.deal![1]!, split.deal![0]!), winPctNoDeals: pc(split.nodeal![1]!, split.nodeal![0]!),
      byKind: Object.fromEntries(Object.entries(sk).map(([k, e]) => [k, { dealsProposed: r2(e.dp / e.n), dealsSettled: r2(e.ds / e.n), dealCash: r2(e.dc / e.n), dealClout: r2(e.dl / e.n), ixLanded: r2(e.il / e.n), ixCash: r2(e.ic / e.n), winPct: pc(e.w, e.n) }])),
    },
    food: { hungry: pc(hu, sw), doctor: pc(dv, sw), stocked: pc(gw, sw) },
    burnout: { pctSeatWeeks: pc(bw, sw), pctSeatsEver: pc(seatsEver, seatCount) },
    stepFailPerSeatWeek: sw ? Math.round((100 * fails) / sw) / 100 : 0,
    netWorthByWeek: nwW.map((a, i) => ({ week: i + 1, mean: Math.round(a.reduce((x, y) => x + y, 0) / a.length), p10: q(a, 0.1), p90: q(a, 0.9) })),
  };
}

export function format(r: Report, ms: number): string {
  const L: string[] = [];
  L.push(`${r.games} games × ${r.players} players [${r.seats.join(', ')}]  ${Math.round(ms)}ms = ${Math.round((r.games * 1000) / ms)} games/s`);
  const w = r.winWeek;
  L.push(`win week p10/p50/p90: ${w.p10}/${w.p50}/${w.p90} (mean ${w.mean}); reached maxWeeks(${r.maxWeeks}): ${w.pctAtMax}%; won on goals: ${w.pctByGoals}%`);
  L.push('win rate per seat type: ' + Object.entries(r.byKind).map(([k, v]) => `${k} ${v.winPct}% (wk ${v.meanWinWeek ?? '-'})`).join(' | '));
  L.push('win rate per first-seat position: ' + r.bySeat.map((b) => `#${b.seat + 1} ${b.winPct}%`).join(' | '));
  L.push(`catch-up: ≥1 bonus in ${r.underdog.gamesWithAny}% of games; seats receiving ${r.underdog.seatsReceiving}%, win ${r.underdog.winPctReceiving}% vs ${r.underdog.winPctNot}% without`);
  const so = r.social;
  L.push(`social/game: deals proposed ${so.dealsProposed}, accepted ${so.dealsAccepted}, settled ${so.dealsSettled} (cash ${so.dealCashTransferred}, clout ${so.dealCloutTransferred} moved to players); sabotage landed ${so.interactionsLanded}, blocked ${so.interactionsBlocked} (cash ${so.sabotageCashMoved})`);
  L.push(`social win%: used sabotage ${so.winPctUsedInteraction} vs not ${so.winPctNoInteraction}; was a victim ${so.winPctVictim} vs not ${so.winPctNotVictim}; in a settled deal ${so.winPctInDeals} vs none ${so.winPctNoDeals}`);
  L.push('social per seat type (per seat/game): ' + Object.entries(so.byKind).map(([k, v]) => `${k} proposed ${v.dealsProposed} settled ${v.dealsSettled} dealCash ${v.dealCash} dealClout ${v.dealClout} sabotage ${v.ixLanded} (cash ${v.ixCash}) win ${v.winPct}%`).join(' | '));
  L.push(`food: hungry ${r.food.hungry}% of seat-weeks, doctor ${r.food.doctor}%, weeks opened with groceries ${r.food.stocked}%`);
  L.push(`burnout: ${r.burnout.pctSeatWeeks}% of seat-weeks, ${r.burnout.pctSeatsEver}% of seats at least once; failed steps/seat-week ${r.stepFailPerSeatWeek}`);
  L.push('families (kept → win%): ' + r.family.map((f) => `${f.family} ${f.kept}→${f.winPctWhenKept}%`).join(', '));
  L.push('goal            offered keep% kept  win%|kept  met%');
  for (const g of r.goals) L.push(`${g.id.padEnd(20)}${String(g.offered).padStart(5)} ${String(g.keepPct).padStart(5)} ${String(g.kept).padStart(5)} ${String(g.winPctWhenKept).padStart(6)} ${String(g.metPct).padStart(6)}`);
  L.push('avg net worth by week: ' + r.netWorthByWeek.map((x) => `${x.week}:${x.mean}`).join(' '));
  return L.join('\n');
}
