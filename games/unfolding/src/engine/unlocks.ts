/**
 * I-20 (Next up 2): world unlocks and hero reuse. Finishing a world counts once, for the
 * whole browser, and each world won opens the next thing on the unlock track for every
 * later world: a new hero for the roster, a monster family, a setting, a harder twist.
 * Things still on the track are locked: new worlds don't roll them (worlds made before
 * keep what they have, and the simulator and tests roll everything).
 *
 * The track and what a hero carries home are plain lists here, to change in one place.
 * No player-visible words: those live in copy/unlock-text.ts.
 */
import type { MonsterKind } from './types.ts';
import type { KV } from './world.ts';
import type { FlagId, SettingId } from '../rules/world-model.ts';

/** One step of the track. A recruit is a new hero who joins the roster. */
export type Unlock = { kind: 'recruit' } | { kind: 'family'; id: MonsterKind } | { kind: 'setting'; id: SettingId } | { kind: 'flag'; id: FlagId };

/**
 * What each world won opens, in order: the first win opens UNLOCK_TRACK[0], and so on.
 * Past the end, every win brings a recruit. Reorder or trim freely: locks come from here.
 */
export const UNLOCK_TRACK: Unlock[] = [
  { kind: 'recruit' },
  { kind: 'family', id: 'slime' },
  { kind: 'setting', id: 'crypt' },
  { kind: 'flag', id: 'hunted' },
  { kind: 'recruit' },
  { kind: 'setting', id: 'fortress' },
  { kind: 'flag', id: 'locked-stairs' },
];

/**
 * What a hero who wins a world brings back to the roster for their next world (defaults
 * picked 2026-12-10, Phil to confirm). `level`: level, XP and the stat points they earned.
 * `gear`: weapon, armour, ranged weapon, pack and gold. Off: they start the next world as built.
 * A hero who falls is gone either way.
 */
export const CARRY = { level: true, gear: true };

/** What new worlds can't roll yet. */
export interface Locks {
  families: MonsterKind[];
  settings: SettingId[];
  flags: FlagId[];
}

export const NO_LOCKS: Locks = { families: [], settings: [], flags: [] };

/** The track's step for the `n`th world won (0-based). */
export function unlockAt(n: number): Unlock {
  return UNLOCK_TRACK[n] ?? { kind: 'recruit' };
}

/** What stays locked after `wins` worlds won. */
export function locksAfter(wins: number): Locks {
  const locks: Locks = { families: [], settings: [], flags: [] };
  for (const u of UNLOCK_TRACK.slice(wins)) {
    if (u.kind === 'family') locks.families.push(u.id);
    else if (u.kind === 'setting') locks.settings.push(u.id);
    else if (u.kind === 'flag') locks.flags.push(u.id);
  }
  return locks;
}

const UNLOCKS_KEY = 'unfolding.unlocks.v1';

interface UnlockState {
  /** Ids of worlds won, in the order they were first seen won. Each counts once. */
  won: string[];
  /** How many of those wins the player has been shown (the "new" mark on home). */
  seen: number;
}

/** The browser's unlocks: worlds won so far, and what they opened. */
export class Unlocks {
  constructor(private kv: KV) {}

  private read(): UnlockState {
    try {
      const s = JSON.parse(this.kv.getItem(UNLOCKS_KEY) ?? 'null');
      if (s && Array.isArray(s.won)) return { won: s.won.filter((x: unknown) => typeof x === 'string'), seen: Number(s.seen) || 0 };
    } catch {
      /* fall through */
    }
    return { won: [], seen: 0 };
  }

  private write(s: UnlockState) {
    try {
      this.kv.setItem(UNLOCKS_KEY, JSON.stringify(s));
    } catch {
      /* private mode: unlocks last this visit */
    }
  }

  get wins(): number {
    return this.read().won.length;
  }

  /** Every unlock earned so far, oldest first. */
  earned(): Unlock[] {
    return Array.from({ length: this.wins }, (_, i) => unlockAt(i));
  }

  /** Earned but not shown yet. */
  fresh(): Unlock[] {
    const s = this.read();
    return this.earned().slice(Math.min(s.seen, s.won.length));
  }

  /** Start over (Heroes page): no wins, nothing unlocked. */
  clear() {
    this.kv.removeItem(UNLOCKS_KEY);
  }

  markSeen() {
    const s = this.read();
    if (s.seen !== s.won.length) this.write({ ...s, seen: s.won.length });
  }

  /** The next thing a win opens. */
  next(): Unlock {
    return unlockAt(this.wins);
  }

  locks(): Locks {
    return locksAfter(this.wins);
  }

  /**
   * World `worldId` was won. Returns what it opened, or null if it was already counted.
   */
  record(worldId: string): Unlock | null {
    const s = this.read();
    if (s.won.includes(worldId)) return null;
    const u = unlockAt(s.won.length);
    this.write({ ...s, won: [...s.won, worldId] });
    return u;
  }
}
