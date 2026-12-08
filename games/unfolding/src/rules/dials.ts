/**
 * Rules with dials: every dialled rule has a level from 0 (dormant) to 4
 * (absolute). Level 2 is the game as it was before dials, so every number in
 * BALANCE is the level-2 point of its dial, and the golden tests describe it.
 *
 * Numbers live in DIAL below, one row per level; engine code reads them with
 * `dial(ctx, rule)`. Words for the simulator and the codex live in DIAL_TEXT.
 *
 * Design: "Unfolding: Rules with dials" (claude.ai artifact XxpVEEkmGwTuG7MC4Bx71s).
 */
import type { RuleId } from '../engine/types.ts';
import type { RuleCtx } from './ctx.ts';
import { effect, type WorldModel } from './world-model.ts';

export type Level = 0 | 1 | 2 | 3 | 4;
export const LEVELS: Level[] = [0, 1, 2, 3, 4];
/**
 * Levels are shown as numbers 0–4 (Phil, 2026-12-08: no Faint/Firm/Strong words). Where a word
 * reads better than a bare number, these are the plain ones.
 */
export const LEVEL_NAME = ['Off', 'Low', 'Mid', 'High', 'Max'] as const;
/** The level a rule has when nothing has set one: today's game. */
export const DEFAULT_LEVEL: Level = 2;

/** Which rules can start a world (the eligibility guide in the design doc). */
export type StartClass = 'starter' | 'seeded' | 'never';

/**
 * The twenty rulesets of the design, by id: whether they can start a world,
 * and whether the engine has them yet (nine don't). Their words live in
 * theme/dials-text.ts.
 */
export interface DialInfo {
  start: StartClass;
  built: boolean;
}

export const DIAL_CATALOGUE: Record<string, DialInfo> = {
  peril: { start: 'starter', built: true },
  hunger: { start: 'starter', built: true },
  weight: { start: 'seeded', built: true },
  durability: { start: 'seeded', built: true },
  darkness: { start: 'starter', built: true },
  growth: { start: 'starter', built: true },
  things: { start: 'starter', built: true },
  elements: { start: 'starter', built: true },
  arcana: { start: 'seeded', built: true },
  bestiary: { start: 'never', built: true },
  momentum: { start: 'starter', built: false },
  afflictions: { start: 'seeded', built: false },
  morale: { start: 'starter', built: false },
  noise: { start: 'starter', built: false },
  traps: { start: 'starter', built: false },
  chemistry: { start: 'seeded', built: false },
  fatigue: { start: 'starter', built: false },
  encumbrance: { start: 'seeded', built: false },
  tempo: { start: 'starter', built: false },
  commerce: { start: 'seeded', built: true },
};

/** Rules in the engine that have a dial. Halls and Arms are structure, not dials: they stay at level 2. */
export const DIALLED: RuleId[] = ['peril', 'hunger', 'weight', 'durability', 'darkness', 'growth', 'things', 'elements', 'arcana', 'bestiary', 'commerce'];

/**
 * The rulebook's fixed reading order (bet 003, Phil 2026-12-07): every world lists its
 * rules the same way, roughly by importance, close to the order they used to arrive in.
 * The opening card shows them in this order so worlds compare at a glance.
 */
export const RULEBOOK_ORDER: RuleId[] = ['peril', 'things', 'growth', 'darkness', 'bestiary', 'hunger', 'durability', 'weight', 'elements', 'arcana', 'commerce'];

/**
 * Rules a world can do without: none of them holds another up, and the game still
 * plays without each. Every full-rulebook world leaves some of them out.
 * Always present: Peril, Things, Growth (the core loop and the prerequisites of
 * almost everything), Darkness (exploring is the game), Bestiary (depth's pressure).
 */
export const OPTIONAL_RULES: RuleId[] = ['hunger', 'durability', 'weight', 'elements', 'arcana', 'commerce'];

/** One row of a world's rulebook, for the opening card: level 0 = absent here. */
export interface RulebookRow {
  rule: RuleId;
  level: Level;
  /** The level that is today's game (always 2); a row whose level differs is worth a colour. */
  normal: Level;
  absent: boolean;
  /** Present, but not at the normal level: 'low' (Faint) or 'high' (Strong, Absolute). */
  off: 'low' | 'high' | null;
}

/** A world's rulebook in RULEBOOK_ORDER, every row present (absent ones at level 0). */
export function rulebookRows(ctx: Pick<RuleCtx, 'rules' | 'levels'>): RulebookRow[] {
  return RULEBOOK_ORDER.map((rule) => {
    const level = levelOf(ctx, rule);
    return { rule, level, normal: DEFAULT_LEVEL, absent: level === 0, off: level === 0 || level === DEFAULT_LEVEL ? null : level < DEFAULT_LEVEL ? 'low' : 'high' };
  });
}

export function isDialled(id: RuleId): boolean {
  return DIALLED.includes(id);
}

/** A rule's level in this context: 0 when it isn't in the world. */
export function levelOf(ctx: Pick<RuleCtx, 'rules' | 'levels'>, id: RuleId): Level {
  if (!ctx.rules.has(id)) return 0;
  return (ctx.levels?.[id] ?? DEFAULT_LEVEL) as Level;
}

// ---------------------------------------------------------------------------
// The numbers, one row per level (index 0 is unused: a dormant rule reads nothing).
// Level 2 must reproduce BALANCE exactly.
// ---------------------------------------------------------------------------

const row = <T>(l1: T, l2: T, l3: T, l4: T): T[] => [l2, l1, l2, l3, l4];

export const DIAL = {
  peril: row(
    // dmg: every blow, yours and theirs, hazards too. foes: count on a floor.
    // foeHp, foeAtk: foes' own toughness (only the Toughness scale moves them).
    { dmg: 0.8, xp: 0.8, foes: 0.75, crit: 0, firstBlow: 1, foeHp: 1, foeAtk: 0 },
    { dmg: 1, xp: 1, foes: 1, crit: 0, firstBlow: 1, foeHp: 1, foeAtk: 0 },
    { dmg: 1.25, xp: 1.3, foes: 1.25, crit: 0.1, firstBlow: 1, foeHp: 1, foeAtk: 0 },
    // Absolute: whoever strikes an unhurt target first lands double.
    { dmg: 1.5, xp: 1.6, foes: 1.25, crit: 0.1, firstBlow: 2, foeHp: 1, foeAtk: 0 },
  ),
  hunger: row(
    { drain: 0.5, regenEvery: 12, starveEvery: 5, mealHeal: 0, corpse: 0 },
    { drain: 1, regenEvery: 10, starveEvery: 5, mealHeal: 0, corpse: 0 },
    // Strong: slain foes leave a meal now and then.
    { drain: 1.5, regenEvery: 5, starveEvery: 5, mealHeal: 0, corpse: 0.25 },
    // Absolute: a meal heals 30% at once; starving bites every 3 turns.
    { drain: 2, regenEvery: 3, starveEvery: 3, mealHeal: 0.3, corpse: 0.25 },
  ),
  weight: row(
    { stagger: 0.04, slack: 2, absorbDiv: 3, unusable: false, knockdown: 0 },
    { stagger: 0.08, slack: 0, absorbDiv: 3, unusable: false, knockdown: 0 },
    { stagger: 0.12, slack: 0, absorbDiv: 2, unusable: false, knockdown: 0 },
    // Absolute: gear over STR does nothing; heavy hits (weight 5+) knock foes down for 2 turns.
    { stagger: 0.12, slack: 0, absorbDiv: 2, unusable: true, knockdown: 5 },
  ),
  durability: row(
    { forge: 1, armorForge: 1, finalBlow: 2, wear: 0.5, shatterIn: 0 },
    { forge: 2, armorForge: 1, finalBlow: 3, wear: 1, shatterIn: 0 },
    { forge: 3, armorForge: 2, finalBlow: 4, wear: 1.5, shatterIn: 0 },
    // Absolute: everything shatters in about 10 uses.
    { forge: 3, armorForge: 2, finalBlow: 5, wear: 1, shatterIn: 10 },
  ),
  darkness: row(
    // sight: yours. notice: how close a foe must be to spot you. lose: chance per turn an unsighted foe loses you.
    { sight: 7, sneak: 1.5, notice: 6, lose: 0.1, assassinate: false },
    { sight: 5, sneak: 2, notice: 4, lose: 0.15, assassinate: false },
    { sight: 3, sneak: 3, notice: 3, lose: 0.35, assassinate: false },
    // Absolute: a sneak attack kills any unaware foe outright.
    { sight: 1, sneak: 3, notice: 2, lose: 0.35, assassinate: true },
  ),
  growth: row(
    { xp: 0.8, foeScale: 0.8, points: 1, bonusEvery: 0 },
    { xp: 1, foeScale: 1, points: 1, bonusEvery: 0 },
    { xp: 1.3, foeScale: 1.3, points: 2, bonusEvery: 0 },
    // Absolute: every 3rd kill also offers a stat point.
    { xp: 1.3, foeScale: 1.3, points: 2, bonusEvery: 3 },
  ),
  things: row(
    // carry: chance a foe spawns holding a potion it drinks when hurt.
    { items: 0.75, carry: 0 },
    { items: 1, carry: 0 },
    { items: 1.4, carry: 0.2 },
    { items: 2, carry: 0.35 },
  ),
  elements: row(
    // weak: multiplier against the opposite element. spreadEvery: turns between ember spreading (0 = never).
    { weak: 1.5, burn: 1, spreadEvery: 0, foeHeal: false },
    { weak: 2, burn: 2, spreadEvery: 0, foeHeal: false },
    // Strong: embers creep; ember foes heal standing in fire.
    { weak: 3, burn: 3, spreadEvery: 10, foeHeal: true },
    { weak: 3, burn: 4, spreadEvery: 4, foeHeal: true },
  ),
  arcana: row(
    { mana: 0.75, hpCost: 1, power: 1, manaRate: 1 },
    { mana: 1, hpCost: 4, power: 1, manaRate: 1 },
    { mana: 1.25, hpCost: 6, power: 1.5, manaRate: 1 },
    { mana: 1.5, hpCost: 8, power: 1.5, manaRate: 3 },
  ),
  bestiary: row(
    // extra: foes added per floor; deep: depth offset for when bigger foes appear.
    { drops: 1.25, extra: 0, deep: -1, variety: 0.5 },
    { drops: 1.5, extra: 0, deep: 0, variety: 1 },
    { drops: 2, extra: 1, deep: 1, variety: 1.5 },
    { drops: 2.5, extra: 2, deep: 2, variety: 2 },
  ),
  commerce: row(
    { gold: 0.75, prices: 0.75, sell: 0.5 },
    { gold: 1, prices: 1, sell: 0.5 },
    { gold: 1.5, prices: 1.5, sell: 0.75 },
    { gold: 1.5, prices: 1.5, sell: 0.75 },
  ),
};

export type DialRule = keyof typeof DIAL;

type Row<R extends DialRule> = (typeof DIAL)[R][number];

/**
 * This rule's numbers here: the single way engine code reads a tunable number.
 * A world with variables (bet 008) starts from level 2's row and lets its
 * scales move the numbers they own; at 50 every scale gives level 2 exactly.
 * Otherwise the row for the rule's level (level 2's when inactive, so callers
 * still check `has`).
 */
export function dial<R extends DialRule>(ctx: Pick<RuleCtx, 'rules' | 'levels' | 'model'>, id: R): Row<R> {
  if (ctx.model) return modelRow(ctx.model, id);
  return DIAL[id][levelOf(ctx, id)] as Row<R>;
}

/** Level 2's row with the scales' numbers in it. Rows are rebuilt per call; they're tiny. */
function modelRow<R extends DialRule>(m: WorldModel, id: R): Row<R> {
  const base = DIAL[id][DEFAULT_LEVEL] as Row<R>;
  switch (id) {
    case 'peril':
      return { ...base, foeHp: effect(m, 'toughness', 'hp'), foeAtk: Math.round(effect(m, 'toughness', 'atk')) } as Row<R>;
    case 'growth':
      return { ...base, xp: effect(m, 'growth', 'xp'), foeScale: effect(m, 'ramp', 'foeScale') } as Row<R>;
    case 'darkness':
      return { ...base, sight: Math.round(effect(m, 'light', 'sight')), notice: Math.round(effect(m, 'aggression', 'notice')), lose: effect(m, 'aggression', 'lose') } as Row<R>;
    case 'hunger':
      return { ...base, drain: effect(m, 'appetite', 'drain') } as Row<R>;
    default:
      return base;
  }
}

/** Scale a count by a factor, rounding the fraction by chance. Factor 1 draws nothing, so level 2 keeps today's random stream. */
export function scaleCount(n: number, factor: number, chance: () => number): number {
  if (factor === 1) return n;
  const v = n * factor;
  const whole = Math.floor(v);
  const frac = v - whole;
  return whole + (frac > 0 && chance() < frac ? 1 : 0);
}
