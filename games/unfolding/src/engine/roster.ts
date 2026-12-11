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
import { CARRY, keepScore, Unlocks, type Unlock } from './unlocks.ts';
import { Depot, returnAll, takeFromDepot, takesLeft } from './depot.ts';

/**
 * I-20: what a hero brings home from a world they won, for their next world: their level
 * and stats, everything they carried out (`haul`), and which of it they keep (`keep`, at
 * most CARRY.items(level) of it).
 */
export interface HeroKit {
  level: number;
  xp: number;
  str: number;
  agi: number;
  vit: number;
  haul?: Item[];
  /** Indexes into the haul. Absent: the AI's pick. */
  keep?: number[];
  /**
   * Bet 029: the depot entries the kept things went into. While none has been taken out,
   * changing the pick swaps them; once one has, the pick is settled.
   */
  banked?: string[];
  /** Before the one-item rule (PR 122): what they wore and carried. Read into the haul. */
  weapon?: Item | null;
  armor?: Item | null;
  bow?: Item | null;
  inventory?: Item[];
  gold?: number;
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
/** How many heroes a first visit starts with. */
export const STARTERS = 4;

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
    // Bet 030: another hero has rejoined the world this one fell in.
    if (run?.recover?.heroId === hero.id) ended = { state: 'fell', world: w.name, depth: run.recover.depth };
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

/** What a winner carries out of a world: level, stats and everything they had on them. */
export function kitOf(p: Player): HeroKit {
  const haul = [p.weapon, p.armor, p.bow, ...p.inventory].filter((x): x is Item => !!x).map((x) => structuredClone(x));
  return { level: p.level, xp: p.xp, str: p.str, agi: p.agi, vit: p.vit, haul };
}

/** Everything a winner carried out (older kits: their worn gear and pack). */
export function haulOf(k: HeroKit): Item[] {
  return k.haul ?? [k.weapon, k.armor, k.bow, ...(k.inventory ?? [])].filter((x): x is Item => !!x);
}

/** How many things this kit's hero may bring back. */
export function keepLimit(k: HeroKit): number {
  return Math.max(0, CARRY.items(k.level));
}

/** Which of the haul they bring back: the player's pick, else the AI's (the best by keepScore). */
export function keptOf(k: HeroKit): number[] {
  const haul = haulOf(k);
  const limit = keepLimit(k);
  const picked = (k.keep ?? []).filter((i) => i >= 0 && i < haul.length).slice(0, limit);
  if (k.keep) return picked;
  return haul
    .map((it, i) => [i, keepScore(it)] as const)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, limit)
    .map(([i]) => i);
}

export class Roster {
  kv: KV;
  unlocks: Unlocks;
  /** Bet 029: the shared depot every hero banks into and takes from. */
  depot: Depot;
  constructor(kv: KV, now?: () => number) {
    this.kv = kv;
    this.unlocks = new Unlocks(kv);
    this.depot = new Depot(kv, now);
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

  /**
   * Can this hero's pick of what to bring home still change? Yes until any of it is taken out
   * of the depot (bet 029).
   */
  canRepick(h: RosterHero): boolean {
    if (!h.kit || !haulOf(h.kit).length) return false;
    const free = new Set(this.depot.free().map((e) => e.id));
    return (h.kit.banked ?? []).every((d) => free.has(d));
  }

  /**
   * Bring item `index` of a returning hero's haul. With a limit of one it replaces the pick;
   * with more it toggles, up to the limit. What they bring sits in the depot (bet 029), so a
   * new pick swaps it there, until someone takes it out.
   */
  keep(id: string, index: number) {
    this.write(
      this.heroes().map((h) => {
        if (h.id !== id || !h.kit) return h;
        const limit = keepLimit(h.kit);
        if (index < 0 || index >= haulOf(h.kit).length || limit < 1 || !this.canRepick(h)) return h;
        const now = keptOf(h.kit);
        const keep = limit === 1 ? [index] : now.includes(index) ? now.filter((i) => i !== index) : [...now, index].slice(-limit);
        const kit = { ...h.kit, keep };
        if (!h.kit.banked) return { ...h, kit };
        this.depot.drop(h.kit.banked);
        return { ...h, kit: this.bankKit(h, kit) };
      }),
    );
  }

  /** Bet 029: put a winner's pick into the depot; the kit remembers where it went. */
  private bankKit(h: RosterHero, kit: HeroKit, world?: { id: string; world: string }): HeroKit {
    const last = world ?? winsOf(h).at(-1) ?? { id: '', world: '' };
    const haul = haulOf(kit);
    const banked = this.depot.bank(
      keptOf(kit).map((i) => haul[i]),
      { heroId: h.id, hero: h.name, worldId: last.id, world: last.world },
    );
    return { ...kit, banked };
  }

  /** Take a hero off the roster for good. */
  remove(id: string) {
    this.write(this.heroes().filter((h) => h.id !== id));
  }

  /** Start over: no heroes and no unlocks, then the four starters again. */
  reset(seed: number) {
    this.write([]);
    this.unlocks.clear();
    this.depot.clear();
    this.kv.removeItem(SEEDED_KEY);
    this.seedStarters(seed);
  }

  /**
   * The four starters, once per browser: between them every race and every character once
   * (Phil, 2026-12-11). Races are shuffled and dealt to the characters in order.
   */
  seedStarters(seed: number) {
    if (this.kv.getItem(SEEDED_KEY)) return;
    const rng = new Rng(hashSeed(seed, 'starters'));
    const names = [...PREMISES[DEFAULT_PREMISE].naming.heirs];
    const races = rng.shuffle([...RACE_IDS]);
    const characters = rng.shuffle([...CHARACTER_IDS]);
    for (let i = 0; i < STARTERS; i++) {
      const race = races[i % races.length];
      const character = characters[i % characters.length];
      const name = names.splice(rng.int(0, names.length - 1), 1)[0];
      this.add(name, character, seed + i, false, race);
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
    // Bet 030: a hero who fell in a world another hero has since rejoined.
    if (!h.fell && run.recover?.heroId === h.id) return { ...h, fell: { world: w.name, depth: run.recover.depth } };
    if (run.player.heroId !== h.id || h.fell) return h;
    if (run.won) {
      const wins = winsOf(h);
      // An old save's `won` names the world only: match it by name, once.
      if (wins.some((x) => x.id === w.id || (!x.id && x.world === w.name))) {
        if (h.wins) return h;
        won?.(w.id);
        const { won: _old, ...rest } = h;
        return { ...rest, wins: [{ id: w.id, world: w.name }], kit: this.bankKit(h, kitOf(run.player), { id: w.id, world: w.name }) };
      }
      won?.(w.id);
      const { won: _old, ...rest } = h;
      return { ...rest, wins: [...wins, { id: w.id, world: w.name }], kit: this.bankKit(h, kitOf(run.player), { id: w.id, world: w.name }) };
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
    return this.stampAll(worlds, runs, store);
  }

  /**
   * A world was won and its run is about to be cleared from the store (a won run isn't kept,
   * bet 005): stamp the win from the run itself first, so the hero comes home with their pick
   * banked in the depot and the win counts for unlocks. Without this the run is gone before
   * any sync sees it (the depot stayed empty, Phil 2026-12-11).
   */
  comeHome(world: World, run: RunState, store: Store): Unlock[] {
    if (!run.won || !run.player.heroId) return [];
    return this.stampAll([world], new Map([[world.id, run]]), store);
  }

  private stampAll(worlds: World[], runs: Map<string, RunState | null>, store: Store): Unlock[] {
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
      // Bet 029: a winner from before the depot banks their pick now.
      if (s.kit && !s.kit.banked && !s.fell) s = { ...s, kit: this.bankKit(s, s.kit) };
      if (s !== h) changed = true;
      return s;
    });
    if (changed) this.write(all);
    this.depot.settle(store);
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
 * (name, character, their id), at their level (I-20). Anything the last hero took from the
 * depot goes back first. Bet 029: what they brought home sits in the shared depot; they take
 * it back by default (if it's still there and the depot limit allows), and the Hero step can
 * swap it for anything else in the depot. Returns false once the run has started.
 */
export function assignHero(game: Game, hero: RosterHero, depot?: Depot): boolean {
  if (game.run.turn !== 0 || game.run.over) return false;
  const p = game.run.player;
  if (depot) returnAll(game, depot);
  asBuilt(p);
  if (!game.chooseCharacter(hero.character, hero.race ?? 'human')) return false;
  p.name = hero.name;
  p.heroId = hero.id;
  const k = hero.kit;
  if (k && CARRY.level) Object.assign(p, { level: k.level, xp: k.xp, str: k.str, agi: k.agi, vit: k.vit });
  if (k && depot) for (const id of k.banked ?? []) if (takesLeft(game) > 0) takeFromDepot(game, depot, id);
  const d = game.stats;
  p.hp = d.maxHp;
  p.mana = d.maxMana;
  return true;
}

/** Back to a hero not yet on the roster (Build a new hero): the run's hero loses the id and anything a roster hero brought. */
export function unassignHero(game: Game, depot?: Depot) {
  if (game.run.turn !== 0) return;
  const p = game.run.player;
  if (!p.heroId) return;
  if (depot) returnAll(game, depot);
  delete p.heroId;
  asBuilt(p);
  if (p.character) game.chooseCharacter(p.character);
}
