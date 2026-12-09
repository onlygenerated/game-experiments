/**
 * Bet 013, highlights speed (I-11): live worlds race through quiet stretches and
 * drop to a watchable pace for the moments that matter: a foe in sight, a boss,
 * a rare find, a special room, a merchant, a new floor, a hurt hero, a decision.
 * Reads the game only (no engine changes). Tunables are in HIGHLIGHTS.
 */
import type { Game } from '../engine/game.ts';

export const HIGHLIGHTS = {
  /** Milliseconds per tick while highlighting: the 2× Watch pace. */
  ms: 220,
  /** Moves per tick through a quiet stretch (about 36 moves a second). */
  quietSteps: 8,
  /** Ticks to stay at watch pace after the interesting thing has passed, so it doesn't flicker. */
  hold: 4,
  /** Turns a new floor counts as interesting after arriving. */
  newFloorTurns: 3,
  /** A hit that takes this share of max HP or more is worth watching. */
  bigHit: 0.15,
};

/** Why a moment is worth watching, in a word or two for the live tile. */
export type Highlight = 'fight' | 'boss' | 'find' | 'room' | 'merchant' | 'new floor' | 'hurt' | 'decision';

/** Per-world memory between moves: where the hero was and how healthy. */
export interface PaceMemo {
  depth: number;
  arrivedTurn: number;
  hp: number;
  /** Ticks left at watch pace. */
  hold: number;
  /** The latest reason, while slowed. */
  why: Highlight | null;
  /** Depths where the special room and the merchant were already shown (once per floor each). */
  roomAt: number;
  shopAt: number;
}

export function newPace(game: Game): PaceMemo {
  return { depth: game.run.depth, arrivedTurn: game.run.turn, hp: game.run.player.hp, hold: 0, why: null, roomAt: 0, shopAt: 0 };
}

/** What makes this moment worth watching, or null for a quiet stretch. Updates the memo. */
export function highlightOf(game: Game, memo: PaceMemo): Highlight | null {
  const run = game.run;
  const p = run.player;
  let why: Highlight | null = null;
  if (run.depth !== memo.depth) {
    memo.depth = run.depth;
    memo.arrivedTurn = run.turn;
  }
  const hit = memo.hp - p.hp;
  memo.hp = p.hp;
  if (run.pending) why = 'decision';
  else if (game.bossInSight()) why = 'boss';
  else if (run.monsters.some((m) => m.hp > 0 && game.isVisible(m.x, m.y))) why = 'fight';
  else if (hit >= Math.max(1, game.stats.maxHp * HIGHLIGHTS.bigHit)) why = 'hurt';
  else if (game.rareInSight().length) why = 'find';
  else if (memo.roomAt !== run.depth && game.specialRoomHere()) {
    why = 'room';
    memo.roomAt = run.depth;
  } else if (memo.shopAt !== run.depth && run.floor.merchant && game.isVisible(run.floor.merchant.pos.x, run.floor.merchant.pos.y)) {
    why = 'merchant';
    memo.shopAt = run.depth;
  }
  else if (run.turn - memo.arrivedTurn < HIGHLIGHTS.newFloorTurns) why = 'new floor';
  return why;
}

/**
 * How many moves this world takes this tick: one while something is worth
 * watching (and for a few ticks after), many through a quiet stretch.
 */
export function movesThisTick(game: Game, memo: PaceMemo): number {
  const why = highlightOf(game, memo);
  if (why) {
    memo.why = why;
    memo.hold = HIGHLIGHTS.hold;
    return 1;
  }
  if (memo.hold > 0) {
    memo.hold--;
    return 1;
  }
  memo.why = null;
  return HIGHLIGHTS.quietSteps;
}
