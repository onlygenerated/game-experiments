/**
 * World variables (bet 008): what a world is made of, rolled from its seed.
 *
 *   Descriptors: Setting, Ruling family, Layout and Goal (bet 014). You could
 *     guess them the moment a run starts; the first three tilt the scales.
 *   Scales: twelve numbers from 0 to 100, each rolled around 50 plus the
 *     descriptors' tilts. 50 is today's game exactly (the golden tests hold).
 *   Shares: how the monster mix and the potion mix split, 0–100 each.
 *   Flags: rare twists no scale can express (none roll until they are built).
 *
 * Engine code never reads a scale directly: `dial()` in rules/dials.ts turns
 * the model into the numbers the rules use, and `almanacOf()` turns it into
 * the item and foe mix. Words for all of this live in copy/world-text.ts.
 *
 * Spec: "Roguelike world variables", first cut for testing
 * (claude.ai artifact NccFcvUrupELDiamws622m).
 */
import { NEUTRAL, type Almanac } from '../engine/almanac.ts';
import { BALANCE } from '../engine/balance.ts';
import { hashSeed, Rng } from '../engine/rng.ts';
import type { MonsterKind } from '../engine/types.ts';

// ---------------------------------------------------------------------------
// The variables
// ---------------------------------------------------------------------------

export const SCALE_IDS = ['density', 'toughness', 'ramp', 'aggression', 'abundance', 'weapons', 'armour', 'potions', 'food', 'appetite', 'light', 'growth', 'magic'] as const;
export type ScaleId = (typeof SCALE_IDS)[number];

/** The four monster families the game has; the Ruling family is one of them. */
export const FAMILY_IDS: MonsterKind[] = ['rat', 'bat', 'goblin', 'slime'];

/** Potion types (bet 008, PR B gives them effects): each world splits its potions among them. */
export const POTION_IDS = ['healing', 'speed', 'detection', 'juice', 'experience', 'might', 'stoneskin', 'regeneration'] as const;
/** I-17: the buff potions, added later; their shares roll on a stream of their own so older worlds keep their rolls. */
export const BUFF_POTIONS: readonly PotionId[] = ['might', 'stoneskin', 'regeneration'];
export type PotionId = (typeof POTION_IDS)[number];

export const SETTING_IDS = ['caves', 'crypt', 'fortress', 'mines', 'sewers'] as const;
export type SettingId = (typeof SETTING_IDS)[number];

/**
 * Floor types (I-07): every floor rolls its own type from the world's floor
 * shares, so a run changes shape as you descend.
 */
export const FLOOR_TYPE_IDS = ['rooms', 'caverns', 'maze', 'hall', 'warrens', 'ruins'] as const;
export type FloorTypeId = (typeof FLOOR_TYPE_IDS)[number];

/** World quests (bet 014): reach the bottom (the Heart), slay the Warden, or recover the relic. */
export const GOAL_IDS = ['bottom', 'slay', 'relic'] as const;
export type GoalId = (typeof GOAL_IDS)[number];

export const FLAG_IDS = ['hunted', 'locked-stairs'] as const;
export type FlagId = (typeof FLAG_IDS)[number];

/** Anything a descriptor can tilt: a scale, or a family's, potion's or floor type's share. */
export type TiltKey = ScaleId | `family:${MonsterKind}` | `potion:${PotionId}` | `floor:${FloorTypeId}`;

export interface Descriptors {
  setting: SettingId;
  family: MonsterKind;
  goal: GoalId;
}

export interface WorldModel {
  descriptors: Descriptors;
  scales: Record<ScaleId, number>;
  /** Each family's share of the monsters, 0–100 (relative to the others). */
  families: Record<MonsterKind, number>;
  /** Each potion type's share of the potions, 0–100 (relative to the others). */
  potions: Record<PotionId, number>;
  /** Each floor type's share of the floors, 0–100 (relative to the others; I-07). */
  floors: Record<FloorTypeId, number>;
  flags: FlagId[];
  /** I-20: families not unlocked yet when the world was made: none of them on its floors. */
  absent?: MonsterKind[];
  /**
   * I-36: the hero level this world suits, from the offer it came from (engine/pool.ts).
   * Each step above 1 makes its foes a floor deeper. Absent: 1, today's game.
   */
  difficulty?: number;
}

// ---------------------------------------------------------------------------
// Tilts: each descriptor value moves the centre of a few scales
// ---------------------------------------------------------------------------

type Tilt = Partial<Record<TiltKey, number>>;

export const SETTING_TILT: Record<SettingId, Tilt> = {
  caves: { light: -10, food: 10, abundance: 10, 'floor:caverns': 35, 'floor:rooms': -15 },
  crypt: { light: -20, food: -15, aggression: 10, 'potion:detection': 10, 'floor:maze': 25, 'floor:warrens': 15 },
  fortress: { weapons: 15, armour: 15, light: 15, 'potion:healing': 15, 'floor:hall': 30, 'floor:rooms': 15, 'floor:caverns': -25 },
  mines: { light: -10, toughness: 10, abundance: 10, 'potion:detection': 15, 'floor:caverns': 20, 'floor:maze': 15 },
  sewers: { density: 15, food: -10, appetite: 10, 'floor:warrens': 25, 'floor:maze': 10, 'floor:hall': -20 },
};

export const FAMILY_TILT: Record<MonsterKind, Tilt> = {
  rat: { density: 25, toughness: -15, 'family:rat': 40, 'floor:warrens': 15 },
  bat: { aggression: 15, food: 10, 'potion:juice': 10, 'family:bat': 40, 'floor:caverns': 15 },
  goblin: { weapons: 10, toughness: 10, 'family:goblin': 40, 'floor:ruins': 20 },
  slime: { ramp: 10, light: -10, aggression: -10, 'family:slime': 40, 'floor:caverns': 10, 'floor:maze': 10 },
};

/** Tilts add up; the centre stays inside 10–90 so no roll is ever certain. */
export const CENTRE_MIN = 10;
export const CENTRE_MAX = 90;
/** How far a roll can land from its centre (the sum of three dice, so most land near it). */
export const SPREAD = 35;
/** Outliers: values the overview calls out. */
export const OUTLIER_LOW = 25;
export const OUTLIER_HIGH = 75;

/** Floor-type shares roll this much below their centre, so a world isn't an even mix of every type. */
export const FLOOR_DIP = 20;

/** Chance per world of each flag (at most one per world). */
export const FLAG_ODDS: Record<FlagId, number> = { hunted: BALANCE.flags.odds, 'locked-stairs': BALANCE.flags.odds };

export function tiltsOf(d: Pick<Descriptors, 'setting' | 'family'>): Tilt {
  const out: Tilt = {};
  for (const t of [SETTING_TILT[d.setting], FAMILY_TILT[d.family]]) {
    for (const [k, v] of Object.entries(t) as [TiltKey, number][]) out[k] = (out[k] ?? 0) + v;
  }
  return out;
}

/** Where a variable's roll is centred in a world with these descriptors. */
export function centreOf(d: Pick<Descriptors, 'setting' | 'family'>, key: TiltKey): number {
  return clamp(50 + (tiltsOf(d)[key] ?? 0), CENTRE_MIN, CENTRE_MAX);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------------------
// Rolling a world
// ---------------------------------------------------------------------------

/** Every variable at 50: today's game. */
export function neutralModel(d: Partial<Descriptors> = {}): WorldModel {
  return {
    descriptors: { setting: 'caves', family: 'rat', goal: 'bottom', ...d },
    scales: Object.fromEntries(SCALE_IDS.map((k) => [k, 50])) as Record<ScaleId, number>,
    families: Object.fromEntries(FAMILY_IDS.map((k) => [k, 50])) as Record<MonsterKind, number>,
    potions: Object.fromEntries(POTION_IDS.map((k) => [k, 50])) as Record<PotionId, number>,
    // Neutral: every floor is Rooms and corridors, today's game.
    floors: Object.fromEntries(FLOOR_TYPE_IDS.map((k) => [k, k === 'rooms' ? 50 : 0])) as Record<FloorTypeId, number>,
    flags: [],
  };
}

/** What a new world may not roll yet (I-20: unlocked by winning worlds, engine/unlocks.ts). */
export interface ModelLocks {
  families: readonly MonsterKind[];
  settings: readonly SettingId[];
  flags: readonly FlagId[];
}

/** Every id not locked; all of them if locking would leave none. */
function open<T>(all: readonly T[], locked: readonly T[] | undefined): T[] {
  const left = all.filter((x) => !locked?.includes(x));
  return left.length ? left : [...all];
}

/**
 * A new world's variables, from its seed alone (on a stream of their own). `locks` keeps
 * settings, families and flags not unlocked yet out of the roll; with none, every roll is
 * as it always was.
 */
export function rollModel(seed: number, locks?: ModelLocks): WorldModel {
  const rng = new Rng(hashSeed(seed, 'world-model'));
  const descriptors: Descriptors = {
    setting: rng.pick(open(SETTING_IDS, locks?.settings)),
    family: rng.pick(open(FAMILY_IDS, locks?.families)),
    // The Goal rolls on a stream of its own, so the scales below roll as they always have.
    goal: rollGoal(seed),
  };
  const roll = (key: TiltKey, r = rng) => {
    const centre = centreOf(descriptors, key);
    const dice = (r.next() + r.next() + r.next() - 1.5) / 1.5;
    return Math.round(clamp(centre + dice * SPREAD, 0, 100));
  };
  const m = neutralModel(descriptors);
  for (const k of SCALE_IDS) if (k !== 'magic') m.scales[k] = roll(k);
  // Magic (how common enchantments and curses are) came later: its own stream, so older worlds keep every other roll.
  m.scales.magic = roll('magic', new Rng(hashSeed(seed, 'magic-scale')));
  for (const k of FAMILY_IDS) m.families[k] = roll(`family:${k}`);
  const absent = FAMILY_IDS.filter((k) => locks?.families.includes(k) && k !== descriptors.family);
  if (absent.length) m.absent = absent;
  for (const k of POTION_IDS) if (!BUFF_POTIONS.includes(k)) m.potions[k] = roll(`potion:${k}`);
  const buffs = new Rng(hashSeed(seed, 'buff-potions'));
  for (const k of BUFF_POTIONS) m.potions[k] = roll(`potion:${k}`, buffs);
  // Floor types roll lower than other shares (centre 50 − FLOOR_DIP), so most worlds lean on two or three.
  for (const k of FLOOR_TYPE_IDS) m.floors[k] = Math.max(0, roll(`floor:${k}`) - FLOOR_DIP);
  // At most one flag per world.
  for (const f of rng.shuffle([...FLAG_IDS])) {
    if (FLAG_ODDS[f] > 0 && rng.chance(FLAG_ODDS[f]) && !locks?.flags.includes(f)) {
      m.flags = [f];
      break;
    }
  }
  return m;
}

/** A world's Goal (bet 014), from its seed alone. */
export function rollGoal(seed: number): GoalId {
  const rng = new Rng(hashSeed(seed, 'goal'));
  const w = BALANCE.quests.goals;
  return rng.weighted(GOAL_IDS.map((g) => [g, w[g]] as [GoalId, number]));
}

/**
 * Overrides for testing, as `light:10,density:90,setting:crypt,family:goblin,goal:relic,
 * potion:speed:80,family:bat:70`. Unknown names are ignored, so the same
 * string can carry almanac overrides too.
 */
export function withModelOverrides(m: WorldModel, s: string | null | undefined): WorldModel {
  if (!s) return m;
  const out: WorldModel = { ...m, descriptors: { ...m.descriptors }, scales: { ...m.scales }, families: { ...m.families }, potions: { ...m.potions }, floors: { ...m.floors }, flags: [...m.flags], ...(m.absent ? { absent: [...m.absent] } : {}), ...(m.difficulty ? { difficulty: m.difficulty } : {}) };
  const num = (v: string | undefined) => (v !== undefined && Number.isFinite(Number(v)) ? clamp(Math.round(Number(v)), 0, 100) : null);
  for (const part of s.split(',')) {
    const bits = part.split(':').map((x) => x.trim());
    const [k, a, b] = bits;
    if ((SCALE_IDS as readonly string[]).includes(k) && num(a) !== null) out.scales[k as ScaleId] = num(a)!;
    else if (k === 'setting' && (SETTING_IDS as readonly string[]).includes(a)) out.descriptors.setting = a as SettingId;
    // `layout:maze`: every floor is that type. `floor:maze:60`: one floor type's share.
    else if (k === 'layout' && (FLOOR_TYPE_IDS as readonly string[]).includes(a)) for (const t of FLOOR_TYPE_IDS) out.floors[t] = t === a ? 100 : 0;
    else if (k === 'floor' && (FLOOR_TYPE_IDS as readonly string[]).includes(a) && num(b) !== null) out.floors[a as FloorTypeId] = num(b)!;
    else if (k === 'family' && FAMILY_IDS.includes(a as MonsterKind)) {
      if (bits.length === 2) {
        out.descriptors.family = a as MonsterKind;
        if (out.absent) out.absent = out.absent.filter((k) => k !== a);
      }
      else if (num(b) !== null) out.families[a as MonsterKind] = num(b)!;
    } else if (k === 'potion' && (POTION_IDS as readonly string[]).includes(a) && num(b) !== null) out.potions[a as PotionId] = num(b)!;
    else if (k === 'goal' && (GOAL_IDS as readonly string[]).includes(a)) out.descriptors.goal = a as GoalId;
    else if (k === 'flag' && (FLAG_IDS as readonly string[]).includes(a) && !out.flags.includes(a as FlagId)) out.flags.push(a as FlagId);
    // `difficulty:4`: the hero level the world suits (I-36). Not a 0–100 scale.
    else if (k === 'difficulty' && Number.isFinite(Number(a)) && Number(a) >= 1) out.difficulty = Math.round(Number(a));
  }
  return out;
}

// ---------------------------------------------------------------------------
// From a scale to a number the engine uses
// ---------------------------------------------------------------------------

/**
 * A scale read as a number: `at0` at 0, `at50` at 50 (today's value), `at100`
 * at 100, in a straight line on each side. 50 returns `at50` exactly.
 */
export function along(v: number, at0: number, at50: number, at100: number): number {
  if (v === 50) return at50;
  return v < 50 ? at50 + ((at0 - at50) * (50 - v)) / 50 : at50 + ((at100 - at50) * (v - 50)) / 50;
}

/**
 * What each scale does, as numbers at 0, 50 and 100. 50 is today's game:
 * every `at50` is the level-2 number from DIAL or the neutral almanac.
 */
export const SCALE_EFFECT = {
  /** Foes per floor, ×. */
  density: { foes: [0.5, 1, 2] },
  /** Foe max HP, ×, and foe attack, +. */
  toughness: { hp: [0.6, 1, 1.6], atk: [-2, 0, 2] },
  /** How fast foes strengthen with depth, ×. */
  ramp: { foeScale: [0.5, 1, 1.8] },
  /** How far away a foe notices you (tiles), and its chance per turn to lose you once out of sight. */
  aggression: { notice: [2, 4, 7], lose: [0.35, 0.15, 0.03] },
  /** Items per floor, ×. */
  abundance: { items: [0.4, 1, 2] },
  /** Each item kind's share of the items, × its usual share. */
  weapons: { share: [0.15, 1, 2.5] },
  armour: { share: [0.15, 1, 2.5] },
  potions: { share: [0.15, 1, 2.5] },
  food: { share: [0.15, 1, 2.5] },
  /** How fast you get hungry, ×. */
  appetite: { drain: [0.5, 1, 2] },
  /** How far you see in the dark (tiles). */
  light: { sight: [2, 5, 9] },
  /** XP you earn, ×. */
  growth: { xp: [0.6, 1, 1.6] },
  /** How often found gear is enchanted, and how often plain-looking gear is cursed, × (bet 016). */
  magic: { enchant: [0, 1, 2.5], curse: [0, 1, 2] },
} as const satisfies Record<ScaleId, Record<string, readonly [number, number, number]>>;

/** A family's or potion's share: weight × its usual weight (0 is nearly none). */
export const SHARE_EFFECT = [0.1, 1, 3] as const;
/** A potion type's share: 0 is never found. */
export const POTION_SHARE_EFFECT = [0, 1, 3] as const;

/** Each floor type's weight in this world's floor mix (a share of 0 never appears). */
export function floorWeights(m: WorldModel): [FloorTypeId, number][] {
  return FLOOR_TYPE_IDS.map((id) => [id, along(m.floors?.[id] ?? (id === 'rooms' ? 50 : 0), ...POTION_SHARE_EFFECT)] as [FloorTypeId, number]);
}

/** The type of the floor at this depth: rolled from the world's floor shares on a stream of its own. */
export function floorTypeAt(m: WorldModel, seed: number, depth: number): FloorTypeId {
  const w = floorWeights(m).filter(([, v]) => v > 0);
  if (!w.length) return 'rooms';
  if (w.length === 1) return w[0][0];
  return new Rng(hashSeed(seed, 'floor-type', depth)).weighted(w);
}

/** Each potion type's weight in this world's potion mix. */
export function potionWeights(m: WorldModel): [PotionId, number][] {
  return POTION_IDS.map((id) => [id, along(m.potions[id], ...POTION_SHARE_EFFECT)] as [PotionId, number]);
}

/** Read one of a scale's effects at its value in this model. */
export function effect<S extends ScaleId>(m: WorldModel, s: S, key: keyof (typeof SCALE_EFFECT)[S]): number {
  const [a, b, c] = SCALE_EFFECT[s][key] as readonly [number, number, number];
  return along(m.scales[s], a, b, c);
}

/** Bet 016: × on the enchant and curse odds in this world (a world rolled before Magic existed reads 50: ×1). */
export function magicOdds(m: WorldModel | undefined): { enchant: number; curse: number } {
  const v = m?.scales.magic ?? 50;
  return { enchant: along(v, ...SCALE_EFFECT.magic.enchant), curse: along(v, ...SCALE_EFFECT.magic.curse) };
}

/** The item and foe mix this model makes (rule levels still multiply it, as with any almanac). */
export function almanacOf(m: WorldModel): Almanac {
  const share = (v: number) => along(v, ...SHARE_EFFECT);
  const fam = (k: MonsterKind) => (m.absent?.includes(k) ? 0 : share(m.families[k]));
  return {
    ...NEUTRAL,
    weapon: NEUTRAL.weapon * effect(m, 'weapons', 'share'),
    armor: NEUTRAL.armor * effect(m, 'armour', 'share'),
    potion: NEUTRAL.potion * effect(m, 'potions', 'share'),
    food: NEUTRAL.food * effect(m, 'food', 'share'),
    items: effect(m, 'abundance', 'items'),
    density: effect(m, 'density', 'foes'),
    rat: fam('rat'),
    bat: fam('bat'),
    goblin: fam('goblin'),
    slime: fam('slime'),
    start: {},
  };
}

// ---------------------------------------------------------------------------
// The data the world card shows (UI renders it; words in copy/world-text.ts)
// ---------------------------------------------------------------------------

export interface ScaleRow {
  id: ScaleId;
  value: number;
  /** Where the descriptors centred the roll. */
  centre: number;
  /** Outside 25–75: worth calling out. */
  outlier: 'low' | 'high' | null;
}

export interface ShareRow<K extends string> {
  id: K;
  value: number;
  centre: number;
  /** This one's part of the whole mix, 0–1 (what a player would actually meet). */
  part: number;
}

export interface WorldSheet {
  descriptors: Descriptors;
  scales: ScaleRow[];
  families: ShareRow<MonsterKind>[];
  potions: ShareRow<PotionId>[];
  floors: ShareRow<FloorTypeId>[];
  flags: FlagId[];
}

const outlier = (v: number) => (v < OUTLIER_LOW ? 'low' : v > OUTLIER_HIGH ? 'high' : null);

/** Everything about a world's variables, in display order, for the world card. */
export function worldSheet(m: WorldModel): WorldSheet {
  const d = m.descriptors;
  const shares = <K extends string>(ids: readonly K[], vals: Record<K, number>, key: (k: K) => TiltKey): ShareRow<K>[] => {
    const curve: readonly [number, number, number] = (ids as readonly string[]) === POTION_IDS || (ids as readonly string[]) === FLOOR_TYPE_IDS ? POTION_SHARE_EFFECT : SHARE_EFFECT;
    const w = ids.map((k) => along(vals[k], curve[0], curve[1], curve[2]));
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    return ids.map((k, i) => ({ id: k, value: vals[k], centre: centreOf(d, key(k)), part: w[i] / sum }));
  };
  return {
    descriptors: { ...d },
    scales: SCALE_IDS.map((id) => ({ id, value: m.scales[id], centre: centreOf(d, id), outlier: outlier(m.scales[id]) })),
    families: shares(FAMILY_IDS.filter((k) => !m.absent?.includes(k)), m.families, (k) => `family:${k}`),
    potions: shares(POTION_IDS, m.potions, (k) => `potion:${k}`),
    floors: shares(FLOOR_TYPE_IDS, m.floors ?? neutralModel().floors, (k) => `floor:${k}`),
    flags: [...m.flags],
  };
}
