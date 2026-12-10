/**
 * I-36 / I-28: worlds come from a pool of offers (Phil, 2026-12-10): "the worlds are
 * randomly presented to the user as options to explore from a pool. They should be a mix of
 * varied difficulties, centered around the average experience of the party. Completing
 * worlds and quests unlock opportunities to explore new worlds that get added to the pool."
 *
 * An offer is a seed and a difficulty. The difficulty is a plain number: the hero level the
 * world suits. Difficulty 1 is today's game; each step above makes its foes one floor deeper
 * (stronger, and worth more XP). The player never picks the tier: the board offers a spread
 * around the party's average level.
 *
 * The board starts with STARTING offers. Taking one removes it. A world taken from the board
 * adds PER_WIN new offers when its hero wins (its quest done) and PER_END when it ends any
 * other way, up to MAX on the board. The board never drops below MIN, so the game never locks.
 *
 * No DOM and no words here (words live in src/copy, offer prose in src/story).
 */
import { hashSeed, Rng } from './rng.ts';
import type { KV } from './world.ts';

export const POOL = {
  /** Offers on a first visit. */
  starting: 3,
  /** The board never has fewer than this (taking the last one brings a new one). */
  min: 1,
  /** ...nor more than this. */
  max: 5,
  /** New offers when a world taken from the board is won. */
  perWin: 2,
  /** New offers when it ends any other way (the hero fell or left). */
  perEnd: 1,
  /** A batch of offers spreads around the party's level by these steps, in this order (shuffled). */
  batch: [0, 1, -1, 2],
  /** One new offer's step from the party's level, weighted. */
  single: [
    [-1, 1],
    [0, 2],
    [1, 2],
    [2, 1],
  ] as [number, number][],
  /** Difficulty runs from 1 to this. */
  top: 12,
  /** Each difficulty step makes foes this many floors deeper (difficulty 1: none). */
  floorsPerStep: 1,
};

export interface Offer {
  id: string;
  seed: number;
  /** The hero level this world suits, 1 to POOL.top. */
  difficulty: number;
}

interface PoolState {
  offers: Offer[];
  /** Worlds made from offers whose story hasn't ended yet (ids). */
  taken: string[];
  /** Offers drawn so far: the next offer's seed comes from this and `seed`. */
  drawn: number;
  seed: number;
}

const POOL_KEY = 'unfolding.pool.v1';

/** Foes in a world of this difficulty are made this many floors deeper. */
export function deeperFor(difficulty: number | undefined): number {
  return Math.max(0, Math.round(((difficulty ?? 1) - 1) * POOL.floorsPerStep));
}

/** The party's level: the average level of every hero still alive, rounded; 1 with none. */
export function partyLevel(levels: readonly number[]): number {
  if (!levels.length) return 1;
  return Math.max(1, Math.round(levels.reduce((a, b) => a + b, 0) / levels.length));
}

const clampD = (d: number) => Math.max(1, Math.min(POOL.top, Math.round(d)));

/** The board of offered worlds, saved per browser. */
export class Pool {
  constructor(private kv: KV) {}

  private read(): PoolState | null {
    try {
      const s = JSON.parse(this.kv.getItem(POOL_KEY) ?? 'null');
      if (s && Array.isArray(s.offers)) {
        return {
          offers: s.offers.filter((o: Offer) => o && typeof o.id === 'string' && Number.isFinite(o.seed) && Number.isFinite(o.difficulty)),
          taken: Array.isArray(s.taken) ? s.taken.filter((x: unknown) => typeof x === 'string') : [],
          drawn: Number(s.drawn) || 0,
          seed: Number(s.seed) >>> 0,
        };
      }
    } catch {
      /* fall through */
    }
    return null;
  }

  private write(s: PoolState) {
    try {
      this.kv.setItem(POOL_KEY, JSON.stringify(s));
    } catch {
      /* private mode: the board lasts this visit */
    }
  }

  private draw(s: PoolState, difficulty: number): Offer {
    const seed = hashSeed(s.seed, 'offer', s.drawn) >>> 0;
    s.drawn += 1;
    return { id: `o${s.drawn}-${seed.toString(36)}`, seed, difficulty: clampD(difficulty) };
  }

  /** Add `n` offers around `level`: a batch of 2+ spreads (POOL.batch), one alone is weighted (POOL.single). */
  private add(s: PoolState, n: number, level: number) {
    const rng = new Rng(hashSeed(s.seed, 'steps', s.drawn));
    const room = Math.max(0, POOL.max - s.offers.length);
    n = Math.min(n, room);
    const steps = n > 1 ? rng.shuffle([...POOL.batch]).slice(0, n) : n === 1 ? [rng.weighted(POOL.single)] : [];
    while (steps.length < n) steps.push(rng.weighted(POOL.single));
    for (const st of steps) s.offers.push(this.draw(s, level + st));
  }

  /** The board as it stands, first visit's offers made around `level`. */
  offers(level = 1, seed = Date.now()): Offer[] {
    let s = this.read();
    if (!s) {
      s = { offers: [], taken: [], drawn: 0, seed: seed >>> 0 };
      this.add(s, POOL.starting, level);
      this.write(s);
    }
    return s.offers.map((o) => ({ ...o }));
  }

  offer(id: string): Offer | null {
    return this.read()?.offers.find((o) => o.id === id) ?? null;
  }

  /**
   * The player took an offer: it leaves the board and its world (`worldId`) is followed until
   * its story ends. Taking the last one brings a new one (POOL.min).
   */
  take(id: string, worldId: string, level = 1): Offer | null {
    const s = this.read();
    const o = s?.offers.find((x) => x.id === id);
    if (!s || !o) return null;
    s.offers = s.offers.filter((x) => x !== o);
    if (!s.taken.includes(worldId)) s.taken.push(worldId);
    if (s.offers.length < POOL.min) this.add(s, POOL.min - s.offers.length, level);
    this.write(s);
    return o;
  }

  /** Was this world made from an offer, and still going? */
  follows(worldId: string): boolean {
    return !!this.read()?.taken.includes(worldId);
  }

  /**
   * A world made from an offer has ended (won or not): new offers join the board around the
   * party's level now. Each world counts once. Returns how many offers it added.
   */
  ended(worldId: string, won: boolean, level: number): number {
    const s = this.read();
    if (!s || !s.taken.includes(worldId)) return 0;
    s.taken = s.taken.filter((x) => x !== worldId);
    const before = s.offers.length;
    this.add(s, won ? POOL.perWin : POOL.perEnd, level);
    if (s.offers.length < POOL.min) this.add(s, POOL.min - s.offers.length, level);
    this.write(s);
    return s.offers.length - before;
  }

  /** A world made from an offer was thrown away before it began: its offer goes back on the board. */
  giveBack(offer: Offer, worldId: string) {
    const s = this.read();
    if (!s) return;
    s.taken = s.taken.filter((x) => x !== worldId);
    if (!s.offers.some((o) => o.id === offer.id)) s.offers.unshift({ ...offer });
    s.offers = s.offers.slice(0, POOL.max);
    this.write(s);
  }

  /** Start over: a fresh board on the next look. */
  clear() {
    this.kv.removeItem(POOL_KEY);
  }
}
