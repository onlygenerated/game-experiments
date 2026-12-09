/**
 * The note at the top of the Pack after you use something from it, so you see what
 * happened without closing the pack to read the log.
 */
import type { Item } from '../engine/types.ts';

/** The verb for what you just did with it. */
export const USED_VERB: Partial<Record<Item['kind'], string>> = { potion: 'Drank', scroll: 'Read', food: 'Ate' };

/** "Read: Scroll of Light". `name` is the item's name now, so an unknown scroll or potion shows what it turned out to be. */
export function usedTitle(kind: Item['kind'], name: string): string {
  const verb = USED_VERB[kind];
  return verb ? `${verb}: ${name}` : name;
}
