/**
 * Hunger status (UI, Phil 2026-12-10): the satiety chip's hover text and the two warnings.
 * Plain numbers, no word levels. Log lines are second person; the log retells them about the
 * character when the AI plays (copy/voice.ts). Thresholds live in ui/hunger.ts.
 */
import { fill } from './fill.ts';

export const HUNGER_WORDS = {
  /** Hover / screen-reader text on the satiety chip. */
  chip: 'Satiety {n}/{max}. Below {low} you stop healing; at 0 you starve and lose HP.',
  /** Crossing below the "low" line (healing stops). */
  low: 'You are getting hungry: satiety {n}. You stop healing until you eat.',
  /** Crossing below the "near starving" line. */
  near: 'You are close to starving: satiety {n}. Eat now!',
};

export function hungerChip(n: number, max: number, low: number): string {
  return fill(HUNGER_WORDS.chip, { n, max, low });
}

export function hungerWarning(kind: 'low' | 'near', n: number): string {
  return fill(HUNGER_WORDS[kind], { n });
}
