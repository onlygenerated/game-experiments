/**
 * Bet 006: worlds that play themselves, up to MAX_LANES at once. Each lane is a
 * live world with its hero, played by the explorer bot under that run's Orders
 * (the same as Watch). Every world has one hero: when the hero falls (or wins),
 * the world's story is over. No DOM here, so it can be tested; the screens are
 * src/ui/dashboard.ts.
 */
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { createWorld, randomSeed, type KV, type Store, type WorldOpts } from '../engine/world.ts';
import { Roster, type HeroWhere, type RosterHero } from '../engine/roster.ts';
import { partyLevel, Pool, type Offer } from '../engine/pool.ts';
import { holdsHelp, needsHelp } from '../engine/gates.ts';
import { openToVisitors } from '../engine/portal.ts';
import { travelStep } from '../engine/travel.ts';
import { crossedLine } from '../copy/portal-text.ts';
import type { RunState, World } from '../engine/types.ts';
import { bouncing, explorerAction, noteStep } from '../__tests__/bot.ts';
import { styleOrders, toExplorer, type Orders } from '../sim/batch.ts';
import { CHARACTER_IDS, type CharacterId } from '../rules/characters.ts';
import { believedFit } from '../rules/lore.ts';
import { HIGHLIGHTS, highlightOf, lingers, movesThisTick, newPace, type PaceMemo } from './highlights.ts';
import { WatchStats } from './watch-stats.ts';
import { shopStep, type ShopMemo } from './shop-summary.ts';
import type { AskKind } from './autoplay.ts';
import { AlertBook, checkAlerts, newMemo, type AlertHit, type AlertMemo, type Alerts } from './alerts.ts';

/** At most this many worlds live at once (Phil, 2026-12-08). You can keep as many worlds as you like. */
export const MAX_LANES = 3;
/** Lanes save their run about this often while playing (and always when stopped). */
const SAVE_MS = 2000;
/** Which worlds are live, in order (saved per browser). */
const LANES_KEY = 'unfolding.dashboard.v1';
/** Whether alerts are on at all, the "Wait for my calls" switch (saved per browser). */
const ALERTING_KEY = 'unfolding.alerts.master.v1';
/** Worlds whose hero you have built and approved (saved per browser). */
const APPROVED_KEY = 'unfolding.heroes.approved.v1';

/** Bet 005: a world a hero could step into through a portal, with its saved (or live) run. */
export interface PortalChoice {
  world: World;
  run: RunState | null;
}

/**
 * Bet 005: how much better another world must suit a hero (fit score, rules/characters.ts)
 * before the AI walks them through the portal into it.
 */
export const CROSS_MARGIN = 2;

export interface Lane extends ShopMemo {
  worldId: string;
  game: Game;
  rng: Rng;
  stats: WatchStats;
  running: boolean;
  /** You are looking in on this world: the game screen plays it, so the dashboard leaves it alone. */
  watched: boolean;
  /** Bet 007: the alert this world stopped for (Pause), until you decide or let the AI carry on. */
  waiting: AlertHit | null;
  /** Bet 007: the latest Flag alert; the world keeps going, its card lights up until you look. */
  flag: AlertHit | null;
  memo: AlertMemo;
  /** Bet 013: how fast this world goes under Highlights, and why it slowed. */
  pace: PaceMemo;
  savedAt: number;
  /** The last thing worth reading from this world's log. */
  last: string;
  /** Bet 005: where the AI means to cross on this floor (a world id), null to stay, absent until it has looked. */
  crossTo?: { depth: number; worldId: string | null };
}

/**
 * Where a world stands: no hero yet (you build and approve one first), a hero
 * approved and waiting at the top, a hero on the way down, or over (fallen or won).
 */
export type WorldState = 'new' | 'ready' | 'going' | 'fallen' | 'won' | 'left';

/** Which worlds have an approved hero. */
export function approvedSet(kv: KV): Set<string> {
  try {
    return new Set(JSON.parse(kv.getItem(APPROVED_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

function saveApproved(kv: KV, set: Set<string>) {
  try {
    kv.setItem(APPROVED_KEY, JSON.stringify([...set]));
  } catch {
    /* private mode */
  }
}

/**
 * One hero in a world at a time. When the hero falls (or, bet 005, walks out through the
 * portal: 'left') the world waits for a visitor from another world; a won world is over.
 */
export function worldState(world: World, store: Store): WorldState {
  const run = store.run(world.id);
  if (run && !run.over) {
    if (run.turn > 0) return 'going';
    return run.player.character && approvedSet(store.kv).has(world.id) ? 'ready' : 'new';
  }
  if (run?.left) return 'left';
  const end = world.history[world.history.length - 1];
  if (end) return end.won ? 'won' : 'fallen';
  return 'new';
}

/** The character that fits this world best as far as anyone knows (bet 026: story hints and what's been learned, not the hidden scales), first of equals, for a hero nobody picked. */
export function bestFit(game: Game): CharacterId {
  let best: CharacterId = CHARACTER_IDS[0];
  let score = -Infinity;
  for (const id of CHARACTER_IDS) {
    const s = believedFit(id, game.world).score;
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

/** How a finished run ended, in a line. */
export function endLine(game: Game): string {
  const run = game.run;
  // Bet 014: a quest win says what was done ("Ines slew Gnawbone, the Rat King on floor 12.").
  // Bet 005: a hero who walked out through the portal.
  if (run.left) return `${run.left.name} crossed to ${run.left.toName}.`;
  if (run.won && game.world.model && game.quest().goal !== 'bottom' && run.cause) return `${run.player.name} ${run.cause}.`;
  return run.won ? `${run.player.name} reached the bottom.` : `${run.player.name} fell on floor ${run.depth}: ${(run.cause ?? 'the run ended').replace(/ on (floor|depth) \d+$/, '')}.`;
}

export class ManyWorlds {
  lanes: Lane[] = [];
  /** The master switch for alerts ("Wait for my calls"); each world's own alerts say what calls you. */
  alerting = true;
  book: AlertBook;
  /** Bet 024: the heroes you have, assigned to worlds one at a time. */
  roster: Roster;
  /** I-36: the board of offered worlds. */
  pool: Pool;
  private loaded = false;
  private clock: () => number;

  constructor(
    public store: Store,
    private kv: KV,
    private plain = false,
    clock?: () => number,
  ) {
    this.clock = clock ?? (() => Date.now());
    this.book = new AlertBook(kv);
    this.roster = new Roster(kv);
    this.pool = new Pool(kv);
    this.alerting = this.kv.getItem(ALERTING_KEY) !== '0';
  }

  /** Turn every world's alerts on or off at once. */
  setAlerting(on: boolean) {
    this.alerting = on;
    try {
      this.kv.setItem(ALERTING_KEY, on ? '1' : '0');
    } catch {
      /* private mode */
    }
  }

  alertsOf(worldId: string): Alerts {
    return this.book.of(worldId);
  }

  /** Which decisions Watch leaves to you while you look in on this world. */
  watchAsks(worldId: string): Record<AskKind, boolean> {
    const a = this.alertsOf(worldId).on;
    const on = this.alerting;
    return { levelup: on && a.levelup === 'pause', shrine: on && a.shrine === 'pause', schism: on && a.shrine === 'pause' };
  }

  /** Watch's "let the hero decide … from now on" while looking in turns that alert off for this world. */
  takeWatchAsks(worldId: string, asks: Record<AskKind, boolean>) {
    if (!this.alerting) return;
    const a = this.alertsOf(worldId);
    const on = { ...a.on };
    if (!asks.levelup && on.levelup === 'pause') on.levelup = 'off';
    if ((!asks.shrine || !asks.schism) && on.shrine === 'pause') on.shrine = 'off';
    this.book.set(worldId, { ...a, on });
  }

  /** Worlds waiting for a decision from you. */
  get waiting(): Lane[] {
    return this.lanes.filter((l) => l.waiting && !l.game.run.over);
  }

  /** Let the AI make the one decision this world is waiting on (or just carry on past the alert). */
  aiDecides(worldId: string) {
    const lane = this.lane(worldId);
    if (!lane || !lane.waiting) return;
    lane.waiting = null;
    this.step(lane, true);
  }

  /** Bring back the worlds that were live last time (stopped), once per page load. */
  load() {
    if (this.loaded) return;
    this.loaded = true;
    this.loadRoster();
    this.lanes = [];
    let ids: string[] = [];
    try {
      ids = JSON.parse(this.kv.getItem(LANES_KEY) ?? '[]');
    } catch {
      ids = [];
    }
    for (const id of ids) {
      if (this.full) break;
      const game = this.gameFor(id);
      if (game) this.lanes.push(this.laneFor(game));
    }
    this.remember();
  }

  get full(): boolean {
    return this.lanes.length >= MAX_LANES;
  }

  /** Bet 024: heroes built before the roster join it; a first visit gets the four starters. */
  loadRoster() {
    const approved = approvedSet(this.kv);
    this.roster.adopt(this.store, (id) => approved.has(id));
    this.roster.seedStarters(randomSeed());
    this.roster.sync(this.store);
  }

  /** Every roster hero and where they are (a world holds a hero only once approved). */
  heroes(): { hero: RosterHero; where: HeroWhere }[] {
    this.roster.sync(this.store);
    const approved = approvedSet(this.kv);
    return this.roster.list(this.store, (id) => approved.has(id));
  }

  /** Heroes free to send to `worldId` (and the one already picked there). */
  freeHeroes(worldId: string): RosterHero[] {
    return this.heroes()
      .filter(({ where }) => where.state === 'free' || (where.state === 'waiting' && where.worldId === worldId))
      .map(({ hero }) => hero);
  }

  /**
   * Can you build a new hero on the Hero step? Earned by winning worlds (the `build` unlock).
   * If every hero has fallen you can always build one, so the game never locks.
   */
  canBuild(): boolean {
    if (this.roster.unlocks.has('build')) return true;
    return !this.heroes().some(({ where }) => where.state !== 'fell');
  }

  /** A hero built on the Hero step (not from the roster) joins the roster as you approve them. */
  enlist(game: Game) {
    const p = game.run.player;
    if (!p.character || p.heroId) return;
    p.heroId = this.roster.add(p.name, p.character, game.world.seed, false, p.race ?? 'human').id;
  }

  /**
   * The run a roster hero is in, or was last in: the live one first (a pinned world's game is
   * fresher than its save), then a saved run still going, then one that ended. Null: never sent.
   */
  heroRun(heroId: string): { world: World; run: RunState; game?: Game } | null {
    let ended: { world: World; run: RunState } | null = null;
    for (const world of this.store.worlds()) {
      const lane = this.lane(world.id);
      const run = lane ? lane.game.run : this.store.run(world.id);
      if (run?.player.heroId !== heroId) continue;
      if (!run.over) return { world: lane ? lane.game.world : world, run, game: lane?.game };
      if (!run.left) ended = { world, run };
    }
    return ended;
  }

  /** Delete a roster hero. Not while they are in a world (waiting or on the way down). */
  deleteHero(heroId: string): boolean {
    const at = this.heroes().find((h) => h.hero.id === heroId);
    if (!at || at.where.state === 'waiting' || at.where.state === 'out') return false;
    this.roster.remove(heroId);
    return true;
  }

  /** Start over: every world and hero gone, and the four starter heroes again. */
  startOver(seed = randomSeed()) {
    for (const w of this.store.worlds()) this.forget(w.id);
    this.lanes = [];
    this.remember();
    this.roster.reset(seed);
    this.pool.clear();
  }

  /**
   * Bet 030 (I-37): another hero rejoins a world whose hero fell, to use what they left. The
   * world gets a fresh run from floor 1 (floors as left) and waits, unapproved, for its Hero
   * step. The roster is synced first, so the fallen hero is stamped and the depot settled.
   */
  rejoin(worldId: string): boolean {
    const world = this.store.world(worldId);
    const run = this.store.run(worldId);
    // B-19: or one whose hero left through the portal (they took everything; floors stay as left).
    const state = world ? worldState(world, this.store) : null;
    if (!world || !run || (state !== 'fallen' && state !== 'left')) return false;
    this.heroes();
    const game = Game.rejoin(world, run, this.plain);
    if (!game) return false;
    this.lanes = this.lanes.filter((l) => l.worldId !== worldId);
    this.remember();
    this.store.saveWorld(game.world);
    this.store.saveRun(game.run);
    const set = approvedSet(this.kv);
    if (set.delete(worldId)) saveApproved(this.kv, set);
    return true;
  }

  /** You approved this world's hero: it can now be played or pinned. */
  approve(worldId: string) {
    if (!this.book.has(worldId)) this.book.copyDefaults(worldId);
    const set = approvedSet(this.kv);
    set.add(worldId);
    saveApproved(this.kv, set);
  }

  /** I-36: the party's level: the average level of every living hero (in a world: their level there). */
  partyLevel(): number {
    const levels = this.heroes()
      .filter(({ where }) => where.state !== 'fell')
      .map(({ hero, where }) => (where.state === 'out' ? where.level : hero.kit?.level ?? 1));
    return partyLevel(levels);
  }

  /**
   * I-36: the offers on the board, after counting every world from the board that has ended
   * (a win adds two offers, another ending one). A hero who left through a portal hasn't ended
   * the world: it waits for a visitor.
   */
  offers(): Offer[] {
    const level = this.partyLevel();
    for (const w of this.store.worlds()) {
      if (!this.pool.follows(w.id)) continue;
      const run = this.lane(w.id)?.game.run ?? this.store.run(w.id);
      if (run?.over && !run.left) this.pool.ended(w.id, !!run.won, level);
    }
    return this.pool.offers(level, randomSeed());
  }

  /** I-36: a new world from an offer (not taken yet: it stays on the board until kept). */
  createFromOffer(offer: Offer, opts: WorldOpts = {}): World {
    return this.create(offer.seed, { ...opts, difficulty: offer.difficulty });
  }

  /** I-36: the world made from this offer was kept: the offer leaves the board. */
  takeOffer(offerId: string, worldId: string) {
    this.pool.take(offerId, worldId, this.partyLevel());
  }

  /** A brand-new world, listed but not live. */
  create(seed = randomSeed(), opts: WorldOpts = {}): World {
    const world = createWorld(seed, opts);
    this.store.saveWorld(world);
    return world;
  }

  /** Pin a world to the live view: its card shows how its hero is doing. Pinning doesn't start it (Run does). */
  pin(worldId: string): Lane | null {
    if (this.full || this.lane(worldId)) return null;
    const game = this.gameFor(worldId);
    if (!game) return null;
    const lane = this.laneFor(game);
    this.lanes.push(lane);
    this.save(lane);
    this.remember();
    return lane;
  }

  /** Unpin a world. It stays in the list, its hero where they were. */
  remove(worldId: string) {
    const lane = this.lane(worldId);
    if (!lane) return;
    this.save(lane);
    this.lanes = this.lanes.filter((l) => l !== lane);
    this.remember();
  }

  /** Forget a world for good. */
  forget(worldId: string) {
    this.lanes = this.lanes.filter((l) => l.worldId !== worldId);
    this.remember();
    this.store.deleteWorld(worldId);
    this.book.drop(worldId);
    const set = approvedSet(this.kv);
    if (set.delete(worldId)) saveApproved(this.kv, set);
  }

  lane(worldId: string): Lane | undefined {
    return this.lanes.find((l) => l.worldId === worldId);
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

  /**
   * Bet 013, Highlights at a chosen speed (reshaped 2026-12-09): a quiet world
   * takes `moves` moves this tick, stopping as soon as something comes up; a
   * world with something worth watching takes one move every `slowTicks`
   * ticks, which is 2× when the clock ticks at the chosen speed.
   */
  stepHighlights(moves = 1, slowTicks = 1, lingerTicks = slowTicks): boolean {
    let moved = false;
    for (const lane of this.lanes) {
      if (!lane.running || lane.watched) continue;
      const pace = lane.pace;
      // B-12, B-13: a trade or new gear waits longer than 2×, so you can see it.
      const need = lingers(pace) ? lingerTicks : slowTicks;
      if ((pace.why || pace.hold > 0) && ++pace.wait < need) continue;
      pace.wait = 0;
      const n = movesThisTick(lane.game, pace) === 1 ? 1 : moves;
      for (let i = 0; i < n; i++) {
        if (!this.step(lane)) break;
        moved = true;
        // Something came up mid-stretch: stop here so it plays at 2× (or lingers: a trade, new gear).
        const why = highlightOf(lane.game, pace);
        if (why) {
          pace.why = why;
          pace.fresh = true;
          pace.hold = HIGHLIGHTS.hold;
          break;
        }
      }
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
    if (!force) {
      const w = lane.waiting;
      // A decision you made yourself (looking in) clears its pause; any other pause holds until you say.
      if (w && (w.id === 'levelup' || w.id === 'shrine') && !game.run.pending) lane.waiting = null;
      if (lane.waiting) return false;
      const hit = this.alerting ? checkAlerts(game, this.alertsOf(lane.worldId), lane.memo) : null;
      if (hit?.response === 'pause') {
        lane.waiting = hit;
        lane.last = `${game.run.player.name} waits for your call: ${hit.detail}.`;
        this.save(lane);
        return false;
      }
      if (hit) {
        lane.flag = hit;
        lane.last = `Flag: ${hit.detail}.`;
      }
    }
    lane.waiting = null;
    if (this.aiCrossing(lane, force)) return true;
    const p = game.run.player;
    const before = { hp: p.hp, depth: game.run.depth };
    const foesBefore = new Map(game.run.monsters.map((m) => [m.id, { hp: m.hp }]));
    game.aiPlaying = true;
    const a = explorerAction(game, lane.rng, toExplorer(laneOrders(game)));
    shopStep(game, a, lane, () => game.act(a));
    lane.stats.record(game, before, foesBefore);
    for (const e of game.events.splice(0)) {
      if (e.type === 'say' && e.tone !== 'dim') lane.last = e.text;
    }
    if (game.run.over) {
      lane.running = false;
      lane.last = endLine(game);
      this.save(lane);
    } else if (this.clock() - lane.savedAt > SAVE_MS) this.save(lane);
    return true;
  }

  /**
   * Bet 005: worlds this hero could step into: every other world open to visitors. A hero
   * you built and approved who hasn't set off yet keeps their world; a live world's run is
   * read from its lane (newer than the save).
   */
  openWorlds(game: Game): PortalChoice[] {
    const approved = approvedSet(this.kv);
    const out: PortalChoice[] = [];
    for (const world of this.store.worlds()) {
      if (world.id === game.world.id) continue;
      const lane = this.lane(world.id);
      const run = lane ? lane.game.run : this.store.run(world.id);
      if (!openToVisitors(world, run)) continue;
      if (run && !run.over && approved.has(world.id)) continue;
      out.push({ world, run });
    }
    return out;
  }

  /**
   * Bet 005: the world the AI would take this hero to, or null to stay: the open world that
   * suits the hero best as far as anyone knows (bet 026: learned scales and story hints, never the
   * hidden values), if it beats this one by CROSS_MARGIN. Ties go to a world whose hero
   * fell or left (it needs help), then to the deepest.
   */
  bestCrossing(game: Game): PortalChoice | null {
    // Bet 019 slice 2: help for the hard step comes first (rules in engine/gates.ts).
    const help = this.helpCrossing(game);
    if (help !== undefined) return help;
    const ch = game.run.player.character;
    if (!ch) return null;
    const here = believedFit(ch, game.world).score;
    let best: PortalChoice | null = null;
    let bestKey = -Infinity;
    for (const c of this.openWorlds(game)) {
      const score = believedFit(ch, c.world).score;
      if (score < here + CROSS_MARGIN) continue;
      const key = score * 1000 + (c.run?.over ? 500 : 0) + c.world.deepest;
      if (key > bestKey) {
        bestKey = key;
        best = c;
      }
    }
    return best;
  }

  /**
   * Bet 019 slice 2: a hero on an errand goes home once they have the weapon (or it's gone), and
   * stays put until then. A hero whose world's hard step lies ahead, with nothing that slays its
   * family, crosses to an open world whose portal gift does (one not tried before; fallen or left
   * worlds first). Undefined: no help needed or none on offer, so choose by fit as usual.
   */
  helpCrossing(game: Game): PortalChoice | null | undefined {
    const p = game.run.player;
    const open = this.openWorlds(game);
    if (p.errand) {
      const home = game.errandDone();
      return home ? (open.find((c) => c.world.id === home) ?? null) : null;
    }
    if (!needsHelp(game.world, p, game.run.depth)) return undefined;
    const tried = new Set(p.helpTried ?? []);
    const offers = open.filter((c) => !tried.has(c.world.id) && holdsHelp(c.world, game.world));
    offers.sort((a, b) => Number(!!b.run?.over) - Number(!!a.run?.over));
    return offers[0];
  }

  /**
   * Bet 005: once the portal is in sight, the AI decides (once per floor) whether to cross;
   * if so it walks there and steps through, and this live slot follows the hero into the
   * other world. A Pause on the Portal alert leaves that choice to you instead. Returns
   * whether it moved.
   */
  private aiCrossing(lane: Lane, force = false): boolean {
    const game = lane.game;
    const run = game.run;
    const portal = run.floor.portal;
    if (!portal || !run.floor.portalSeen || run.pending) return false;
    // On Pause the choice is yours, unless you let the AI decide ("Carry on" forces one step).
    // Bet 019 slice 2: on an errand the choice changes once the weapon is picked up, so look again.
    const decided = lane.crossTo?.depth === run.depth && !run.player.errand;
    if (!decided && !force && this.alerting && this.alertsOf(lane.worldId).on.portal === 'pause') return false;
    if (!decided) lane.crossTo = { depth: run.depth, worldId: this.bestCrossing(game)?.world.id ?? null };
    const to = lane.crossTo!.worldId;
    if (!to) return false;
    // Foes close by: fight or flee as usual first, unless that has the hero stepping back and
    // forth between the portal path and the fight (B-18): then make for the portal.
    noteStep(game);
    if (!bouncing(game) && run.monsters.some((m) => m.aware && game.isVisible(m.x, m.y) && Math.max(Math.abs(m.x - run.player.x), Math.abs(m.y - run.player.y)) <= 2)) return false;
    if (game.onPortal()) return this.cross(lane, to);
    // No known way there yet (dark, unexplored): explore as usual and try again next move.
    const step = travelStep(game, portal); // a direction
    if (!step) return false;
    game.aiPlaying = true;
    game.act({ type: 'move', dx: step.x, dy: step.y });
    for (const e of game.events.splice(0)) if (e.type === 'say' && e.tone !== 'dim') lane.last = e.text;
    if (run.over) {
      lane.running = false;
      lane.last = endLine(game);
      this.save(lane);
    }
    return true;
  }

  /** Bet 005: the hero in this lane steps through into `worldId`; the lane follows them. */
  private cross(lane: Lane, worldId: string): boolean {
    const choice = this.openWorlds(lane.game).find((c) => c.world.id === worldId);
    if (!choice) {
      lane.crossTo = { depth: lane.game.run.depth, worldId: null };
      return false;
    }
    const from = lane.game;
    const next = from.crossPortal(choice.world, choice.run, this.plain);
    if (!next) return false;
    this.save(lane);
    next.events.splice(0);
    // A world the hero walks into can't also hold a slot of its own.
    this.lanes = this.lanes.filter((l) => l === lane || l.worldId !== worldId);
    // Its alerts: a world with none yet takes the hero's old world's.
    if (!this.book.has(worldId)) this.book.set(worldId, this.alertsOf(from.world.id));
    lane.worldId = worldId;
    lane.game = next;
    lane.memo = newMemo();
    lane.pace = newPace(next);
    lane.crossTo = undefined;
    lane.flag = { id: 'portal', response: 'flag', detail: crossedLine(next.run.player.name, next.world.name).replace(/\.$/, '') };
    lane.last = crossedLine(next.run.player.name, next.world.name);
    this.save(lane);
    this.remember();
    return true;
  }

  save(lane: Lane) {
    lane.savedAt = this.clock();
    this.store.saveWorld(lane.game.world);
    // Bet 005: a fallen hero's run stays (floors, graves) for a visitor; a won one goes.
    if (lane.game.run.over && lane.game.run.won) {
      // A winner comes home first (their pick into the depot, the win's unlock), then the run goes.
      this.roster.comeHome(lane.game.world, lane.game.run, this.store);
      this.store.clearRun(lane.worldId);
    }
    else this.store.saveRun(lane.game.snapshot());
  }

  /** Bet 005: a visitor stepped into this world. If it is live, its card follows the new hero. */
  adopt(game: Game) {
    const lane = this.lane(game.world.id);
    if (!lane) return;
    lane.game = game;
    lane.running = false;
    lane.waiting = null;
    lane.memo = newMemo();
    lane.pace = newPace(game);
    lane.last = `${game.run.player.name} steps out of the portal on floor ${game.run.depth}.`;
  }

  saveAll() {
    for (const lane of this.lanes) this.save(lane);
  }

  /** The world's hero, once you have approved one and while their story lasts; else null. */
  private gameFor(worldId: string): Game | null {
    const world = this.store.world(worldId);
    if (!world) return null;
    const state = worldState(world, this.store);
    if (state !== 'ready' && state !== 'going') return null;
    const game = new Game(world, this.store.run(worldId)!, this.plain);
    game.events.splice(0);
    return game;
  }

  /**
   * For tests and tools: build a world's hero without the screens (the best-fit
   * character, Balanced) and approve it.
   */
  quickHero(worldId: string): boolean {
    const world = this.store.world(worldId);
    if (!world || worldState(world, this.store) !== 'new') return false;
    const game = Game.start(world, this.plain);
    game.chooseCharacter(bestFit(game));
    game.chooseStyle('balanced');
    game.run.orders = { ...styleOrders('balanced') };
    this.enlist(game);
    this.store.saveWorld(world);
    this.store.saveRun(game.snapshot());
    this.approve(worldId);
    return true;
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
      flag: null,
      memo: newMemo(),
      pace: newPace(game),
      savedAt: 0,
      last: run.over ? endLine(game) : run.turn ? `${run.player.name} is on floor ${run.depth}.` : `${run.player.name} sets out.`,
    };
  }

  private remember() {
    try {
      this.kv.setItem(LANES_KEY, JSON.stringify(this.lanes.map((l) => l.worldId)));
    } catch {
      /* private mode: no worlds are live next time */
    }
  }
}
