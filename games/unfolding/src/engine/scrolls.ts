/**
 * Bet 015: scrolls, read once (NetHack-style). Five to start: Enchant Weapon, Enchant Armour,
 * Teleportation, Magic Mapping, Light; then Identify (names every unknown potion and scroll in the
 * pack, and shows curses on carried gear); then Insight (bet 026: names two of the world's hidden
 * scales). Worlds of variables only; they lie about on their own
 * random stream, so every floor's other contents stay as they were.
 *
 * The numbers live here, not in BALANCE, while the bet is open (a Kill deletes this file).
 * Player-facing words: copy/scrolls-text.ts. Reading them: Game.read (engine/game.ts).
 */
import { T_WALL, type Floor } from './types.ts';
import { hashSeed, Rng } from './rng.ts';

export const SCROLL_IDS = ['enchantWeapon', 'enchantArmour', 'teleport', 'mapping', 'light', 'identify', 'insight'] as const;
export type ScrollId = (typeof SCROLL_IDS)[number];

export const SCROLLS = {
  /** Chance a floor (2 and down) has one scroll lying on it, and the chance of a second. */
  perFloor: [0.6, 0.25] as [number, number],
  /** Relative odds of each kind, like NetHack's: enchants and teleport commonest. */
  weights: { enchantWeapon: 3, enchantArmour: 3, teleport: 2, mapping: 2, light: 2, identify: 2, insight: 2 } as Record<ScrollId, number>,
  /** Bet 026: Insight names this many of the world's least-known scales outright. */
  insight: 2,
  /** Enchant Weapon / Armour: attack or defence +this on what you wield or wear. */
  enchant: 1,
  /** Light: sight +this many tiles, for this many turns. */
  lightSight: 3,
  lightTurns: 100,
  /** Teleportation lands at least this many steps (straight-line) from where you read it. */
  teleportMin: 8,
  /** What a merchant asks: like a potion. */
  price: [12, 3] as [number, number],
};

/** Magic Mapping: every open tile on the floor, and the walls that touch one, become explored. */
export function mapFloor(f: Floor): number {
  let n = 0;
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const i = y * f.w + x;
      if (f.explored[i]) continue;
      let show = f.tiles[i] !== T_WALL;
      for (let dy = -1; dy <= 1 && !show; dy++)
        for (let dx = -1; dx <= 1 && !show; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < f.w && ny < f.h && f.tiles[ny * f.w + nx] !== T_WALL) show = true;
        }
      if (show) {
        f.explored[i] = 1;
        n++;
      }
    }
  return n;
}

/** Share of a floor's open tiles already explored (the bot reads Mapping on a fresh floor). */
export function exploredShare(f: Floor): number {
  let open = 0;
  let seen = 0;
  for (let i = 0; i < f.tiles.length; i++) {
    if (f.tiles[i] === T_WALL) continue;
    open++;
    if (f.explored[i]) seen++;
  }
  return open ? seen / open : 1;
}

/**
 * Slice 2 (I-09): this world's label for each scroll kind, shuffled from `labels` on the
 * world's own stream, so two worlds rarely share a label for the same scroll.
 */
export function scrollLabels(seed: number, labels: readonly string[]): Record<ScrollId, string> {
  const rng = new Rng(hashSeed(seed, 'scroll-labels'));
  const pool = [...labels];
  rng.shuffle(pool);
  return Object.fromEntries(SCROLL_IDS.map((id, i) => [id, pool[i]])) as Record<ScrollId, string>;
}

/** A scroll item's kind, from its key ('scroll:light'), or null for anything else. */
export function scrollIdOf(item: { key?: string; kind?: string }): ScrollId | null {
  if (!item.key?.startsWith('scroll:')) return null;
  const id = item.key.slice(7);
  return (SCROLL_IDS as readonly string[]).includes(id) ? (id as ScrollId) : null;
}

/**
 * Slice 3 (I-09): this world's look for each potion type, shuffled on its own stream like the
 * scroll labels. Lives here with them so a Kill of unknown items is one place.
 */
export function potionLooks<P extends string>(seed: number, ids: readonly P[], looks: readonly string[]): Record<P, string> {
  const rng = new Rng(hashSeed(seed, 'potion-looks'));
  const pool = [...looks];
  rng.shuffle(pool);
  return Object.fromEntries(ids.map((id, i) => [id, pool[i]])) as Record<P, string>;
}
