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
 * A hero whose world you forget before they fall or win returns to the roster as they set
 * off. I-20 (world unlocks and hero reuse): a hero who wins a world comes back to the roster
 * with what they earned there (engine/unlocks.ts CARRY says what), and the win opens the
 * next unlock for every later world.
 */
import { hashSeed, Rng } from './rng.ts';
import { DEFAULT_PREMISE, PREMISES } from '../copy/lexicon.ts';
import { CHARACTER_IDS, type CharacterId } from '../rules/characters.ts';
import { RACE_IDS, type RaceId } from '../rules/races.ts';
import type { Game } from './game.ts';
import type { KV, Store } from './world.ts';
import type { Item, Player, RunState, World } from './types.ts';
import { CARRY, Unlocks, type Unlock } from './unlocks.ts';

/** I-20: what a hero brings home from a world they won, for their next world. */
export interface HeroKit {
  level: number;
  xp: number;
  str: number;
  agi: number;
  vit: number;
  weapon: Item | null;
  armor: Item | null;
  bow: Item | null;
  inventory: Item[];
  gold: number;
}

export interface RosterHero {
  id: string;
  name: string;
  character: CharacterId;
  /** Bet 027: the hero's race. Absent (heroes from before races): Human. */
  race?: RaceId;
  created: number;
  /** Stamped once seen: the hero fell in this world (gone for good). */
  fell?: { world: string; depth: number };
  /** Before I-20: the hero won this world and waited. Read as the first of `wins`. */
  won?: { world: string };
  /** I-20: the worlds this hero won (ids and names), oldest first. They come back free after each. */
  wins?: { id: string; world: string }[];
  /** I-20: what they carry into their next world, from their last win. */
  kit?: HeroKit;
  /** I-20: joined as an unlock (a recruit), not built or a starter. */
  recruit?: boolean;
}

/** Where a hero is now. */
export type HeroWhere =
  | { state: 'free' }
  /** Assigned to a world, not set off yet. */
  | { state: 'waiting'; worldId: string; world: string }
  /** On the way down in a world. */
  | { state: 'out'; worldId: string; world: string; depth: number; level: number }
  | { state: 'fell'; world: string; depth: number };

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
  let ended: HeroWhere | null = null;
  for (const w of worlds) {
    const run = runOf(w.id);
    if (!run || run.player.heroId !== hero.id) continue;
    // I-20: a win brings the hero home to the roster.
    if (run.won) continue;
    else if (run.over && !run.left) ended = { state: 'fell', world: w.name, depth: run.depth };
    else if (run.over) continue; // left through a portal: they are in another world (or nowhere, if it was forgotten)
    else if (run.turn === 0) {
      if (holds(w.id)) return { state: 'waiting', worldId: w.id, world: w.name };
    } else return { state: 'out', worldId: w.id, world: w.name, depth: run.depth, level: run.player.level };
  }
  return ended ?? { state: 'free' };
}

/** The worlds a hero has won, old saves' single `won` included. */
export function winsOf(h: RosterHero): { id: string; world: string }[] {
  return h.wins ?? (h.won ? [{ id: '', world: h.won.world }] : []);
}

/** What a winner carries home, by CARRY. */
export function kitOf(p: Player): HeroKit {
  return {
    level: p.level,
    xp: p.xp,
    str: p.str,
    agi: p.agi,
    vit: p.vit,
    weapon: p.weapon ? structuredClone(p.weapon) : null,
    armor: p.armor ? structuredClone(p.armor) : null,
    bow: p.bow ? structuredClone(p.bow) : null,
    inventory: structuredClone(p.inventory),
    gold: p.gold,
  };
}

export class Roster {
  kv: KV;
  unlocks: Unlocks;
  constructor(kv: KV) {
    this.kv = kv;
    this.unlocks = new Unlocks(kv);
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
  add(name: string, character: CharacterId, seed = Date.now(), recruit = false, race: RaceId = 'human'): RosterHero {
    const hero: RosterHero = { id: newId(new Rng(hashSeed(seed, 'hero', this.heroes().length))), name: name.slice(0, 24), character, race, created: Date.now(), ...(recruit ? { recruit: true } : {}) };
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

  /** Start over: no heroes and no unlocks, then the four starters again. */
  reset(seed: number) {
    this.write([]);
    this.unlocks.clear();
    this.kv.removeItem(SEEDED_KEY);
    this.seedStarters(seed);
  }

  /** The four starters, one of each character, once per browser. */
  seedStarters(seed: number) {
    if (this.kv.getItem(SEEDED_KEY)) return;
    const rng = new Rng(hashSeed(seed, 'starters'));
    const names = [...PREMISES[DEFAULT_PREMISE].naming.heirs];
    // Bet 027: each starter gets a race at random (its own draw, so the names stay as they were).
    const races = new Rng(hashSeed(seed, 'starter-races'));
    for (const character of CHARACTER_IDS) {
      const name = names.splice(rng.int(0, names.length - 1), 1)[0];
      this.add(name, character, seed + CHARACTER_IDS.indexOf(character), false, races.pick(RACE_IDS));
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
      const hero = this.add(p.name, p.character, w.seed, false, p.race ?? 'human');
      p.heroId = hero.id;
      const fresh = this.heroes().map((h) => (h.id === hero.id ? this.stamp(h, w, run) : h));
      this.write(fresh);
      store.saveRun(run);
    }
  }

  /**
   * A fall or a win seen in `run` stays on the hero. A win (I-20) is added to their wins
   * once, with what they carry home; `won` reports a win newly seen.
   */
  private stamp(h: RosterHero, w: World, run: RunState, won?: (worldId: string) => void): RosterHero {
    if (run.player.heroId !== h.id || h.fell) return h;
    if (run.won) {
      const wins = winsOf(h);
      // An old save's `won` names the world only: match it by name, once.
      if (wins.some((x) => x.id === w.id || (!x.id && x.world === w.name))) {
        if (h.wins) return h;
        won?.(w.id);
        const { won: _old, ...rest } = h;
        return { ...rest, wins: [{ id: w.id, world: w.name }], kit: kitOf(run.player) };
      }
      won?.(w.id);
      const { won: _old, ...rest } = h;
      return { ...rest, wins: [...wins, { id: w.id, world: w.name }], kit: kitOf(run.player) };
    }
    if (run.over && !run.left) return { ...h, fell: { world: w.name, depth: run.depth } };
    return h;
  }

  /**
   * Stamp every fall and win the saved runs show. Call before listing heroes. Each world
   * won counts once for unlocks (I-20); a recruit joins the roster as theirs is opened.
   * Returns what this call unlocked.
   */
  sync(store: Store): Unlock[] {
    const worlds = store.worlds();
    const runs = new Map(worlds.map((w) => [w.id, store.run(w.id)] as const));
    let changed = false;
    const opened: Unlock[] = [];
    const recordWin = (worldId: string) => {
      const u = this.unlocks.record(worldId);
      if (u) opened.push(u);
    };
    const all = this.heroes().map((h) => {
      let s = h;
      for (const w of worlds) {
        const run = runs.get(w.id);
        if (!run) continue;
        s = this.stamp(s, w, run, recordWin);
        if (s.fell) break;
      }
      if (s !== h) changed = true;
      return s;
    });
    if (changed) this.write(all);
    for (const u of opened) if (u.kind === 'recruit') this.recruit(store.worlds().length + this.heroes().length);
    return opened;
  }

  /**
   * I-20: a recruit joins: the character the roster has fewest of (living heroes), with a
   * classic name nobody on the roster has.
   */
  recruit(seed: number): RosterHero {
    const all = this.heroes();
    const rng = new Rng(hashSeed(seed, 'recruit', all.length));
    const count = (c: CharacterId) => all.filter((h) => h.character === c && !h.fell).length;
    const fewest = Math.min(...CHARACTER_IDS.map(count));
    const character = rng.pick(CHARACTER_IDS.filter((c) => count(c) === fewest));
    const taken = new Set(all.map((h) => h.name));
    const names = PREMISES[DEFAULT_PREMISE].naming.heirs.filter((n) => !taken.has(n));
    const name = names.length ? rng.pick(names) : `${rng.pick([...PREMISES[DEFAULT_PREMISE].naming.heirs])} ${all.length + 1}`;
    return this.add(name, character, seed, true, rng.pick(RACE_IDS));
  }

  /** Each hero with where they are now, in the order they joined. */
  list(store: Store, holds: (worldId: string) => boolean = () => true): { hero: RosterHero; where: HeroWhere }[] {
    const worlds = store.worlds();
    const runs = new Map(worlds.map((w) => [w.id, store.run(w.id)] as const));
    return this.heroes().map((hero) => ({ hero, where: whereIs(hero, worlds, (id) => runs.get(id) ?? null, holds) }));
  }
}

/** A hero as built: level 1, nothing carried (before their character's stats go on). */
function asBuilt(p: Player) {
  p.level = 1;
  p.xp = 0;
  p.weapon = null;
  p.armor = null;
  p.bow = null;
  p.inventory = [];
  p.gold = 0;
}

/**
 * Send a roster hero into a world whose run hasn't started: the run's hero becomes them
 * (name, character, their id), with what they brought home from their last win (I-20,
 * by CARRY). Returns false once the run has started.
 */
export function assignHero(game: Game, hero: RosterHero): boolean {
  if (game.run.turn !== 0 || game.run.over) return false;
  const p = game.run.player;
  asBuilt(p);
  if (!game.chooseCharacter(hero.character, hero.race ?? 'human')) return false;
  p.name = hero.name;
  p.heroId = hero.id;
  const k = hero.kit;
  if (k && CARRY.level) Object.assign(p, { level: k.level, xp: k.xp, str: k.str, agi: k.agi, vit: k.vit });
  if (k && CARRY.gear) Object.assign(p, structuredClone({ weapon: k.weapon, armor: k.armor, bow: k.bow, inventory: k.inventory, gold: k.gold }));
  const d = game.stats;
  p.hp = d.maxHp;
  p.mana = d.maxMana;
  return true;
}

/** Back to a hero not yet on the roster (Build a new hero): the run's hero loses the id and anything a roster hero brought. */
export function unassignHero(game: Game) {
  if (game.run.turn !== 0) return;
  const p = game.run.player;
  if (!p.heroId) return;
  delete p.heroId;
  asBuilt(p);
  if (p.character) game.chooseCharacter(p.character);
}
