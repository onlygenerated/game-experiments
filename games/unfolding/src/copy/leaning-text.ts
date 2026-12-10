/**
 * Bet 026: the Hero step's "Thrives with" and "Struggles with" lines (in place of fit badges).
 * Interface words, so they stay in the Copy stream; the teller's story lives in src/story.
 */
import { CHARACTERS, type CharacterId } from '../rules/characters.ts';
import type { ScaleId } from '../rules/world-model.ts';
import { fill } from './fill.ts';

/**
 * What each end of a scale means to a hero, in a few words, for the Hero step's "Thrives with" and
 * "Struggles with" (in place of fit badges): you match these against the story.
 */
export const SCALE_END_SHORT: Record<ScaleId, { high: string; low: string }> = {
  density: { high: 'crowds of monsters', low: 'empty halls' },
  toughness: { high: 'tough monsters', low: 'weak monsters' },
  ramp: { high: 'steep deep floors', low: 'gentle deep floors' },
  aggression: { high: 'monsters that hunt hard', low: 'monsters that keep away' },
  abundance: { high: 'plenty of loot', low: 'little loot' },
  weapons: { high: 'many weapons', low: 'few weapons' },
  armour: { high: 'much armour', low: 'little armour' },
  potions: { high: 'many potions', low: 'few potions' },
  food: { high: 'lots of food', low: 'little food' },
  appetite: { high: 'fast hunger', low: 'slow hunger' },
  light: { high: 'bright floors', low: 'dark floors' },
  growth: { high: 'fast learning', low: 'slow learning' },
  magic: { high: 'enchanted gear', low: 'plain gear' },
};

export const LEANING_WORDS = { thrives: 'Thrives with {list}.', struggles: 'Struggles with {list}.' } as const;

/** "Thrives with many weapons, much armour." and "Struggles with dark floors, fast hunger." */
export function leaningLines(id: CharacterId): string[] {
  const c = CHARACTERS[id];
  const list = (ps: typeof c.likes) => ps.map((p) => SCALE_END_SHORT[p.scale][p.end]).join(', ');
  return [c.likes.length && fill(LEANING_WORDS.thrives, { list: list(c.likes) }), c.dislikes.length && fill(LEANING_WORDS.struggles, { list: list(c.dislikes) })].filter(
    (l): l is string => !!l,
  );
}
