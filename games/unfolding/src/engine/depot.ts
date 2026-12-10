/**
 * Bet 029 (I-32): the shared depot. One store, outside every world, that all heroes share
 * between runs. A hero who wins brings home one thing (CARRY in unlocks.ts) and it goes into
 * the depot; any hero sent to a new world can take things out of it before they set off.
 * The loop: send a hero to "mine" a world, bank what they bring home, send the next hero
 * better equipped.
 *
 * Taking is a hold, not a move, until the hero sets off. A taken thing is copied onto the
 * hero (tagged with its depot id) and its depot entry is marked held for that world. `settle`
 * (called on every roster sync) reads the saved runs: once the run has started the entry is
 * gone into the world (bet 030: dropped where the hero falls, for another hero to use there; back
 * home only as a winner's pick); if the
 * world was forgotten, or its hero no longer has the thing, the entry is free again. So
 * backing out of the Hero step, switching heroes or forgetting a world never loses anything.
 *
 * Room for crafting (I-34, later): each entry keeps the world it came from.
 * No player-visible words here: those live in copy/.
 */
import { canUse } from './flags.ts';
import type { Game } from './game.ts';
import type { Item, Player } from './types.ts';
import type { KV, Store } from './world.ts';

/**
 * How many things a hero may take from the depot into a world (Phil, 2026-12-10: start
 * small, may grow with level, skills or modifiers later). One number to change.
 */
export const DEPOT = {
  take: (_level: number): number => 1,
};

/** Where a banked thing came from: the hero who brought it home and the world they won. */
export interface DepotFrom {
  heroId: string;
  hero: string;
  worldId: string;
  world: string;
}

export interface DepotEntry {
  id: string;
  item: Item;
  from: DepotFrom;
  added: number;
  /** Taken by the hero of this world, who hasn't set off yet. */
  held?: string;
}

const DEPOT_KEY = 'unfolding.depot.v1';

/** Everything a hero has on them: wielded, worn, slung and in the pack. */
function carried(p: Player): Item[] {
  return [p.weapon, p.armor, p.bow, ...p.inventory].filter((x): x is Item => !!x);
}

/** The depot entries this hero's things came from. */
export function takenOn(p: Player): string[] {
  return carried(p)
    .map((it) => it.depot)
    .filter((x): x is string => !!x);
}

/** A thing as it sits in the depot: no tag from an earlier trip. */
function banked(it: Item): Item {
  const { depot: _tag, ...rest } = structuredClone(it);
  return rest;
}

export class Depot {
  constructor(
    private kv: KV,
    private now: () => number = Date.now,
  ) {}

  /** Every entry, oldest first (held ones included). */
  entries(): DepotEntry[] {
    try {
      const all = JSON.parse(this.kv.getItem(DEPOT_KEY) ?? '[]');
      return Array.isArray(all) ? (all as DepotEntry[]).filter((e) => e && e.id && e.item) : [];
    } catch {
      return [];
    }
  }

  /** What any hero can take right now (not held for another world). */
  free(forWorld?: string): DepotEntry[] {
    return this.entries().filter((e) => !e.held || e.held === forWorld);
  }

  entry(id: string): DepotEntry | null {
    return this.entries().find((e) => e.id === id) ?? null;
  }

  private write(all: DepotEntry[]) {
    try {
      this.kv.setItem(DEPOT_KEY, JSON.stringify(all));
    } catch {
      /* private mode: the depot lasts this visit */
    }
  }

  /** Put things a hero brought home into the depot. Returns their entry ids. */
  bank(items: Item[], from: DepotFrom): string[] {
    const all = this.entries();
    const t = this.now();
    const ids: string[] = [];
    for (const it of items) {
      let id = `d${t.toString(36)}${all.length.toString(36)}`;
      while (all.some((e) => e.id === id)) id += 'x';
      all.push({ id, item: banked(it), from, added: t });
      ids.push(id);
    }
    this.write(all);
    return ids;
  }

  /** Take entries out for good (a winner's pick changed before anyone took it). */
  drop(ids: string[]) {
    this.write(this.entries().filter((e) => !ids.includes(e.id)));
  }

  /** Mark an entry held for a world's hero, or free (null). */
  hold(id: string, worldId: string | null) {
    this.write(
      this.entries().map((e) => {
        if (e.id !== id) return e;
        const { held: _h, ...rest } = e;
        return worldId ? { ...rest, held: worldId } : rest;
      }),
    );
  }

  /** Start over: an empty depot. */
  clear() {
    this.kv.removeItem(DEPOT_KEY);
  }

  /**
   * Read the saved runs and resolve every hold: set off -> gone into that world; world
   * forgotten, or its hero no longer has the thing -> free again; not saved yet or still at
   * the start -> still held.
   */
  settle(store: Store) {
    const all = this.entries();
    if (!all.some((e) => e.held)) return;
    const worlds = new Set(store.worlds().map((w) => w.id));
    let changed = false;
    const next: DepotEntry[] = [];
    for (const e of all) {
      if (!e.held) {
        next.push(e);
        continue;
      }
      const run = worlds.has(e.held) ? store.run(e.held) : null;
      if (!worlds.has(e.held)) {
        const { held: _h, ...rest } = e;
        next.push(rest);
        changed = true;
      } else if (!run) next.push(e); // the Hero step, not saved yet
      else if ((run.turn > 0 || run.over) && takenOn(run.player).includes(e.id)) changed = true; // set off with it: it is in that world now
      else if (!takenOn(run.player).includes(e.id)) {
        const { held: _h, ...rest } = e;
        next.push(rest);
        changed = true;
      } else next.push(e);
    }
    if (changed) this.write(next);
  }
}

/** How many more things this world's hero may take from the depot. */
export function takesLeft(game: Game): number {
  const p = game.run.player;
  return Math.max(0, DEPOT.take(p.level) - takenOn(p).length);
}

/** Where a thing goes on a hero: wielded, worn or slung if that slot is empty and they can use it, else the pack. */
export function stow(p: Player, it: Item) {
  const usable = canUse(p, it);
  if (it.kind === 'weapon' && !p.weapon && usable) p.weapon = it;
  else if (it.kind === 'armor' && !p.armor && usable) p.armor = it;
  else if ((it.kind === 'bow' || it.kind === 'staff') && !p.bow && usable) p.bow = it;
  else p.inventory.push(it);
}

/**
 * Before a world's hero sets off: take a depot entry onto them (a copy, tagged, the entry
 * held for this world). False once the run has started, over the limit, or if the entry
 * is gone or held for another world.
 */
export function takeFromDepot(game: Game, depot: Depot, entryId: string): boolean {
  const run = game.run;
  if (run.turn !== 0 || run.over || takesLeft(game) < 1) return false;
  if (takenOn(run.player).includes(entryId)) return false;
  const e = depot.entry(entryId);
  if (!e || (e.held && e.held !== game.world.id)) return false;
  const it: Item = { ...structuredClone(e.item), id: run.nextId++, depot: e.id };
  stow(run.player, it);
  depot.hold(e.id, game.world.id);
  return true;
}

/** Put a taken thing back in the depot (before setting off). */
export function returnToDepot(game: Game, depot: Depot, entryId: string): boolean {
  const run = game.run;
  if (run.turn !== 0 || run.over) return false;
  const p = run.player;
  let found = false;
  if (p.weapon?.depot === entryId) (p.weapon = null), (found = true);
  if (p.armor?.depot === entryId) (p.armor = null), (found = true);
  if (p.bow?.depot === entryId) (p.bow = null), (found = true);
  const before = p.inventory.length;
  p.inventory = p.inventory.filter((it) => it.depot !== entryId);
  if (p.inventory.length !== before) found = true;
  if (found && depot.entry(entryId)?.held === game.world.id) depot.hold(entryId, null);
  return found;
}

/** Put back everything this world's hero took (switching heroes, or starting the hero again). */
export function returnAll(game: Game, depot: Depot) {
  for (const id of takenOn(game.run.player)) returnToDepot(game, depot, id);
}
