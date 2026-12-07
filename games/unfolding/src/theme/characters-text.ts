/**
 * Words for the starting characters and play styles (bet 004). Behaviour lives
 * in rules/characters.ts.
 */
import type { RuleId } from '../engine/types.ts';
import { LEVEL_NAME } from '../rules/dials.ts';
import type { CharacterId, Fit, FitReason, StyleId } from '../rules/characters.ts';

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
    blurb: 'STR 5 · AGI 2 · VIT 3. Wears heavy gear, hits hard; clanks in the dark, eats for two.',
    rules: {
      weight: 'heavy gear sits easy on STR 5',
      durability: 'keeps a weapon sharp (+1 damage)',
      darkness: 'too loud to sneak, sees 1 less',
      hunger: 'gets hungry half again as fast',
    },
  },
  lamplighter: {
    name: 'Lamplighter',
    blurb: 'STR 2 · AGI 5 · VIT 3. Quick, carries a lamp; heavy gear is too much for them.',
    rules: {
      darkness: 'the lamp sees 2 further, and they sneak better',
      weight: 'STR 2 struggles with heavy gear',
    },
  },
  forager: {
    name: 'Forager',
    blurb: 'STR 3 · AGI 3 · VIT 4. Hardy, lives off the land; no head for spells.',
    rules: {
      hunger: 'hungers half as fast, heals twice as often',
      arcana: 'spells cost them 2 more HP',
    },
  },
  scholar: {
    name: 'Scholar',
    blurb: 'STR 2 · AGI 4 · VIT 4. Book-learned: half again the mana, spells cost half the HP.',
    rules: {
      arcana: 'half again the mana; spells cost half the HP',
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

/** One reason as a short phrase: "Darkness Strong: the lamp sees 2 further". */
export function reasonLine(id: CharacterId, r: FitReason, ruleName: (id: RuleId) => string): string {
  const name = ruleName(r.rule);
  const what = CHARACTER_WORDS[id].rules[r.rule] ?? '';
  if (r.why === 'liked-absent') return `No ${name}: their knack is wasted`;
  if (r.why === 'disliked-absent') return `No ${name}: one less worry`;
  return `${name} ${LEVEL_NAME[r.level]}: ${what}`;
}
