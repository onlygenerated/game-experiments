/**
 * The world almanac: the odds that decide what a world is made of. Rule levels
 * decide what things do; the almanac decides how much of each thing exists.
 * Rule levels multiply almanac values, never replace them.
 *
 * Rolled once from the world seed (same seed, same almanac, so heirs walk the
 * same world). A world without an almanac uses NEUTRAL: today's odds exactly.
 *
 * Overrides for testing: `?seed=123&almanac=food:40,goblin:2,hazards:0` on the
 * game or the simulator. Rule names set starting levels (`almanac=hunger:3`).
 */
import { BALANCE as B } from './balance.ts';
import { hashSeed, Rng } from './rng.ts';
import type { Element, Floor, ItemKind, MonsterKind, RuleId } from './types.ts';
import { DIAL_CATALOGUE, DIALLED, type Level } from '../rules/dials.ts';

export interface Almanac {
  /** Item mix, as weights (today's: weapons 20, armour 15, potions 20, food 25). */
  weapon: number;
  armor: number;
  potion: number;
  food: number;
  /** Items per floor, ×. Multiplied by the Things level. */
  items: number;
  /** Foe mix, × each kind's share (Bestiary decides which kinds exist at all). */
  rat: number;
  bat: number;
  goblin: number;
  slime: number;
  /** Foes per floor, ×. Multiplied by the Peril level. */
  density: number;
  /** Hazard stones per floor, ×. */
  hazards: number;
  /** Share of hazards, foes and weapons that are ember rather than frost (0–1). */
  ember: number;
  /** Gold per pile, ×. Multiplied by the Commerce level. */
  gold: number;
  /** The starting rulebook: rules that arrive by themselves at these levels once they emerge. */
  start: Partial<Record<RuleId, Level>>;
}

export type AlmanacKey = Exclude<keyof Almanac, 'start'>;

export const NEUTRAL: Almanac = {
  weapon: 20,
  armor: 15,
  potion: 20,
  food: 25,
  items: 1,
  rat: 1,
  bat: 1,
  goblin: 1,
  slime: 1,
  density: 1,
  hazards: 1,
  ember: 0.5,
  gold: 1,
  start: {},
};

/** Every almanac line, with its rolled range and the probe's low/high ends. */
export interface AlmanacLine {
  key: AlmanacKey;
  group: 'Items' | 'Foes' | 'World';
  /** Rolled range for a new world. */
  lo: number;
  hi: number;
  /** Slider bounds (wider than the rolled range, for testing). */
  min: number;
  max: number;
  step: number;
  unit: '%' | '×' | 'share';
}

export const ALMANAC_LINES: AlmanacLine[] = [
  { key: 'weapon', group: 'Items', lo: 12, hi: 28, min: 0, max: 60, step: 1, unit: '%' },
  { key: 'armor', group: 'Items', lo: 9, hi: 21, min: 0, max: 60, step: 1, unit: '%' },
  { key: 'potion', group: 'Items', lo: 12, hi: 28, min: 0, max: 60, step: 1, unit: '%' },
  { key: 'food', group: 'Items', lo: 15, hi: 35, min: 0, max: 60, step: 1, unit: '%' },
  { key: 'items', group: 'Items', lo: 0.8, hi: 1.2, min: 0, max: 3, step: 0.05, unit: '×' },
  { key: 'gold', group: 'Items', lo: 0.7, hi: 1.3, min: 0, max: 3, step: 0.05, unit: '×' },
  { key: 'density', group: 'Foes', lo: 0.8, hi: 1.2, min: 0, max: 3, step: 0.05, unit: '×' },
  { key: 'rat', group: 'Foes', lo: 0.5, hi: 1.5, min: 0, max: 4, step: 0.1, unit: '×' },
  { key: 'bat', group: 'Foes', lo: 0.5, hi: 1.5, min: 0, max: 4, step: 0.1, unit: '×' },
  { key: 'goblin', group: 'Foes', lo: 0.5, hi: 1.5, min: 0, max: 4, step: 0.1, unit: '×' },
  { key: 'slime', group: 'Foes', lo: 0.5, hi: 1.5, min: 0, max: 4, step: 0.1, unit: '×' },
  { key: 'hazards', group: 'World', lo: 0.6, hi: 1.4, min: 0, max: 3, step: 0.05, unit: '×' },
  { key: 'ember', group: 'World', lo: 0.25, hi: 0.75, min: 0, max: 1, step: 0.05, unit: 'share' },
];

const round = (v: number, step: number) => Math.round(v / step) * step;

/** The starting rulebook: Peril plus two more Starter or Seeded rules, at level 1 (60%), 2 (30%) or 3 (10%), at most one at 3. */
export function rollStartingRules(rng: Rng): Partial<Record<RuleId, Level>> {
  const pool = DIALLED.filter((id) => id !== 'peril' && DIAL_CATALOGUE[id].start !== 'never');
  const picks: RuleId[] = ['peril', ...rng.shuffle([...pool]).slice(0, 2)];
  const out: Partial<Record<RuleId, Level>> = {};
  let threes = 0;
  for (const id of picks) {
    let lv = rng.weighted<Level>([[1, 60], [2, 30], [3, 10]]);
    if (lv === 3 && threes++ > 0) lv = 2;
    out[id] = lv;
  }
  return out;
}

/**
 * The full rulebook (bet 003): every dialled rule at its own level from floor 1.
 * Two signature rules are Strong (3); the rest are Faint (1) or Firm (2).
 * Seeded rules (Weight, Durability, Arcana, Commerce) may be absent (0).
 * Peril never is, and the Bestiary is never Strong at the start: depth raises it.
 * Rolled on its own stream, so it never disturbs the almanac's odds.
 */
export function rollRulebook(seed: number): Partial<Record<RuleId, Level>> {
  const rng = new Rng(hashSeed(seed, 'rulebook'));
  const out: Partial<Record<RuleId, Level>> = {};
  const canSign = DIALLED.filter((id) => DIAL_CATALOGUE[id].start !== 'never');
  const signature = rng.shuffle([...canSign]).slice(0, 2);
  let absent = 0;
  for (const id of DIALLED) {
    if (signature.includes(id)) {
      out[id] = 3;
      continue;
    }
    const cls = DIAL_CATALOGUE[id].start;
    // At most one seeded rule sits a world out, so a world never feels thin.
    const off = cls === 'seeded' && absent === 0 ? 20 : 0;
    const lv = rng.weighted<Level>([[0, off], [1, 45], [2, 35]]);
    if (lv === 0) absent++;
    out[id] = lv;
  }
  return out;
}

/** A new world's almanac, from its seed alone. */
export function rollAlmanac(seed: number): Almanac {
  const rng = new Rng(hashSeed(seed, 'almanac'));
  const a: Almanac = { ...NEUTRAL, start: {} };
  for (const line of ALMANAC_LINES) {
    const v = line.lo + rng.next() * (line.hi - line.lo);
    a[line.key] = round(v, line.step);
  }
  a.start = rollStartingRules(rng);
  return a;
}

/**
 * Parse `food:40,goblin:2,hunger:3` into almanac overrides. Unknown names are
 * ignored; rule names set starting levels (0–4).
 */
export function parseAlmanac(s: string | null | undefined): Partial<Almanac> {
  const out: Partial<Almanac> = {};
  if (!s) return out;
  const keys = new Set(ALMANAC_LINES.map((l) => l.key));
  for (const part of s.split(',')) {
    const [k, v] = part.split(':').map((x) => x.trim());
    const n = Number(v);
    if (!k || !Number.isFinite(n)) continue;
    if (keys.has(k as AlmanacKey)) (out as Record<string, number>)[k] = n;
    else if ((DIALLED as string[]).includes(k)) out.start = { ...(out.start ?? {}), [k]: Math.max(0, Math.min(4, Math.round(n))) as Level };
  }
  return out;
}

/** Overrides on top of a base almanac. A start table in the overrides adds to the base one. */
export function withOverrides(base: Almanac, o: Partial<Almanac>): Almanac {
  return { ...base, ...o, start: { ...base.start, ...(o.start ?? {}) } };
}

/** Back to the URL form: only the lines that differ from `base`. */
export function formatAlmanac(a: Almanac, base: Almanac = NEUTRAL): string {
  const parts: string[] = [];
  for (const l of ALMANAC_LINES) if (Math.abs(a[l.key] - base[l.key]) > 1e-9) parts.push(`${l.key}:${+a[l.key].toFixed(3)}`);
  for (const [id, lv] of Object.entries(a.start)) if (base.start[id as RuleId] !== lv) parts.push(`${id}:${lv}`);
  return parts.join(',');
}

const ITEM_KEYS: Partial<Record<ItemKind, 'weapon' | 'armor' | 'potion' | 'food'>> = { weapon: 'weapon', armor: 'armor', potion: 'potion', food: 'food' };

/** How much more (or less) of this item kind a floor holds than today: mix share × items per floor. */
export function itemFactor(a: Almanac | undefined, kind: ItemKind): number {
  if (!a) return 1;
  const k = ITEM_KEYS[kind];
  let f = a.items;
  if (k) {
    const sum = a.weapon + a.armor + a.potion + a.food;
    const base = NEUTRAL.weapon + NEUTRAL.armor + NEUTRAL.potion + NEUTRAL.food;
    f *= sum > 0 ? a[k] / sum / (NEUTRAL[k] / base) : 0;
  }
  return f;
}

export function foeWeight(a: Almanac | undefined, kind: MonsterKind): number {
  return a ? a[kind] : 1;
}

/** Ember or frost, by the almanac's share (today: a fair coin, drawn the same way). */
export function pickElement(a: Almanac | undefined, rng: Rng): Element {
  if (!a || a.ember === 0.5) return rng.pick<Element>(['ember', 'frost']);
  return rng.next() < a.ember ? 'ember' : 'frost';
}

/**
 * Apply the almanac's hazard lines to a freshly generated (full) floor, on a
 * stream of its own so the layout itself never changes: thin out or add
 * stones, then recolour them to the ember share.
 */
export function almanacFloor(floor: Floor, seed: number, depth: number, a: Almanac | undefined) {
  if (!a || (a.hazards === 1 && a.ember === 0.5)) return;
  const rng = new Rng(hashSeed(seed, depth, 'almanac-floor'));
  const keys = Object.keys(floor.glimmer).map(Number);
  const target = Math.round(keys.length * a.hazards);
  rng.shuffle(keys);
  for (const i of keys.slice(target)) delete floor.glimmer[i];
  const reserved = new Set<number>([
    floor.start.y * floor.w + floor.start.x,
    floor.stairs.y * floor.w + floor.stairs.x,
    ...(floor.shrine ? [floor.shrine.pos.y * floor.w + floor.shrine.pos.x] : []),
  ]);
  for (let k = keys.length, tries = 0; k < target && tries < 500; tries++) {
    const i = rng.int(0, floor.tiles.length - 1);
    if (floor.tiles[i] !== 1 || floor.glimmer[i] || reserved.has(i)) continue;
    floor.glimmer[i] = 'ember';
    k++;
  }
  if (a.ember !== 0.5 || a.hazards > 1) for (const k of Object.keys(floor.glimmer)) floor.glimmer[Number(k)] = rng.next() < a.ember ? 'ember' : 'frost';
}

/** Today's numbers that the almanac multiplies, for display. */
export const ALMANAC_BASE = {
  goldPile: B.loot.goldPile,
};
