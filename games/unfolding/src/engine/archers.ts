/**
 * Monsters that shoot back (bet 017's "not yet", the parked Volley skirmishers in a world of
 * variables). Some goblins carry a bow: an archer shoots the hero from a few tiles off along a
 * clear line, and fights up close like any goblin once the hero reaches it. It doesn't run away.
 *
 * Tagged when a floor is filled, on a random stream of its own, so every floor's other contents
 * stay as they were. The numbers live here while the slice is open. Words: copy/archer-text.ts.
 */
export const ARCHERS = {
  /** Share of the goblins on a floor that are archers. */
  share: 0.2,
  /** From this floor down. */
  fromDepth: 2,
  /** Tiles an archer shoots (it needs a clear line and to see the hero). */
  range: 5,
  /** A shot hits with the goblin's attack × this (a bow hits softer than a blade up close). */
  dmg: 0.6,
};
