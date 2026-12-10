/**
 * Starting characters (bet 004): four heroes with different stats and a trait
 * that makes some world scales matter more to them (bet 008), so the same
 * world is easy for one and brutal for another. No player-visible words here: names and lines live in
 * copy/characters-text.ts.
 *
 * Every character has 10 stat points (the old hero had 9, all at 3). Stats
 * matter through Growth (VIT for HP, STR for damage and Weight, AGI for
 * hitting and dodging), which every full-rulebook world has.
 */
import type { Player } from '../engine/types.ts';
import { has, type Derived, type RuleCtx } from './ctx.ts';
import { dial } from './dials.ts';
import { neutralModel, type ScaleId } from './world-model.ts';
import { raceShift, type RaceId } from './races.ts';

export type CharacterId = 'fighter' | 'lamplighter' | 'forager' | 'scholar';
export const CHARACTER_IDS: CharacterId[] = ['fighter', 'lamplighter', 'forager', 'scholar'];

/** How the AI plays a hero you watch, picked after seeing the world (presets of the Orders in sim/batch.ts). */
export type StyleId = 'cautious' | 'balanced' | 'bold';
export const STYLE_IDS: StyleId[] = ['cautious', 'balanced', 'bold'];

/** A scale a character cares about, and which end of it suits them. */
export interface Pref {
  scale: ScaleId;
  /** 'high': the higher the better for them (a like) or the worse (a dislike). */
  end: 'high' | 'low';
}

export interface CharacterDef {
  id: CharacterId;
  str: number;
  agi: number;
  vit: number;
  /** World scales whose far end suits them: the trait works through them (bet 008). */
  likes: Pref[];
  /** World scales whose far end is hard on them. */
  dislikes: Pref[];
  /** The trait, applied after every rule's own numbers. */
  derive?(d: Derived, p: Player, ctx: RuleCtx): void;
}

/**
 * Each trait's numbers, in one place so the words in copy/characters-text.ts
 * quote them and can't drift from what the trait does.
 */
export const TRAIT = {
  /** +attack with a weapon under Durability; sight lost under Darkness; appetite multiplier under Hunger. */
  fighter: { forge: 1, sightLoss: 1, appetite: 1.5 },
  /** Extra sight and sneak multiplier under Darkness. */
  lamplighter: { sight: 2, sneak: 0.5 },
  /** Appetite and turns-between-regen multipliers under Hunger; extra max HP lost to Arcana. */
  forager: { appetite: 0.5, regenEvery: 0.5, arcanaHp: 2 },
  /**
   * Mana multiplier and share of Arcana's max HP cost paid under Arcana; healing from potions, ×;
   * bet 026: how many of a world's least-known scales they name on arriving in it (each world once).
   */
  scholar: { mana: 1.5, arcanaHpCost: 0.5, potion: 1.5, reads: 1 },
};

/**
 * Bet 008: likes and dislikes point at world scales (each through the trait or
 * the stats). The traits themselves are as in bet 004, plus the Scholar's brews.
 */
export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  // Strong and sturdy: makes the most of weapons and armour, but clanks in
  // the dark and eats more.
  fighter: {
    id: 'fighter',
    str: 5,
    agi: 2,
    vit: 3,
    likes: [{ scale: 'weapons', end: 'high' }, { scale: 'armour', end: 'high' }],
    dislikes: [{ scale: 'light', end: 'low' }, { scale: 'appetite', end: 'high' }],
    derive: (d, p, ctx) => {
      const t = TRAIT.fighter;
      if (p.weapon && has(ctx, 'durability')) d.attack += t.forge;
      if (has(ctx, 'darkness')) {
        d.sneak = 1;
        d.sight = Math.max(1, d.sight - t.sightLoss);
      }
      if (has(ctx, 'hunger')) d.appetite *= t.appetite;
    },
  },
  // Quick, light, and carries a lamp: sees and sneaks in the dark, but foes
  // that hunt hard find them anyway.
  lamplighter: {
    id: 'lamplighter',
    str: 2,
    agi: 5,
    vit: 3,
    likes: [{ scale: 'light', end: 'low' }],
    dislikes: [{ scale: 'aggression', end: 'high' }, { scale: 'toughness', end: 'high' }],
    derive: (d, _p, ctx) => {
      if (has(ctx, 'darkness')) {
        d.sight += TRAIT.lamplighter.sight;
        d.sneak += TRAIT.lamplighter.sneak;
      }
    },
  },
  // Hardy and frugal: lives off the land where food is short and hunger quick.
  forager: {
    id: 'forager',
    str: 3,
    agi: 3,
    vit: 4,
    likes: [{ scale: 'appetite', end: 'high' }, { scale: 'food', end: 'low' }],
    dislikes: [{ scale: 'weapons', end: 'low' }],
    derive: (d, _p, ctx) => {
      const t = TRAIT.forager;
      if (has(ctx, 'hunger')) {
        d.appetite *= t.appetite;
        // Regenerates from a full belly more often (and the stronger Hunger is, the more that's worth).
        d.mend *= t.regenEvery;
      }
      // No head for spells: Arcana takes a little more of their health.
      if (has(ctx, 'arcana')) d.maxHp -= t.arcanaHp;
    },
  },
  // Frail but book-learned: a deep well of mana, spells cost them less health,
  // and they get more out of every potion.
  scholar: {
    id: 'scholar',
    str: 2,
    agi: 4,
    vit: 4,
    likes: [{ scale: 'potions', end: 'high' }],
    dislikes: [{ scale: 'toughness', end: 'high' }, { scale: 'density', end: 'high' }],
    derive: (d, _p, ctx) => {
      const t = TRAIT.scholar;
      d.potion *= t.potion;
      if (has(ctx, 'arcana')) {
        d.maxMana = Math.round(d.maxMana * t.mana);
        d.maxHp += Math.floor(dial(ctx, 'arcana').hpCost * (1 - t.arcanaHpCost));
      }
    },
  },
};

export function characterOf(p: Pick<Player, 'character'>): CharacterDef | null {
  return p.character ? CHARACTERS[p.character] : null;
}

/** Give a fresh hero a character's stats. Only for a run that hasn't started (the engine checks). */
export function applyCharacter(p: Player, id: CharacterId, race: RaceId | undefined = p.race) {
  const c = CHARACTERS[id];
  p.character = id;
  // Bet 027: a race shifts the points from Human's (no race: the character's own numbers).
  const r = race ? raceShift(race) : { str: 0, agi: 0, vit: 0 };
  if (race) p.race = race;
  p.str = c.str + r.str;
  p.agi = c.agi + r.agi;
  p.vit = c.vit + r.vit;
}

/** One reason a character suits this world or doesn't. */
export interface FitReason {
  scale: ScaleId;
  /** The scale's value in this world, 0–100. */
  value: number;
  /** Which end suits (likes) or hurts (dislikes) them. */
  end: 'high' | 'low';
  good: boolean;
  /** How the scale bears on them: a like or dislike, strongly, mildly, or turned the other way. */
  why: 'liked-strong' | 'liked' | 'liked-absent' | 'disliked-strong' | 'disliked' | 'disliked-absent';
}

export interface Fit {
  /** Higher is better; around 0 is mixed. */
  score: number;
  verdict: 'good' | 'mixed' | 'hard';
  reasons: FitReason[];
}

/** How far toward the named end a value sits: 100 is all the way. */
const toward = (v: number, end: 'high' | 'low') => (end === 'high' ? v : 100 - v);
/** Past this toward an end counts as strong; under the low mark counts as the other way. */
export const FIT_STRONG = 75;
export const FIT_MILD = 60;
export const FIT_AGAINST = 25;

/**
 * How well a character fits a world, from its scales: a liked scale helps the
 * further it sits toward their end (and costs when it sits at the other end);
 * a disliked one hurts at their end and is a relief at the other. A world with
 * no variables (an old rulebook world) reads every scale as 50.
 */
export function fitOf(id: CharacterId, ctx: Partial<Pick<RuleCtx, 'rules' | 'levels' | 'model'>>): Fit {
  const c = CHARACTERS[id];
  const m = ctx.model ?? neutralModel();
  const reasons: FitReason[] = [];
  let score = 0;
  for (const { scale, end } of c.likes) {
    const value = m.scales[scale];
    const t = toward(value, end);
    if (t >= FIT_STRONG) {
      score += 2;
      reasons.push({ scale, value, end, good: true, why: 'liked-strong' });
    } else if (t >= FIT_MILD) {
      score += 1;
      reasons.push({ scale, value, end, good: true, why: 'liked' });
    } else if (t <= FIT_AGAINST) {
      score -= 1;
      reasons.push({ scale, value, end, good: false, why: 'liked-absent' });
    }
  }
  for (const { scale, end } of c.dislikes) {
    const value = m.scales[scale];
    const t = toward(value, end);
    if (t >= FIT_STRONG) {
      score -= 2;
      reasons.push({ scale, value, end, good: false, why: 'disliked-strong' });
    } else if (t >= FIT_MILD) {
      score -= 1;
      reasons.push({ scale, value, end, good: false, why: 'disliked' });
    } else if (t <= FIT_AGAINST) {
      score += 1;
      reasons.push({ scale, value, end, good: true, why: 'disliked-absent' });
    }
  }
  // Strongest reasons first.
  const weight = (r: FitReason) => (r.why.endsWith('strong') ? 0 : r.why.endsWith('absent') ? 1 : 2);
  reasons.sort((a, b) => weight(a) - weight(b));
  return { score, verdict: score >= 2 ? 'good' : score <= -1 ? 'hard' : 'mixed', reasons };
}
