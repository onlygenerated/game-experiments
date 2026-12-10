/**
 * Bet 021: the words for throwing (darts, javelins, fire flasks). Numbers in engine/throwing.ts.
 * Log lines are second person ("you"); the log retells them about the character when the AI
 * plays (copy/voice.ts).
 */
import { THROWING, THROWN } from '../engine/throwing.ts';
import type { Item } from '../engine/types.ts';
import { fill } from './fill.ts';

/** Index for index with engine/throwing.ts THROWN. `one`: a single one; `many`: the stack. */
export const THROWN_WORDS: { one: string; many: string; does: string }[] = [
  { one: 'Dart', many: 'Darts', does: 'Lands where it stops; walk over it to pick it up' },
  { one: 'Javelin', many: 'Javelins', does: 'Lands where it stops; walk over it to pick it up' },
  { one: 'Fire flask', many: 'Fire flasks', does: `Bursts where it stops, burning every monster within ${THROWN[2].burst} tile; never burns you` },
];

const indexOf = (item: Pick<Item, 'key'>) => Number(item.key?.split(':')[1] ?? 0);
const words = (item: Pick<Item, 'key'>) => THROWN_WORDS[indexOf(item)] ?? THROWN_WORDS[0];

/** The stack's plain name ("Darts", or "Dart" for one). */
export function thrownName(item: Pick<Item, 'key' | 'amount'>): string {
  return (item.amount ?? 1) === 1 ? words(item).one : words(item).many;
}

/** The stack's label in the pack and on the floor: "Darts ×6". */
export function thrownLabel(item: Pick<Item, 'key' | 'amount'>): string {
  return `${thrownName(item)} ×${item.amount ?? 1}`;
}

/** What one throw is called in a hit or miss line ("dart", "javelin", "fire flask"). */
export function throwWord(item: Pick<Item, 'key'>): string {
  return words(item).one.toLowerCase();
}

/** The pack's facts for a stack: damage, range, what happens after. */
export function thrownFacts(item: Item, dmgNow: number): string[] {
  const def = THROWN[indexOf(item)] ?? THROWN[0];
  return [`Throw ${dmgNow}`, `Range ${item.range ?? def.range}`, words(item).does, `+1 damage every ${THROWING.levelsPerDmg} levels`];
}

/** The pack's button to throw one at the nearest foe in reach. */
export const THROW_LABEL = 'Throw';

/** Log lines for throwing ({shot}: dart, javelin, fire flask). Hits and misses use ranged-text's lines. */
export const THROW_MESSAGES = {
  none: 'Nothing in reach to throw at.',
  burst: 'The {shot} bursts into flame.',
  back: 'You pick up {n} {item}.',
} as const;

export function throwMessage(id: keyof typeof THROW_MESSAGES, vars: { shot?: string; n?: number; item?: string } = {}): string {
  return fill(THROW_MESSAGES[id], { shot: vars.shot ?? '', n: String(vars.n ?? ''), item: (vars.item ?? '').toLowerCase() });
}

/** Aiming a throw (UI): the Look card's button, and the Controls line for the key. */
export const THROW_AIM = {
  button: (name: string) => `Throw ${name.toLowerCase()} here`,
  keyHelp: { keys: 't · Tab', does: 'Throw: pick a target (Tab jumps to the next monster in reach, Enter or f throws)' },
};
