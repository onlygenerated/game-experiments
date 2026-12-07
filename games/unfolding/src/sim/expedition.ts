/**
 * An expedition in the game: a ladder of rungs. Each rung is one new dungeon
 * that ten heirs go down in turn (watched in the game, or played instantly by
 * the bot). Beat the rung's quota to climb and pick a Boon that helps every
 * later heir; miss it and the expedition ends. Logic only, no DOM.
 */
import type { World } from '../engine/types.ts';
import { boonOffer, DEFAULT_BATCH, effects, heirSeed, makeWorld, quotaFor, score, type BoonId, type HeirResult, type Quota } from './batch.ts';

export interface RungLog {
  rung: number;
  quota: Quota;
  passed: number;
  heirs: number;
  ok: boolean;
  renown: number;
  boons: BoonId[];
  /** Heirs you watched (the rest the bot played instantly). */
  watched: number;
}

export interface ExpeditionState {
  rung: number;
  boons: BoonId[];
  renown: number;
  log: RungLog[];
  over: boolean;
  /** Boons on offer after a cleared rung, and how many to pick. */
  offer: BoonId[] | null;
  picks: number;
  /** This rung's dungeon (a world in the game's store) and its seed. */
  worldId: string | null;
  seed: number;
  /** Heirs of this rung so far. */
  results: HeirResult[];
  /** Rules in the dungeon when the current heir set out. */
  rulesAtStart: number;
  /** Which heirs of this rung were watched rather than played instantly. */
  watched: number[];
}

export function newExpedition(): ExpeditionState {
  return { rung: 1, boons: [], renown: 0, log: [], over: false, offer: null, picks: 0, worldId: null, seed: 0, results: [], rulesAtStart: 0, watched: [] };
}

export const heirsPerRung = (x: ExpeditionState) => DEFAULT_BATCH.heirs + effects(x.boons).heirs;
export const quotaNow = (x: ExpeditionState) => quotaFor(x.rung);
export const rungDone = (x: ExpeditionState) => x.results.length >= heirsPerRung(x);
export const nextHeirSeed = (x: ExpeditionState) => heirSeed(x.seed, x.results.length);

/** Make this rung's dungeon, with the Boons' almanac. */
export function startRung(x: ExpeditionState, seed: number): World {
  const world = makeWorld(seed, DEFAULT_BATCH, effects(x.boons).almanac);
  x.worldId = world.id;
  x.seed = seed;
  x.results = [];
  x.watched = [];
  x.rulesAtStart = 0;
  return world;
}

/** An heir's run is over: record it, and score the rung once the last heir is in. */
export function recordHeir(x: ExpeditionState, r: HeirResult, watched: boolean) {
  x.results.push(r);
  if (watched) x.watched.push(r.index);
  if (!rungDone(x)) return;
  const quota = quotaNow(x);
  const sc = score(x.results, quota);
  x.renown += sc.renown;
  x.log.push({ rung: x.rung, quota, passed: sc.passed, heirs: x.results.length, ok: sc.ok, renown: sc.renown, boons: [], watched: x.watched.length });
  if (sc.ok) {
    x.picks = sc.patterns.some((p) => p.id === 'fullhouse') ? 2 : 1;
    x.offer = boonOffer(x.boons, x.seed);
  } else x.over = true;
}

/** Take a Boon from the offer; after the last pick the next rung is ready to start. */
export function pickBoon(x: ExpeditionState, id: BoonId): boolean {
  if (!x.offer?.includes(id)) return false;
  x.boons.push(id);
  x.log[x.log.length - 1]?.boons.push(id);
  x.picks--;
  if (x.picks > 0) x.offer = boonOffer(x.boons, x.seed + x.boons.length);
  else {
    x.offer = null;
    x.rung++;
    x.worldId = null;
    x.results = [];
    x.watched = [];
  }
  return true;
}

/** How many more heirs must pass, and whether the rung can still be won. */
export function outlook(x: ExpeditionState): { need: number; left: number; possible: boolean } {
  const q = quotaNow(x);
  const passed = score(x.results, q).passed;
  const need = Math.max(0, q.count - passed);
  const left = heirsPerRung(x) - x.results.length;
  return { need, left, possible: need <= left };
}
