/** The small shared vocabulary every rule module and the engine use to ask "which rules are on?". */
import type { Item, Player, RuleId, SpaceId, TimeId, World } from '../engine/types.ts';
import type { HarmId } from './harm.ts';
import type { Almanac } from '../engine/almanac.ts';
import type { WorldModel } from './world-model.ts';

export interface RuleCtx {
  rules: ReadonlySet<RuleId>;
  variants: Partial<Record<RuleId, 'base' | 'alt'>>;
  /** How harm works here. A world that hasn't settled it yet strikes, for want of anything else. */
  harm: HarmId;
  /** Shape of Space and Flow of Time (Phase 3). Missing means rooms and turns. */
  space?: SpaceId;
  time?: TimeId;
  /** Rule levels (rules/dials.ts): missing means 2. */
  levels?: Partial<Record<RuleId, number>>;
  /** The world almanac (engine/almanac.ts): missing means today's odds. */
  almanac?: Almanac;
  /** World variables (bet 008, rules/world-model.ts): when present, they set the numbers `dial()` returns. */
  model?: WorldModel;
}

export function ctxOf(world: Pick<World, 'rules' | 'variants'> & Partial<Pick<World, 'genome' | 'levels' | 'almanac' | 'model'>>): RuleCtx {
  const ax = world.genome?.axioms;
  return {
    rules: new Set(world.rules),
    variants: world.variants,
    harm: ax?.harm ?? 'strike',
    space: ax?.space ?? 'rooms',
    time: ax?.time ?? 'turns',
    levels: world.levels,
    almanac: world.almanac,
    model: world.model,
  };
}

export function has(ctx: RuleCtx, id: RuleId): boolean {
  return ctx.rules.has(id);
}

/** True when the rule is active *and* this world rolled its alternate form. */
export function alt(ctx: RuleCtx, id: RuleId): boolean {
  return ctx.rules.has(id) && ctx.variants[id] === 'alt';
}

export function withRule(ctx: RuleCtx, id: RuleId): RuleCtx {
  return { ...ctx, rules: new Set([...ctx.rules, id]) };
}

export function weightOf(item: Item, ctx: RuleCtx): number {
  return item.weight + (ctx.variants.weight === 'alt' ? 1 : 0);
}

/** Numbers the active rules make out of a character. */
export interface Derived {
  maxHp: number;
  attack: number;
  defense: number;
  /** Your chance to hit. 1 until Growth introduces misses. */
  hit: number;
  /** Foes' chance to hit you. */
  enemyHit: number;
  attackCost: number;
  moveCost: number;
  stagger: number;
  /** Sight radius; Infinity means the whole floor is lit. */
  sight: number;
  sneak: number;
  maxMana: number;
  regen: boolean;
  /** How far aimed harm reaches (1 under Strike). */
  range: number;
  /** Hunger: multiplies how fast satiety drains (a character's trait). 1 for everyone else. */
  appetite: number;
  /** Hunger: multiplies the turns between regeneration ticks (a character's trait). */
  mend: number;
  /** Healing from potions, × (a character's trait). 1 for everyone else. */
  potion: number;
}

export type { Player };
