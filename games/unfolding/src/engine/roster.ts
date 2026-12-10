/**
 * Bet 024 (I-27, I-29): a roster of heroes. Heroes live outside worlds: you build one (or
 * start with the four starters), then assign a hero to a world instead of building a new
 * hero with every world. A world still has one hero at a time.
 *
 * The roster keeps who each hero is (name, character). Where a hero is right now is read
 * from the saved runs: a run's player carries `heroId` (through portals too), so the roster
 * never has to be told when a hero moves. A fall or a win is stamped on the roster entry the
 * first time it is seen, so forgetting that world later doesn't bring the hero back.
 *
 * Simplest defaults (Phil's open questions in I-28/I-29, asked in the bet): a hero assigned
 * to a world starts it as built (level 1, nothing carried); a hero whose world you forget
 * before they fall or win returns to the roster as built. A hero who wins waits for bet
 * I-20 (world unlocks and hero reuse), which brings them back with what they earned.
 */
import { hashSeed, Rng } from './rng.ts';
import { DEFAULT_PREMISE, PREMISES } from '../copy/lexicon.ts';
import { CHARACTER_IDS, type CharacterId } from '../rules/characters.ts';
import type { Game } from './game.ts';
import type { KV, Store } from './world.ts';
import type { RunState, World } from './types.ts';

export interface RosterHero {
  id: string;
  name: string;
  character: CharacterId;
  created: number;
  /** Stamped once seen: the hero fell in this world (gone for good). */
  fell?: { world: string; depth: number };
  /** Stamped once seen: the hero won this world. Waits for I-20 to come back. */
  won?: { world: string };
}

/** Where a hero is now. */
export type HeroWhere =
  | { state: 'free' }
  /** Assigned to a world, not set off yet. */
  | { state: 'waiting'; worldId: string; world: string }
  /** On the way down in a world. */
  | { state: 'out'; worldId: string; world: string; depth: number; level: number }
  | { state: 'fell'; world: string; depth: number }
  | { state: 'won'; world: string };

const ROSTER_KEY = 'unfolding.roster.v1';
/** Set once the four starters have been handed out (they come once per browser). */
const SEEDED_KEY = 'unfolding.roster.seeded.v1';

/** A fresh hero id, unique enough for one browser's saves. */
function newId(rng: Rng): string {
  return `h${Date.now().toString(36)}${rng.int(0, 0xffffff).toString(36)}`;
}

/**
 * Where `hero` is, from the saved worlds and runs. `holds(worldId)` says whether a world
 * keeps a hero that hasn't set off (the UI: only approved worlds do; a half-built one doesn't).
 */
export function whereIs(hero: RosterHero, worlds: World[], runOf: (worldId: string) => RunState | null, holds: (worldId: string) => boolean = () => true): HeroWhere {
  if (hero.fell) return { state: 'fell', world: hero.fell.world, depth: hero.fell.depth };
  if (hero.won) return { state: 'won', world: hero.won.world };
  let ended: HeroWhere | null = null;
  for (const w of worlds) {
    const run = runOf(w.id);
    if (!run || run.player.heroId !== hero.id) continue;
    if (run.won) ended = { state: 'won', world: w.name };
    else if (run.over && !run.left) ended = { state: 'fell', world: w.name, depth: run.depth };
    else if (run.over) continue; // left through a portal: they are in another world (or nowhere, if it was forgotten)
    else if (run.turn === 0) {
      if (holds(w.id)) return { state: 'waiting', worldId: w.id, world: w.name };
    } else return { state: 'out', worldId: w.id, world: w.name, depth: run.depth, level: run.player.level };
  }
  return ended ?? { state: 'free' };
}

export class Roster {
  kv: KV;
  constructor(kv: KV) {
    this.kv = kv;
  }

  heroes(): RosterHero[] {
    try {
      const all = JSON.parse(this.kv.getItem(ROSTER_KEY) ?? '[]');
      return Array.isArray(all) ? (all as RosterHero[]).filter((h) => h && h.id && CHARACTER_IDS.includes(h.character)) : [];
    } catch {
      return [];
    }
  }

  hero(id: string): RosterHero | null {
    return this.heroes().find((h) => h.id === id) ?? null;
  }

  private write(all: RosterHero[]) {
    try {
      this.kv.setItem(ROSTER_KEY, JSON.stringify(all));
    } catch {
      /* private mode: the roster lasts this visit */
    }
  }

  /** Add a hero (newest last, the order they joined). */
  add(name: string, character: CharacterId, seed = Date.now()): RosterHero {
    const hero: RosterHero = { id: newId(new Rng(hashSeed(seed, 'hero', this.heroes().length))), name: name.slice(0, 24), character, created: Date.now() };
    this.write([...this.heroes(), hero]);
    return hero;
  }

  /** Change a hero's name (the Hero step's name box). */
  rename(id: string, name: string) {
    this.write(this.heroes().map((h) => (h.id === id ? { ...h, name: name.slice(0, 24) } : h)));
  }

  /** Take a hero off the roster for good. */
  remove(id: string) {
    this.write(this.heroes().filter((h) => h.id !== id));
  }

  /** Start over: no heroes, then the four starters again. */
  reset(seed: number) {
    this.write([]);
    this.kv.removeItem(SEEDED_KEY);
    this.seedStarters(seed);
  }

  /** The four starters, one of each character, once per browser. */
  seedStarters(seed: number) {
    if (this.kv.getItem(SEEDED_KEY)) return;
    const rng = new Rng(hashSeed(seed, 'starters'));
    const names = [...PREMISES[DEFAULT_PREMISE].naming.heirs];
    for (const character of CHARACTER_IDS) {
      const name = names.splice(rng.int(0, names.length - 1), 1)[0];
      this.add(name, character, seed + CHARACTER_IDS.indexOf(character));
    }
    try {
      this.kv.setItem(SEEDED_KEY, '1');
    } catch {
      /* private mode */
    }
  }

  /**
   * Heroes built before the roster (a world's run with a character but no hero id) join it,
   * keeping their world. `holds` is the same as whereIs's: only approved worlds count.
   */
  adopt(store: Store, holds: (worldId: string) => boolean) {
    for (const w of store.worlds()) {
      if (!holds(w.id)) continue;
      const run = store.run(w.id);
      const p = run?.player;
      if (!run || !p?.character || p.heroId) continue;
      const hero = this.add(p.name, p.character, w.seed);
      p.heroId = hero.id;
      const fresh = this.heroes().map((h) => (h.id === hero.id ? this.stamp(h, w, run) : h));
      this.write(fresh);
      store.saveRun(run);
    }
  }

  /** A fall or a win seen in `run` stays on the hero. */
  private stamp(h: RosterHero, w: World, run: RunState): RosterHero {
    if (run.player.heroId !== h.id || h.fell || h.won) return h;
    if (run.won) return { ...h, won: { world: w.name } };
    if (run.over && !run.left) return { ...h, fell: { world: w.name, depth: run.depth } };
    return h;
  }

  /** Stamp every fall and win the saved runs show. Call before listing heroes. */
  sync(store: Store) {
    const worlds = store.worlds();
    const runs = new Map(worlds.map((w) => [w.id, store.run(w.id)] as const));
    let changed = false;
    const all = this.heroes().map((h) => {
      for (const w of worlds) {
        const run = runs.get(w.id);
        if (!run) continue;
        const s = this.stamp(h, w, run);
        if (s !== h) {
          changed = true;
          return s;
        }
      }
      return h;
    });
    if (changed) this.write(all);
  }

  /** Each hero with where they are now, in the order they joined. */
  list(store: Store, holds: (worldId: string) => boolean = () => true): { hero: RosterHero; where: HeroWhere }[] {
    const worlds = store.worlds();
    const runs = new Map(worlds.map((w) => [w.id, store.run(w.id)] as const));
    return this.heroes().map((hero) => ({ hero, where: whereIs(hero, worlds, (id) => runs.get(id) ?? null, holds) }));
  }
}

/**
 * Send a roster hero into a world whose run hasn't started: the run's hero becomes them
 * (name, character, their id). Returns false once the run has started.
 */
export function assignHero(game: Game, hero: RosterHero): boolean {
  if (!game.chooseCharacter(hero.character)) return false;
  game.run.player.name = hero.name;
  game.run.player.heroId = hero.id;
  return true;
}

/** Back to a hero not yet on the roster (Build a new hero): the run's hero loses the id. */
export function unassignHero(game: Game) {
  if (game.run.turn !== 0) return;
  delete game.run.player.heroId;
}
