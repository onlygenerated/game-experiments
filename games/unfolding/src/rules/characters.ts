/**
 * Starting characters (bet 004): four heroes with different stats and a trait
 * that reads one rule differently, so the same world is easy for one and
 * brutal for another. No player-visible words here: names and lines live in
 * theme/characters-text.ts.
 *
 * Every character has 10 stat points (the old hero had 9, all at 3). Stats
 * matter through Growth (VIT for HP, STR for damage and Weight, AGI for
 * hitting and dodging), which every full-rulebook world has.
 */
import type { Player, RuleId } from '../engine/types.ts';
import { has, type Derived, type RuleCtx } from './ctx.ts';
import { dial, levelOf } from './dials.ts';

export type CharacterId = 'fighter' | 'lamplighter' | 'forager' | 'scholar';
export const CHARACTER_IDS: CharacterId[] = ['fighter', 'lamplighter', 'forager', 'scholar'];

/** How the AI plays a hero you watch, picked after seeing the world (presets of the Orders in sim/batch.ts). */
export type StyleId = 'cautious' | 'balanced' | 'bold';
export const STYLE_IDS: StyleId[] = ['cautious', 'balanced', 'bold'];

export interface CharacterDef {
  id: CharacterId;
  str: number;
  agi: number;
  vit: number;
  /** Rules whose presence (and strength) helps: the trait works through them. */
  likes: RuleId[];
  /** Rules that hurt this character more than most. */
  dislikes: RuleId[];
  /** The trait, applied after every rule's own numbers. */
  derive?(d: Derived, p: Player, ctx: RuleCtx): void;
}

/**
 * Each trait's numbers, in one place so the words in theme/characters-text.ts
 * quote them and can't drift from what the trait does.
 */
export const TRAIT = {
  /** +attack with a weapon under Durability; sight lost under Darkness; appetite multiplier under Hunger. */
  fighter: { forge: 1, sightLoss: 1, appetite: 1.5 },
  /** Extra sight and sneak multiplier under Darkness. */
  lamplighter: { sight: 2, sneak: 0.5 },
  /** Appetite and turns-between-regen multipliers under Hunger; extra max HP lost to Arcana. */
  forager: { appetite: 0.5, regenEvery: 0.5, arcanaHp: 2 },
  /** Mana multiplier and share of Arcana's max HP cost paid under Arcana. */
  scholar: { mana: 1.5, arcanaHpCost: 0.5 },
};

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  // Strong and sturdy: wears heavy gear well and hits hard, but clanks in the
  // dark and eats like two.
  fighter: {
    id: 'fighter',
    str: 5,
    agi: 2,
    vit: 3,
    likes: ['weight', 'durability'],
    dislikes: ['darkness', 'hunger'],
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
  // Quick, light, and carries a lamp: sees and sneaks in the dark, but heavy
  // gear is beyond them.
  lamplighter: {
    id: 'lamplighter',
    str: 2,
    agi: 5,
    vit: 3,
    likes: ['darkness'],
    dislikes: ['weight'],
    derive: (d, _p, ctx) => {
      if (has(ctx, 'darkness')) {
        d.sight += TRAIT.lamplighter.sight;
        d.sneak += TRAIT.lamplighter.sneak;
      }
    },
  },
  // Hardy and frugal: lives off the land where Hunger rules.
  forager: {
    id: 'forager',
    str: 3,
    agi: 3,
    vit: 4,
    likes: ['hunger'],
    dislikes: ['arcana'],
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
  // Frail but book-learned: a deep well of mana, and spells cost them half
  // the health they cost others.
  scholar: {
    id: 'scholar',
    str: 2,
    agi: 4,
    vit: 4,
    likes: ['arcana'],
    dislikes: ['weight', 'peril'],
    derive: (d, _p, ctx) => {
      if (has(ctx, 'arcana')) {
        const t = TRAIT.scholar;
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
export function applyCharacter(p: Player, id: CharacterId) {
  const c = CHARACTERS[id];
  p.character = id;
  p.str = c.str;
  p.agi = c.agi;
  p.vit = c.vit;
}

/** One reason a character suits this world or doesn't. */
export interface FitReason {
  rule: RuleId;
  level: number;
  good: boolean;
  /** How the rule bears on them: liked or disliked, here at this level. */
  why: 'liked-strong' | 'liked' | 'liked-absent' | 'disliked-strong' | 'disliked' | 'disliked-absent';
}

export interface Fit {
  /** Higher is better; around 0 is mixed. */
  score: number;
  verdict: 'good' | 'mixed' | 'hard';
  reasons: FitReason[];
}

/**
 * How well a character fits a world, from its rules alone: a liked rule helps
 * more the stronger it is and is a loss when absent; a disliked rule hurts when
 * Strong or worse, and is a relief when absent.
 */
export function fitOf(id: CharacterId, ctx: Pick<RuleCtx, 'rules' | 'levels'>): Fit {
  const c = CHARACTERS[id];
  const reasons: FitReason[] = [];
  let score = 0;
  for (const rule of c.likes) {
    const lv = levelOf(ctx, rule);
    if (lv === 0) {
      score -= 1;
      reasons.push({ rule, level: lv, good: false, why: 'liked-absent' });
    } else if (lv >= 3) {
      score += 2;
      reasons.push({ rule, level: lv, good: true, why: 'liked-strong' });
    } else {
      score += 1;
      reasons.push({ rule, level: lv, good: true, why: 'liked' });
    }
  }
  for (const rule of c.dislikes) {
    const lv = levelOf(ctx, rule);
    if (lv === 0) {
      score += 1;
      reasons.push({ rule, level: lv, good: true, why: 'disliked-absent' });
    } else if (lv >= 3) {
      score -= 2;
      reasons.push({ rule, level: lv, good: false, why: 'disliked-strong' });
    } else if (lv === 2) {
      reasons.push({ rule, level: lv, good: false, why: 'disliked' });
    }
  }
  // Strongest reasons first.
  const weight = (r: FitReason) => (r.why.endsWith('strong') ? 0 : r.why.endsWith('absent') ? 1 : 2);
  reasons.sort((a, b) => weight(a) - weight(b));
  return { score, verdict: score >= 2 ? 'good' : score <= -1 ? 'hard' : 'mixed', reasons };
}
