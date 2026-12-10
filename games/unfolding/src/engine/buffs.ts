/**
 * Temporary buffs (I-17, Phil 2026-12-09: "its own feature", found in any world). A buff lasts a
 * number of turns and changes the hero's numbers while it lasts. The first source is three new
 * potion types (Might, Stoneskin, Regeneration) in the world's potion mix, so a world where one
 * is common is a place to stock up; other sources (rooms, shrines, foes) can add buffs later.
 *
 * Numbers live here while the feature is new. Words: copy/world-text.ts (POTION_WORDS) and
 * copy/buff-text.ts.
 */
import type { Derived } from '../rules/ctx.ts';
import type { Player } from './types.ts';
import { SYNERGY, synergyOn } from './synergies.ts';

export const BUFF_IDS = ['might', 'stoneskin', 'regeneration'] as const;
export type BuffId = (typeof BUFF_IDS)[number];

export const BUFFS = {
  /** How long a buff lasts, in turns. */
  turns: { might: 30, stoneskin: 30, regeneration: 30 } as Record<BuffId, number>,
  /** Might: attack ×this. */
  might: 1.5,
  /** Stoneskin: defence +this. */
  stoneskin: 3,
  /** Regeneration: 1 HP back every this many turns. */
  regenEvery: 2,
  /** Bet 022: drinking a buff you already have adds its turns, up to this many times its length. */
  stackCap: 2,
};

/** Is this buff running? */
export function hasBuff(p: Player, id: BuffId): boolean {
  return (p.buffs?.[id] ?? 0) > 0;
}

/** How long this hero's buff lasts when drunk (bet 022: Brewer, a Scholar's last longer). */
export function buffTurns(p: Player, id: BuffId): number {
  const brewer = SYNERGY.on && p.character === 'scholar';
  return brewer ? Math.round(BUFFS.turns[id] * SYNERGY.brewer) : BUFFS.turns[id];
}

/**
 * Start a buff. Bet 022: drinking one you already have adds its turns to what is left, up to
 * `stackCap` times its length; the effect itself never doubles.
 */
export function giveBuff(p: Player, id: BuffId) {
  const full = buffTurns(p, id);
  const b = (p.buffs ??= {});
  b[id] = Math.min(full * BUFFS.stackCap, (b[id] ?? 0) + full);
}

/** What running buffs do to the numbers (called last in derive). */
export function buffDerive(d: Derived, p: Player) {
  // Bet 022: Battle Fury, a Fighter's Might hits harder.
  if (hasBuff(p, 'might')) d.attack = Math.ceil(d.attack * (synergyOn(p, 'battleFury') ? SYNERGY.battleFury : BUFFS.might));
  if (hasBuff(p, 'stoneskin')) d.defense += BUFFS.stoneskin;
}

/**
 * One turn passes: Regeneration heals, every buff counts down. Returns the buffs that just ran
 * out (for the log). `maxHp`: the hero's max HP now.
 */
export function tickBuffs(p: Player, turn: number, maxHp: number): BuffId[] {
  if (!p.buffs) return [];
  // Bet 022: Deep Mending heals every turn, Herbalist heals more each time.
  const every = synergyOn(p, 'deepMending') ? SYNERGY.deepMending : BUFFS.regenEvery;
  const heal = synergyOn(p, 'herbalist') ? SYNERGY.herbalist : 1;
  if (hasBuff(p, 'regeneration') && turn % every === 0 && p.hp > 0 && p.hp < maxHp) p.hp = Math.min(maxHp, p.hp + heal);
  const ended: BuffId[] = [];
  for (const id of BUFF_IDS) {
    const left = p.buffs[id];
    if (!left) continue;
    if (left <= 1) {
      delete p.buffs[id];
      ended.push(id);
    } else p.buffs[id] = left - 1;
  }
  return ended;
}
