/**
 * Bet 006, slice 1: several worlds playing themselves at once. Each lane is one
 * world with its current hero, played by the explorer bot under that run's
 * Orders (the same as Watch). No DOM here, so it can be tested; the dashboard
 * screen is src/ui/dashboard.ts.
 */
import { Game, xpNeeded } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { createWorld, randomSeed, type KV, type Store } from '../engine/world.ts';
import { explorerAction } from '../__tests__/bot.ts';
import { styleOrders, toExplorer, type Orders } from '../sim/batch.ts';
import { CHARACTER_IDS, fitOf, type CharacterId } from '../rules/characters.ts';
import { WatchStats } from './watch-stats.ts';
import type { AskKind } from './autoplay.ts';

/** Slice 3: the decisions a world waits for you on, in words. */
export const ASK_WORDS: Record<AskKind, string> = { levelup: 'a level-up', shrine: 'a rule shrine', schism: 'a schism shrine' };

/** At most this many worlds on the dashboard at once. */
export const MAX_LANES = 4;
/** Lanes save their run about this often while playing (and always when stopped). */
const SAVE_MS = 2000;
/** Which worlds are on the dashboard, in order (saved per browser). */
const LANES_KEY = 'unfolding.dashboard.v1';
/** Running totals per world, kept across heirs (saved per browser). */
const TALLY_KEY = 'unfolding.dashboard.tally.v1';

/** What a world's heirs have done while on the dashboard, added up across heirs. */
export interface Tally {
  kills: number;
  xp: number;
  turns: number;
  /** Heirs whose runs ended here. */
  heirs: number;
}

const ZERO: Tally = { kills: 0, xp: 0, turns: 0, heirs: 0 };

/** All the XP this hero has earned: what each level-up spent, plus what they hold now. */
export function runXp(game: Game): number {
  const p = game.run.player;
  let xp = p.xp;
  for (let l = 1; l < p.level; l++) xp += xpNeeded(l, game.ctx);
  return xp;
}

/** Whether worlds wait for your decisions (saved per browser). */
const ASKS_KEY = 'unfolding.dashboard.asks.v1';

export interface Lane {
  worldId: string;
  game: Game;
  rng: Rng;
  stats: WatchStats;
  running: boolean;
  /** You are looking in on this world: the game screen plays it, so the dashboard leaves it alone. */
  watched: boolean;
  /** Slice 3: the decision this world is waiting on you for, if any. */
  waiting: AskKind | null;
  savedAt: number;
  /** The last thing worth reading from this world's log. */
  last: string;
}

/** The character that fits this world best (first of equals), for a hero nobody picked. */
export function bestFit(game: Game): CharacterId {
  let best: CharacterId = CHARACTER_IDS[0];
  let score = -Infinity;
  for (const id of CHARACTER_IDS) {
    const s = fitOf(id, game.ctx).score;
    if (s > score) {
      score = s;
      best = id;
    }
  }
  return best;
}

/** The Orders this run plays under: the behaviour screen's, else its style's, else Balanced. */
export function laneOrders(game: Game): Orders {
  return game.run.orders ?? styleOrders(game.run.style ?? 'balanced');
}

export class ManyWorlds {
  lanes: Lane[] = [];
  /** Which decisions make a world stop and wait for you (on by default: your calls are the play). */
  asks: Record<AskKind, boolean> = { levelup: true, shrine: true, schism: true };
  /** Finished heirs' totals per world, and the last heir counted, so none is counted twice. */
  private banked: Record<string, Tally & { gen: number }> = {};
  private clock: () => number;

  constructor(
    public store: Store,
    private kv: KV,
    private plain = false,
    clock?: () => number,
  ) {
    this.clock = clock ?? (() => Date.now());
    try {
      const saved = JSON.parse(this.kv.getItem(ASKS_KEY) ?? 'null');
      if (saved && typeof saved === 'object') this.asks = { ...this.asks, ...saved };
    } catch {
      /* keep the defaults */
    }
    try {
      this.banked = JSON.parse(this.kv.getItem(TALLY_KEY) ?? '{}') ?? {};
    } catch {
      this.banked = {};
    }
  }

  /** A world's running totals: every finished heir since it joined the dashboard, plus the current one. */
  tally(lane: Lane): Tally {
    const b = this.banked[lane.worldId] ?? { ...ZERO, gen: 0 };
    const run = lane.game.run;
    if (run.gen <= b.gen) return { kills: b.kills, xp: b.xp, turns: b.turns, heirs: b.heirs };
    return { kills: b.kills + run.player.kills, xp: b.xp + runXp(lane.game), turns: b.turns + run.turn, heirs: b.heirs + (run.over ? 1 : 0) };
  }

  /** Every world on the dashboard added together. */
  total(): Tally & { deepest: number } {
    const t = { ...ZERO, deepest: 0 };
    for (const l of this.lanes) {
      const x = this.tally(l);
      t.kills += x.kills;
      t.xp += x.xp;
      t.turns += x.turns;
      t.heirs += x.heirs;
      t.deepest = Math.max(t.deepest, l.game.world.deepest, l.game.run.depth);
    }
    return t;
  }

  /** A finished heir's numbers join the world's totals (once). */
  bank(lane: Lane) {
    const run = lane.game.run;
    const b = this.banked[lane.worldId] ?? { ...ZERO, gen: 0 };
    if (!run.over || run.gen <= b.gen) return;
    this.banked[lane.worldId] = { ...this.tally(lane), gen: run.gen };
    try {
      this.kv.setItem(TALLY_KEY, JSON.stringify(this.banked));
    } catch {
      /* private mode */
    }
  }

  /** Change which decisions worlds wait for (from the dashboard or from Watch's hand-over). */
  setAsks(asks: Record<AskKind, boolean>) {
    this.asks = { ...asks };
    try {
      this.kv.setItem(ASKS_KEY, JSON.stringify(this.asks));
    } catch {
      /* private mode */
    }
  }

  /** Worlds waiting for a decision from you. */
  get waiting(): Lane[] {
    return this.lanes.filter((l) => l.waiting && !l.game.run.over);
  }

  /** The decision this world would wait on you for right now, if any. */
  askOf(lane: Lane): AskKind | null {
    const k = lane.game.run.pending?.kind;
    return k && k in this.asks && this.asks[k as AskKind] ? (k as AskKind) : null;
  }

  /** Let the AI make the one decision this world is waiting on, and carry on. */
  aiDecides(worldId: string) {
    const lane = this.lane(worldId);
    if (!lane || !lane.waiting) return;
    lane.waiting = null;
    this.step(lane, true);
  }

  /** Bring back the worlds that were on the dashboard last time (all stopped). */
  load() {
    this.lanes = [];
    let ids: string[] = [];
    try {
      ids = JSON.parse(this.kv.getItem(LANES_KEY) ?? '[]');
    } catch {
      ids = [];
    }
    for (const id of ids.slice(0, MAX_LANES)) {
      const world = this.store.world(id);
      if (!world) continue;
      const run = this.store.run(id);
      const game = run ? new Game(world, run, this.plain) : this.newHero(id);
      if (game) this.lanes.push(this.laneFor(game));
    }
    this.remember();
  }

  get full(): boolean {
    return this.lanes.length >= MAX_LANES;
  }

  /** A brand-new world with a hero of the best-fitting character, playing Balanced. */
  addNew(seed = randomSeed()): Lane | null {
    if (this.full) return null;
    const world = createWorld(seed);
    this.store.saveWorld(world);
    const lane = this.laneFor(this.startHero(Game.start(world, this.plain)));
    this.lanes.push(lane);
    this.save(lane);
    this.remember();
    return lane;
  }

  /** Put one of your existing worlds on the dashboard (resuming its hero, or a new heir). */
  addExisting(worldId: string): Lane | null {
    if (this.full || this.lanes.some((l) => l.worldId === worldId)) return null;
    const world = this.store.world(worldId);
    if (!world) return null;
    const run = this.store.run(worldId);
    const game = run && !run.over ? new Game(world, run, this.plain) : this.newHero(worldId);
    if (!game) return null;
    const lane = this.laneFor(game);
    this.lanes.push(lane);
    this.save(lane);
    this.remember();
    return lane;
  }

  /** Take a world off the dashboard. The world and its run stay in "Your worlds". */
  remove(worldId: string) {
    const lane = this.lane(worldId);
    if (!lane) return;
    this.save(lane);
    this.lanes = this.lanes.filter((l) => l !== lane);
    this.remember();
  }

  lane(worldId: string): Lane | undefined {
    return this.lanes.find((l) => l.worldId === worldId);
  }

  /** The hero fell (or won): send the next heir into the same world, same character and Orders. */
  nextHeir(worldId: string): Lane | null {
    const lane = this.lane(worldId);
    if (!lane || !lane.game.run.over) return null;
    const prev = lane.game;
    this.bank(lane);
    const game = Game.start(prev.world, this.plain);
    game.chooseCharacter(prev.run.player.character ?? bestFit(game));
    game.chooseStyle(prev.run.style ?? 'balanced');
    game.run.orders = { ...laneOrders(prev) };
    game.events.splice(0);
    lane.game = game;
    lane.stats.reset();
    lane.last = `${game.run.player.name} sets out.`;
    this.save(lane);
    return lane;
  }

  setRunning(worldId: string, on: boolean) {
    const lane = this.lane(worldId);
    if (!lane) return;
    lane.running = on && !lane.game.run.over;
    if (!lane.running) this.save(lane);
  }

  /** One move in every running world. Returns whether anything moved. */
  stepAll(): boolean {
    let moved = false;
    for (const lane of this.lanes) {
      if (lane.running && !lane.watched) moved = this.step(lane) || moved;
    }
    return moved;
  }

  /** One move in this world. A decision you asked to make stops it until you make it (or let the AI). */
  step(lane: Lane, force = false): boolean {
    const game = lane.game;
    if (game.run.over) {
      lane.running = false;
      return false;
    }
    const ask = force ? null : this.askOf(lane);
    if (ask) {
      if (lane.waiting !== ask) {
        lane.waiting = ask;
        lane.last = `${game.run.player.name} waits for your call on ${ASK_WORDS[ask]}.`;
        this.save(lane);
      }
      return false;
    }
    lane.waiting = null;
    const p = game.run.player;
    const before = { hp: p.hp, depth: game.run.depth };
    const foesBefore = new Map(game.run.monsters.map((m) => [m.id, { hp: m.hp }]));
    game.act(explorerAction(game, lane.rng, toExplorer(laneOrders(game))));
    lane.stats.record(game, before, foesBefore);
    for (const e of game.events.splice(0)) {
      if (e.type === 'say' && e.tone !== 'dim') lane.last = e.text;
    }
    if (game.run.over) {
      this.bank(lane);
      lane.running = false;
      lane.last = game.run.won ? `${p.name} reached the Heart.` : `${p.name} fell: ${game.run.cause ?? 'the run ended'}.`;
      this.save(lane);
    } else if (this.clock() - lane.savedAt > SAVE_MS) this.save(lane);
    return true;
  }

  save(lane: Lane) {
    lane.savedAt = this.clock();
    this.store.saveWorld(lane.game.world);
    if (lane.game.run.over) this.store.clearRun(lane.worldId);
    else this.store.saveRun(lane.game.snapshot());
  }

  saveAll() {
    for (const lane of this.lanes) this.save(lane);
  }

  stopAll() {
    for (const lane of this.lanes) {
      if (lane.running) this.setRunning(lane.worldId, false);
    }
  }

  private newHero(worldId: string): Game | null {
    const world = this.store.world(worldId);
    return world ? this.startHero(Game.start(world, this.plain)) : null;
  }

  private startHero(game: Game): Game {
    game.chooseCharacter(bestFit(game));
    game.chooseStyle('balanced');
    game.run.orders = { ...styleOrders('balanced') };
    game.events.splice(0);
    return game;
  }

  private laneFor(game: Game): Lane {
    const run = game.run;
    return {
      worldId: game.world.id,
      game,
      rng: new Rng((game.world.seed ^ (run.gen * 2654435761) ^ run.turn) >>> 0),
      stats: new WatchStats(),
      running: false,
      watched: false,
      waiting: null,
      savedAt: 0,
      last: run.over ? (run.cause ?? 'The run is over.') : run.turn ? `${run.player.name} is on depth ${run.depth}.` : `${run.player.name} sets out.`,
    };
  }

  private remember() {
    try {
      this.kv.setItem(LANES_KEY, JSON.stringify(this.lanes.map((l) => l.worldId)));
    } catch {
      /* private mode: the dashboard just starts empty next time */
    }
  }
}
