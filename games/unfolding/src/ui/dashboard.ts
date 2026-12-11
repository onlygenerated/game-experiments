/**
 * Bet 006: the home screen. A sortable list of every world you have (create as
 * many as you like), each in two parts you can scan down the list: the world
 * (its rule levels, always in the same columns) and its one hero (character and
 * stats). A new world needs a hero you build and approve before it can be
 * played or run. Up to three worlds can be live at the top; a live world's
 * card shows how its hero is doing, and Run sets the AI playing it. Pinned
 * worlds keep running while you play another or look in on one. The worlds
 * themselves are src/ui/many-worlds.ts.
 */
import { rescueScreen } from '../copy/rescue-text.ts';
import { fallenLeft } from '../engine/rescue.ts';
import { portalScreen } from '../copy/portal-text.ts';
import { PIN_WORDS } from '../copy/home-text.ts';
import { ICON } from './icons.ts';
import { Game } from '../engine/game.ts';
import type { Player, RuleId, World } from '../engine/types.ts';
import { heirName, randomSeed, worldOptsFromUrl } from '../engine/world.ts';
import { buffsHTML, esc, synergiesHTML } from './hud.ts';
import { shopNoteNow } from './shop-summary.ts';
import { RULE_ORDER } from '../rules/rules.ts';
import { lexiconFor } from '../copy/lexicon.ts';
import { STYLE_WORDS } from '../copy/characters-text.ts';
import { RACE_WORDS, characterTrait, raceAndCharacter } from '../copy/race-text.ts';
import { raceShift } from '../rules/races.ts';
import { CHARACTER_FLAG } from '../engine/flags.ts';
import { ABILITY_LINES, FLAG_UI } from '../copy/flag-text.ts';
import type { CharacterId, StyleId } from '../rules/characters.ts';
import { levelOf } from '../rules/dials.ts';
import { WATCH_2X, WATCH_LABEL, WATCH_MS } from './autoplay.ts';
import { HIGHLIGHTS, saveWatchHighlights } from './highlights.ts';

/** The live strip never ticks faster than this; above it, a tick carries more moves. */
const DASH_MIN_MS = 50;
import { endLine, ManyWorlds, MAX_LANES, worldState, type Lane, type WorldState } from './many-worlds.ts';
import { WatchStats } from './watch-stats.ts';
import { drawMini, MINI_H, MINI_W } from './mini-view.ts';
import type { App } from './app.ts';
import { floorLogHTML, trailHTML, questOf, worldLineHTML, worldPartHTML } from './world-view.ts';
import { ALERT_IDS, ALERT_PRESETS, HP_STEPS, type AlertId, type AlertResponse, type Alerts } from './alerts.ts';
import { openingStep, type SetupMode } from './opening.ts';
import { unassignHero } from '../engine/roster.ts';
import { levelLine, levelTag, progressLine, recordLine, ROSTER_WORDS, whereLine } from '../copy/roster-text.ts';
import { itemLabel } from '../engine/content.ts';
import { xpNeeded } from '../engine/game.ts';
import type { Offer } from '../engine/pool.ts';
import { POOL_WORDS } from '../copy/pool-text.ts';
import { rollModel } from '../rules/world-model.ts';
import { rollHeart } from '../engine/world.ts';
import { storyText } from '../story/intros.ts';
import { questTarget } from '../story/names.ts';
import { CHARACTERS } from '../rules/characters.ts';
import { keepHead, nextLine, UNLOCK_WORDS, unlockLine, winsLine } from '../copy/unlock-text.ts';
import { haulOf, keepLimit, keptOf, winsOf } from '../engine/roster.ts';
import { DEPOT_WORDS, depotFromLine, depotHeldLine, depotItemName } from '../copy/depot-text.ts';

/** Cards redraw at most this often, however fast the worlds play. */
const PAINT_MS = 150;
/** The list of worlds is checked for changes this often. */
const LIST_MS = 1000;
/** How the list of worlds is sorted (saved per browser). */
const SORT_KEY = 'unfolding.worlds.sort';
type SortId = 'newest' | 'name' | 'deepest' | 'status';
const SORTS: { id: SortId; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'name', label: 'Name' },
  { id: 'deepest', label: 'Deepest' },
  { id: 'status', label: 'Status' },
];
const STATUS_ORDER: Record<WorldState | 'pinned', number> = { pinned: 0, going: 1, ready: 2, new: 3, won: 4, fallen: 5, left: 5 };
/** Stats run 1 to about 8; bars are drawn against this. */
const STAT_TOP = 8;

export class Dashboard {
  many: ManyWorlds;
  /** Index into Watch's speeds (1× 2× 4× 8× 16×); 8× by default. Highlights is a separate switch, shared with Watch (bet 013 reshape). */
  speed = 3;
  private timer = 0;
  private paintedAt = 0;
  private listedAt = 0;
  private open = false;
  sort: SortId = 'newest';
  /** A world you are looking in on, full screen, while the AI plays it. The other worlds keep playing. */
  looking: Lane | null = null;
  /** A world whose hero you are building on the opening screens (Approve ends it). */
  building: string | null = null;
  /** Edit setup (bet 007): the world whose Behaviour and Alerts you are changing, and whether it was running. */
  private editing: { worldId: string; wasRunning: boolean } | null = null;
  /** Bet 012: a world just rolled and shown, not yet kept. Leaving before Keep throws it away. */
  revealing: string | null = null;
  /** I-36: the offer the world on show came from (it leaves the board once kept). */
  offer: Offer | null = null;
  /** Time spent drawing mini views, and how many, for checking their cost (read from the console). */
  miniMs = 0;
  miniDraws = 0;
  /** Watch's decision pauses, put back when you return home. */
  private savedAsk: App['watchAsk'] | null = null;

  constructor(private app: App) {
    this.many = new ManyWorlds(app.store, app.store.kv, app.options.plainLabels);
    const saved = app.store.kv.getItem(SORT_KEY) as SortId | null;
    if (saved && SORTS.some((x) => x.id === saved)) this.sort = saved;
  }

  /** The home screen: every world, and the pinned ones. Pinned worlds carry on where they were. */
  show() {
    this.looking = null;
    this.building = null;
    this.editing = null;
    this.app.teardownPlay();
    this.app.game = null;
    // A world shown but never kept is thrown away (after play has stopped, so nothing saves it again).
    if (this.revealing) this.many.forget(this.revealing);
    this.revealing = null;
    this.offer = null;
    this.many.load();
    this.open = true;
    this.screen();
  }

  private screen() {
    const exp = this.app.exp.live() ? `<p class="muted small old-exp">An old expedition is still going. <button class="ghost" data-cmd="exp-open">Open it</button></p>` : '';
    this.app.root.innerHTML = `<div class="screen dash-screen">
      <header class="dash-head">
        <h1 class="logo">Unfolding</h1>
        ${this.testingNew() ? `<button class="ghost" data-cmd="dash-new">Create a new world</button>` : ''}
        <button class="ghost" data-cmd="dash-heroes">${esc(ROSTER_WORDS.button)}${this.freshUnlocks() ? ` <span class="dash-new-mark">${esc(UNLOCK_WORDS.fresh)}</span>` : ''}</button>
        <button class="ghost" data-cmd="dash-depot">${esc(DEPOT_WORDS.button)}</button>
        <button class="ghost" data-cmd="options">Options</button>
      </header>
      ${this.app.store.worlds().length ? '' : `<p class="muted dash-lede">Pick a world on offer, send a hero, then play it yourself or let the AI play it.</p>`}
      <section class="dash-offers">
        <div class="dash-sec-head">
          <h2>${esc(POOL_WORDS.title)} <span class="muted dash-party"></span></h2>
        </div>
        <ul class="dash-offer-list"></ul>
        <p class="muted small dash-offer-foot">${esc(POOL_WORDS.foot)}</p>
      </section>
      <section class="dash-needs" hidden aria-live="polite">
        <h2>Needs you <span class="muted dash-ncount"></span></h2>
        <ul class="dash-needs-list"></ul>
      </section>
      <section class="dash-live-sec">
        <div class="dash-sec-head">
          <h2>Live <span class="muted dash-count"></span></h2>
          <div class="dash-ctl">
            <button class="ghost dash-pauseall" data-cmd="dash-all">Pause all</button>
            <span class="dash-speed" role="group" aria-label="Speed">${WATCH_LABEL.map((l, i) => `<button class="ghost" data-cmd="dash-speed" data-i="${i}" aria-pressed="${i === this.speed}">${l}</button>`).join('')}</span>
            <button class="ghost dash-hl" data-cmd="dash-highlights" aria-pressed="${this.highlights}" title="At 4× and faster, slow a world to 2× for fights, bosses, finds and new floors">Highlights</button>
          </div>
        </div>
        <ul class="dash-grid"></ul>
      </section>
      <section class="dash-worlds">
        <div class="dash-sec-head">
          <h2>Your worlds <span class="muted dash-wcount"></span></h2>
          <span class="dash-sort" role="group" aria-label="Sort by">Sort: ${SORTS.map((x) => `<button class="ghost" data-cmd="dash-sort" data-sort="${x.id}" aria-pressed="${x.id === this.sort}">${x.label}</button>`).join('')}</span>
        </div>
        <ul class="dash-list"></ul>
      </section>
      ${exp}
      <div class="overlay" hidden></div>
    </div>`;
    this.build();
    this.schedule();
  }

  // ---------------------------------------------------------------------------
  // Building a hero, playing, looking in, coming home
  // ---------------------------------------------------------------------------

  /** Build this world's hero on the opening screens (world, character, behaviour), ending in Approve. */
  buildHero(worldId: string) {
    const world = this.app.store.world(worldId);
    if (!world || worldState(world, this.app.store) !== 'new') return;
    const run = this.app.store.run(worldId);
    // A hero left half-built keeps their name and picks; otherwise the world's one hero is born now.
    const game = run && !run.over && run.turn === 0 ? new Game(world, run, this.app.options.plainLabels) : Game.start(world, this.app.options.plainLabels, this.app.options.testing);
    // Bet 024: a roster hero picked here earlier who has since gone to another world isn't this world's.
    const held = game.run.player.heroId;
    if (held && !this.many.freeHeroes(worldId).some((h) => h.id === held)) {
      unassignHero(game, this.many.roster.depot);
      game.run.player.name = heirName(world, game.run.gen);
    }
    if (!world.rulebook) {
      // The old bare start (?rulebook=0, a test and tuning tool) has no hero screens: straight in.
      this.many.approve(worldId);
      this.app.play(game);
      this.app.save();
      return;
    }
    this.building = worldId;
    this.app.play(game);
    if (!this.app.overlays.some((o) => o.kind === 'opening')) {
      this.app.overlays.unshift({ kind: 'opening' });
      this.app.renderOverlay();
    }
    this.app.save();
  }

  /** Why the setup screens are open. */
  get setupMode(): SetupMode {
    return this.building ? 'build' : this.editing ? 'edit' : 'play';
  }

  /**
   * Edit setup (bet 007): open a world's setup screens on Behaviour, to change
   * how the AI plays it and when it calls you. Done goes back home, the world
   * running again if it was.
   */
  editSetup(worldId: string) {
    const world = this.app.store.world(worldId);
    if (!world || this.looking) return;
    const state = worldState(world, this.app.store);
    if (state !== 'ready' && state !== 'going') return;
    const lane = this.many.lane(worldId);
    if (lane) {
      if (lane.game.run.over) return;
      this.editing = { worldId, wasRunning: lane.running };
      lane.running = false;
      this.looking = lane;
      lane.watched = true;
      this.app.play(lane.game);
      this.app.liveStats = lane.stats;
    } else {
      this.editing = { worldId, wasRunning: false };
      this.app.play(new Game(world, this.app.store.run(worldId)!, this.app.options.plainLabels));
    }
    this.app.overlays = this.app.overlays.filter((o) => o.kind !== 'opening');
    this.app.overlays.unshift({ kind: 'opening', step: 'style' });
    this.app.renderOverlay();
  }

  /** Done on Edit setup: save and go home. */
  setupDone() {
    const e = this.editing;
    if (!e) return;
    // B-17: a new hero picked on Edit setup joins the roster as on Approve.
    if (this.app.game && this.app.game.run.turn === 0) this.many.enlist(this.app.game);
    this.app.save();
    this.leavePlay(e.wasRunning);
  }

  /** A tap on an alert's Pause / Flag / Off or its health notch, for this world or for New world defaults. */
  private setAlert(d: DOMStringMap) {
    const scope = d.scope === 'defaults' ? 'defaults' : 'world';
    const worldId = this.app.game?.world.id;
    if (scope === 'world' && !worldId) return;
    const cur: Alerts = scope === 'defaults' ? this.many.book.defaults() : this.many.alertsOf(worldId!);
    const next: Alerts = { on: { ...cur.on }, hpPct: cur.hpPct };
    if (d.cmd === 'dash-alert-preset') {
      const p = ALERT_PRESETS.find((x) => x.id === d.preset);
      if (!p) return;
      next.on = { ...p.alerts.on };
      next.hpPct = p.alerts.hpPct;
    } else if (d.cmd === 'dash-alert-hp') {
      const p = HP_STEPS[Number(d.i)];
      if (p === undefined) return;
      next.hpPct = p;
    } else {
      const id = d.id as AlertId;
      const r = d.r as AlertResponse;
      if (!ALERT_IDS.includes(id) || !['pause', 'flag', 'off'].includes(r)) return;
      next.on[id] = r;
    }
    if (scope === 'defaults') this.many.book.setDefaults(next);
    else this.many.book.set(worldId!, next);
    const modal = this.app.root.querySelector<HTMLElement>('.overlay .modal');
    const y = modal?.scrollTop ?? 0;
    this.app.renderOverlay();
    this.app.root.querySelector<HTMLElement>('.overlay .modal')?.scrollTo(0, y);
  }

  /** B-15: no hero could go to this world: none free (or picked there) and building is locked. */
  heroless(worldId: string): boolean {
    return !this.many.canBuild() && !this.many.freeHeroes(worldId).length;
  }

  /**
   * Can the Hero step change who goes? While building, and (B-17) in Edit setup while the run
   * hasn't started, so a kept world's hero can be swapped for any free roster hero.
   */
  canSwapHero(): boolean {
    const game = this.app.game;
    if (!game || game.run.over || game.run.turn !== 0) return false;
    return this.setupMode === 'build' || this.setupMode === 'edit';
  }

  /** Keep the world on show (bet 012): it is saved, and setup moves on to its hero. */
  keep() {
    if (this.revealing && this.heroless(this.revealing)) return this.app.renderOverlay();
    this.kept();
    openingStep(this.app, 'hero');
  }

  /** The world on show is kept (Keep, or moving on to its hero): its offer leaves the board (I-36). */
  kept() {
    if (this.offer && this.revealing) this.many.takeOffer(this.offer.id, this.revealing);
    this.offer = null;
    this.revealing = null;
  }

  /** Testing URLs (`?seed=`, `?almanac=`, `?rulebook=`) still make a world on demand, with Reroll. */
  private testingNew(): boolean {
    const q = new URLSearchParams(location.search);
    return ['seed', 'almanac', 'rulebook'].some((k) => q.has(k));
  }

  /** I-36: the board of offered worlds, each told by who offers it, with its difficulty. */
  private buildOffers() {
    const list = this.app.root.querySelector<HTMLElement>('.dash-offer-list');
    if (!list) return;
    const offers = this.many.offers();
    const party = this.app.root.querySelector('.dash-party');
    if (party) party.textContent = POOL_WORDS.party(this.many.partyLevel());
    const locks = this.many.roster.unlocks.locks();
    list.innerHTML = offers
      .map((o) => {
        const m = rollModel(o.seed, locks);
        const d = m.descriptors;
        const t = storyText(m, o.seed, questTarget(o.seed, d.goal, d.family), rollHeart(o.seed, 1, d.goal));
        return `<li class="dash-offer"><button data-cmd="dash-offer" data-offer="${esc(o.id)}" aria-label="${esc(POOL_WORDS.look(t.name, o.difficulty))}">
          <span class="offer-diff"><b>${o.difficulty}</b><small>${esc(POOL_WORDS.difficulty)}</small></span>
          <span class="offer-body"><b>${esc(t.teller)}</b>${worldLineHTML(m)}<span class="offer-line muted small">${esc(t.lines[0] ?? '')}</span></span>
        </button></li>`;
      })
      .join('');
  }

  /** Approve the hero you built: saved, then home, straight into play, or live (bet 012). */
  approve(then: 'home' | 'play' | 'live' = 'home'): void {
    const id = this.building;
    const game = this.app.game;
    if (!id || !game || !game.run.player.character) return;
    game.run.style ??= 'balanced';
    this.revealing = null;
    this.many.enlist(game);
    this.many.approve(id);
    this.app.save();
    this.show();
    if (then === 'play') return this.playYourself(id);
    if (then === 'live') return this.onCmd('dash-golive', { world: id });
  }

  /** Play a world yourself (a pinned one opens as Look in). */
  private playYourself(id: string) {
    if (this.many.lane(id)) return this.lookIn(id);
    const world = this.app.store.world(id);
    if (!world) return;
    const state = worldState(world, this.app.store);
    if (state === 'new') return this.buildHero(id);
    if (state === 'ready' || state === 'going') this.app.play(new Game(world, this.app.store.run(id)!, this.app.options.plainLabels));
  }

  /**
   * Look in on a pinned world: the game screen plays it under Watch if it was
   * running (any move of yours takes control, Watch hands it back).
   */
  lookIn(worldId: string) {
    const lane = this.many.lane(worldId);
    if (!lane || this.looking || lane.game.run.over) return;
    const wasRunning = lane.running;
    // A world an alert paused stays paused when you look in, so you can see why (Phil, 2026-12-09, B-08).
    const paused = lane.running ? lane.waiting : null;
    this.looking = lane;
    lane.watched = true;
    this.app.play(lane.game);
    this.app.liveStats = lane.stats;
    // Watch pauses for the same decisions the home screen does.
    this.savedAsk = { ...this.app.watchAsk };
    this.app.watchAsk = this.many.watchAsks(worldId);
    lane.waiting = null;
    lane.flag = null;
    lane.memo.pending = null; // a decision still open when you come home calls again
    // Looking in carries on at home's speed; the Highlights switch is the same one.
    this.app.watchSpeed = this.speed;
    if (paused) {
      const why = `Paused: ${paused.detail}. Tap Watch to let the AI carry on, or play yourself.`;
      lane.game.log(why, 'info');
      this.app.toast(why, 'info');
      this.app.refresh();
    } else if (wasRunning) this.app.startWatch();
    this.schedule();
  }

  /** "‹ Home" while playing: straight home if nothing is at stake, else ask whether the AI keeps playing. */
  askHome() {
    const game = this.app.game;
    if (this.building) return this.show(); // a half-built hero waits, unapproved
    if (this.editing) return this.setupDone();
    if (!game || game.run.over) return this.leavePlay(false);
    this.app.openOverlay({ kind: 'home' });
  }

  /** The question on the way home, for the overlay. */
  homeHTML(): string {
    const game = this.app.game!;
    const pinned = !!this.looking;
    const room = pinned || !this.many.full;
    const name = esc(game.run.player.name);
    return `<div class="modal home-ask" role="dialog" aria-label="Back home">
      <header><span class="eyebrow">${esc(game.world.name)}</span><h1>Back home</h1></header>
      <p>Should the AI keep playing ${name} while you're away?</p>
      <div class="home-go">
        <button class="primary big" data-cmd="dash-home-go" data-run="1"${room ? '' : ' disabled'}>Keep the AI playing${pinned ? '' : ' (goes live)'}</button>
        <button class="big" data-cmd="dash-home-go" data-run="0">Stop: ${name} waits</button>
        <button class="ghost" data-cmd="dismiss">Stay here</button>
      </div>
      ${room ? '' : `<p class="muted small">${MAX_LANES} worlds are live already. Remove one to keep this one running.</p>`}
    </div>`;
  }

  /** Bet 012: one world's page, opened from its row: the full world card, the hero, and what you can do with it. */
  pageHTML(worldId: string): string {
    const w = this.app.store.world(worldId);
    if (!w) return '';
    const state = worldState(w, this.app.store);
    const lane = this.many.lane(worldId);
    const run = lane ? lane.game.run : this.app.store.run(worldId);
    const p = run?.player ?? null;
    const depth = run?.depth ?? 0;
    const live = !!lane && !lane.game.run.over;
    const id = w.id;
    const b = (cls: string, cmd: string, label: string, extra = '') => `<button class="${cls}" data-cmd="${cmd}" data-world="${id}"${extra}>${label}</button>`;
    const forget = b('ghost danger', 'dash-forget', 'Forget');
    const setup = b('ghost', 'dash-setup', 'Edit setup');
    let acts = '';
    if (live && lane!.running && lane!.waiting) {
      const decision = lane!.waiting.id === 'levelup' || lane!.waiting.id === 'shrine';
      acts = `<p class="dc-ask">Your call: ${esc(lane!.waiting.detail)}</p>${b('primary big', 'dash-look', decision ? 'Decide' : 'Look in')}${b('ghost', 'dash-ai', decision ? 'Let the AI choose' : 'Carry on')}${b('ghost', 'dash-stop', 'Pause')}`;
    } else if (live) {
      acts = `${b('primary big', 'dash-look', 'Look in')}${lane!.running ? b('ghost', 'dash-stop', 'Pause') : b('ghost', 'dash-start', '▶ Resume')}${setup}${b('ghost', 'dash-unpin', 'Remove from live')}`;
    } else if (state === 'new') {
      acts = `${b('primary big', 'dash-build', 'Build a hero')}${forget}`;
    } else if (state === 'ready' || state === 'going') {
      const full = this.many.full;
      acts = `${b('primary big', 'dash-play', state === 'going' ? 'Play on' : 'Play')}${b('ghost', 'dash-golive', '▶ Go live', full ? ` disabled title="${MAX_LANES} worlds are live; remove one first"` : '')}${setup}${forget}`;
    } else {
      // Bet 005: a world without a hero waits for one from another world.
      const waits = state === 'fallen' || state === 'left' ? `<p class="muted">${esc(portalScreen('homeWaits'))}</p>` : '';
      // Bet 030: or you send one of your heroes in after what the fallen hero left.
      let rescue = '';
      // B-19: a world whose hero left through the portal takes a new hero the same way.
      if ((state === 'fallen' || state === 'left') && run) {
        const vars = { fallen: run.player.name, n: run.depth };
        const note = state === 'left' ? 'noteLeft' : fallenLeft(run) ? 'note' : 'noteEmpty';
        rescue = `${b('primary big', 'dash-rescue', esc(rescueScreen('send')))}<p class="muted small">${esc(rescueScreen(note, vars))}</p>`;
      }
      acts = `${rescue}${waits}${lane ? b('ghost', 'dash-unpin', 'Remove from live') : ''}${forget}`;
    }
    return `<div class="modal world-page" role="dialog" aria-label="${esc(w.name)}">
      <header><button class="ghost wp-back" data-cmd="dismiss">‹ Home</button><span class="eyebrow">${esc(statusWords(w, state, lane, depth))}</span><h1>${esc(w.name)}</h1>${w.model ? `<p class="muted small wp-diff">${esc(POOL_WORDS.chip(w.model.difficulty ?? 1))}</p>` : ''}</header>
      <div class="wp-acts">${acts}</div>
      ${twoPartsHTML(w, p, run?.style, this.app.options.plainLabels, this.app.options.showScales)}
      ${floorLogHTML(lane ? lane.game.world : w, run && !run.over ? depth : undefined)}
      ${trailHTML(lane ? lane.game.world : w)}
    </div>`;
  }

  /** I-20: something a won world opened that the Heroes page hasn't shown yet. */
  private freshUnlocks(): boolean {
    this.many.heroes();
    return this.many.roster.unlocks.fresh().length > 0;
  }

  /** Bet 024: the roster page: every hero, their character and where they are now. I-20: and what winning has unlocked. Tap a hero for their page. */
  heroesHTML(): string {
    const W = ROSTER_WORDS;
    const rows = this.many
      .heroes()
      .map(({ hero, where }) => {
        const record = recordLine(hero, winsOf(hero).length);
        return `<li class="roster-row ${where.state}"><button class="roster-hero" data-cmd="dash-hero" data-hero="${esc(hero.id)}">
          <b>${esc(hero.name)}</b><span class="muted">${esc(raceAndCharacter(hero.character, hero.race ?? 'human'))}</span>
          <span class="roster-where">${esc(whereLine(where))}</span>${record ? `<span class="roster-record">${esc(record)}</span>` : ''}</button></li>`;
      })
      .join('');
    const U = UNLOCK_WORDS;
    const unlocks = this.many.roster.unlocks;
    const earned = unlocks.earned();
    const fresh = unlocks.fresh().length;
    const items = earned
      .map((u, i) => `<li${i >= earned.length - fresh ? ' class="fresh"' : ''}>${esc(unlockLine(u))}${i >= earned.length - fresh ? ` <span class="dash-new-mark">${esc(U.freshTag)}</span>` : ''}</li>`)
      .join('');
    unlocks.markSeen();
    return `<div class="modal world-page roster-page" role="dialog" aria-label="${esc(W.title)}">
      <header><button class="ghost wp-back" data-cmd="dismiss">‹ Home</button><h1>${esc(W.title)}</h1></header>
      <p class="muted small">${esc(W.note)}</p>
      ${rows ? `<ul class="roster-list">${rows}</ul>` : `<p class="muted">${esc(W.empty)}</p>`}
      <section class="unlocks">
        <h2>${esc(U.title)} <span class="muted small">${esc(winsLine(unlocks.wins))}</span></h2>
        <p class="muted small">${esc(U.note)}</p>
        ${items ? `<ul class="unlock-list">${items}</ul>` : `<p class="muted small">${esc(U.none)}</p>`}
        <p class="small unlock-next">${esc(nextLine(unlocks.next()))}</p>
      </section>
      <div class="roster-foot">
        <button class="ghost danger" data-cmd="dash-startover">${esc(W.startOver)}</button>
        <p class="muted small">${esc(W.startOverNote)}</p>
      </div>
    </div>`;
  }

  /** Bet 029: the shared depot: everything heroes brought home, who brought it and from where. */
  depotHTML(): string {
    const W = DEPOT_WORDS;
    this.many.heroes(); // settle holds first
    const heroes = new Map(this.many.roster.heroes().map((h) => [h.id, h.name]));
    const worlds = new Map(this.app.store.worlds().map((w) => [w.id, w]));
    const runOf = (id: string) => this.app.store.run(id);
    const rows = this.many.roster.depot
      .entries()
      .slice()
      .reverse()
      .map((e) => {
        const held = e.held ? runOf(e.held)?.player.name ?? worlds.get(e.held)?.name ?? '' : '';
        return `<li class="depot-row${e.held ? ' held' : ''}"><b>${esc(depotItemName(e.item.name, e.item.plus))}</b>
          <span class="muted small">${esc(depotFromLine(heroes.get(e.from.heroId) ?? e.from.hero, e.from.world))}</span>${held ? `<span class="small depot-held">${esc(depotHeldLine(held))}</span>` : ''}</li>`;
      })
      .join('');
    return `<div class="modal world-page depot-page" role="dialog" aria-label="${esc(W.title)}">
      <header><button class="ghost wp-back" data-cmd="dismiss">‹ Home</button><h1>${esc(W.title)}</h1></header>
      <p class="muted small">${esc(W.note)}</p>
      ${rows ? `<ul class="depot-list">${rows}</ul>` : `<p class="muted">${esc(W.empty)}</p>`}
    </div>`;
  }

  /** One hero's page: who they are, stats, gear and pack, and how far they got (from their run). */
  heroHTML(heroId: string): string {
    const W = ROSTER_WORDS;
    const at = this.many.heroes().find((h) => h.hero.id === heroId);
    if (!at) return '';
    const { hero, where } = at;
    const ch = hero.character;
    const found = this.many.heroRun(heroId);
    const bar = (k: string, v: number) => `<span class="hs-stat"><i>${k}</i><span class="hs-bar"><span style="width:${Math.min(100, (v / STAT_TOP) * 100).toFixed(0)}%"></span></span><b>${v}</b></span>`;
    let body: string;
    if (hero.kit && (!found || where.state === 'free')) {
      // I-20: back from a win: their level and stats, and what they bring to their next world.
      const k = hero.kit;
      body = `<h2 class="wv-head">${esc(W.stats)}</h2>
        <p>${esc(levelTag(k.level))}</p>
        <span class="hero-stats">${bar('STR', k.str)}${bar('AGI', k.agi)}${bar('VIT', k.vit)}</span>
        ${this.keepHTML(hero.id, where.state === 'free')}`;
    } else if (!found) {
      const c = CHARACTERS[ch];
      const r = raceShift(hero.race ?? 'human');
      body = `<h2 class="wv-head">${esc(W.stats)}</h2>
        <span class="hero-stats">${bar('STR', c.str + r.str)}${bar('AGI', c.agi + r.agi)}${bar('VIT', c.vit + r.vit)}</span>
        <p class="muted small">${esc(W.neverSent)}</p>`;
    } else {
      const { world, run } = found;
      const game = found.game ?? new Game(world, run, this.app.options.plainLabels);
      const p = run.player;
      const label = (it: Player['weapon'] | undefined) => (it ? esc(itemLabel(it, game.ctx, game.lex)) : `<span class="muted">${esc(W.noGear)}</span>`);
      const pack = p.inventory.length
        ? `<ul class="hero-pack">${p.inventory.map((it) => `<li>${esc(itemLabel(it, game.ctx, game.lex))}</li>`).join('')}</ul>`
        : `<p class="muted small">${esc(W.packEmpty)}</p>`;
      body = `<h2 class="wv-head">${esc(W.stats)}</h2>
        <p>${esc(levelLine(p.level, p.xp, xpNeeded(p.level, game.ctx), Math.max(0, p.hp), game.stats.maxHp))}</p>
        <span class="hero-stats">${bar('STR', p.str)}${bar('AGI', p.agi)}${bar('VIT', p.vit)}</span>
        <h2 class="wv-head">${esc(W.progress)}</h2>
        <p><b>${esc(world.name)}</b></p>
        <p class="muted small">${esc(progressLine(run.depth, run.turn, p.kills, p.gold))}</p>
        <h2 class="wv-head">${esc(W.gear)}</h2>
        <dl class="hero-gear"><dt>${esc(W.weapon)}</dt><dd>${label(p.weapon)}</dd><dt>${esc(W.armour)}</dt><dd>${label(p.armor)}</dd><dt>${esc(W.ranged)}</dt><dd>${label(p.bow)}</dd></dl>
        <h2 class="wv-head">${esc(W.pack)} <span class="muted small">${p.inventory.length}</span></h2>
        ${pack}`;
    }
    const busy = where.state === 'waiting' || where.state === 'out';
    const acts = busy
      ? `<button class="primary" data-cmd="dash-world" data-world="${where.worldId}">${esc(W.openWorld)}</button>
        <button class="ghost danger" disabled>${esc(W.delete)}</button><p class="muted small">${esc(W.deleteBusy)}</p>`
      : `<button class="ghost danger" data-cmd="dash-hero-delete" data-hero="${esc(hero.id)}">${esc(W.delete)}</button>`;
    return `<div class="modal world-page hero-page" role="dialog" aria-label="${esc(hero.name)}">
      <header><button class="ghost wp-back" data-cmd="dismiss">${esc(W.back)}</button><span class="eyebrow">${esc(whereLine(where))}</span><h1>${esc(hero.name)}</h1></header>
      <p><b>${esc(raceAndCharacter(ch, hero.race ?? 'human'))}</b> <span class="muted small">${esc(RACE_WORDS[hero.race ?? 'human'].trait)} ${esc(characterTrait(ch))}</span></p>
      <p class="muted small">${esc(FLAG_UI.skill(CHARACTER_FLAG[ch]))}${ABILITY_LINES[ch] ? ` ${esc(ABILITY_LINES[ch]!)}` : ''}</p>
      ${body}
      <div class="wp-acts hero-acts">${acts}</div>
    </div>`;
  }

  /**
   * I-20: what a returning hero brings to their next world: one thing (CARRY) from all they
   * carried out of the world they won. Tap to change while they are free; the AI's pick until then.
   */
  keepHTML(heroId: string, editable = true): string {
    const hero = this.many.roster.hero(heroId);
    const k = hero?.kit;
    if (!hero || !k) return '';
    const U = UNLOCK_WORDS;
    const haul = haulOf(k);
    const kept = keptOf(k);
    const limit = keepLimit(k);
    // Bet 029: the pick sits in the depot; once a hero takes it out it is settled.
    editable = editable && this.many.roster.canRepick(hero);
    if (!haul.length || !limit) return `<div class="keep-pick" data-hero="${esc(heroId)}"><p class="muted small">${esc(U.keepNone)}</p></div>`;
    const chips = haul
      .map((it, i) => {
        const on = kept.includes(i);
        return editable
          ? `<button class="keep-chip${on ? ' on' : ''}" data-cmd="dash-keep-item" data-hero="${esc(heroId)}" data-i="${i}" aria-pressed="${on}">${esc(it.name)}</button>`
          : on ? `<span class="keep-chip on">${esc(it.name)}</span>` : '';
      })
      .join('');
    return `<div class="keep-pick" data-hero="${esc(heroId)}">
      <h2 class="wv-head">${esc(editable ? keepHead(limit) : DEPOT_WORDS.brings)}</h2>
      <div class="keep-chips">${chips}</div>
      <p class="muted small">${esc(editable ? DEPOT_WORDS.keepNote : DEPOT_WORDS.keepSettled)}</p>
    </div>`;
  }

  /** A two-step button in the page itself (embedded viewers suppress confirm() dialogs). True once armed and tapped again. */
  private armed(cmd: string, sure: string): boolean {
    const btn = this.app.root.querySelector<HTMLElement>(`.overlay [data-cmd="${cmd}"]`);
    if (btn && !btn.dataset.armed) {
      btn.dataset.armed = '1';
      btn.textContent = sure;
      btn.classList.add('armed');
      return false;
    }
    return true;
  }

  /** Bet 012: Needs you, at the top of home: one slim row per live world waiting on your call. */
  private paintNeeds() {
    const sec = this.app.root.querySelector<HTMLElement>('.dash-needs');
    if (!sec) return;
    const waiting = this.many.waiting.filter((l) => l.running);
    const key = waiting.map((l) => `${l.worldId}:${l.waiting!.id}:${l.waiting!.detail}`).join(',');
    if (sec.dataset.key === key) return;
    sec.dataset.key = key;
    sec.hidden = !waiting.length;
    sec.querySelector('.dash-ncount')!.textContent = waiting.length > 1 ? String(waiting.length) : '';
    sec.querySelector('.dash-needs-list')!.innerHTML = waiting
      .map((l) => {
        const w = l.waiting!;
        const decision = w.id === 'levelup' || w.id === 'shrine';
        const call = w.detail[0].toUpperCase() + w.detail.slice(1);
        return `<li class="need-row" data-world-id="${l.worldId}">
          <div class="need-what"><b>${esc(l.game.world.name)}</b><span>${esc(call)}</span></div>
          <button class="primary" data-cmd="dash-look" data-world="${l.worldId}">${decision ? 'Decide' : 'Look in'}</button>
          <button class="ghost" data-cmd="dash-ai" data-world="${l.worldId}">${decision ? 'Let the AI choose' : 'Carry on'}</button>
        </li>`;
      })
      .join('');
  }

  /** Close the world page (an action on it takes you elsewhere). */
  private closePage() {
    if (!this.app.overlays.some((o) => o.kind === 'world')) return;
    this.app.overlays = this.app.overlays.filter((o) => o.kind !== 'world');
    this.app.renderOverlay();
  }

  /** Redraw the world page if it is open, keeping All scales open or shut. */
  private refreshPage() {
    if (this.app.overlays[0]?.kind !== 'world') return;
    const el = this.app.root.querySelector<HTMLElement>('.overlay');
    const reopen = el ? keepOpen(el) : () => {};
    this.app.renderOverlay();
    reopen();
  }

  /** Leave the game screen for home. `run`: the AI keeps playing this world (pinning it if it isn't). */
  leavePlay(run: boolean) {
    const game = this.app.game;
    const lane = this.looking;
    this.app.overlays = [];
    this.app.teardownPlay(); // stops Watch, which saves (home stays open while `looking` is set)
    this.app.save();
    this.looking = null;
    this.app.game = null;
    this.app.liveStats = new WatchStats();
    if (lane) {
      // A "let the hero decide from now on" made while looking in carries over.
      if (!this.editing) this.many.takeWatchAsks(lane.worldId, this.app.watchAsk);
      lane.memo.pending = null;
      if (this.savedAsk) this.app.watchAsk = this.savedAsk;
      lane.watched = false;
      lane.running = run && !lane.game.run.over;
      const r = lane.game.run;
      if (r.over) lane.last = endLine(lane.game);
      else {
        const said = [...r.log].reverse().find((l) => l.tone !== 'dim');
        if (said) lane.last = said.text;
      }
      this.many.save(lane);
    } else if (run && game && !game.run.over) {
      const pinned = this.many.pin(game.world.id);
      if (pinned) pinned.running = true;
    }
    this.show();
    this.schedule();
  }

  /** Whether alerts are on at all. */
  get asking(): boolean {
    return this.many.alerting;
  }

  /** Another screen is taking over: save the pinned worlds. Running ones keep playing in the background. */
  close() {
    if (this.open) this.many.saveAll();
  }

  onCmd(cmd: string, d: DOMStringMap): void {
    const id = d.world ?? '';
    // These leave home or reshape it: the world page closes first.
    if (['dash-look', 'dash-build', 'dash-play', 'dash-setup', 'dash-golive', 'dash-new', 'dash-offer'].includes(cmd)) this.closePage();
    switch (cmd) {
      case 'dash-world':
        // From the Heroes page, a hero's world opens in its place.
        while (this.app.overlays[0]?.kind === 'hero' || this.app.overlays[0]?.kind === 'heroes') this.app.overlays.shift();
        return this.app.openOverlay({ kind: 'world', worldId: id });
      case 'dash-heroes':
        return this.app.openOverlay({ kind: 'heroes' });
      case 'dash-depot':
        return this.app.openOverlay({ kind: 'depot' });
      case 'dash-hero':
        return this.app.openOverlay({ kind: 'hero', heroId: d.hero ?? '' });
      case 'dash-keep-item': {
        // I-20: change what a returning hero brings; redraw the picker where it is (win screen or hero page).
        this.many.roster.keep(d.hero ?? '', Number(d.i));
        const box = this.app.root.querySelector<HTMLElement>(`.keep-pick[data-hero="${CSS.escape(d.hero ?? '')}"]`);
        if (box) box.outerHTML = this.keepHTML(d.hero ?? '');
        return;
      }
      case 'dash-hero-delete': {
        if (!this.armed(cmd, ROSTER_WORDS.deleteSure)) return;
        this.many.deleteHero(d.hero ?? '');
        // Back to the Heroes page.
        this.app.overlays = this.app.overlays.filter((o) => o.kind !== 'hero');
        return this.app.renderOverlay();
      }
      case 'dash-startover': {
        if (!this.armed(cmd, ROSTER_WORDS.startOverSure)) return;
        this.many.startOver();
        this.app.overlays = this.app.overlays.filter((o) => o.kind !== 'hero' && o.kind !== 'heroes' && o.kind !== 'world' && o.kind !== 'options');
        this.app.renderOverlay();
        return this.show();
      }
      case 'dash-look':
        return this.lookIn(id);
      case 'dash-home':
        return this.askHome();
      case 'dash-home-go':
        return this.leavePlay(d.run === '1');
      case 'dash-approve':
        return this.approve((d.then as 'home' | 'play' | 'live') ?? 'home');
      case 'dash-build':
        return this.buildHero(id);
      case 'dash-rescue':
        // Bet 030: a new hero rejoins a fallen world; pick them on the Hero step as for any world.
        this.app.overlays = this.app.overlays.filter((o) => o.kind !== 'world');
        if (this.many.rejoin(id)) return this.buildHero(id);
        break;
      case 'dash-ai':
        this.many.aiDecides(id);
        break;
      case 'dash-alert':
      case 'dash-alert-hp':
      case 'dash-alert-preset':
        return this.setAlert({ ...d, cmd });
      case 'dash-setup':
        return this.editSetup(id);
      case 'dash-setup-done':
        return this.setupDone();
      case 'dash-flag-ok': {
        const lane = this.many.lane(id);
        if (lane) lane.flag = null;
        break;
      }
      case 'dash-asks': {
        const on = !this.asking;
        this.many.setAlerting(on);
        if (!on) for (const l of this.many.lanes) l.waiting = null;
        if (this.app.overlays[0]?.kind === 'options') this.app.renderOverlay();
        break;
      }
      case 'dash-start':
        this.many.setRunning(id, true);
        break;
      case 'dash-stop':
        this.many.setRunning(id, false);
        break;
      case 'dash-pin':
        // A pin puts the world live at the top, paused: Resume sets the AI playing it.
        this.many.pin(id);
        this.build();
        return this.schedule();
      case 'dash-unpin':
        this.many.remove(id);
        this.build();
        return this.refreshPage();
      case 'dash-golive':
        // Go live = pin and run in one tap (home screen proposal, quick fix 4).
        if (this.many.pin(id)) this.many.setRunning(id, true);
        this.build();
        return this.schedule();
      case 'dash-reroll': {
        // Rolling is free (bet 012): the shown world goes, a fresh one takes its place.
        const old = this.revealing;
        this.revealing = null;
        this.app.teardownPlay();
        this.app.game = null;
        if (old) this.many.forget(old);
        return this.onCmd('dash-new', {});
      }
      case 'dash-keep':
        return this.keep();
      case 'dash-offer': {
        // I-36: hear an offer: its world is made and shown; Take keeps it, Back leaves it on the board.
        const offer = this.many.pool.offer(d.offer ?? '');
        if (!offer) return this.buildOffers();
        const ff = this.app.options.forceFlags;
        const forced = [ff === 'hunted' || ff === 'both' ? 'flag:hunted' : '', ff === 'locked' || ff === 'both' ? 'flag:locked-stairs' : ''].filter(Boolean);
        this.many.heroes();
        const w = this.many.createFromOffer(offer, { almanac: forced.join(',') || undefined, locks: this.many.roster.unlocks.locks() });
        this.revealing = w.id;
        this.offer = offer;
        return this.buildHero(w.id);
      }
      case 'dash-offer-back':
        return this.show();
      case 'dash-new': {
        // ?seed= and ?almanac= pin a new world; ?rulebook=0 gives the old bare start.
        const url = worldOptsFromUrl(location.search);
        // Options › Testing › Twists on new worlds adds flags on top of any ?almanac= overrides.
        const ff = this.app.options.forceFlags;
        const forced = [ff === 'hunted' || ff === 'both' ? 'flag:hunted' : '', ff === 'locked' || ff === 'both' ? 'flag:locked-stairs' : ''].filter(Boolean);
        const almanac = [url.opts.almanac, ...forced].filter(Boolean).join(',') || undefined;
        // I-20: what no world has unlocked yet stays out of the roll.
        this.many.heroes();
        const w = this.many.create(url.seed ?? randomSeed(), { almanac, rulebook: url.opts.rulebook, locks: this.many.roster.unlocks.locks() });
        // Straight into setup (Phil, 2026-12-08): see the world in full, then build its hero.
        // Bet 012: it shows as a reveal, with Reroll and Keep (the old bare start has no setup).
        if (w.rulebook) this.revealing = w.id;
        return this.buildHero(w.id);
      }
      case 'dash-play':
        return this.playYourself(id);
      case 'dash-forget': {
        const btn = this.app.root.querySelector<HTMLElement>(`[data-cmd="dash-forget"][data-world="${id}"]`);
        if (btn && !btn.dataset.armed) {
          // Two-step in the page itself: embedded viewers suppress confirm() dialogs.
          btn.dataset.armed = '1';
          btn.textContent = 'Forget it for good?';
          btn.classList.add('armed');
          return;
        }
        this.many.forget(id);
        this.closePage();
        return this.build();
      }
      case 'dash-sort':
        this.sort = (d.sort as SortId) ?? 'newest';
        try {
          this.app.store.kv.setItem(SORT_KEY, this.sort);
        } catch {
          /* private mode */
        }
        this.app.root.querySelectorAll<HTMLElement>('[data-cmd="dash-sort"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sort === this.sort)));
        return this.buildList();
      case 'dash-all': {
        // One toggle (bet 012): pause every live world, or set them all going again.
        const on = !this.many.lanes.some((l) => l.running);
        for (const l of this.many.lanes) this.many.setRunning(l.worldId, on);
        break;
      }
      case 'dash-speed':
        this.speed = Number(d.i) || 0;
        this.app.root.querySelectorAll<HTMLElement>('[data-cmd="dash-speed"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.i === String(this.speed))));
        break;
      case 'dash-highlights':
        this.app.watchHighlights = !this.app.watchHighlights;
        saveWatchHighlights(this.app.watchHighlights);
        this.app.root.querySelector('.dash-hl')?.setAttribute('aria-pressed', String(this.highlights));
        break;
    }
    this.paint(true);
    this.buildList(false);
    this.refreshPage();
    this.schedule();
  }

  // ---------------------------------------------------------------------------
  // The clock and drawing
  // ---------------------------------------------------------------------------

  /** One move in every running world per tick, at Watch's speeds. */
  private schedule() {
    window.clearTimeout(this.timer);
    if (!this.open || !this.many.lanes.some((l) => l.running)) return;
    this.timer = window.setTimeout(() => this.tick(), Math.max(DASH_MIN_MS, WATCH_MS[this.speed]));
  }

  /** Bet 013: Highlights is on and there is something to slow down from (above 2×). */
  get highlights(): boolean {
    return this.app.watchHighlights;
  }

  private tick() {
    if (!this.open) return;
    // Faster than a tick every DASH_MIN_MS, one tick carries several moves per world (16×: two).
    const tickMs = Math.max(DASH_MIN_MS, WATCH_MS[this.speed]);
    const moves = Math.max(1, Math.round(DASH_MIN_MS / WATCH_MS[this.speed]));
    // Highlights: a world with something worth seeing drops to 2× (one move per 2×-length of ticks).
    // B-12, B-13: with Highlights on, even at 2× a trade or new gear lingers for HIGHLIGHTS.lingerMs.
    if (this.highlights) this.many.stepHighlights(moves, Math.max(1, Math.round(WATCH_MS[WATCH_2X] / tickMs)), Math.max(1, Math.round(HIGHLIGHTS.lingerMs / tickMs)));
    else for (let i = 0; i < moves; i++) this.many.stepAll();
    this.paint(false);
    if (performance.now() - this.listedAt > LIST_MS) this.buildList(false);
    this.flagBack();
    this.schedule();
  }

  /** While you play one world, the way home shows how many pinned worlds wait for you. */
  private flagBack() {
    const fab = this.app.root.querySelector<HTMLElement>('.dash-backfab');
    if (!fab) return;
    const n = this.many.waiting.filter((l) => l !== this.looking).length;
    const text = n ? `‹ Home <b class="fab-badge" aria-label="${n} waiting">${n}</b>` : '‹ Home';
    if (fab.innerHTML !== text) {
      fab.innerHTML = text;
      fab.classList.toggle('waiting', n > 0);
    }
  }

  /** Rebuild the pinned cards (pinned or unpinned) and the list. */
  private build() {
    const grid = this.app.root.querySelector<HTMLElement>('.dash-grid');
    if (!grid) return;
    grid.innerHTML = this.many.lanes
      .map(
        (l) => `<li class="dash-card" data-lane="${l.worldId}">
          ${pinHTML(l.worldId, true)}
          <div class="dc-look" data-cmd="dash-look" data-world="${l.worldId}" role="button" tabindex="0" title="Look in on this world">
            <div class="dc-head"></div>
            <div class="dc-row"><canvas class="dc-mini" style="aspect-ratio:${MINI_W}/${MINI_H}" aria-hidden="true"></canvas><div class="dc-live"></div></div>
            <div class="dc-more"></div>
          </div>
          <div class="dc-btns"></div>
        </li>`,
      )
      .join('');
    const count = this.app.root.querySelector('.dash-count');
    if (count) count.textContent = `${this.many.lanes.length} of ${MAX_LANES}`;
    this.app.root.querySelector('.dash-live-sec')?.classList.toggle('empty', !this.many.lanes.length);
    if (!this.many.lanes.length) grid.innerHTML = `<li class="dash-empty muted">Nothing live. Tap <b>Go live</b> on a world below to let the AI play it.</li>`;
    this.buildOffers();
    this.buildList();
    this.paint(true);
  }

  /** On the live strip and still going: such a world's card is at the top. */
  private isLive(worldId: string): boolean {
    const lane = this.many.lane(worldId);
    return !!lane && !lane.game.run.over;
  }

  /** The list of every world, sorted. Rebuilt only when something in it has changed (a tap never lands on a vanished button). */
  private buildList(force = true) {
    this.listedAt = performance.now();
    const list = this.app.root.querySelector<HTMLElement>('.dash-list');
    if (!list) return;
    // A live world shows once, as its card at the top, not again in the list.
    const worlds = this.app.store.worlds().filter((w) => !this.app.exp.owns(w.id) && !this.isLive(w.id));
    const rows = worlds.map((w) => {
      const lane = this.many.lane(w.id);
      const state = worldState(w, this.app.store);
      const player = lane ? lane.game.run.player : (this.app.store.run(w.id)?.player ?? null);
      const style = lane ? lane.game.run.style : this.app.store.run(w.id)?.style;
      const depth = lane ? lane.game.run.depth : (this.app.store.run(w.id)?.depth ?? 0);
      return { w, lane, state, player, style, depth, rank: lane && !lane.game.run.over ? STATUS_ORDER.pinned : STATUS_ORDER[state] };
    });
    const deepest = (r: (typeof rows)[number]) => Math.max(r.w.deepest, r.depth);
    rows.sort((a, b) =>
      this.sort === 'name'
        ? a.w.name.localeCompare(b.w.name)
        : this.sort === 'deepest'
          ? deepest(b) - deepest(a)
          : this.sort === 'status'
            ? a.rank - b.rank || b.w.created - a.w.created
            : b.w.created - a.w.created,
    );
    const key = `${this.sort}|${this.many.full}|${rows.map((r) => `${r.w.id}:${r.state}:${r.rank}:${r.depth}:${r.player?.level ?? ''}:${r.lane?.running ?? ''}`).join(',')}`;
    if (!force && list.dataset.key === key) return;
    list.dataset.key = key;
    const wc = this.app.root.querySelector('.dash-wcount');
    if (wc) wc.textContent = String(rows.length);
    const open = keepOpen(list);
    // Finished (won) worlds fold into one group at the bottom (bet 012). Bet 005: a world whose
    // hero fell or left isn't finished: it waits for a hero from another world.
    const done = (r: (typeof rows)[number]) => r.state === 'won';
    const full = this.many.full;
    const row = (r: (typeof rows)[number]) => rowHTML(r.w, r.state, r.lane, r.player, r.depth, full);
    const going = rows.filter((r) => !done(r));
    const finished = rows.filter(done);
    const wasOpen = !!list.querySelector('.dash-finished[open]');
    list.innerHTML = rows.length
      ? going.map(row).join('') +
        (finished.length ? `<li class="dash-finished-li"><details class="dash-finished"${wasOpen ? ' open' : ''}><summary>Finished <span class="muted">(${finished.length})</span></summary><ul class="dash-list">${finished.map(row).join('')}</ul></details></li>` : '')
      : this.many.lanes.length
        ? `<li class="dash-empty muted">Every world is live, above.</li>`
        : `<li class="dash-empty muted">No worlds yet. Pick one from <b>${esc(POOL_WORDS.title)}</b> above.</li>`;
    open();
  }

  /** Redraw each card's live part; heads and buttons only when they change. */
  private paint(force: boolean) {
    const now = performance.now();
    if (this.looking || !this.app.root.querySelector('.dash-screen') || (!force && now - this.paintedAt < PAINT_MS)) return;
    this.paintedAt = now;
    // The mini views first (I-05), before any text changes, so reading their size doesn't force
    // a fresh layout. Each is redrawn only when its world has moved since its last frame.
    for (const lane of this.many.lanes) {
      const mini = this.app.root.querySelector<HTMLCanvasElement>(`.dash-card[data-lane="${lane.worldId}"] .dc-mini`);
      const at = `${lane.game.run.gen}|${lane.game.run.turn}|${lane.game.run.depth}`;
      if (!mini || mini.dataset.at === at) continue;
      const t0 = performance.now();
      if (drawMini(mini, lane.game)) mini.dataset.at = at;
      this.miniMs += performance.now() - t0;
      this.miniDraws++;
    }
    this.paintNeeds();
    for (const lane of this.many.lanes) {
      const card = this.app.root.querySelector<HTMLElement>(`.dash-card[data-lane="${lane.worldId}"]`);
      if (!card) continue;
      const state = lane.game.run.over ? 'over' : lane.running && lane.waiting ? 'waiting' : lane.running ? 'running' : 'stopped';
      card.dataset.state = state;
      card.classList.toggle('flagged', !!lane.flag && state !== 'waiting');
      const p = lane.game.run.player;
      const headKey = `${p.level}|${p.str}|${p.agi}|${p.vit}|${lane.game.run.style ?? ''}`;
      const head = card.querySelector<HTMLElement>('.dc-head')!;
      if (head.dataset.key !== headKey) {
        head.dataset.key = headKey;
        const reopen = keepOpen(head);
        head.innerHTML = `<h3>${esc(lane.game.world.name)}</h3><span class="dc-who">${heroLine(p)}</span>`;
        reopen();
      }
      card.querySelector<HTMLElement>('.dc-live')!.innerHTML = liveHTML(lane, this.highlights && this.speed > WATCH_2X);
      card.querySelector<HTMLElement>('.dc-more')!.innerHTML = moreHTML(lane);
      const pa = this.app.root.querySelector<HTMLElement>('.dash-pauseall');
      const label = this.many.lanes.some((l) => l.running) ? 'Pause all' : 'Resume all';
      if (pa && pa.textContent !== label) pa.textContent = label;
      const btns = card.querySelector<HTMLElement>('.dc-btns')!;
      const btnKey = `${state}|${lane.waiting?.detail ?? ''}|${lane.flag?.detail ?? ''}`;
      if (btns.dataset.key !== btnKey) {
        btns.dataset.key = btnKey;
        btns.innerHTML = buttonsHTML(lane, state);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

/** "All scales" stays open when a row or card is redrawn: note which are open, then reopen them. */
function keepOpen(el: HTMLElement): () => void {
  const key = (d: Element) => (d.closest<HTMLElement>('.dash-row')?.dataset.worldId ?? d.closest<HTMLElement>('.dash-card')?.dataset.lane ?? '') + (d.className ?? '');
  const open = new Set([...el.querySelectorAll('details[open]')].map(key));
  return () => {
    if (open.size) el.querySelectorAll<HTMLDetailsElement>('details').forEach((d) => (d.open = open.has(key(d))));
  };
}

/** Short column labels for the rule strip, so every world's levels line up and read at a glance. */
function shortName(name: string): string {
  return name.length <= 4 ? name : name.slice(0, 3);
}

/**
 * The world part: one cell per rule, always in the same order, shaded by level
 * (blank when the world doesn't have the rule). Down a list, the columns line
 * up, so "the heavy one" is the row with a dark Weight cell.
 */
function ruleStripHTML(w: World, plain: boolean): string {
  const L = lexiconFor(w, plain);
  const ctx = { rules: new Set(w.rules), levels: w.levels };
  const cells = RULE_ORDER.map((r: RuleId) => {
    const name = L.rule(r).name;
    const lv = levelOf(ctx, r);
    return `<li class="rs-cell lv${lv}" title="${esc(name)}: ${lv ? `level ${lv}` : 'off'}"><span>${esc(shortName(name))}</span><b>${lv || '–'}</b></li>`;
  }).join('');
  return `<ol class="rule-strip" aria-label="Rule levels, 0 to 4">${cells}</ol>`;
}

/** The hero part: character, style, level, and STR/AGI/VIT as bars. No fit badge (bet 026: the story hints at fit instead). */
function heroPartHTML(p: Player | null, style: StyleId | undefined): string {
  if (!p?.character) return `<div class="dl-hero none"><span class="dl-label">Hero</span><span class="muted">No hero yet</span></div>`;
  const ch = p.character as CharacterId;
  const bar = (k: string, v: number) => `<span class="hs-stat"><i>${k}</i><span class="hs-bar"><span style="width:${Math.min(100, (v / STAT_TOP) * 100).toFixed(0)}%"></span></span><b>${v}</b></span>`;
  return `<div class="dl-hero">
      <span class="dl-label">Hero</span>
      <span class="dl-who"><b>${esc(p.name)}</b> · ${esc(raceAndCharacter(ch, p.race))} · ${esc(STYLE_WORDS[style ?? 'balanced'].name)} · level ${p.level}</span>
      <span class="hero-stats">${bar('STR', p.str)}${bar('AGI', p.agi)}${bar('VIT', p.vit)}</span>
    </div>`;
}

/** World details and hero details, side by side (stacked on a phone). */
function twoPartsHTML(w: World, p: Player | null, style: StyleId | undefined, plain: boolean, peek = false): string {
  return `<div class="dl-parts">
      ${w.model ? worldPartHTML(w, peek) : `<div class="dl-world"><span class="dl-label">World</span>${ruleStripHTML(w, plain)}</div>`}
      ${heroPartHTML(p, style)}
    </div>`;
}

function liveHTML(lane: Lane, highlights = false): string {
  const g = lane.game;
  const p = g.run.player;
  const max = Math.max(1, g.stats.maxHp);
  const share = Math.max(0, Math.min(1, p.hp / max));
  const tone = share >= 0.6 ? 'good' : share >= 0.3 ? 'warn' : 'bad';
  const best = g.world.deepest;
  return `<div class="dc-depth"><b>${g.run.depth}</b><span>depth${best > g.run.depth ? ` · best ${best}` : ''}</span></div>
    <div class="dc-hp ${tone}" title="Health ${p.hp}/${max}"><i style="width:${(share * 100).toFixed(0)}%"></i><span>♥ ${p.hp}/${max}</span></div>${buffsHTML(p, 'card')}${synergiesHTML(p, 'card')}
    <div class="dc-nums muted small">${p.kills} kills · turn ${g.run.turn}</div>${
      highlights && lane.running && !lane.waiting && !g.run.over
        ? lane.pace.why || lane.pace.hold
          ? `<div class="dc-pace hot">● ${esc(lane.pace.why ?? 'watching')}</div>`
          : `<div class="dc-pace">⏩ fast-forward</div>`
        : ''
    }`;
}

/** B-12 follow-on: what the AI just did at a shop, until it leaves that floor. */
function shopLine(lane: Lane): string {
  const text = shopNoteNow(lane.game, lane);
  return text ? `<div class="dc-shop small" title="${esc(text)}">${esc(text)}</div>` : '';
}

function moreHTML(lane: Lane): string {
  return `${shopLine(lane)}<p class="dc-last small">${esc(lane.last)}</p>`;
}

function buttonsHTML(lane: Lane, state: string): string {
  const id = lane.worldId;
  if (state === 'waiting' && lane.waiting) {
    const decision = lane.waiting.id === 'levelup' || lane.waiting.id === 'shrine';
    // The buttons for it are under Needs you at the top (bet 012); the tile only says what it waits on.
    return `<p class="dc-ask">${decision ? 'Waiting on your call' : 'Paused'}: ${esc(lane.waiting.detail)}</p>`;
  }
  const page = `<button class="ghost dc-page" data-cmd="dash-world" data-world="${id}" aria-label="World page" title="This world's page: setup, remove from live">⋯</button>`;
  if (state === 'over') return `<button class="ghost" data-cmd="dash-unpin" data-world="${id}">Remove</button>${page}`;
  const flag = lane.flag
    ? `<p class="dc-flag">⚑ ${esc(lane.flag.detail[0].toUpperCase() + lane.flag.detail.slice(1))} <button class="ghost" data-cmd="dash-flag-ok" data-world="${id}" aria-label="Dismiss">✕</button></p>`
    : '';
  const main = state === 'running' ? `<button class="ghost" data-cmd="dash-stop" data-world="${id}">Stop</button>` : `<button class="primary" data-cmd="dash-start" data-world="${id}">▶ Resume</button>`;
  return `${flag}${main}${page}`;
}

/** Where a world stands, as a short pill on its row and its page. */
function statusWords(w: World, state: WorldState, lane: Lane | undefined, depth: number): string {
  const end = w.history[w.history.length - 1];
  if (lane && !lane.game.run.over) return `Live · floor ${lane.game.run.depth}`;
  if (state === 'going') return `Floor ${depth}`;
  if (state === 'fallen') return end ? `Fallen at ${end.depth}` : 'Fallen';
  if (state === 'won') return 'Won';
  if (state === 'left') return portalScreen('statusLeft');
  return state === 'new' ? 'New' : 'Ready';
}

/** The hero in a few words: "Yara · Rogue · Level 3". */
function heroLine(p: Player | null): string {
  if (!p?.character) return 'No hero yet';
  return `${esc(p.name)} · ${esc(raceAndCharacter(p.character as CharacterId, p.race))} · Level ${p.level}`;
}

/** The pin in a card's corner: pins a world live at the top (paused), or unpins it. */
function pinHTML(id: string, pinned: boolean, full = false): string {
  const label = pinned ? PIN_WORDS.unpin : full ? PIN_WORDS.full(MAX_LANES) : PIN_WORDS.pin;
  return `<button class="ghost dash-pin${pinned ? ' on' : ''}" data-cmd="${pinned ? 'dash-unpin' : 'dash-pin'}" data-world="${id}" aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${pinned}"${!pinned && full ? ' disabled' : ''}>${ICON.pin}</button>`;
}

/** One world in the list, compact (bet 012): name, status, the world in a line, the hero in a few words. Tap opens its page. */
function rowHTML(w: World, state: WorldState, lane: Lane | undefined, p: Player | null, depth: number, full = false): string {
  const live = !!lane && !lane.game.run.over;
  // Only a world with a hero ready can be pinned (the same worlds that can go live).
  const pin = !live && (state === 'ready' || state === 'going') ? pinHTML(w.id, false, full) : '';
  return `<li class="dash-row compact" data-world-id="${w.id}" data-state="${live ? 'pinned' : state}" data-cmd="dash-world" data-world="${w.id}" role="button" tabindex="0" aria-label="Open ${esc(w.name)}">
      <div class="dl-top"><h3>${esc(w.name)}</h3>${pin}<span class="dl-pill ${live ? 'live' : state}">${esc(statusWords(w, state, lane, depth))}</span></div>
      <div class="dl-line">${w.model ? worldLineHTML(w.model) : '<span class="wl-words muted">Old-style world</span>'}</div>
      ${w.model ? `<div class="dl-quest small">⚑ ${esc(questOf(w, true))} · ${esc(POOL_WORDS.chip(w.model.difficulty ?? 1))}</div>` : ''}
      <div class="dl-heroline muted small">${state === 'left' ? esc(portalScreen('rowWaits')) : heroLine(p)}</div>
    </li>`;
}
