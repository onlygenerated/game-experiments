/**
 * I-25 floor log: the words for "Floors seen" on a world's page and in About this world.
 * One line per floor reached: its type, then what a hero saw there, in Phil's shape
 * "3: Maze. shop, larder, boss". Only what was seen is ever named (engine `World.floorLog`).
 */
import type { Crumb, FloorNote } from '../engine/types.ts';
import { FLOOR_TYPE_WORDS, SPECIAL_WORDS } from './world-text.ts';
import { wardLogWord } from './flag-text.ts';

export const FLOOR_LOG_WORDS = {
  title: 'Floors seen',
  /** Under the title: what the list is. */
  note: 'One line per floor reached, with what was seen there.',
  empty: 'No floors reached yet.',
  nothing: 'nothing of note',
  here: 'hero here',
  shop: 'shop',
  boss: 'boss',
  bossSlain: 'boss slain',
  portal: 'portal',
  relic: 'the relic',
  hard: 'hard floor',
  bottom: 'the bottom',
} as const;

/** One floor's line, split for layout: "3", "Maze", "shop, larder, boss". */
export function floorLogLine(depth: number, n: FloorNote): { floor: string; type: string; found: string } {
  const W = FLOOR_LOG_WORDS;
  const found = [
    n.bottom && W.bottom,
    n.hard && W.hard,
    n.shop && W.shop,
    n.room && SPECIAL_WORDS[n.room].name.toLowerCase(),
    n.boss && (n.boss === 'slain' ? W.bossSlain : W.boss),
    n.ward && wardLogWord(n.ward),
    n.portal && W.portal,
    n.relic && W.relic,
  ].filter((s): s is string => !!s);
  return {
    floor: String(depth),
    type: n.type ? FLOOR_TYPE_WORDS[n.type].name : '',
    found: found.length ? found.join(', ') : W.nothing,
  };
}

/** The whole line as plain text: "3: Maze. shop, larder, boss". */
export function floorLogText(depth: number, n: FloorNote): string {
  const l = floorLogLine(depth, n);
  return `${l.floor}: ${l.type ? `${l.type}. ` : ''}${l.found}`;
}

/** B-27 breadcrumb list: the landmarks a hero has walked up to, newest first. */
export const TRAIL_WORDS = {
  title: 'Recent landmarks',
  empty: 'No landmarks visited yet.',
  floor: 'floor',
  kind: { shop: 'shop', stairs: 'stairs', portal: 'portal', relic: 'the relic' },
} as const;

/** One crumb as plain text: "stairs, floor 3". */
export function trailText(c: Crumb): string {
  const name = c.kind in TRAIL_WORDS.kind ? TRAIL_WORDS.kind[c.kind as keyof typeof TRAIL_WORDS.kind] : SPECIAL_WORDS[c.kind as keyof typeof SPECIAL_WORDS].name.toLowerCase();
  return `${name}, ${TRAIL_WORDS.floor} ${c.depth}`;
}
