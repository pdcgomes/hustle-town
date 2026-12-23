import type { Content, Effect, EventDef } from '@hustle/content';
import { clampVibes, holdsAll, pct, tr } from './core';
import type { Ix } from './ix';
import { chance, pickIndex, type Rng } from './rng';
import type { EventBody, GameEvent, GameState, PlayerState } from './types';

export interface Ctx { c: Content; ix: Ix; s: GameState; ev: GameEvent[]; salt: string; dry: boolean;
  /** True while the week end runs: flags set now count their `weeks` from the next week. */ closing?: boolean }

export function emit(ctx: Ctx, body: EventBody, p?: string, hour?: number): void {
  const e = { week: ctx.s.week, ...(hour !== undefined ? { hour } : {}), ...(p !== undefined ? { p } : {}), ...body };
  ctx.ev.push(e as GameEvent);
}

export function changeStat(ctx: Ctx, pl: PlayerState, stat: keyof PlayerState['stats'], delta: number, reason: string, hour?: number): void {
  const old = pl.stats[stat] ?? 0;
  let v = old + delta;
  if (stat === 'vibes') v = clampVibes(v);
  else if (stat !== 'cash' || ctx.s.config.core) v = Math.max(0, v);
  v = tr(v);
  if (v === old) return;
  pl.stats[stat] = v;
  emit(ctx, { e: 'stat', stat, delta: v - old, reason }, pl.id, hour);
}

export function applyAssetPrice(ctx: Ctx, asset: string, pctMove: number, hour?: number): void {
  const def = ctx.ix.asset.get(asset);
  const a = ctx.s.assets[asset];
  if (!def || !a) return;
  a.price = Math.max(def.crashFloor, a.price + pct(a.price, pctMove));
  emit(ctx, { e: 'asset-moved', asset, pct: pctMove }, undefined, hour);
}

/** Pool draw: unseen events in content order (none left → clear), weighted pick, remember it. */
export function drawFromPool(ctx: Ctx, pool: string, r: Rng): EventDef | undefined {
  const all = ctx.ix.pool.get(pool);
  const st = ctx.s.pools[pool];
  if (!all || !st) return undefined;
  let cands = all.filter((e) => !st.drawn.includes(e.id));
  if (cands.length === 0) { st.drawn = []; cands = all; }
  const ev = cands[pickIndex(r, cands.map((e) => e.weight))] as EventDef;
  st.drawn.push(ev.id);
  return ev;
}

/** A drawn pool event hits its drawer if their requires hold. */
export function applyPoolEvent(ctx: Ctx, ev: EventDef, pl: PlayerState, r: Rng, hour?: number): void {
  if (!holdsAll(ctx.ix, ctx.s, pl, ev.requires)) return;
  emit(ctx, { e: 'pool-event', event: ev.id, pool: ev.pool }, pl.id, hour);
  applyEffects(ctx, pl, ev.effects, ev.id, r, hour);
}

/** Apply effects in order to one player. `once` makes assetPrice effects apply a single time across targets. */
export function applyEffects(ctx: Ctx, pl: PlayerState, effects: Effect[], src: string, r: Rng, hour?: number, once?: Set<object>): void {
  const ix = ctx.ix;
  for (const e of effects) {
    if ('stat' in e) changeStat(ctx, pl, e.stat, e.add, src, hour);
    else if ('eat' in e) {
      if (!pl.ate && e.eat) changeStat(ctx, pl, 'vibes', e.eat, src, hour);
      pl.ate = true;
    } else if ('groceries' in e) pl.groceries = Math.min(ctx.s.config.foodWeeks, pl.groceries + e.groceries);
    else if ('giveItem' in e) {
      const def = ix.item.get(e.giveItem);
      if (!def) continue;
      if (def.consumable) applyEffects(ctx, pl, def.consumable.effects, def.id, r, hour, once);
      else {
        const old = pl.items.find((i) => i.id === def.id);
        if (old && (old.weeksLeft === undefined || def.lastsWeeks === undefined || old.weeksLeft >= def.lastsWeeks)) continue;
        if (old) old.weeksLeft = def.lastsWeeks as number; // a fresh one replaces the worn one
        else pl.items.push(def.lastsWeeks !== undefined ? { id: def.id, weeksLeft: def.lastsWeeks } : { id: def.id });
        emit(ctx, { e: 'item', item: def.id, gained: true }, pl.id, hour);
      }
    } else if ('takeItem' in e) {
      const k = pl.items.findIndex((i) => i.id === e.takeItem);
      if (k >= 0) { pl.items.splice(k, 1); emit(ctx, { e: 'item', item: e.takeItem, gained: false }, pl.id, hour); }
    } else if ('setFlag' in e) {
      if (e.value === false) delete pl.flags[e.setFlag];
      else pl.flags[e.setFlag] = e.weeks === undefined ? 0 : ctx.s.week + e.weeks - (ctx.closing ? 0 : 1);
    } else if ('roll' in e) {
      if (ctx.dry) continue;
      const k = pickIndex(r, e.roll.map((o) => o.weight));
      const o = e.roll[k]!;
      emit(ctx, { e: 'rolled', outcome: k, text: o.text }, pl.id, hour);
      applyEffects(ctx, pl, o.effects, src, r, hour, once);
    } else if ('drawEvent' in e) {
      if (ctx.dry) continue;
      if (e.chancePct !== undefined && !chance(r, e.chancePct)) continue;
      const ev = drawFromPool(ctx, e.drawEvent, r);
      if (ev) applyPoolEvent(ctx, ev, pl, r, hour);
    } else if ('assetPrice' in e) {
      if (once) { if (once.has(e)) continue; once.add(e); }
      applyAssetPrice(ctx, e.assetPrice, e.pct, hour);
    } else if ('say' in e) emit(ctx, { e: 'say', text: e.say }, pl.id, hour);
  }
}
