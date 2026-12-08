/**
 * Words for the starting characters and play styles (bet 004). Behaviour lives
 * in rules/characters.ts.
 */
import type { RuleId } from '../engine/types.ts';
import { TRAIT, type CharacterId, type Fit, type FitReason, type StyleId } from '../rules/characters.ts';
import { plus, times } from './numbers.ts';

const { fighter: F, lamplighter: L, forager: G, scholar: S } = TRAIT;

export interface CharacterWords {
  name: string;
  /** Stats and trait in one short line. */
  blurb: string;
  /** What the trait does with each rule it cares about. */
  rules: Partial<Record<RuleId, string>>;
}

export const CHARACTER_WORDS: Record<CharacterId, CharacterWords> = {
  fighter: {
    name: 'Fighter',
    blurb: `STR 5 · AGI 2 · VIT 3. Wears heavy gear, hits hard; clanks in the dark, hunger ${times(F.appetite)}.`,
    rules: {
      weight: 'heavy gear sits easy on STR 5',
      durability: `keeps a weapon sharp (${plus(F.forge)} damage)`,
      darkness: `too loud to sneak, sight ${plus(-F.sightLoss)}`,
      hunger: `hunger ${times(F.appetite)}`,
    },
  },
  lamplighter: {
    name: 'Lamplighter',
    blurb: 'STR 2 · AGI 5 · VIT 3. Quick, carries a lamp; heavy gear is too much for them.',
    rules: {
      darkness: `lamp: sight ${plus(L.sight)}, sneak attack multiplier ${plus(L.sneak)}`,
      weight: 'STR 2 struggles with heavy gear',
    },
  },
  forager: {
    name: 'Forager',
    blurb: 'STR 3 · AGI 3 · VIT 4. Hardy, lives off the land; no head for spells.',
    rules: {
      hunger: `hunger ${times(G.appetite)}, regeneration ${times(1 / G.regenEvery)}`,
      arcana: `max HP ${plus(-G.arcanaHp)} extra`,
    },
  },
  scholar: {
    name: 'Scholar',
    blurb: `STR 2 · AGI 4 · VIT 4. Book-learned: mana ${times(S.mana)}, Arcana's HP cost ${times(S.arcanaHpCost)}.`,
    rules: {
      arcana: `mana ${times(S.mana)}; Arcana's HP cost ${times(S.arcanaHpCost)}`,
      weight: 'STR 2 struggles with heavy gear',
      peril: 'weak blows when every fight is deadly',
    },
  },
};

export const STYLE_WORDS: Record<StyleId, { name: string; line: string }> = {
  cautious: { name: 'Cautious', line: 'Heals early, runs for the stairs when hurt.' },
  balanced: { name: 'Balanced', line: 'Explores every room, heals when low.' },
  bold: { name: 'Bold', line: 'Heals late, heads straight down from depth 3.' },
};

export const FIT_WORDS: Record<Fit['verdict'], string> = { good: 'Good fit', mixed: 'Mixed', hard: 'Hard here' };

/** One reason as a short phrase: "Darkness 3: the lamp sees 2 further". */
export function reasonLine(id: CharacterId, r: FitReason, ruleName: (id: RuleId) => string): string {
  const name = ruleName(r.rule);
  const what = CHARACTER_WORDS[id].rules[r.rule] ?? '';
  if (r.why === 'liked-absent') return `No ${name}: their knack is wasted`;
  if (r.why === 'disliked-absent') return `No ${name}: one less worry`;
  return `${name} ${r.level}: ${what}`;
}
