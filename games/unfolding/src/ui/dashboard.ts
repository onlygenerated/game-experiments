/**
 * Bet 006: the home screen. A sortable list of every world you have (create as
 * many as you like; play one yourself, or put it live), and the live view: up
 * to three worlds playing themselves, one card each (mini map, depth, health,
 * Watch's live stats, the last line of its log), with start and stop. Live
 * worlds keep playing while you play another or look in on one. The worlds
 * themselves are src/ui/many-worlds.ts.
 */
import { Game } from '../engine/game.ts';
import { randomSeed, worldOptsFromUrl } from '../engine/world.ts';
import type { World } from '../engine/types.ts';
import { esc } from './hud.ts';
import { RULE_ORDER } from '../rules/rules.ts';
import { lexiconFor } from '../theme/lexicon.ts';
import { CHARACTER_WORDS, FIT_WORDS, STYLE_WORDS } from '../theme/characters-text.ts';
import { fitOf } from '../rules/characters.ts';
import { levelOf } from '../rules/dials.ts';
import { WATCH_LABEL, WATCH_MS } from './autoplay.ts';
import { ASK_WORDS, endLine, ManyWorlds, MAX_LANES, worldState, type Lane, type WorldState } from './many-worlds.ts';
import { WatchStats, watchStatsHTML } from './watch-stats.ts';
import { drawMini, MINI_H, MINI_W } from './mini-view.ts';
import type { App } from './app.ts';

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
const STATUS_ORDER: Record<WorldState | 'live', number> = { live: 0, going: 1, new: 2, won: 3, fallen: 4 };

export class Dashboard {
  many: ManyWorlds;
  speed = 1;
  private timer = 0;
  private paintedAt = 0;
  private listedAt = 0;
  private open = false;
  sort: SortId = 'newest';
  /** Slice 2: the world you are looking in on, full screen. The other worlds keep playing. */
  looking: Lane | null = null;
  /** Time spent drawing mini views, and how many, for checking their cost (read from the console). */
  miniMs = 0;
  miniDraws = 0;
  /** Watch's decision pauses, put back when you return to the dashboard. */
  private savedAsk: App['watchAsk'] | null = null;

  constructor(private app: App) {
    this.many = new ManyWorlds(app.store, app.store.kv, app.options.plainLabels);
    const saved = app.store.kv.getItem(SORT_KEY) as SortId | null;
    if (saved && SORTS.some((x) => x.id === saved)) this.sort = saved;
  }

  /** The home screen: every world, and the live ones. Live worlds carry on where they were. */
  show() {
    this.looking = null;
    this.app.teardownPlay();
    this.app.game = null;
    this.many.load();
    this.open = true;
    this.screen();
  }

  /** Draw the home screen around the worlds already loaded. */
  private screen() {
    const exp = this.app.exp.live() ? `<p class="muted small old-exp">An old expedition is still going. <button class="ghost" data-cmd="exp-open">Open it</button></p>` : '';
    this.app.root.innerHTML = `<div class="screen dash-screen">
      <header class="dash-head">
        <h1 class="logo">Unfolding</h1>
        <button class="primary" data-cmd="dash-new">Create a new world</button>
        <button class="ghost" data-cmd="options">Options</button>
      </header>
      <p class="muted dash-lede">Every world is born with its own rulebook and gets one hero. Play a world yourself, or put up to ${MAX_LANES} live and watch the AI play them. A live world that needs your call stops and lights up its card.</p>
      <section class="dash-live-sec">
        <div class="dash-sec-head">
          <h2>Live <span class="muted dash-count"></span></h2>
          <div class="dash-ctl">
            <button class="ghost" data-cmd="dash-all" data-on="1">Start all</button>
            <button class="ghost" data-cmd="dash-all" data-on="0">Stop all</button>
            <button class="ghost dash-asks" data-cmd="dash-asks" aria-pressed="${this.asking}" title="When on, a world stops for level-ups and shrines until you decide">Wait for my calls</button>
            <span class="dash-speed" role="group" aria-label="Speed">${WATCH_LABEL.map((l, i) => `<button class="ghost" data-cmd="dash-speed" data-i="${i}" aria-pressed="${i === this.speed}">${l}</button>`).join('')}</span>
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

  /**
   * Look in on one world: the game screen plays it under Watch (the AI plays;
   * any move of yours takes control, Watch hands it back). The others keep going.
   */
  lookIn(worldId: string) {
    const lane = this.many.lane(worldId);
    if (!lane || this.looking || lane.game.run.over) return;
    const wasRunning = lane.running;
    this.looking = lane;
    lane.watched = true;
    this.app.play(lane.game);
    this.app.root.querySelector('.board')?.insertAdjacentHTML('beforeend', '<button class="dash-backfab" data-cmd="dash-back" aria-label="Back to all worlds">‹ All worlds</button>');
    this.app.liveStats = lane.stats;
    // Slice 1 rules: the AI makes every call (slice 3 will pause for them).
    // Watch pauses for the same decisions the dashboard does.
    this.savedAsk = { ...this.app.watchAsk };
    this.app.watchAsk = { ...this.many.asks };
    lane.waiting = null;
    this.app.watchSpeed = this.speed;
    if (wasRunning || lane.game.run.turn === 0) this.app.startWatch();
    this.schedule();
  }

  /** Back from a world you looked in on. It keeps running if the AI was playing it. */
  back() {
    const lane = this.looking;
    if (!lane) return;
    const ai = !!this.app.watch;
    this.app.teardownPlay(); // stops Watch, which saves (the dashboard stays open while `looking` is set)
    this.looking = null;
    this.app.save();
    this.app.game = null;
    this.app.liveStats = new WatchStats();
    // A "let the hero decide from now on" made while looking in carries over to the dashboard.
    this.many.setAsks(this.app.watchAsk);
    if (this.savedAsk) this.app.watchAsk = this.savedAsk;
    lane.watched = false;
    lane.running = ai && !lane.game.run.over;
    const run = lane.game.run;
    if (run.over) lane.last = endLine(lane.game);
    else {
      const said = [...run.log].reverse().find((l) => l.tone !== 'dim');
      if (said) lane.last = said.text;
    }
    this.many.save(lane);
    this.screen();
    this.schedule();
  }

  /** Whether worlds wait for your decisions at all. */
  get asking(): boolean {
    return Object.values(this.many.asks).some(Boolean);
  }

  /** Another screen is taking over: save the live worlds. They keep playing in the background. */
  close() {
    if (this.open) this.many.saveAll();
  }

  onCmd(cmd: string, d: DOMStringMap) {
    const id = d.world ?? '';
    switch (cmd) {
      case 'dash-look':
        return this.lookIn(id);
      case 'dash-back':
        return this.back();
      case 'dash-ai':
        this.many.aiDecides(id);
        break;
      case 'dash-asks': {
        const on = !this.asking;
        this.many.setAsks({ levelup: on, shrine: on, schism: on });
        this.app.root.querySelector('.dash-asks')?.setAttribute('aria-pressed', String(on));
        break;
      }
      case 'dash-start':
        this.many.setRunning(id, true);
        break;
      case 'dash-stop':
        this.many.setRunning(id, false);
        break;
      case 'dash-remove':
        this.many.remove(id);
        return this.build();
      case 'dash-new': {
        // ?seed= and ?almanac= pin a new world; ?rulebook=0 gives the old bare start.
        const url = worldOptsFromUrl(location.search);
        this.many.create(url.seed ?? randomSeed(), { almanac: url.opts.almanac, rulebook: url.opts.rulebook });
        return this.build();
      }
      case 'dash-live': {
        const lane = this.many.goLive(id);
        if (lane) lane.running = true;
        this.build();
        break;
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
      case 'dash-all':
        for (const l of this.many.lanes) this.many.setRunning(l.worldId, d.on === '1');
        break;
      case 'dash-speed':
        this.speed = Number(d.i) || 0;
        this.app.root.querySelectorAll<HTMLElement>('[data-cmd="dash-speed"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.i === String(this.speed))));
        break;
    }
    this.paint(true);
    this.schedule();
  }

  /** The clock: one move in every running world per tick, at Watch's speeds. */
  private schedule() {
    window.clearTimeout(this.timer);
    if (!this.open || !this.many.lanes.some((l) => l.running)) return;
    this.timer = window.setTimeout(() => this.tick(), WATCH_MS[this.speed]);
  }

  private tick() {
    if (!this.open) return;
    // At 10× one tick can carry two moves per world, so four worlds still keep up.
    const moves = this.speed === WATCH_MS.length - 1 ? 2 : 1;
    for (let i = 0; i < moves; i++) this.many.stepAll();
    this.paint(false);
    if (performance.now() - this.listedAt > LIST_MS) this.buildList(false);
    this.flagBack();
    this.schedule();
  }

  /** While you look in on one world, the way back shows how many others wait for you. */
  private flagBack() {
    if (!this.looking) return;
    const fab = this.app.root.querySelector<HTMLElement>('.dash-backfab');
    if (!fab) return;
    const n = this.many.waiting.filter((l) => l !== this.looking).length;
    const text = n ? `‹ All worlds · ${n} waiting` : '‹ All worlds';
    if (fab.textContent !== text) {
      fab.textContent = text;
      fab.classList.toggle('waiting', n > 0);
    }
  }

  /** Rebuild the grid (worlds added or removed) and the add-a-world panel. */
  private build() {
    const grid = this.app.root.querySelector<HTMLElement>('.dash-grid');
    if (!grid) return;
    grid.innerHTML = this.many.lanes
      .map(
        (l) => `<li class="dash-card" data-lane="${l.worldId}">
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
    if (!this.many.lanes.length) grid.innerHTML = `<li class="dash-empty muted">No worlds are live. Put one live from the list below${this.app.store.worlds().length ? '' : ', after you create one'}.</li>`;
    this.buildList();
    this.paint(true);
  }

  /** Play a world yourself: resume its hero, or (a world never entered) choose its hero first. A live world opens as Look in. */
  private playYourself(id: string) {
    if (this.many.lane(id)) return this.lookIn(id);
    const world = this.app.store.world(id);
    if (!world) return;
    const state = worldState(world, this.app.store);
    if (state === 'going') this.app.play(new Game(world, this.app.store.run(id)!, this.app.options.plainLabels));
    else if (state === 'new') this.app.begin(world, null);
  }

  /** The list of every world, sorted. Rebuilt only when something in it has changed (a tap never lands on a vanished button). */
  private buildList(force = true) {
    this.listedAt = performance.now();
    const list = this.app.root.querySelector<HTMLElement>('.dash-list');
    if (!list) return;
    const worlds = this.app.store.worlds().filter((w) => !this.app.exp.owns(w.id));
    const rows = worlds.map((w) => {
      const lane = this.many.lane(w.id);
      const state = worldState(w, this.app.store);
      const depth = lane ? lane.game.run.depth : (this.app.store.run(w.id)?.depth ?? 0);
      return { w, lane, state, depth, rank: lane && !lane.game.run.over ? STATUS_ORDER.live : STATUS_ORDER[state] };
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
    const key = `${this.sort}|${this.many.full}|${rows.map((r) => `${r.w.id}:${r.rank}:${r.depth}:${r.w.deepest}:${r.lane?.game.run.over ?? ''}`).join(',')}`;
    if (!force && list.dataset.key === key) return;
    list.dataset.key = key;
    const wc = this.app.root.querySelector('.dash-wcount');
    if (wc) wc.textContent = String(rows.length);
    list.innerHTML = rows.length
      ? rows.map((r) => rowHTML(r.w, r.state, r.lane, r.depth, this.many.full, this.app.options.plainLabels)).join('')
      : `<li class="dash-empty muted">No worlds yet. Tap <b>Create a new world</b> to make one.</li>`;
  }

  /** Redraw each card's live part; heads and buttons only when they change (so a tap never lands on a vanished button). */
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
    for (const lane of this.many.lanes) {
      const card = this.app.root.querySelector<HTMLElement>(`.dash-card[data-lane="${lane.worldId}"]`);
      if (!card) continue;
      const state = lane.game.run.over ? 'over' : lane.running && lane.waiting ? 'waiting' : lane.running ? 'running' : 'stopped';
      card.dataset.state = state;
      const headKey = `${lane.game.run.gen}|${lane.game.run.player.character ?? ''}`;
      const head = card.querySelector<HTMLElement>('.dc-head')!;
      if (head.dataset.key !== headKey) {
        head.dataset.key = headKey;
        head.innerHTML = headHTML(lane, this.app.options.plainLabels);
      }
      card.querySelector<HTMLElement>('.dc-live')!.innerHTML = liveHTML(lane);
      card.querySelector<HTMLElement>('.dc-more')!.innerHTML = moreHTML(lane);
      const btns = card.querySelector<HTMLElement>('.dc-btns')!;
      const btnKey = `${state}|${lane.waiting ?? ''}`;
      if (btns.dataset.key !== btnKey) {
        btns.dataset.key = btnKey;
        btns.innerHTML = buttonsHTML(lane, state);
      }
    }
  }
}

function headHTML(lane: Lane, plain: boolean): string {
  const g = lane.game;
  const w = g.world;
  const L = lexiconFor(w, plain);
  const p = g.run.player;
  const ch = p.character;
  const fit = ch ? fitOf(ch, g.ctx) : null;
  const rules = RULE_ORDER.filter((r) => w.rules.includes(r));
  return `<h3>${esc(w.name)}</h3>
    <span class="dc-who">${esc(p.name)}${ch ? ` · ${esc(CHARACTER_WORDS[ch].name)} <span class="fit ${fit!.verdict}">${esc(FIT_WORDS[fit!.verdict])}</span>` : ''} · ${esc(STYLE_WORDS[g.run.style ?? 'balanced'].name)}</span>
    <div class="chips dc-rules">${rules.map((r) => `<span class="chip">${esc(L.rule(r).name)} ${levelOf(g.ctx, r)}</span>`).join('')}</div>`;
}

function liveHTML(lane: Lane): string {
  const g = lane.game;
  const p = g.run.player;
  const max = Math.max(1, g.stats.maxHp);
  const share = Math.max(0, Math.min(1, p.hp / max));
  const tone = share >= 0.6 ? 'good' : share >= 0.3 ? 'warn' : 'bad';
  const best = g.world.deepest;
  return `<div class="dc-depth"><b>${g.run.depth}</b><span>depth${best > g.run.depth ? ` · best ${best}` : ''}</span></div>
    <div class="dc-hp ${tone}" title="Health ${p.hp}/${max}"><i style="width:${(share * 100).toFixed(0)}%"></i><span>♥ ${p.hp}/${max}</span></div>
    <div class="dc-nums muted small">Level ${p.level} · ${p.kills} kills · turn ${g.run.turn}</div>`;
}

function moreHTML(lane: Lane): string {
  return `<div class="watch-stats in-card">${watchStatsHTML(lane.game, lane.stats)}</div>
    <p class="dc-last small">${esc(lane.last)}</p>`;
}

function buttonsHTML(lane: Lane, state: string): string {
  const id = lane.worldId;
  if (state === 'waiting' && lane.waiting) {
    return `<p class="dc-ask">Your call: ${ASK_WORDS[lane.waiting]}</p>
      <button class="primary" data-cmd="dash-look" data-world="${id}">Decide</button>
      <button class="ghost" data-cmd="dash-ai" data-world="${id}">Let the AI pick</button>
      <button class="ghost" data-cmd="dash-stop" data-world="${id}">Stop</button>`;
  }
  if (state === 'over') return `<button class="ghost" data-cmd="dash-remove" data-world="${id}">Take off live</button>`;
  const main =
    state === 'running'
        ? `<button class="ghost" data-cmd="dash-stop" data-world="${id}">Stop</button>`
        : `<button class="primary" data-cmd="dash-start" data-world="${id}">Start</button>`;
  return `${main}<button class="ghost" data-cmd="dash-look" data-world="${id}">Look in</button><button class="ghost" data-cmd="dash-remove" data-world="${id}" title="Take it off the live view; it stays in your worlds, its hero where they were">Take off live</button>`;
}

const STATE_WORDS: Record<WorldState, string> = { new: 'Not entered yet', going: 'On the way down', fallen: 'Fallen', won: 'Reached the Heart' };

/** One world in the list: its rules, where its hero is or how it ended, and what you can do with it. */
function rowHTML(w: World, state: WorldState, lane: Lane | undefined, depth: number, full: boolean, plain: boolean): string {
  const L = lexiconFor(w, plain);
  const rules = RULE_ORDER.filter((r) => w.rules.includes(r));
  const end = w.history[w.history.length - 1];
  const live = !!lane && !lane.game.run.over;
  const where =
    live
      ? `<b class="dl-live">Live</b> · ${esc(lane!.game.run.player.name)} on depth ${lane!.game.run.depth}`
      : state === 'going'
        ? `${esc(STATE_WORDS.going)} · depth ${depth}`
        : (state === 'fallen' || state === 'won') && end
          ? `${esc(STATE_WORDS[state])} · ${esc(end.name)}, depth ${end.depth}${state === 'fallen' ? ` (${esc(end.cause.replace(/ on depth \d+$/, ''))})` : ''}`
          : esc(STATE_WORDS[state]);
  const id = w.id;
  const over = state === 'fallen' || state === 'won';
  const btns = live
    ? `<button class="primary" data-cmd="dash-look" data-world="${id}">Look in</button><button class="ghost" data-cmd="dash-remove" data-world="${id}">Take off live</button>`
    : over
      ? ''
      : `<button class="primary" data-cmd="dash-play" data-world="${id}">${state === 'going' ? 'Play on' : 'Play'}</button>
         <button class="ghost" data-cmd="dash-live" data-world="${id}" ${full ? `disabled title="${MAX_LANES} worlds are live; take one off first"` : ''}>Run live</button>`;
  return `<li class="dash-row" data-state="${live ? 'live' : state}">
      <div class="dl-main">
        <h3>${esc(w.name)}</h3>
        <span class="dl-where">${where}</span>
        <div class="chips dc-rules">${rules.map((r) => `<span class="chip">${esc(L.rule(r).name)} ${levelOf({ rules: new Set(w.rules), levels: w.levels }, r)}</span>`).join('')}</div>
      </div>
      <div class="dl-btns">${btns}<button class="ghost danger" data-cmd="dash-forget" data-world="${id}">Forget</button></div>
    </li>`;
}
