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
import type { Almanac } from '../engine/almanac.ts';
import { makeItem } from '../engine/content.ts';
import { explorerAction, type ExplorerOpts } from '../__tests__/bot.ts';
import type { StyleId } from '../rules/characters.ts';
import { times } from '../copy/numbers.ts';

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

/**
 * Bet 004: the three play styles on the opening card, as Orders. Cautious heals early and
 * runs for the stairs when hurt with nothing to drink; Bold heals late and heads straight
 * down from depth 3. Level-ups stay random: in probes, always raising a character's best
 * stat did much worse than spreading points.
 */
export const STYLE_ORDERS: Record<StyleId, Orders> = {
  cautious: { ...DEFAULT_ORDERS, healBelow: 0.6, fleeBelow: 0.35, eatBelow: 400 },
  balanced: DEFAULT_ORDERS,
  bold: { ...DEFAULT_ORDERS, healBelow: 0.25, eatBelow: 150, diveFrom: 3 },
};

export function styleOrders(style: StyleId): Orders {
  return STYLE_ORDERS[style];
}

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
  /** Rules already in the world when this heir set out (drafted by earlier heirs). */
  rulesAtStart: number;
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

export function makeWorld(seed: number, o: BatchOpts, almanac: Partial<Almanac> = {}): World {
  return newWorld(seed * 7919, CLASSIC_LOOK, { dials: o.dials, almanac });
}

/** Plays one heir to the end in `world` (mutating it, as inheritance does). */
export function playHeir(world: World, index: number, seed: number, orders: Orders, o: BatchOpts = DEFAULT_BATCH, fx: Effects = NO_EFFECTS): HeirResult {
  const rulesAtStart = world.rules.length;
  const g = Game.start(world, false);
  equipHeir(g, fx);
  const rng = new Rng(seed);
  const habits: Record<string, number> = {};
  let last = 'explore';
  const opts = { ...toExplorer(orders), why: (h: string) => (last = h) };
  const cap = 600 * o.maxDepth;
  for (let i = 0; i < cap && !g.run.over && g.run.depth <= o.maxDepth; i++) {
    g.act(explorerAction(g, rng, opts));
    habits[last] = (habits[last] ?? 0) + 1;
  }
  return resultOf(g, index, seed, rulesAtStart, o.maxDepth, last, habits);
}

/** What an heir's run came to, from the game it ended in (played by the bot or watched in the game). */
export function resultOf(g: Game, index: number, seed: number, rulesAtStart: number, maxDepth = 99, lastHabit = 'explore', habits: Record<string, number> = {}): HeirResult {
  const raw = g.run.over ? (g.run.cause ?? '') : g.run.depth > maxDepth ? `got below depth ${maxDepth}` : 'ran out of time';
  const cause = raw.replace(/ on (floor|depth) \d+$/, '');
  const m = /^slain by an? (.+)$/.exec(cause);
  return {
    index,
    seed,
    depth: Math.min(g.run.depth, maxDepth + 1),
    won: !!g.run.won,
    cause,
    foe: m ? m[1] : null,
    level: g.run.player.level,
    kills: g.run.player.kills,
    turns: g.run.turn,
    potions: g.tally.potionsDrunk ?? 0,
    rules: g.world.rules.length,
    rulesAtStart,
    lastHabit,
    habits,
  };
}

/**
 * Plays a whole batch, one heir at a time. `onHeir` sees each result as it
 * lands; awaiting `pause` between heirs keeps a page responsive.
 */
export async function runBatch(batchSeed: number, orders: Orders, o: BatchOpts, onHeir?: (r: HeirResult) => void, pause?: () => Promise<void>, boons: BoonId[] = []): Promise<HeirResult[]> {
  const out: HeirResult[] = [];
  const fx = effects(boons);
  const heirs = o.heirs + fx.heirs;
  const play = withUnlocks(orders, fx.unlocked);
  const shared = o.worlds === 'one' ? makeWorld(batchSeed, o, fx.almanac) : null;
  for (let i = 0; i < heirs; i++) {
    const seed = heirSeed(batchSeed, i);
    const world = shared ?? makeWorld(seed, o, fx.almanac);
    const r = playHeir(world, i, seed, play, o, fx);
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

// ---------------------------------------------------------------------------
// Expeditions and Boons: pass a batch's quota to climb a rung and pick a Boon.
// Boons last for the rest of the expedition; failing a rung ends it.
// ---------------------------------------------------------------------------

/** The quota for each rung of the ladder (index 0 = rung 1); past the end, +1 depth a rung. */
export const RUNGS: Quota[] = [
  { count: 3, depth: 6 },
  { count: 4, depth: 8 },
  { count: 5, depth: 10 },
  { count: 5, depth: 12 },
  { count: 5, depth: 14 },
  { count: 6, depth: 15 },
];

export function quotaFor(rung: number): Quota {
  const last = RUNGS[RUNGS.length - 1];
  return RUNGS[rung - 1] ?? { count: last.count, depth: last.depth + (rung - RUNGS.length) };
}

/** Orders that start locked; until a Boon unlocks one, the hero plays it the explorer's way. */
export type LockedOrder = 'fleeBelow' | 'diveFrom' | 'levelStat';
export const LOCKED: LockedOrder[] = ['fleeBelow', 'diveFrom', 'levelStat'];

export type BoonId = 'retreat' | 'dive' | 'train' | 'heirloom' | 'stocked' | 'hardy' | 'thinned' | 'extra';

export interface Boon {
  id: BoonId;
  name: string;
  /** What it does, in one line. */
  text: string;
  /** Can be taken more than once. */
  stacks: boolean;
  unlocks?: LockedOrder;
}

/** Stocked halls: potion odds multiplier per stack. */
const STOCKED = 1.5;

export const BOONS: Boon[] = [
  { id: 'retreat', name: 'Order: Retreat', text: 'Unlocks the "run for the stairs when hurt and out of potions" Order.', stacks: false, unlocks: 'fleeBelow' },
  { id: 'dive', name: 'Order: Dive', text: 'Unlocks the "stop exploring from depth N" Order.', stacks: false, unlocks: 'diveFrom' },
  { id: 'train', name: 'Order: Train', text: 'Unlocks choosing which stat every heir raises at a level-up.', stacks: false, unlocks: 'levelStat' },
  { id: 'heirloom', name: 'Heirloom potion', text: 'Every heir sets out carrying one more healing potion.', stacks: true },
  { id: 'stocked', name: 'Stocked halls', text: `Healing potions turn up ${times(STOCKED)} as often in every dungeon.`, stacks: true },
  { id: 'hardy', name: 'Hardy blood', text: 'Every heir starts with +2 VIT (more HP once Growth arrives).', stacks: true },
  { id: 'thinned', name: 'Thinned ranks', text: '15% fewer foes on every floor.', stacks: true },
  { id: 'extra', name: 'Eleventh heir', text: 'One more heir in every batch; the quota stays the same.', stacks: true },
];

export const boon = (id: BoonId) => BOONS.find((b) => b.id === id)!;

export interface Effects {
  heirs: number;
  almanac: Partial<Almanac>;
  potions: number;
  vit: number;
  unlocked: Set<LockedOrder>;
}

export const NO_EFFECTS: Effects = { heirs: 0, almanac: {}, potions: 0, vit: 0, unlocked: new Set() };

export function effects(boons: BoonId[]): Effects {
  const n = (id: BoonId) => boons.filter((b) => b === id).length;
  const almanac: Partial<Almanac> = {};
  if (n('stocked')) almanac.potion = Math.round(20 * STOCKED ** n('stocked'));
  if (n('thinned')) almanac.density = Math.round(0.85 ** n('thinned') * 100) / 100;
  const unlocked = new Set(BOONS.filter((b) => b.unlocks && boons.includes(b.id)).map((b) => b.unlocks!));
  return { heirs: n('extra'), almanac, potions: n('heirloom'), vit: 2 * n('hardy'), unlocked };
}

/** The Orders as the hero will actually follow them: locked ones play the explorer's way. */
export function withUnlocks(o: Orders, unlocked: Set<LockedOrder>): Orders {
  const out = { ...o } as Record<string, unknown>;
  for (const k of LOCKED) if (!unlocked.has(k)) out[k] = DEFAULT_ORDERS[k];
  return out as unknown as Orders;
}

export function equipHeir(g: Game, fx: Effects) {
  const p = g.run.player;
  if (fx.vit) {
    p.vit += fx.vit;
    p.hp = g.stats.maxHp;
  }
  for (let i = 0; i < fx.potions; i++) p.inventory.push(makeItem('potion', 1, g.genCtx(`heirloom-${i}`)));
}

/** Three Boons to choose from after a passed rung (fewer if fewer are left). */
export function boonOffer(taken: BoonId[], seed: number): BoonId[] {
  const rng = new Rng(seed);
  const pool = BOONS.filter((b) => b.stacks || !taken.includes(b.id)).map((b) => b.id);
  const out: BoonId[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  return out;
}
