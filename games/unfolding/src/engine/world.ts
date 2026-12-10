import { EMERGENT, RULE_ORDER, RULES } from '../rules/rules.ts';
import { hashSeed, Rng } from './rng.ts';
import { BALANCE as B } from './balance.ts';
import { HARMS, type HarmId } from '../rules/harm.ts';
import { BUNDLES, type BundleId } from '../copy/base.ts';
import { DEFAULT_PREMISE, fill, PREMISES, ROLLABLE, type Intrusion } from '../copy/lexicon.ts';
import type { PremiseId } from '../copy/premise.ts';
import type { Genome, RuleId, RunState, SpaceId, TimeId, World } from './types.ts';
import { NEUTRAL, parseAlmanac, rollAlmanac, rollRulebook, withOverrides, type Almanac } from './almanac.ts';
import { isDialled } from '../rules/dials.ts';
import { almanacOf, FLOOR_TYPE_IDS, rollModel, withModelOverrides, type FloorTypeId, type GoalId, type ModelLocks, type WorldModel } from '../rules/world-model.ts';

export const WORLD_VERSION = 4;

/**
 * When a basic rule first shows itself: usually depth 1–2, sometimes 3–4, and
 * about one world in eight makes you wait until somewhere between 5 and 12.
 */
export function rollEmergence(rng: Rng): number {
  if (rng.chance(0.12)) return rng.int(5, 12);
  let d = 1;
  while (d < 4 && rng.chance(0.45)) d++;
  return d;
}

function rollEmergenceTable(rng: Rng): World['emergence'] {
  const e: World['emergence'] = {};
  for (const id of EMERGENT) e[id] = rollEmergence(rng);
  // Peril is the game; it never makes you wait more than a couple of floors.
  e.peril = rng.weighted([[1, 5], [2, 3], [3, 2]]);
  // The deep wakes up later than the shallows.
  e.bestiary = 2 + rollEmergence(rng);
  // The first shrine is a real choice: at least two of the rules that need
  // nothing else are available on depth 1. Pull the earliest ones forward.
  const roots: RuleId[] = ['halls', 'peril', 'things'];
  const early = roots.filter((r) => e[r] === 1).length;
  if (early < 2) {
    const late = roots.filter((r) => e[r] !== 1).sort((a, b) => e[a]! - e[b]! || roots.indexOf(a) - roots.indexOf(b));
    for (const r of late.slice(0, 2 - early)) e[r] = 1;
  }
  return e;
}

/** Axiom options every world has today, before any alternatives exist. */
export const DEFAULT_AXIOMS: Genome['axioms'] = { harm: 'strike', space: 'rooms', time: 'turns', self: 'single', knowledge: 'plain' };

export function defaultGenome(): Genome {
  return { premise: DEFAULT_PREMISE, intrusions: [], axioms: { ...DEFAULT_AXIOMS }, pool: null };
}

/**
 * A world's premise and borrowed bundles, rolled on their own stream so the
 * rest of a world (variants, emergence, layout) doesn't depend on its look.
 */
export function rollLook(seed: number): { premise: PremiseId; intrusions: Intrusion[] } {
  const rng = new Rng(hashSeed(seed, 'premise'));
  const premise = rng.weighted(ROLLABLE.map((id) => [id, PREMISES[id].weight] as [PremiseId, number]));
  const count = rng.weighted([[0, 50], [1, 35], [2, 15]] as [number, number][]) * (PREMISES[premise].pure ? 0 : 1);
  const bundles = rng.shuffle(Object.keys(BUNDLES) as BundleId[]).slice(0, count);
  const donors = ROLLABLE.filter((id) => id !== premise);
  const intrusions = bundles.map((bundle) => ({
    bundle,
    from: rng.weighted(donors.map((id) => [id, PREMISES[id].weight] as [PremiseId, number])),
  }));
  return { premise, intrusions };
}

/** The rules that existed before Phase 2, whose variants roll on the world's own stream. */
const FIRST_RULES: RuleId[] = ['halls', 'peril', 'things', 'growth', 'arms', 'durability', 'weight', 'elements', 'darkness', 'hunger', 'arcana', 'bestiary'];

/**
 * How harm works in a new world: settled now, or (null) left open for a schism
 * shrine to settle when the first foes arrive.
 */
export function rollHarm(seed: number): HarmId | null {
  const rng = new Rng(hashSeed(seed, 'harm'));
  if (rng.chance(B.harm.openChance)) return null;
  return rng.weighted(HARMS.map((h) => [h, B.harm.rollWeights[h]] as [HarmId, number]));
}

/** Shape of Space: rolled on its own stream, or (null) left open for a schism shrine. */
export function rollSpace(seed: number): SpaceId | null {
  const rng = new Rng(hashSeed(seed, 'space'));
  if (rng.chance(B.space.openChance)) return null;
  const w = B.space.rollWeights;
  return rng.weighted<SpaceId>([['rooms', w.rooms], ['caverns', w.caverns], ['drift', w.drift]]);
}

/** Flow of Time: rolled on its own stream, or (null) left open for a schism shrine. */
export function rollTime(seed: number): TimeId | null {
  const rng = new Rng(hashSeed(seed, 'time'));
  if (rng.chance(B.time.openChance)) return null;
  return rng.chance(B.time.tideChance) ? 'tide' : 'turns';
}

/** How deep this Age's Heart lies. Each Age rolls its own, on its own stream. */
/** The Heart's depth: the world's last floor. A quest world (bet 014) has its own range for its Goal. */
export function rollHeart(seed: number, age: number, goal: GoalId = 'bottom'): number {
  const range = goal === 'bottom' ? B.heart.depth : B.quests.depth[goal];
  return new Rng(hashSeed(seed, 'heart', age)).int(...range);
}

export type Look = { premise?: PremiseId; intrusions?: Intrusion[]; harm?: HarmId | null; space?: SpaceId | null; time?: TimeId | null };

/** The classic dungeon: The Old Stone's words, swords and fists, rooms and corridors, plain turns. */
export const CLASSIC_LOOK: Look = { premise: 'old-stone', intrusions: [], harm: 'strike', space: 'rooms', time: 'turns' };

export interface WorldOpts {
  /** A dials world: rolled almanac and starting rulebook, rules enter at level 1, shrines tune. */
  dials?: boolean;
  /** Almanac overrides (`food:40,goblin:2`), as parsed or as a string. */
  almanac?: Partial<Almanac> | string | null;
  /** A full-rulebook world (bet 003): every rule on from floor 1 at a seeded level. Implies dials. */
  rulebook?: boolean;
  /**
   * A world made of variables (bet 008): descriptors, 0–100 scales, shares and
   * flags rolled from the seed. Every rule is on at level 2 and the scales move
   * the numbers. The almanac string also takes scale overrides (`light:10`).
   */
  model?: boolean;
  /** I-20: settings, families and flags a new world of variables may not roll yet. */
  locks?: ModelLocks;
  /** I-36: the difficulty of the offer this world came from (engine/pool.ts). 1 or absent: today's game. */
  difficulty?: number;
}

/**
 * A new world the way the game and the simulator make one: classic while
 * BALANCE.world.classic is on (Phil, 2026-12-02: alternate world types off).
 */
export function createWorld(seed: number, opts: WorldOpts = {}): World {
  // A world of variables unless the rulebook was asked for by name: `?rulebook=1` is the
  // old rolled rulebook of 13 rules (kept for comparison), `?rulebook=0` the bare start.
  const model = opts.model ?? (opts.rulebook === undefined && B.world.model);
  if (model) return newWorld(seed, B.world.classic ? CLASSIC_LOOK : undefined, { ...opts, model: true, dials: false, rulebook: false });
  return newWorld(seed, B.world.classic ? CLASSIC_LOOK : undefined, { ...opts, model: false, dials: opts.dials ?? B.world.dials, rulebook: opts.rulebook ?? B.world.rulebook });
}

/**
 * URL options for a new world: `?seed=123&almanac=light:10,setting:crypt&rulebook=1`.
 * No `rulebook`: a world of variables (bet 008); `rulebook=1`: the old rolled rulebook; `rulebook=0`: the bare start.
 */
export function worldOptsFromUrl(search: string): { seed: number | null; opts: WorldOpts } {
  const q = new URLSearchParams(search);
  const seed = q.has('seed') ? Number(q.get('seed')) >>> 0 : null;
  const almanac = q.get('almanac');
  const dials = q.get('dials');
  const rulebook = q.get('rulebook');
  return { seed, opts: { dials: dials === null ? undefined : dials !== '0', almanac, rulebook: rulebook === null ? undefined : rulebook !== '0' } };
}

/** Create a world. Its look is rolled unless `look` pins it (tests, migrations). */
export function newWorld(seed: number, look?: Look, opts: WorldOpts = {}): World {
  const rng = new Rng(hashSeed(seed, 'world'));
  const variants: World['variants'] = {};
  // The first twelve rules roll on the world's own stream (as they always have);
  // later rules each get a stream of their own, so adding one never reshuffles old worlds.
  for (const id of RULE_ORDER) {
    const r = FIRST_RULES.includes(id) ? rng : new Rng(hashSeed(seed, 'variant', id));
    variants[id] = r.chance(0.4) ? 'alt' : 'base';
  }
  const emergence = rollEmergenceTable(new Rng(hashSeed(seed, 'emergence')));
  const rolled = look?.premise ? { premise: look.premise, intrusions: look.intrusions ?? [] } : rollLook(seed);
  const genome: Genome = { ...defaultGenome(), premise: rolled.premise, intrusions: rolled.intrusions };
  // Means of Harm: rolled, or left open for a schism shrine. A pinned look strikes unless told otherwise.
  const harm = look ? (look.harm === undefined ? 'strike' : look.harm) : rollHarm(seed);
  genome.axioms = { ...genome.axioms, harm: harm ?? undefined };
  if (!harm) delete genome.axioms.harm;
  // Space and time: rolled, unless a pinned look says otherwise (it keeps rooms and turns).
  // Space and time: rolled or left open, unless a pinned look says otherwise (it keeps rooms and turns; null leaves open).
  const space = look ? (look.space === undefined ? 'rooms' : look.space) : rollSpace(seed);
  const time = look ? (look.time === undefined ? 'turns' : look.time) : rollTime(seed);
  if (space) genome.axioms.space = space;
  else delete genome.axioms.space;
  if (time) genome.axioms.time = time;
  else delete genome.axioms.time;
  // A world of variables builds its floors in its Layout's shape.
  const model = opts.model ? withModelOverrides(rollModel(seed, opts.locks), typeof opts.almanac === 'string' ? opts.almanac : null) : null;
  if (model && opts.difficulty && opts.difficulty > 1) model.difficulty = Math.round(opts.difficulty);
  // A world of variables picks each floor's shape from its floor shares (I-07), not from Space.
  if (model) genome.axioms.space = 'rooms';
  const naming = PREMISES[genome.premise].naming;
  return {
    version: WORLD_VERSION,
    id: `w${seed.toString(36)}`,
    name: fill(naming.world, { adj: rng.pick(naming.worldAdjectives), noun: rng.pick(naming.worldNouns) }),
    seed,
    created: Date.now(),
    rules: [],
    variants,
    emergence,
    genome,
    generation: 0,
    history: [],
    graves: [],
    deepest: 0,
    age: 1,
    heart: rollHeart(seed, 1, model?.descriptors.goal),
    ages: [],
    ...(model ? modelWorld(model) : almanacFor(seed, opts)),
  };
}

/**
 * A world made of variables: every rule on at level 2 in its plain form (no
 * hidden variants), the map shape from its Layout, and the numbers from its
 * scales. Shows as a rulebook world to the screens (one hero, no shrines).
 */
function modelWorld(model: WorldModel): Partial<World> {
  const variants: World['variants'] = {};
  for (const id of RULE_ORDER) variants[id] = 'base';
  return { model, variants, dials: false, rulebook: true, almanac: almanacOf(model), ...openRulebook({}) };
}

/** A dials world rolls its almanac; any world takes overrides (on today's odds if it rolled none). */
function almanacFor(seed: number, opts: WorldOpts): Partial<World> {
  const o = typeof opts.almanac === 'string' || !opts.almanac ? parseAlmanac(opts.almanac as string | null) : opts.almanac;
  const any = Object.keys(o).length > 0;
  if (opts.rulebook) {
    // Rule names in the overrides (`hunger:3`) pin that rule's level in the book.
    const almanac = withOverrides({ ...rollAlmanac(seed), start: rollRulebook(seed) }, o);
    return { dials: true, rulebook: true, almanac, ...openRulebook(almanac.start) };
  }
  if (opts.dials) return { dials: true, almanac: withOverrides(rollAlmanac(seed), o), levels: {} };
  if (any) return { almanac: withOverrides(NEUTRAL, o) };
  return {};
}

/**
 * A rulebook opened: every rule whose level is above 0 and whose prerequisites
 * stand, in canonical order. Halls and Arms have no dial and are always on.
 * Also how a new Age restores a rulebook world.
 */
export function openRulebook(book: Partial<Record<RuleId, number>>): Pick<World, 'rules' | 'levels' | 'tunedAt'> {
  const rules: RuleId[] = [];
  const levels: Partial<Record<RuleId, number>> = {};
  for (const id of RULE_ORDER) {
    const lv = isDialled(id) ? (book[id] ?? 2) : 2;
    if (lv <= 0 || !RULES[id].prereqs.every((p) => rules.includes(p))) continue;
    rules.push(id);
    if (isDialled(id)) levels[id] = lv;
  }
  return { rules, levels, tunedAt: {} };
}

export function heirName(world: World, gen: number): string {
  const rng = new Rng(hashSeed(world.seed, 'heir', gen));
  return rng.pick(PREMISES[world.genome?.premise ?? DEFAULT_PREMISE].naming.heirs);
}

export function randomSeed(): number {
  return (Math.random() * 0xffffffff) >>> 0;
}

// ---------------------------------------------------------------------------
// Persistence. Worlds live in one index; each world has at most one live run.
// ---------------------------------------------------------------------------

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/**
 * v2 (bet 008, 2026-12-08): worlds are made of variables. Phil: drop every
 * older saved world, this is all new; the Store clears v1 saves on opening.
 */
const WORLDS_KEY = 'unfolding.worlds.v2';
const runKey = (worldId: string) => `unfolding.run.v2.${worldId}`;
const OLD_WORLDS_KEY = 'unfolding.worlds.v1';
const oldRunKey = (worldId: string) => `unfolding.run.v1.${worldId}`;

export function memoryKV(): KV {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

/** localStorage when it works, an in-memory stand-in when it doesn't (private mode, previews). */
export function defaultKV(): KV {
  try {
    const t = '__unfolding_probe__';
    localStorage.setItem(t, '1');
    localStorage.removeItem(t);
    return localStorage;
  } catch {
    return memoryKV();
  }
}

function safeParse<T>(s: string | null): T | null {
  if (!s) return null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
}

export class Store {
  kv: KV;
  constructor(kv: KV) {
    this.kv = kv;
    this.dropOldSaves();
  }

  /** Worlds saved before world variables are gone for good (and their runs with them). */
  private dropOldSaves() {
    const old = this.kv.getItem(OLD_WORLDS_KEY);
    if (old === null) return;
    for (const w of safeParse<{ id?: string }[]>(old) ?? []) if (w?.id) this.kv.removeItem(oldRunKey(w.id));
    this.kv.removeItem(OLD_WORLDS_KEY);
  }

  worlds(): World[] {
    return (safeParse<World[]>(this.kv.getItem(WORLDS_KEY)) ?? []).map(migrateWorld);
  }

  world(id: string): World | null {
    return this.worlds().find((w) => w.id === id) ?? null;
  }

  saveWorld(world: World) {
    const all = this.worlds().filter((w) => w.id !== world.id);
    all.unshift(world);
    this.write(WORLDS_KEY, JSON.stringify(all));
  }

  deleteWorld(id: string) {
    this.write(WORLDS_KEY, JSON.stringify(this.worlds().filter((w) => w.id !== id)));
    this.kv.removeItem(runKey(id));
  }

  run(worldId: string): RunState | null {
    return safeParse<RunState>(this.kv.getItem(runKey(worldId)));
  }

  saveRun(run: RunState) {
    this.write(runKey(run.worldId), JSON.stringify(run));
  }

  clearRun(worldId: string) {
    this.kv.removeItem(runKey(worldId));
  }

  private write(k: string, v: string) {
    try {
      this.kv.setItem(k, v);
    } catch {
      /* quota or blocked storage: the game keeps running, it just won't persist */
    }
  }
}

/**
 * Worlds saved before Halls and Peril existed always had both — every floor had
 * many rooms and rats. Keep them playing the way they were.
 */
export function migrateWorld(w: World): World {
  let out = w;
  const v = out.version ?? 1;
  if (v < 2) {
    // v1: Halls and Peril were implicitly always on.
    const rules: RuleId[] = [...out.rules];
    for (const r of ['peril', 'halls'] as RuleId[]) if (!rules.includes(r)) rules.unshift(r);
    out = { ...out, rules, emergence: { bestiary: 4, ...(out.emergence ?? {}) } };
  }
  if (v < 3) {
    // v2: no genome. Everything made before premises looks like The Old Stone.
    out = { ...out, genome: out.genome ?? defaultGenome() };
  }
  if (v < 4) {
    // v3: no Heart. Old worlds keep rooms and turns, and get a Heart for their first Age.
    out = { ...out, age: out.age ?? 1, heart: out.heart ?? rollHeart(out.seed, 1), ages: out.ages ?? [] };
  }
  if (out.model && !out.model.floors) {
    // Saved before floor types (I-07): the world's one Layout becomes its only floor type.
    const layout = (out.model.descriptors as { layout?: string }).layout;
    const only = (FLOOR_TYPE_IDS as readonly string[]).includes(layout ?? '') ? (layout as FloorTypeId) : 'rooms';
    out = { ...out, model: { ...out.model, floors: Object.fromEntries(FLOOR_TYPE_IDS.map((t) => [t, t === only ? 100 : 0])) as Record<FloorTypeId, number> } };
  }
  return out.version === WORLD_VERSION ? out : { ...out, version: WORLD_VERSION };
}
