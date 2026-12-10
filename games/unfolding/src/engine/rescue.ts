/**
 * Bet 030 (I-37): a fallen hero's things stay in the world. When a hero falls, everything they
 * carried (wielded, worn, slung, the pack and their gold) drops on the tile where they fell. A
 * hero from the roster can rejoin that world (Game.rejoin: from floor 1, the floors as the last
 * hero left them) or a visitor can step in through its portal, and pick those things up to use
 * there. Only a winner's one pick ever leaves a world (bet 025's CARRY, bet 029's depot).
 *
 * Looters: some rats and goblins pick up things lying near them, a fallen hero's first, and drop
 * all of it when they die. So a rescuer races them to the pile. The numbers live here while the
 * bet is open. Words: copy/rescue-text.ts.
 */
import type { FloorItem, Item, Monster, MonsterKind, RunState } from './types.ts';

export const RESCUE = {
  /** Kinds that can be looters. */
  kinds: ['rat', 'goblin'] as MonsterKind[],
  /** Share of those (not bosses, archers or the hunter) that are looters. */
  share: 0.25,
  /** Tiles a looter will walk (by path) to reach a thing on the floor. */
  reach: 8,
  /** A fallen hero's things draw looters from this much farther (the smell of a fresh grave). */
  fallenReach: 12,
  /** Things one looter can carry. */
  carry: 4,
};

/** Is this a fallen hero's thing? */
export function isFallen(it: Item | null | undefined): boolean {
  return !!it?.fallen;
}

/** A fallen hero's things lying on this floor. */
export function fallenItems(run: RunState): FloorItem[] {
  return run.items.filter((fi) => isFallen(fi.item));
}

/** A fallen hero's things carried by looters on this floor (each looter once). */
export function lootersWithFallen(run: RunState): Monster[] {
  return run.monsters.filter((m) => m.loot?.some(isFallen));
}

/** Can this looter pick up more? */
export function hasRoom(m: Monster): boolean {
  return !!m.looter && (m.loot?.length ?? 0) < RESCUE.carry;
}

/** What a hero drops where they fall: a copy of each thing, tagged with whose it was, depot tag gone. */
export function fallenDrop(it: Item, name: string): Item {
  const { depot: _tag, ...rest } = it;
  return { ...rest, fallen: name };
}

/**
 * The fallen hero's things still in this run, on any floor: lying on the floor or carried by a
 * looter. For the AI and the UI (a rescuer's "still out there" count).
 */
export function fallenLeft(run: RunState): number {
  let n = 0;
  const count = (items: FloorItem[], monsters: Monster[]) => {
    n += items.filter((fi) => isFallen(fi.item)).length;
    for (const m of monsters) n += m.loot?.filter(isFallen).length ?? 0;
  };
  count(run.items, run.monsters);
  for (const f of Object.values(run.visited ?? {})) count(f.items, f.monsters);
  return n;
}
