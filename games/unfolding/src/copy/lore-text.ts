/**
 * Bet 026 slice 2 (I-26): words for a world's scales as they become known in play.
 * How knowledge grows lives in rules/lore.ts; the numbers in BALANCE.lore.
 */
import { BALANCE } from '../engine/balance.ts';
import { OUTLIER_HIGH, OUTLIER_LOW, type ScaleId } from '../rules/world-model.ts';
import { teachersOf, type LoreSignal } from '../rules/lore.ts';
import { fill } from './fill.ts';
import { SCALE_WORDS } from './world-text.ts';

const L = BALANCE.lore;

export const LORE_WORDS = {
  /** Heading over the scales on the world page and in About this world. */
  title: 'What heroes have learned',
  /** A scale nobody has learned anything about. */
  unknown: '?',
  /** A range: "40–85". */
  range: '{lo}–{hi}',
  /** Under the list. */
  how: `Each scale narrows as heroes run into what shows it, and is known once the bar closes. A character learns the scales they care about ${L.own}x as fast. Every level gained teaches every scale.`,
  /** Before the list of what teaches a scale: "Learned from monsters seen, blows taken". */
  from: 'Learned from {list}',
  /** Nothing learned yet. */
  none: 'Nothing yet. Send a hero in.',
  /** Log line when a scale becomes known. */
  learned: "This world's {scale} is known now: {value} ({word}).",
  /** Bet 026: a Scholar arriving in a world. */
  scholarReads: 'You read the signs of this world.',
  /** The word for a known value between 25 and 75. */
  normal: 'normal',
} as const;

/** The word for a known value: the scale's end word past 25 or 75, else "normal". */
export function loreWord(scale: ScaleId, value: number): string {
  const w = SCALE_WORDS[scale];
  return value < OUTLIER_LOW ? w.low : value > OUTLIER_HIGH ? w.high : LORE_WORDS.normal;
}

export function loreRange(lo: number, hi: number): string {
  return fill(LORE_WORDS.range, { lo, hi });
}

export function loreLearned(scale: ScaleId, value: number): string {
  return fill(LORE_WORDS.learned, { scale: SCALE_WORDS[scale].name, value, word: loreWord(scale, value) });
}

/** What each thing a hero runs into is called in "Learned from ...". */
export const LORE_SIGNAL_WORDS: Record<LoreSignal, string> = {
  floor: 'new floors',
  monster: 'monsters seen',
  hurt: 'blows taken',
  kill: 'kills',
  item: 'items seen',
  weapon: 'weapons seen',
  armour: 'armour seen',
  potion: 'potions seen',
  food: 'food seen',
  enchanted: 'enchanted gear seen',
  hungry: 'hunger',
  level: 'levels gained',
};

/** "Learned from monsters seen, blows taken" for one scale. */
export function loreFrom(scale: ScaleId): string {
  return fill(LORE_WORDS.from, { list: teachersOf(scale).map((k) => LORE_SIGNAL_WORDS[k]).join(', ') });
}
