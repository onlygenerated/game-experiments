/**
 * Bet 006, slice 1: the dashboard. One card per world playing in the
 * background (depth, health, the live stats card from Watch, the last line of
 * its log), with start and stop for each. The worlds themselves are
 * src/ui/many-worlds.ts.
 */
import { esc } from './hud.ts';
import { RULE_ORDER } from '../rules/rules.ts';
import { lexiconFor } from '../theme/lexicon.ts';
import { CHARACTER_WORDS, FIT_WORDS, STYLE_WORDS } from '../theme/characters-text.ts';
import { fitOf } from '../rules/characters.ts';
import { levelOf } from '../rules/dials.ts';
import { WATCH_LABEL, WATCH_MS } from './autoplay.ts';
import { ASK_WORDS, ManyWorlds, MAX_LANES, type Lane } from './many-worlds.ts';
import { WatchStats, watchStatsHTML } from './watch-stats.ts';
import { drawMini, MINI_H, MINI_W } from './mini-view.ts';
import type { App } from './app.ts';

/** Cards redraw at most this often, however fast the worlds play. */
const PAINT_MS = 150;

export class Dashboard {
  many: ManyWorlds;
  speed = 1;
  private timer = 0;
  private paintedAt = 0;
  private open = false;
  /** Slice 2: the world you are looking in on, full screen. The other worlds keep playing. */
  looking: Lane | null = null;
  /** Time spent drawing mini views, and how many, for checking their cost (read from the console). */
  miniMs = 0;
  miniDraws = 0;
  /** Watch's decision pauses, put back when you return to the dashboard. */
  private savedAsk: App['watchAsk'] | null = null;

  constructor(private app: App) {
    this.many = new ManyWorlds(app.store, app.store.kv, app.options.plainLabels);
  }

  /** Open the dashboard screen. Worlds come back stopped; tap Start (or Start all) to run them. */
  show() {
    this.app.teardownPlay();
    this.many.load();
    if (!this.many.lanes.length) {
      // A first visit starts with three worlds, so there is something to compare.
      for (let i = 0; i < 3; i++) this.many.addNew();
    }
    this.open = true;
    this.screen();
  }

  /** Draw the dashboard screen around the worlds already loaded. */
  private screen() {
    this.app.root.innerHTML = `<div class="screen dash-screen">
      <header class="dash-head">
        <button class="ghost" data-cmd="dash-leave">‹ Back</button>
        <h1>Many worlds</h1>
        <div class="dash-ctl">
          <button class="ghost" data-cmd="dash-all" data-on="1">Start all</button>
          <button class="ghost" data-cmd="dash-all" data-on="0">Stop all</button>
          <button class="ghost dash-asks" data-cmd="dash-asks" aria-pressed="${this.asking}" title="When on, a world stops for level-ups and shrines until you decide">Wait for my calls</button>
          <span class="dash-speed" role="group" aria-label="Speed">${WATCH_LABEL.map((l, i) => `<button class="ghost" data-cmd="dash-speed" data-i="${i}" aria-pressed="${i === this.speed}">${l}</button>`).join('')}</span>
        </div>
      </header>
      <p class="muted dash-lede">Each world plays itself. A world that needs your call stops and lights up its card. Tap a card to look in (you can take control there). Start or stop any world; a fallen hero's world can send its next heir.</p>
      <div class="dash-totals" aria-live="off"></div>
      <ul class="dash-grid"></ul>
      <section class="dash-add"></section>
    </div>`;
    this.build();
    this.schedule();
  }

  /** Leave for the title screen: everything stops and is saved. */
  leave() {
    this.close();
    this.app.title();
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
    if (run.over) this.many.bank(lane);
    if (run.over) lane.last = run.won ? `${run.player.name} reached the Heart.` : `${run.player.name} fell: ${run.cause ?? 'the run ended'}.`;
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

  /** Stop the clock without drawing anything (another screen is taking over). */
  close() {
    if (!this.open || this.looking) return;
    this.open = false;
    window.clearTimeout(this.timer);
    this.many.stopAll();
    this.many.saveAll();
  }

  onCmd(cmd: string, d: DOMStringMap) {
    const id = d.world ?? '';
    switch (cmd) {
      case 'dash-leave':
        return this.leave();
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
      case 'dash-next':
        this.many.nextHeir(id);
        this.many.setRunning(id, true);
        break;
      case 'dash-remove':
        this.many.remove(id);
        return this.build();
      case 'dash-new':
        this.many.addNew();
        return this.build();
      case 'dash-add':
        this.many.addExisting(id);
        return this.build();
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
    const add = this.app.root.querySelector<HTMLElement>('.dash-add');
    if (add) {
      const on = new Set(this.many.lanes.map((l) => l.worldId));
      const others = this.app.store.worlds().filter((w) => !on.has(w.id) && !this.app.exp.owns(w.id));
      add.innerHTML = this.many.full
        ? `<p class="muted small">${MAX_LANES} worlds at most. Remove one to add another.</p>`
        : `<button class="primary" data-cmd="dash-new">Add a new world</button>
          ${others.length ? `<p class="muted small">Or bring in one of yours:</p><div class="dash-others">${others.map((w) => `<button class="ghost" data-cmd="dash-add" data-world="${w.id}">${esc(w.name)}</button>`).join('')}</div>` : ''}`;
    }
    this.paint(true);
  }

  /** Redraw each card's live part; heads and buttons only when they change (so a tap never lands on a vanished button). */
  private paint(force: boolean) {
    const now = performance.now();
    if (this.looking || (!force && now - this.paintedAt < PAINT_MS)) return;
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
    const totals = this.app.root.querySelector<HTMLElement>('.dash-totals');
    if (totals) totals.innerHTML = totalsHTML(this.many);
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
      card.querySelector<HTMLElement>('.dc-more')!.innerHTML = moreHTML(lane, this.many);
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
    <span class="dc-who">${esc(p.name)} · ${esc(L.role('heir'))} ${g.run.gen}${ch ? ` · ${esc(CHARACTER_WORDS[ch].name)} <span class="fit ${fit!.verdict}">${esc(FIT_WORDS[fit!.verdict])}</span>` : ''} · ${esc(STYLE_WORDS[g.run.style ?? 'balanced'].name)}</span>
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

const num = (n: number) => Math.round(n).toLocaleString('en-US');

/** The dashboard's running totals across every world on it. */
function totalsHTML(many: ManyWorlds): string {
  const t = many.total();
  const cell = (v: string, label: string) => `<div><b>${v}</b><span>${label}</span></div>`;
  return cell(num(t.kills), 'monsters slain') + cell(num(t.xp), 'XP earned') + cell(num(t.heirs), t.heirs === 1 ? 'heir fallen' : 'heirs fallen') + cell(t.deepest ? String(t.deepest) : '—', 'deepest') + cell(num(t.turns), 'turns played');
}

function moreHTML(lane: Lane, many: ManyWorlds): string {
  const t = many.tally(lane);
  return `<div class="dc-tally" title="This world's totals since it joined the dashboard, across all its heirs"><span>Σ</span> <b>${num(t.kills)}</b> slain · <b>${num(t.xp)}</b> XP · <b>${num(t.heirs)}</b> ${t.heirs === 1 ? 'heir' : 'heirs'} fallen · <b>${num(t.turns)}</b> turns</div>
    <div class="watch-stats in-card">${watchStatsHTML(lane.game, lane.stats)}</div>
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
  const main =
    state === 'over'
      ? `<button class="primary" data-cmd="dash-next" data-world="${id}">Send the next heir</button>`
      : state === 'running'
        ? `<button class="ghost" data-cmd="dash-stop" data-world="${id}">Stop</button>`
        : `<button class="primary" data-cmd="dash-start" data-world="${id}">Start</button>`;
  return `${main}${state === 'over' ? '' : `<button class="ghost" data-cmd="dash-look" data-world="${id}">Look in</button>`}<button class="ghost danger" data-cmd="dash-remove" data-world="${id}" title="Take it off the dashboard; it stays in Your worlds">Remove</button>`;
}
