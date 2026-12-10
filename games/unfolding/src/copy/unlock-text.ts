/**
 * I-20: the words for world unlocks and heroes coming home. Behaviour lives in
 * engine/unlocks.ts (the track) and engine/roster.ts (wins and what a hero carries).
 */
import type { Unlock } from '../engine/unlocks.ts';
import { fill } from './fill.ts';
import { FAMILY_WORDS, FLAG_WORDS, SETTING_WORDS } from './world-text.ts';

export const UNLOCK_WORDS = {
  /** The Heroes page section. */
  title: 'Unlocks',
  note: 'Each world you win opens one new thing for the worlds you make after it.',
  none: 'Nothing yet. Win a world to open the first.',
  next: 'Next win opens: {what}',
  wins: { one: '1 world won', many: '{n} worlds won' },
  /** The mark on home's Heroes button while something new is unshown. */
  fresh: 'New',
  /** On the page, beside each unlock not seen before. */
  freshTag: 'new',
  /** The win screen. */
  home: '{name} returns to your heroes at level {level}.',
  /** What they bring back (the one-item rule, Phil 2026-12-10). */
  keep: { one: 'Bring one thing home', many: 'Bring {n} things home' },
  keepNote: 'Everything else stays behind. You can change this on their page until they set off again.',
  keepNone: 'They come home empty-handed.',
  /** On a hero's page. */
  brings: 'Brings to their next world',
  opened: 'Unlocked: {what}',
} as const;

/** One unlock as a short line: "A new hero joins your roster", "Slimes can rule a world". */
export function unlockLine(u: Unlock): string {
  switch (u.kind) {
    case 'recruit':
      return 'A new hero joins your roster';
    case 'build':
      return 'You can build your own heroes';
    case 'family':
      return fill('Monsters: {name} appear in new worlds', { name: FAMILY_WORDS[u.id] });
    case 'setting':
      return fill('Setting: {name} worlds', { name: SETTING_WORDS[u.id] });
    case 'flag':
      return fill('Twist: {name} can appear in new worlds', { name: FLAG_WORDS[u.id].name });
  }
}

/** "1 world won", "3 worlds won". */
export function winsLine(n: number): string {
  return n === 1 ? UNLOCK_WORDS.wins.one : fill(UNLOCK_WORDS.wins.many, { n });
}

/** "Next win opens: Setting: Crypt worlds". */
export function nextLine(u: Unlock): string {
  return fill(UNLOCK_WORDS.next, { what: unlockLine(u) });
}

/** The win screen: the hero heads home to the roster at their level. */
export function homeLine(name: string, level: number): string {
  return fill(UNLOCK_WORDS.home, { name, level });
}

/** "Bring one thing home", "Bring 2 things home". */
export function keepHead(limit: number): string {
  return limit === 1 ? UNLOCK_WORDS.keep.one : fill(UNLOCK_WORDS.keep.many, { n: limit });
}

/** The win screen: "Unlocked: Setting: Crypt worlds". */
export function openedLine(u: Unlock): string {
  return fill(UNLOCK_WORDS.opened, { what: unlockLine(u) });
}
