/**
 * Run batches: the bot plays the hero under the player's Orders, ten heirs at a
 * time, against a depth quota. Logic only (no DOM), so it can be tested.
 *
 * Orders are the explorer bot's habits with their numbers exposed. Anything an
 * Order doesn't cover falls back to the explorer.
 */
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { CLASSIC_LOOK, newWorld } from '../engine/world.ts';
import type { World } from '../engine/types.ts';
import { explorerAction, type ExplorerOpts } from '../__tests__/bot.ts';

export interface Orders {
  /** Drink a healing potion below this share of HP. */
  healBelow: number;
  /** Eat below this satiety. */
  eatBelow: number;
  /** Badly hurt with no potion: run for the stairs below this share of HP (0 = never). */
  fleeBelow: number;
  /** From this depth on, skip unexplored rooms (99 = always explore). */
  diveFrom: number;
  /** Rule shrines: take a random offer, or refuse them all. */
  shrines: 'take' | 'refuse';
  /** Stat to raise at a level-up. */
  levelStat: 'random' | 'str' | 'agi' | 'vit';
  equip: boolean;
  shop: boolean;
}

/** The explorer's own habits, unchanged: what the balance probe uses. */
export const DEFAULT_ORDERS: Orders = { healBelow: 0.4, eatBelow: 250, fleeBelow: 0, diveFrom: 99, shrines: 'take', levelStat: 'random', equip: true, shop: true };

export interface Quota {
  /** How many heirs must pass. */
  count: number;
  /** They must get deeper than this (reaching the Heart always passes). */
  depth: number;
}

export interface BatchOpts {
  /** One world that all ten heirs inherit in turn, or a fresh world per heir. */
  worlds: 'one' | 'ten';
  heirs: number;
  /** Stop a run that gets this deep (the Heart usually ends it first). */
  maxDepth: number;
  /** Dials worlds (rule levels, rolled almanac). */
  dials: boolean;
}

export const DEFAULT_BATCH: BatchOpts = { worlds: 'one', heirs: 10, maxDepth: 25, dials: false };

export interface HeirResult {
  index: number;
  seed: number;
  depth: number;
  /** Reached the Heart. */
  won: boolean;
  /** How the run ended, without the depth ("slain by a goblin"). */
  cause: string;
  /** The foe that ended it, if one did. */
  foe: string | null;
  level: number;
  kills: number;
  turns: number;
  potions: number;
  rules: number;
  /** The habit the bot was following in its last turns: heal, eat, flee, fight, explore, dive. */
  lastHabit: string;
  /** Habits counted over the run. */
  habits: Record<string, number>;
}

export function passes(r: HeirResult, q: Quota): boolean {
  return r.won || r.depth > q.depth;
}

export function toExplorer(o: Orders): ExplorerOpts {
  return {
    healBelow: o.healBelow,
    eatBelow: o.eatBelow,
    fleeBelow: o.fleeBelow,
    diveFrom: o.diveFrom >= 99 ? Infinity : o.diveFrom,
    shrines: o.shrines === 'take',
    levelStat: o.levelStat,
    equip: o.equip,
    shop: o.shop,
  };
}

export const heirSeed = (batchSeed: number, i: number) => (batchSeed * 100 + i + 1) >>> 0;

export function makeWorld(seed: number, o: BatchOpts): World {
  return newWorld(seed * 7919, CLASSIC_LOOK, { dials: o.dials });
}

/** Plays one heir to the end in `world` (mutating it, as inheritance does). */
export function playHeir(world: World, index: number, seed: number, orders: Orders, o: BatchOpts = DEFAULT_BATCH): HeirResult {
  const g = Game.start(world, false);
  const rng = new Rng(seed);
  const habits: Record<string, number> = {};
  let last = 'explore';
  const opts = { ...toExplorer(orders), why: (h: string) => (last = h) };
  const cap = 600 * o.maxDepth;
  for (let i = 0; i < cap && !g.run.over && g.run.depth <= o.maxDepth; i++) {
    g.act(explorerAction(g, rng, opts));
    habits[last] = (habits[last] ?? 0) + 1;
  }
  const raw = g.run.over ? (g.run.cause ?? '') : g.run.depth > o.maxDepth ? `got below depth ${o.maxDepth}` : 'ran out of time';
  const cause = raw.replace(/ on depth \d+$/, '');
  const m = /^slain by an? (.+)$/.exec(cause);
  return {
    index,
    seed,
    depth: Math.min(g.run.depth, o.maxDepth + 1),
    won: !!g.run.won,
    cause,
    foe: m ? m[1] : null,
    level: g.run.player.level,
    kills: g.run.player.kills,
    turns: g.run.turn,
    potions: g.tally.potionsDrunk ?? 0,
    rules: world.rules.length,
    lastHabit: last,
    habits,
  };
}

/**
 * Plays a whole batch, one heir at a time. `onHeir` sees each result as it
 * lands; awaiting `pause` between heirs keeps a page responsive.
 */
export async function runBatch(batchSeed: number, orders: Orders, o: BatchOpts, onHeir?: (r: HeirResult) => void, pause?: () => Promise<void>): Promise<HeirResult[]> {
  const out: HeirResult[] = [];
  const shared = o.worlds === 'one' ? makeWorld(batchSeed, o) : null;
  for (let i = 0; i < o.heirs; i++) {
    const seed = heirSeed(batchSeed, i);
    const world = shared ?? makeWorld(seed, o);
    const r = playHeir(world, i, seed, orders, o);
    out.push(r);
    onHeir?.(r);
    if (pause) await pause();
  }
  return out;
}

// ---------------------------------------------------------------------------
// Patterns: checks across the batch that pay Renown.
// ---------------------------------------------------------------------------

export interface Pattern {
  id: string;
  name: string;
  /** What it means, in a sentence. */
  rule: string;
  renown: number;
  /** Which heirs made it (indexes), for highlighting. */
  heirs: number[];
  /** A short note on this instance ("depth 5", "goblins"). */
  note: string;
}

export const PATTERN_RULES: { id: string; name: string; rule: string; renown: number }[] = [
  { id: 'fullhouse', name: 'Full house', rule: 'Every heir beats the quota.', renown: 10 },
  { id: 'triplets', name: 'Triplets', rule: 'Three heirs fall on the same depth.', renown: 3 },
  { id: 'nemesis', name: 'Nemesis', rule: 'Four or more heirs ended by the same foe.', renown: 3 },
  { id: 'staircase', name: 'Staircase', rule: 'Four heirs in a row, each deeper than the last.', renown: 4 },
  { id: 'abstainer', name: 'Abstainer', rule: 'An heir beats the quota without drinking a potion.', renown: 2 },
  { id: 'hearthbound', name: 'Hearthbound', rule: 'Three heirs reach the Heart.', renown: 5 },
];

export function findPatterns(rs: HeirResult[], q: Quota): Pattern[] {
  const out: Pattern[] = [];
  const add = (id: string, heirs: number[], note: string) => {
    const p = PATTERN_RULES.find((x) => x.id === id)!;
    out.push({ ...p, heirs, note });
  };
  if (rs.length && rs.every((r) => passes(r, q))) add('fullhouse', rs.map((r) => r.index), `all ${rs.length}`);
  const fallen = rs.filter((r) => !r.won);
  const byDepth = group(fallen, (r) => String(r.depth));
  for (const [d, hs] of byDepth) if (hs.length >= 3) add('triplets', hs.map((r) => r.index), `${hs.length} on depth ${d}`);
  const byFoe = group(rs.filter((r) => r.foe), (r) => r.foe!);
  for (const [foe, hs] of byFoe) if (hs.length >= 4) add('nemesis', hs.map((r) => r.index), `${hs.length} by ${foe}s`);
  let run: HeirResult[] = [];
  let best: HeirResult[] = [];
  for (const r of rs) {
    run = run.length && r.depth > run[run.length - 1].depth ? [...run, r] : [r];
    if (run.length > best.length) best = run;
  }
  if (best.length >= 4) add('staircase', best.map((r) => r.index), `${best.length} in a row`);
  const dry = rs.filter((r) => passes(r, q) && r.potions === 0);
  if (dry.length) add('abstainer', dry.map((r) => r.index), dry.length > 1 ? `${dry.length} heirs` : `heir ${dry[0].index + 1}`);
  const hearts = rs.filter((r) => r.won);
  if (hearts.length >= 3) add('hearthbound', hearts.map((r) => r.index), `${hearts.length} heirs`);
  return out;
}

function group<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
}

export interface Score {
  passed: number;
  ok: boolean;
  patterns: Pattern[];
  renown: number;
}

export function score(rs: HeirResult[], q: Quota): Score {
  const passed = rs.filter((r) => passes(r, q)).length;
  const patterns = findPatterns(rs, q);
  return { passed, ok: passed >= q.count, patterns, renown: patterns.reduce((s, p) => s + p.renown, 0) };
}
