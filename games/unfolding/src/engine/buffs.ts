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
};

/** Is this buff running? */
export function hasBuff(p: Player, id: BuffId): boolean {
  return (p.buffs?.[id] ?? 0) > 0;
}

/** Start (or refresh) a buff: it runs its full length again, never stacking. */
export function giveBuff(p: Player, id: BuffId) {
  (p.buffs ??= {})[id] = BUFFS.turns[id];
}

/** What running buffs do to the numbers (called last in derive). */
export function buffDerive(d: Derived, p: Player) {
  if (hasBuff(p, 'might')) d.attack = Math.ceil(d.attack * BUFFS.might);
  if (hasBuff(p, 'stoneskin')) d.defense += BUFFS.stoneskin;
}

/**
 * One turn passes: Regeneration heals, every buff counts down. Returns the buffs that just ran
 * out (for the log). `maxHp`: the hero's max HP now.
 */
export function tickBuffs(p: Player, turn: number, maxHp: number): BuffId[] {
  if (!p.buffs) return [];
  if (hasBuff(p, 'regeneration') && turn % BUFFS.regenEvery === 0 && p.hp > 0 && p.hp < maxHp) p.hp += 1;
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
