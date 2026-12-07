import { article, Game, type Action, type GameEvent } from '../engine/game.ts';
import { canTravelTo, nearbyThreats, travelStep } from '../engine/travel.ts';
import { T_UP, type Pos } from '../engine/types.ts';
import type { RuleId, World } from '../engine/types.ts';
import { createWorld, defaultKV, heirName, randomSeed, Store, worldOptsFromUrl } from '../engine/world.ts';
import { BALANCE } from '../engine/balance.ts';
import { repealable, RULE_ORDER } from '../rules/rules.ts';
import { lexiconFor } from '../theme/lexicon.ts';
import { describeTile } from './describe.ts';
import { aims, type HarmId } from '../rules/harm.ts';
import {
  axiomBannerHTML,
  bannerHTML,
  codexHTML,
  confirmDescendHTML,
  esc,
  glossHTML,
  helpHTML,
  historyHTML,
  levelupHTML,
  logHTML,
  lookCardHTML,
  optionsHTML,
  premiseLine,
  schismHTML,
  shopHTML,
  shrineHTML,
  spellsHTML,
  storyHTML,
  sidebarHTML,
  topbarHTML,
} from './hud.ts';
import { HOLD_MS, loadOptions, PHONE_BOARD_PX, PHONE_TILES_ACROSS, parseOption, saveOptions, TILE_PX, TRAVEL_STEP_MS, type Options } from './options.ts';
import { COLORS, Renderer } from './render.ts';
import { Fx, type MissileKind } from './fx.ts';
import { ICON } from './icons.ts';
import { explorerAction } from '../__tests__/bot.ts';
import { Rng } from '../engine/rng.ts';
import { toExplorer, type Orders } from '../sim/batch.ts';
import { Expedition } from './expedition.ts';

/** Watch mode: how long between the hero's moves at each speed. */
const WATCH_MS = [450, 220, 110, 40];
const WATCH_LABEL = ['1×', '2×', '4×', '10×'];
/** Decisions the hero leaves to you while you watch, until you hand them over. */
type AskKind = 'shrine' | 'schism' | 'levelup';
/** Player actions that take the wheel back from the hero. */
const TAKES_WHEEL = new Set(['move', 'wait', 'fire', 'descend', 'ascend', 'pickup', 'ability']);

type Overlay =
  | { kind: 'banner'; rule: RuleId; how: 'shrine' | 'mastery' | 'milestone' }
  | { kind: 'axiom'; harm: HarmId; how: 'rolled' | 'schism' }
  | { kind: 'story'; title: string; eyebrow: string; lines: string[]; hint?: string }
  | { kind: 'codex' }
  | { kind: 'help' }
  | { kind: 'history' }
  | { kind: 'options' }
  | { kind: 'confirm-stairs'; dir: 'up' | 'down' };

const KEY_DIRS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0], y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  '8': [0, -1], '2': [0, 1], '4': [-1, 0], '6': [1, 0], '7': [-1, -1], '9': [1, -1], '1': [-1, 1], '3': [1, 1],
  Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
};

export class App {
  root: HTMLElement;
  store = new Store(defaultKV());
  game: Game | null = null;
  renderer: Renderer | null = null;
  private ambientFrame = 0;
  overlays: Overlay[] = [];
  fresh = new Set<string>();
  /** Arcana just arrived: its spell buttons pulse until first used. */
  private spellsNew = false;
  private hadArcana: boolean | null = null;
  private lastKey = 0;
  private resizeObs: ResizeObserver | null = null;
  private deathTimer = 0;
  private drawQueued = false;
  private drag: {
    id: number;
    x: number;
    y: number;
    sx: number;
    sy: number;
    moved: boolean;
    /** Long-press timer; when it fires the press becomes a travel order instead of a tap. */
    hold: number;
    held: boolean;
    /** This press only stopped a journey in progress; it shouldn't also act. */
    stopper: boolean;
  } | null = null;
  /** Auto-travel in progress: where to, and which nearby foes we've already accounted for. */
  private travel: { target: Pos; timer: number; known: Set<number> } | null = null;
  /** Watch mode: the hero plays itself under your Orders (from the Run batches page). */
  private watch: { timer: number; rng: Rng; waiting: boolean } | null = null;
  private watchSpeed = 1;
  /** Which decisions pause the hero for you while watching. */
  private watchAsk: Record<AskKind, boolean> = { shrine: true, schism: true, levelup: true };
  options: Options;
  /** Expeditions: rungs of ten heirs, quotas and Boons (src/ui/expedition.ts). */
  exp!: Expedition;
  /** Look mode: the tile under the inspection cursor. */
  look: Pos | null = null;
  /** Mouse hover inspection (when Look mode is off). */
  private hover: Pos | null = null;
  /** The hover card was opened by a long press (touch), so the next action clears it. */
  private peeked = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.options = loadOptions(this.store.kv);
    this.applyOptions();
    window.addEventListener('keydown', (e) => this.onKey(e));
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('change', (e) => this.onOptionChange(e));
    document.fonts?.ready.then(() => this.draw());
    this.exp = new Expedition({
      root,
      store: this.store,
      plain: () => this.options.plainLabels,
      playWatched: (game) => {
        this.play(game);
        this.save();
        this.startWatch();
      },
      title: () => this.title(),
    });
    // The expedition is the front door: with no worlds of your own, you land in it
    // (a first visit begins one). Anyone who has made a world sees the title.
    const own = this.store.worlds().some((w) => !this.exp.owns(w.id));
    if (!own && (this.exp.fresh() || this.exp.live())) this.exp.onCmd(this.exp.fresh() ? 'exp-new' : 'exp-open', {});
    else this.title();
  }

  // -------------------------------------------------------------------------
  // Screens
  // -------------------------------------------------------------------------

  title() {
    this.teardownPlay();
    const worlds = this.store.worlds().filter((w) => !this.exp.owns(w.id));
    const cards = worlds
      .map((w) => {
        const run = this.store.run(w.id);
        const rules = RULE_ORDER.filter((r) => w.rules.includes(r));
        const L = lexiconFor(w, this.options.plainLabels);
        return `<li class="world-card">
          <div class="wc-head"><h3>${esc(w.name)}</h3><span class="premise-name">${esc(premiseLine(w))}</span><span class="muted small">Age ${w.age ?? 1} · ${esc(L.role('heir'))} ${w.generation} · deepest ${w.deepest || '—'}${(w.ages?.length ?? 0) ? ` · ♥ ${w.ages!.length}` : ''} · ${esc(L.t(w.graves.length === 1 ? 'screen.graves.one' : 'screen.graves.many', { n: w.graves.length }))}</span></div>
          <div class="chips">${rules.length ? rules.map((r) => `<span class="chip">${esc(L.rule(r).name)}</span>`).join('') : '<span class="muted small">No rules yet</span>'}</div>
          <div class="wc-btns">
            ${run && !run.over ? `<button class="primary" data-cmd="resume" data-world="${w.id}">${esc(L.t('screen.resume', { name: run.player.name, n: run.depth }))}</button>` : `<button class="primary" data-cmd="heir" data-world="${w.id}">New heir</button>`}
            <button class="ghost danger" data-cmd="delete-world" data-world="${w.id}">Forget world</button>
          </div></li>`;
      })
      .join('');
    // One tap back into the most recently played run, if one is still going.
    const live = worlds.map((w) => ({ w, run: this.store.run(w.id) })).find((x) => x.run && !x.run.over);
    const cont = live
      ? `<div class="continue-hero"><button class="primary big" data-cmd="resume" data-world="${live.w.id}">Continue</button>
          <span class="muted small">${esc(live.run!.player.name)} · ${esc(lexiconFor(live.w, this.options.plainLabels).t('hud.depth', { n: live.run!.depth }))} · ${esc(live.w.name)}</span></div>`
      : '';
    this.root.innerHTML = `<div class="screen title-screen">
      <header class="hero">
        <h1 class="logo">Unfolding</h1>
        <p class="lede">A dungeon that starts almost too simple, and writes its own rules as you go.
          Every rule cuts both ways.</p>
      </header>
      ${this.exp.titleCardHTML()}
      <h2 class="free-play-head">Or play a hero yourself</h2>
      ${cont}
      <div class="title-cols">
        <section class="start-new">
          <h2>New world</h2>
          <p class="muted">Start from nothing: one quiet room, a shrine, stairs down. The world rolls its own variants of every rule, and when each one first shows itself.</p>
          <button class="primary big" data-cmd="new-world">Begin a new world</button>
          <button class="ghost" data-cmd="options">Options</button>
        </section>
        <section class="continue">
          <h2>Your worlds</h2>
          ${worlds.length ? `<p class="muted">Send a new heir into a world you’ve shaped. They inherit every rule, may repeal one, and can find the graves of those before them.</p><ul class="worlds">${cards}</ul>` : '<p class="muted">None yet. Worlds you create are saved in this browser.</p>'}
        </section>
      </div>
      <div class="overlay" hidden></div></div>`;
  }

  /** Briefing for a new heir in an existing world: inherited rules, one optional repeal. */
  heir(world: World) {
    this.teardownPlay();
    const gen = world.generation + 1;
    const name = heirName(world, gen);
    const active = new Set(world.rules);
    const canRepeal = repealable(active);
    const rules = RULE_ORDER.filter((r) => active.has(r));
    const L = lexiconFor(world, this.options.plainLabels);
    if (!rules.length && !world.history.length) {
      this.begin(world, null);
      return;
    }
    const last = world.history[world.history.length - 1];
    this.root.innerHTML = `<div class="screen heir-screen">
      <span class="eyebrow">${esc(world.name)} · ${esc(premiseLine(world))} · Age ${world.age ?? 1}</span>
      <h1>${esc(name)}, ${esc(L.role('heir'))} ${gen}</h1>
      ${last ? `<p class="lede">${esc(L.t(last.won ? 'screen.won' : 'screen.fell', { name: last.name, cause: last.cause }))}</p>` : ''}
      ${rules.length ? `<h2>The rules you inherit</h2>
      <p class="muted">You may repeal one — only a rule nothing else depends on. A repealed rule leaves the world and can be offered again at shrines.</p>
      <form class="repeal" id="repeal-form">
        <label class="repeal-opt keep"><input type="radio" name="repeal" value="" checked> <span><b>Keep every rule</b></span></label>
        ${rules
          .map((r) => {
            const ok = canRepeal.includes(r);
            return `<label class="repeal-opt${ok ? '' : ' locked'}"><input type="radio" name="repeal" value="${r}" ${ok ? '' : 'disabled'}>
              <span><b>${esc(L.rule(r).name)}</b>${glossHTML(L.ruleGloss(r))}${world.variants[r] === 'alt' ? ` <span class="variant-tag">✦ ${esc(L.rule(r).variant.name)}</span>` : ''}
              <span class="muted small">${esc(L.rule(r).summary)}${ok ? '' : ` — others depend on it`}</span></span></label>`;
          })
          .join('')}
      </form>` : '<p class="muted">This world still has no rules.</p>'}
      <div class="heir-btns"><button class="primary big" data-cmd="begin" data-world="${world.id}">Descend as ${esc(name)}</button>
      <button class="ghost" data-cmd="title">Back</button></div>
    </div>`;
  }

  begin(world: World, repeal: RuleId | null) {
    if (repeal && repealable(new Set(world.rules)).includes(repeal)) {
      world.rules = world.rules.filter((r) => r !== repeal);
    }
    const game = Game.start(world, this.options.plainLabels, this.options.testing);
    if (repeal) game.log(game.lex.t('rule.repealed', { rule: game.lex.rule(repeal).name }), 'rule');
    this.play(game);
    this.save();
  }

  play(game: Game) {
    this.game = game;
    this.overlays = [];
    this.fresh.clear();
    this.hadArcana = null;
    this.spellsNew = false;
    this.look = null;
    this.hover = null;
    game.autoPickup = this.options.autoPickup;
    game.testing = this.options.testing;
    this.root.innerHTML = `<div class="screen play-screen">
      <header class="topbar"></header>
      <section class="log" aria-live="polite" data-cmd="history" title="Tap for the full message history"></section>
      <main class="board"><canvas aria-label="Dungeon map"></canvas>
        <button class="recenter" data-cmd="recenter" hidden>⌖ Center on ${esc(game.run.player.name)}</button>
        <div class="toasts" aria-hidden="true"></div>
        <button data-cmd="fire" class="fire-fab" hidden></button>
        <button data-cmd="stairs" class="stairs-fab" hidden></button>
        <div class="spells"></div>
        <div class="depth-gauge" hidden aria-hidden="true"></div>
        <div class="lookslot"></div></main>
      <nav class="pad" aria-label="Controls">
        <div class="dpad">
          ${[[-1, -1, '↖'], [0, -1, '↑'], [1, -1, '↗'], [-1, 0, '←'], [0, 0, '·'], [1, 0, '→'], [-1, 1, '↙'], [0, 1, '↓'], [1, 1, '↘']]
            .map(([dx, dy, l]) => (dx === 0 && dy === 0 ? `<button data-cmd="wait" aria-label="Wait">${l}</button>` : `<button data-cmd="move" data-dx="${dx}" data-dy="${dy}" aria-label="Move">${l}</button>`))
            .join('')}
        </div>
        <div class="pad-actions">
          <button data-cmd="sheet" data-sheet="pack" class="pad-sheet" aria-expanded="false">${ICON.pack}<span class="lbl">Pack</span></button>
          <button data-cmd="sheet" data-sheet="stats" class="pad-sheet pad-stats" aria-expanded="false">${ICON.stats}<span class="lbl">Stats</span></button>
          <button data-cmd="stairs" class="pad-stairs" disabled>${ICON.stairs}<span class="lbl">Stairs</span></button>
          <button data-cmd="wait" class="pad-wait">${ICON.wait}<span class="lbl">Wait</span></button>
          <button data-cmd="pickup" class="pad-pickup" disabled>${ICON.pickup}<span class="lbl">Pick up</span></button>
          <button data-cmd="look" class="pad-look" aria-pressed="false">${ICON.look}<span class="lbl">Look</span></button>
          <button data-cmd="watch" class="pad-watch" aria-pressed="false">${ICON.watch}<span class="lbl">Watch</span></button>
          <button data-cmd="watch-speed" class="pad-speed" hidden><span class="lbl">2×</span></button>
          <button data-cmd="fire" class="pad-fire" hidden></button>
        </div>
      </nav>
      <div class="sheet-scrim" data-cmd="sheet"></div>
      <aside class="side"><div class="sheet-head"><span class="grip"></span><span class="sheet-tabs" role="tablist"><button class="sheet-tab" role="tab" data-cmd="sheet" data-sheet="pack" data-tab="1">Pack</button><button class="sheet-tab" role="tab" data-cmd="sheet" data-sheet="stats" data-tab="1">Stats</button></span><button class="ghost sheet-close" data-cmd="sheet">Close</button></div><div class="side-body"></div></aside>
      <div class="overlay" hidden></div>
    </div>`;
    const board = this.root.querySelector<HTMLElement>('.board')!;
    const canvas = board.querySelector('canvas')!;
    this.renderer = new Renderer(canvas);
    this.renderer.zoom = loadZoom();
    this.bindMapGestures(canvas, board);
    this.resizeObs = new ResizeObserver(() => this.layout());
    this.resizeObs.observe(board);
    this.applyOptions();
    this.layout();
    this.startAmbient();
    // A new run opens with its story; a resumed one has nothing waiting.
    this.consumeEvents(game.events.splice(0));
    this.refresh();
  }

  /**
   * Flash a line over the map for a moment (kills, level-ups, finds). It's in
   * the log as well; this is just so the good parts aren't missed.
   */
  toast(text: string, tone: string, big = false) {
    const layer = this.root.querySelector<HTMLElement>('.toasts');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = `toast tone-${tone}${big ? ' big' : ''}`;
    el.textContent = text;
    layer.appendChild(el);
    while (layer.children.length > 3) layer.firstElementChild!.remove();
    window.setTimeout(() => el.remove(), big ? 4400 : 3800);
  }

  death() {
    const game = this.game!;
    if (this.exp.owns(game.world.id)) {
      // An expedition heir: back to the expedition's tally instead of the usual screens.
      this.save();
      this.teardownPlay();
      this.game = null;
      return this.exp.heirEnded(game);
    }
    if (game.run.won) return this.victory();
    this.save();
    const run = game.run;
    const p = run.player;
    const w = game.world;
    const frames = this.renderer?.replayFrames() ?? [];
    this.teardownPlay();
    this.root.innerHTML = `<div class="screen death-screen">
      <span class="eyebrow">${esc(w.name)} · ${esc(game.lex.role('heir'))} ${run.gen}</span>
      <h1>${esc(p.name)} is dead</h1>
      <p class="lede">${esc(run.cause ?? 'lost')}.</p>
      ${frames.length > 1 ? `<figure class="replay"><canvas></canvas><figcaption><span>Last moments · depth ${run.depth}</span><button class="ghost" data-cmd="replay">↺ Replay</button></figcaption></figure>` : ''}
      <dl class="stats wide">
        <div><dt>Depth</dt><dd>${run.depth}</dd></div>
        <div><dt>Turns</dt><dd>${run.turn}</dd></div>
        <div><dt>Kills</dt><dd>${p.kills}</dd></div>
        ${w.rules.includes('growth') ? `<div><dt>Level</dt><dd>${p.level}</dd></div>` : ''}
        <div><dt>World rules</dt><dd>${w.rules.length}</dd></div>
      </dl>
      <p class="muted">${esc(game.lex.t('screen.graveNow', { n: run.depth }))}</p>
      <div class="heir-btns">
        <button class="primary big" data-cmd="heir" data-world="${w.id}">Send the next heir</button>
        <button class="ghost" data-cmd="new-world">New world</button>
        <button class="ghost" data-cmd="title">Title</button>
      </div></div>`;
    this.game = null;
    this.replay = frames;
    this.playReplay();
  }

  /** The death replay's frames, and its timer. */
  private replay: HTMLCanvasElement[] = [];
  private replayTimer = 0;

  /** Flip through the last few seconds before the heir fell, then hold on the end. */
  private playReplay() {
    window.clearTimeout(this.replayTimer);
    const cv = this.root.querySelector<HTMLCanvasElement>('.replay canvas');
    const frames = this.replay;
    if (!cv || !frames.length) return;
    cv.width = frames[0].width;
    cv.height = frames[0].height;
    const g = cv.getContext('2d')!;
    let n = 0;
    const step = () => {
      if (!cv.isConnected) return;
      const f = frames[n];
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(f, 0, 0, cv.width, cv.height);
      n++;
      if (n < frames.length) this.replayTimer = window.setTimeout(step, this.options.reduceMotion ? 300 : 110);
    };
    step();
  }

  /** The heir reached the Heart: the Age is over. */
  victory() {
    const game = this.game!;
    this.save();
    const run = game.run;
    const p = run.player;
    const w = game.world;
    const L = game.lex;
    const age = (w.age ?? 2) - 1;
    this.teardownPlay();
    this.root.innerHTML = `<div class="screen death-screen victory-screen">
      <span class="eyebrow">${esc(w.name)} · Age ${age} · ${esc(L.role('heir'))} ${run.gen}</span>
      <h1>♥ ${esc(p.name)} reached ${esc(L.role('heart'))}</h1>
      <p class="lede">${esc(L.t('heart.win', { name: p.name }))}</p>
      <dl class="stats wide">
        <div><dt>Depth</dt><dd>${run.depth}</dd></div>
        <div><dt>Turns</dt><dd>${run.turn}</dd></div>
        <div><dt>Kills</dt><dd>${p.kills}</dd></div>
        ${run.player.level > 1 ? `<div><dt>Level</dt><dd>${p.level}</dd></div>` : ''}
        <div><dt>Heirs this world</dt><dd>${run.gen}</dd></div>
      </dl>
      <p class="muted">The chronicle records ${esc(p.name)} as the winner of Age ${age}. The next ${esc(L.role('heir'))} begins Age ${age + 1}, and ${esc(L.role('heart'))} moves: it now lies somewhere between depth ${BALANCE.heart.depth[0]} and ${BALANCE.heart.depth[1]}.${w.rules.length ? '' : ' ' + esc(L.t('age.reset.rules'))}</p>
      <div class="heir-btns">
        <button class="primary big" data-cmd="heir" data-world="${w.id}">Begin Age ${age + 1}</button>
        <button class="ghost" data-cmd="new-world">New world</button>
        <button class="ghost" data-cmd="title">Title</button>
      </div></div>`;
    this.game = null;
  }

  private teardownPlay() {
    cancelAnimationFrame(this.ambientFrame);
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    this.renderer = null;
    window.clearTimeout(this.deathTimer);
    this.stopTravel(null);
    this.stopWatch(null);
    this.look = null;
    this.hover = null;
  }

  // -------------------------------------------------------------------------
  // Options
  // -------------------------------------------------------------------------

  /** Push the current options into everything that reads them. */
  private applyOptions() {
    const o = this.options;
    document.documentElement.classList.toggle('reduce-motion', o.reduceMotion);
    const play = this.root.querySelector<HTMLElement>('.play-screen');
    play?.classList.toggle('pad-always', o.dpad === 'always');
    play?.classList.toggle('pad-never', o.dpad === 'never');
    if (this.game) {
      this.game.autoPickup = o.autoPickup;
      this.game.testing = o.testing;
      this.game.lex = lexiconFor(this.game.world, o.plainLabels);
    }
    if (this.renderer) {
      this.renderer.tileRange = TILE_PX[o.tileSize];
      this.renderer.reduceMotion = o.reduceMotion;
    }
    if (!o.hoverInspect) this.hover = null;
  }

  private onOptionChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const key = input.dataset.opt as keyof Options | undefined;
    if (!key) return;
    (this.options as unknown as Record<string, unknown>)[key] = parseOption(key, input.value);
    saveOptions(this.store.kv, this.options);
    this.applyOptions();
    this.layout();
    if (this.game) this.refresh();
  }

  private openOverlay(o: Overlay) {
    this.overlays.unshift(o);
    this.renderOverlay();
  }

  // -------------------------------------------------------------------------
  // Look mode and hover inspection
  // -------------------------------------------------------------------------

  private setLook(pos: Pos | null) {
    this.look = pos;
    if (pos) {
      this.hover = null;
      this.stopTravel(null);
      this.renderer?.ensureVisible(pos.x, pos.y);
    }
    this.refresh();
  }

  private toggleLook() {
    const p = this.game?.run.player;
    this.setLook(this.look || !p ? null : { x: p.x, y: p.y });
  }

  private moveLook(dx: number, dy: number) {
    const game = this.game;
    if (!game || !this.look) return;
    const f = game.run.floor;
    this.setLook({
      x: Math.max(0, Math.min(f.w - 1, this.look.x + dx)),
      y: Math.max(0, Math.min(f.h - 1, this.look.y + dy)),
    });
  }

  /** The inspection card under the map: Look mode's cursor, or the hovered tile. */
  private renderLook() {
    const slot = this.root.querySelector<HTMLElement>('.lookslot');
    const game = this.game;
    if (!slot || !game) return;
    const at = this.look ?? this.hover;
    const p = game.run.player;
    const aim = this.look && this.canAim() && !(at!.x === p.x && at!.y === p.y) ? game.lex.t('hud.fire') : null;
    const html = at ? lookCardHTML(describeTile(game, at.x, at.y), this.look ? 'look' : 'hover', aim) : '';
    if (slot.dataset.html !== html) {
      slot.innerHTML = html;
      slot.dataset.html = html;
    }
    if (this.renderer) {
      this.renderer.lookCursor = this.look;
      this.renderer.hoverCursor = this.look ? null : this.hover;
    }
  }

  /** Can the player aim harm right now (a settled means that reaches, with foes in the world)? */
  private canAim(): boolean {
    const g = this.game;
    return !!g && g.has('peril') && g.harmSettled && aims(g.ctx.harm);
  }

  /** Aimed harm: at a tile, or at the nearest foe in reach. */
  private fire(at?: Pos) {
    if (!this.canAim()) return;
    this.act(at ? { type: 'fire', x: at.x, y: at.y } : { type: 'fire' });
  }

  /**
   * Phones: open or close a sheet over the map. Pack shows only what you
   * carry (equipped, underfoot, pack); Stats shows you (vitals, character,
   * abilities). Rules live in the Codex. Tapping the open sheet's button
   * again closes it; the other button switches sheets.
   */
  private toggleSheet(open?: boolean, which?: 'pack' | 'stats') {
    const screen = this.root.querySelector<HTMLElement>('.play-screen');
    if (!screen) return;
    const isOpen = screen.classList.contains('sheet-open');
    const current = screen.dataset.sheet;
    const on = open ?? (which && isOpen && which !== current ? true : !isOpen);
    if (which) screen.dataset.sheet = which;
    else if (!screen.dataset.sheet) screen.dataset.sheet = 'pack';
    screen.classList.toggle('sheet-open', on);
    for (const b of screen.querySelectorAll<HTMLElement>('.pad-sheet')) b.setAttribute('aria-expanded', String(on && b.dataset.sheet === screen.dataset.sheet));
    for (const b of screen.querySelectorAll<HTMLElement>('.sheet-tab')) b.setAttribute('aria-selected', String(b.dataset.sheet === screen.dataset.sheet));
    if (on) this.stopTravel(null);
  }

  /** Which stairs the player is standing on, if any. */
  private stairsHere(): 'up' | 'down' | null {
    const g = this.game;
    if (!g) return null;
    const { floor: f, player: p } = g.run;
    if (p.x === f.stairs.x && p.y === f.stairs.y) return 'down';
    if (f.tiles[p.y * f.w + p.x] === T_UP) return 'up';
    return null;
  }

  /**
   * Take the stairs (`dir`, or whichever are underfoot), unless that would leave
   * an unanswered shrine behind and the player wants a warning first.
   */
  private tryStairs(dir?: 'up' | 'down') {
    const game = this.game;
    if (!game) return;
    const here = this.stairsHere();
    const want = dir ?? here ?? 'down';
    if (here === want && game.shrineWouldOffer() && this.options.confirmShrine) {
      this.stopTravel(null);
      this.openOverlay({ kind: 'confirm-stairs', dir: want });
      return;
    }
    this.act({ type: want === 'up' ? 'ascend' : 'descend' });
  }

  // -------------------------------------------------------------------------
  // Play loop
  // -------------------------------------------------------------------------

  private layout() {
    const board = this.root.querySelector<HTMLElement>('.board');
    if (!board || !this.renderer || !this.game) return;
    const r = board.getBoundingClientRect();
    this.renderer.resize(Math.max(100, r.width), Math.max(100, r.height));
    this.renderer.followCell =
      r.width < PHONE_BOARD_PX ? Math.max(24, Math.min(56, Math.floor(r.width / PHONE_TILES_ACROSS[this.options.tileSize]))) : null;
    this.draw();
  }

  private draw() {
    if (!this.game || !this.renderer) return;
    this.renderer.draw(this.game);
    const btn = this.root.querySelector<HTMLElement>('.recenter');
    if (btn) btn.hidden = !this.renderer.panned;
  }

  /** Coalesce redraws during a drag to one per frame. */
  private scheduleDraw() {
    if (this.drawQueued) return;
    this.drawQueued = true;
    requestAnimationFrame(() => {
      this.drawQueued = false;
      this.draw();
    });
  }

  /** Redraw everything after state changed. */
  refresh() {
    const game = this.game;
    if (!game) return;
    const q = (s: string) => this.root.querySelector<HTMLElement>(s);
    q('.topbar')!.innerHTML = topbarHTML(game, !!this.look);
    const stairsBtn = q('.pad-stairs');
    if (stairsBtn) {
      // Dim until you stand on stairs, then lit and named for the way they go.
      const here = this.stairsHere();
      const label = here === 'up' ? 'Ascend' : here === 'down' ? 'Descend' : 'Stairs';
      const lbl = stairsBtn.querySelector('.lbl');
      if (lbl && lbl.textContent !== label) lbl.textContent = label;
      (stairsBtn as HTMLButtonElement).disabled = !here;
      stairsBtn.classList.toggle('here', !!here);
    }
    // Without the on-screen pad (desktop), the same action floats over the map
    // while you stand on stairs.
    const stairsFab = q('.stairs-fab');
    if (stairsFab) {
      const here = this.stairsHere();
      const padEl = q('.pad');
      const padUp = !!padEl && getComputedStyle(padEl).display !== 'none';
      stairsFab.hidden = !here || padUp || !!this.look;
      const label = here === 'up' ? '↑ Ascend' : '↓ Descend';
      if (here && stairsFab.textContent !== label) stairsFab.textContent = label;
    }
    const pickup = q('.pad-pickup') as HTMLButtonElement | null;
    if (pickup) pickup.disabled = game.itemsHere().length === 0;
    // The means' own verb (Fire, Cast, Speak), on the map where a thumb can reach it,
    // naming who it will hit. Look mode has its own button, aimed at the cursor.
    // With the on-screen pad showing it sits in the pad's empty third row; without it
    // (desktop), it floats over the map's corner.
    const target = this.canAim() ? (game.targets()[0] ?? null) : null;
    const pad = q('.pad');
    const padShown = !!pad && getComputedStyle(pad).display !== 'none';
    const html = `${esc(game.lex.t('hud.fire'))}${target ? `<small>${esc(game.monsterName(target))}</small>` : ''}`;
    for (const [sel, show] of [['.pad-fire', padShown], ['.fire-fab', !padShown]] as const) {
      const btn = q(sel) as HTMLButtonElement | null;
      if (!btn) continue;
      btn.hidden = !show || !this.canAim() || (sel === '.fire-fab' && !!this.look);
      btn.disabled = !target;
      if (btn.innerHTML !== html) btn.innerHTML = html;
    }
    if (this.renderer) this.renderer.target = target;
    const watchBtn = q('.pad-watch');
    if (watchBtn) {
      watchBtn.classList.toggle('on', !!this.watch);
      watchBtn.setAttribute('aria-pressed', String(!!this.watch));
      const label = this.watch ? 'Stop' : 'Watch';
      const wl = watchBtn.querySelector('.lbl');
      if (wl && wl.textContent !== label) {
        wl.textContent = label;
        const ico = watchBtn.querySelector('.ico');
        ico?.replaceWith(document.createRange().createContextualFragment(this.watch ? ICON.stop : ICON.watch));
      }
    }
    const speedBtn = q('.pad-speed');
    if (speedBtn) {
      speedBtn.hidden = !this.watch;
      (speedBtn.querySelector('.lbl') ?? speedBtn).textContent = WATCH_LABEL[this.watchSpeed];
    }
    q('.play-screen')?.classList.toggle('watching', !!this.watch);
    if (this.renderer) this.renderer.watching = !!this.watch;
    const gauge = q('.depth-gauge');
    if (gauge) {
      gauge.hidden = !this.watch;
      if (this.watch) this.renderGauge(gauge, game);
    }
    const lookBtn = q('.pad-look');
    if (lookBtn) {
      lookBtn.classList.toggle('on', !!this.look);
      lookBtn.setAttribute('aria-pressed', String(!!this.look));
    }
    this.renderLook();
    q('.side-body')!.innerHTML = sidebarHTML(game, this.fresh);
    const arcana = game.has('arcana');
    if (this.hadArcana === false && arcana) this.spellsNew = true;
    this.hadArcana = arcana;
    const spells = q('.spells');
    if (spells) {
      const html = spellsHTML(game, this.spellsNew, !matchMedia('(pointer: coarse)').matches);
      if (spells.dataset.html !== html) {
        spells.innerHTML = html;
        spells.dataset.html = html;
      }
    }
    const log = q('.log')!;
    const logHtml = logHTML(game);
    if (log.dataset.html !== logHtml) {
      // Follow new messages unless the player has dragged back through the history.
      const pinned = !log.dataset.html || log.scrollHeight - log.scrollTop - log.clientHeight < 8;
      log.innerHTML = logHtml;
      log.dataset.html = logHtml;
      if (pinned) log.scrollTop = log.scrollHeight;
    }
    const screen = q('.play-screen')!;
    screen.classList.toggle('has-arcana', game.has('arcana'));
    // The premise sets the mood of the frame around the map too.
    const T = game.lex.premise.tiles;
    screen.style.setProperty('--theme', T.accent);
    screen.style.setProperty('--theme-void', T.void);
    this.fresh.clear();
    this.draw();
    this.renderOverlay();
  }

  private renderOverlay() {
    const game = this.game;
    const el = this.root.querySelector<HTMLElement>('.overlay');
    if (!el) return;
    const top = this.overlays[0];
    let html = '';
    if (top?.kind === 'options') html = optionsHTML(this.options);
    else if (top?.kind === 'help') html = helpHTML(game?.lex);
    else if (!game) html = '';
    else if (top?.kind === 'banner') html = bannerHTML(top.rule, top.how, game.world, game.lex);
    else if (top?.kind === 'axiom') html = axiomBannerHTML(top.harm, top.how, game.lex);
    else if (top?.kind === 'story') html = storyHTML(top);
    else if (top?.kind === 'codex') html = codexHTML(game.world, game.lex);
    else if (top?.kind === 'history') html = historyHTML(game);
    else if (top?.kind === 'confirm-stairs') html = confirmDescendHTML(game, top.dir);
    else if (game.run.pending?.kind === 'shrine') html = shrineHTML(game);
    else if (game.run.pending?.kind === 'levelup') html = levelupHTML(game);
    else if (game.run.pending?.kind === 'schism') html = schismHTML(game);
    else if (game.run.pending?.kind === 'shop') html = shopHTML(game);
    const pk = game?.run.pending?.kind;
    if (html && !top && this.watch && (pk === 'shrine' || pk === 'schism' || pk === 'levelup')) html = this.watchAskHTML(pk) + html;
    el.hidden = !html;
    if (el.dataset.html !== html) {
      el.innerHTML = html;
      el.dataset.html = html;
      el.querySelector<HTMLElement>('.modal')?.scrollTo(0, 0);
      // The history opens at its newest line, next to where the log was.
      const list = el.querySelector<HTMLElement>('.history-list');
      if (list) list.scrollTop = list.scrollHeight;
    }
  }

  private save() {
    const game = this.game;
    if (!game) return;
    this.store.saveWorld(game.world);
    if (game.run.over) this.store.clearRun(game.world.id);
    else this.store.saveRun(game.snapshot());
  }

  /** Apply a player action. Anything the player does directly cancels auto-travel. */
  private act(a: Action, fromTravel: boolean | 'watch' = false) {
    const game = this.game;
    if (!fromTravel) this.stopTravel(null);
    if (!fromTravel && this.watch && TAKES_WHEEL.has(a.type)) this.stopWatch('You take the wheel. Tap Watch to hand it back.');
    if (!game || game.run.over) return;
    const p = game.run.player;
    const before = { hp: p.hp, x: p.x, y: p.y, depth: game.run.depth, level: p.level };
    const foesBefore = new Map(game.run.monsters.map((m) => [m.id, { hp: m.hp, x: m.x, y: m.y }]));
    const target = a.type === 'move' ? game.monsterAt(p.x + a.dx, p.y + a.dy) : undefined;
    // Acting snaps the camera back to the player after a look around, and ends Look mode.
    this.renderer?.recenter();
    this.look = null;
    if (this.peeked) {
      this.peeked = false;
      this.hover = null;
    }
    game.autoPickup = this.options.autoPickup;
    game.act(a);
    if (target && this.renderer) {
      this.renderer.flash(target.x, target.y, COLORS.player);
      this.renderer.lunge(target.x - before.x, target.y - before.y);
    }
    if (p.hp < before.hp && this.renderer) this.renderer.flash(p.x, p.y, COLORS.bad);
    // A missile in the air: the hits it causes land when it does.
    const shot = game.events.find((e) => e.type === 'shot');
    if (this.renderer) this.renderer.hitDelay = shot?.type === 'shot' && this.missileKind() ? Fx.flight(this.missileKind()!, Math.hypot(shot.path[shot.path.length - 1].x - before.x, shot.path[shot.path.length - 1].y - before.y)) : 0;
    this.feedback(game, before, foesBefore);
    this.consumeEvents(game.events.splice(0), before);
    if (p.level > before.level) this.renderer?.sparkle(p.x, p.y, '#ffe7a3');
    if (this.renderer) this.renderer.hitDelay = 0;
    this.save();
    this.refresh();
    if (this.renderer?.animating) this.animate();
    if (game.run.over) {
      this.deathTimer = window.setTimeout(() => this.death(), 900);
    }
  }

  /**
   * Idle life on the map (creatures breathing, the lantern flickering): a
   * redraw about 24 times a second while nothing else is animating. Browsers
   * pause it in background tabs; Reduce motion turns it off.
   */
  private startAmbient() {
    cancelAnimationFrame(this.ambientFrame);
    let last = 0;
    const tick = (now: number) => {
      if (!this.renderer) return;
      this.ambientFrame = requestAnimationFrame(tick);
      if (!this.renderer.ambient || this.renderer.animating || now - last < 40) return;
      last = now;
      this.draw();
    };
    this.ambientFrame = requestAnimationFrame(tick);
  }

  /**
   * Numbers that rise off whoever was hurt or healed by the last action, and a
   * shake when a hit takes a big bite out of you. Worked out by comparing HP
   * before and after, so every source of harm shows without hooks in the engine.
   */
  private feedback(game: Game, before: { hp: number; depth: number }, foesBefore: Map<number, { hp: number; x: number; y: number }>) {
    const r = this.renderer;
    if (!r || game.run.depth !== before.depth) return;
    const p = game.run.player;
    const alive = new Map(game.run.monsters.map((m) => [m.id, m]));
    for (const [id, was] of foesBefore) {
      const m = alive.get(id);
      if (!m) {
        r.float(was.x, was.y, `-${was.hp}`, '#ffd36b');
        r.slay(id);
      } else if (m.hp < was.hp) {
        r.float(m.x, m.y, `-${was.hp - m.hp}`, '#fff1d6');
        r.hurt(id, m.x, m.y, '#fff1d6');
      }
      else if (m.hp > was.hp) r.float(m.x, m.y, `+${m.hp - was.hp}`, '#8fd694');
    }
    const d = p.hp - before.hp;
    if (d < 0) {
      r.float(p.x, p.y, `${d}`, '#ff8a7a');
      r.hurt('p', p.x, p.y, '#ff8a7a');
      const bite = -d / Math.max(1, game.stats.maxHp);
      if (bite >= 0.15) r.shake(Math.min(1, bite * 2.5));
    } else if (d > 1) r.float(p.x, p.y, `+${d}`, '#8fd694'); // Healing worth noticing; the trickle of regeneration stays quiet.
  }

  private animate() {
    const step = () => {
      this.draw();
      if (this.renderer?.animating) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** What the hero's aimed harm looks like in flight, or null when it isn't a missile. */
  private missileKind(): MissileKind | null {
    const h = this.game?.ctx.harm;
    return h === 'volley' ? 'arrow' : h === 'arcanum' ? 'bolt' : null;
  }

  private consumeEvents(events: GameEvent[], from?: Pos) {
    for (const e of events) {
      if (e.type === 'rule') {
        this.overlays.push({ kind: 'banner', rule: e.rule, how: e.how });
        this.fresh.add(e.rule);
      }
      if (e.type === 'floor') {
        this.renderer?.arrive();
        this.layout();
        const g = this.game;
        if (g) {
          const name = g.lex.floorName(g.world.seed, e.depth);
          this.toast(`${g.lex.t('hud.depth', { n: e.depth })}${name ? ` · ${name}` : ''}`, 'rule', true);
        }
      }
      if (e.type === 'say') this.toast(e.text, e.tone);
      if (e.type === 'story') this.overlays.push({ kind: 'story', title: e.title, eyebrow: e.eyebrow, lines: e.lines, hint: e.hint });
      if (e.type === 'axiom') this.overlays.push({ kind: 'axiom', harm: e.harm, how: e.how });
      const r = this.renderer;
      const g = this.game;
      if (!r || !g) continue;
      if (e.type === 'shot') {
        const kind = this.missileKind();
        const start = from ?? g.run.player;
        if (kind) r.missile(start, e.path, kind, kind === 'bolt' ? '#b49bff' : '#f1e2bf');
        else if (e.path.length) r.voice(e.path[0].x, e.path[0].y, '#ffd36b');
      }
      if (e.type === 'foeAttack') {
        const p = g.run.player;
        if (!g.isVisible(e.from.x, e.from.y)) continue;
        if (e.ranged) r.missile(e.from, [{ x: p.x, y: p.y }], 'foe', '#ff7a5a');
        else r.lunge(p.x - e.from.x, p.y - e.from.y, e.id);
      }
      if (e.type === 'cast') r.cast(e.ability, g.run.player.x, g.run.player.y);
    }
  }

  private dismissOverlay() {
    this.overlays.shift();
    this.renderOverlay();
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  private onKey(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k0 = e.key;
    if (k0 === 'Escape' && !this.overlays.length && this.root.querySelector('.sheet-open')) {
      e.preventDefault();
      this.toggleSheet(false);
      return;
    }
    // Options work from any screen.
    if (this.overlays[0]?.kind === 'options') {
      if (k0 === 'Escape' || k0 === 'o' || k0 === 'Enter') {
        e.preventDefault();
        this.dismissOverlay();
      }
      return;
    }
    const game = this.game;
    if (!game) {
      if (k0 === 'o') this.openOverlay({ kind: 'options' });
      return;
    }
    if (this.travel) {
      e.preventDefault();
      this.stopTravel(this.game?.lex.t('travel.stop') ?? null);
      return;
    }
    const k = e.key;
    const top = this.overlays[0];
    const pending = game.run.pending;
    const handled = () => e.preventDefault();

    if (top?.kind === 'confirm-stairs') {
      if (k === 'Enter' || k === (top.dir === 'up' ? '<' : '>')) {
        handled();
        this.overlays.shift();
        this.act({ type: top.dir === 'up' ? 'ascend' : 'descend' });
      } else if (k === 'Escape') {
        handled();
        this.dismissOverlay();
      }
      return;
    }
    if (top) {
      if (k === 'Escape' || k === 'Enter' || k === ' ' || (top.kind === 'codex' && k === 'c') || (top.kind === 'help' && k === '?')) {
        handled();
        this.dismissOverlay();
      }
      return;
    }
    if (pending?.kind === 'shrine') {
      const offers = game.run.floor.shrine?.offers ?? [];
      const n = Number(k);
      if (n >= 1 && n <= offers.length) {
        handled();
        this.act({ type: 'shrine', rule: offers[n - 1] });
      } else if (k === 'Escape') {
        handled();
        this.act({ type: 'shrine', rule: null });
      }
      return;
    }
    if (pending?.kind === 'schism') {
      const offers = game.run.floor.schism?.offers ?? [];
      const n = Number(k);
      if (n >= 1 && n <= offers.length) {
        handled();
        this.act({ type: 'schism', harm: offers[n - 1] });
      } else if (k === 'Escape') {
        handled();
        this.act({ type: 'schism', harm: null });
      }
      return;
    }
    if (pending?.kind === 'shop') {
      if (k === 'Escape' || k === 'Enter') {
        handled();
        this.act({ type: 'leaveShop' });
      }
      return;
    }
    if (pending?.kind === 'levelup') {
      const stat = ({ '1': 'str', '2': 'agi', '3': 'vit' } as const)[k as '1' | '2' | '3'];
      if (stat) {
        handled();
        this.act({ type: 'levelup', stat });
      }
      return;
    }
    if (game.run.over) return;

    // Look mode: movement keys steer the cursor instead of the player.
    if (this.look) {
      const d = KEY_DIRS[k];
      if (d) {
        handled();
        this.moveLook(d[0], d[1]);
        return;
      }
      if (k === 'Escape' || k === ';' || k === 'v') {
        handled();
        this.setLook(null);
        return;
      }
      if (k === 'Enter') {
        handled();
        const t = this.look;
        this.setLook(null);
        this.startTravel(t);
        return;
      }
      if (k === 'f' && this.canAim()) {
        handled();
        const t = this.look;
        this.setLook(null);
        this.fire(t);
        return;
      }
      this.setLook(null);
    }

    // Light throttle so a held key doesn't outrun the screen.
    const now = performance.now();
    const repeat = e.repeat && now - this.lastKey < 70;
    const dir = KEY_DIRS[k];
    if (dir) {
      handled();
      if (repeat) return;
      this.lastKey = now;
      this.act({ type: 'move', dx: dir[0], dy: dir[1] });
      return;
    }
    const p = game.run.player;
    switch (k) {
      case '.':
      case '5':
      case ' ':
      case 'Clear':
        handled();
        if (!repeat) {
          this.lastKey = now;
          this.act({ type: 'wait' });
        }
        break;
      case '>':
        handled();
        this.tryStairs('down');
        break;
      case '<':
        handled();
        this.tryStairs('up');
        break;
      case 'Enter':
        handled();
        this.tryStairs();
        break;
      case 'g':
      case ',':
        handled();
        this.act({ type: 'pickup' });
        break;
      case ';':
      case 'v':
        handled();
        this.toggleLook();
        break;
      case 'o':
        this.openOverlay({ kind: 'options' });
        break;
      case 'q': {
        const potion = p.inventory.find((i) => i.kind === 'potion');
        if (potion) this.act({ type: 'use', id: potion.id });
        break;
      }
      case 'e': {
        const food = p.inventory.find((i) => i.kind === 'food');
        if (food) this.act({ type: 'use', id: food.id });
        break;
      }
      case 'f':
        handled();
        this.fire();
        break;
      case 'm':
        handled();
        this.toggleZoom();
        break;
      case 'z':
        this.spellsNew = false;
        this.act({ type: 'ability', ability: 'cleave' });
        break;
      case 'x':
        this.spellsNew = false;
        this.act({ type: 'ability', ability: 'mend' });
        break;
      case 'c':
        if (game.world.rules.length) {
          this.overlays.unshift({ kind: 'codex' });
          this.renderOverlay();
        }
        break;
      case '?':
        this.overlays.unshift({ kind: 'help' });
        this.renderOverlay();
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Watch mode: the hero plays itself under your Orders
  // -------------------------------------------------------------------------

  /** Your Orders, as set on the Run batches page (same browser), or the explorer's habits. */
  private orders(): Orders {
    return this.exp.ordersFor(this.game?.world.id);
  }

  private startWatch() {
    const game = this.game;
    if (!game || game.run.over) return;
    this.stopTravel(null);
    this.look = null;
    this.watch = { timer: 0, rng: new Rng((Date.now() ^ game.run.turn) >>> 0), waiting: false };
    this.toast('The hero plays on under your Orders.', 'info');
    this.refresh();
    this.watchTick();
  }

  private stopWatch(why: string | null) {
    if (!this.watch) return;
    window.clearTimeout(this.watch.timer);
    this.watch = null;
    if (why && this.game) {
      this.game.log(why, 'info');
    }
    if (this.game) {
      this.refresh();
      this.renderOverlay();
    }
  }

  private watchTick() {
    const game = this.game;
    const w = this.watch;
    if (!game || !w) return;
    const later = (ms: number) => {
      if (this.watch === w) w.timer = window.setTimeout(() => this.watchTick(), ms);
    };
    if (game.run.over) return this.stopWatch(null);
    const top = this.overlays[0];
    if (top) {
      // News of a new rule or a story: let it show for a moment, then carry on.
      if (top.kind === 'banner' || top.kind === 'axiom' || top.kind === 'story') {
        w.timer = window.setTimeout(() => {
          if (this.watch !== w) return;
          this.dismissOverlay();
          this.watchTick();
        }, 1800);
        return;
      }
      return later(300); // Options, help or the codex are open: wait.
    }
    const pending = game.run.pending?.kind;
    if (pending === 'shrine' || pending === 'schism' || pending === 'levelup') {
      if (this.watchAsk[pending]) {
        if (!w.waiting) {
          w.waiting = true;
          this.toast('Your call.', 'rule');
          this.renderOverlay();
        }
        return later(250);
      }
    }
    w.waiting = false;
    this.act(explorerAction(game, w.rng, toExplorer(this.orders())), 'watch');
    later(WATCH_MS[this.watchSpeed]);
  }

  /**
   * Watch mode's depth marker: a shaft down the map's right edge with the hero's
   * lantern at the current depth, the world's record, and a mark where each
   * earlier heir fell. The lantern slides down as the run goes deeper.
   */
  private renderGauge(el: HTMLElement, game: Game) {
    const w = game.world;
    const depth = game.run.depth;
    const graves = w.graves.map((g) => g.depth);
    const bottom = Math.max(10, depth + 2, w.deepest + 1, ...graves.map((d) => d + 1));
    const at = (d: number) => `${(((d - 1) / Math.max(1, bottom - 1)) * 100).toFixed(1)}%`;
    const key = `${bottom}|${w.deepest}|${depth === w.deepest}|${graves.join(',')}`;
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      const ticks: string[] = [];
      const every = bottom > 30 ? 10 : 5;
      for (let d = every; d < bottom; d += every) ticks.push(`<i class="tick" style="top:${at(d)}"><b>${d}</b></i>`);
      // One mark per depth that took heirs, darker for more.
      const fell = new Map<number, number>();
      for (const d of graves) fell.set(d, (fell.get(d) ?? 0) + 1);
      const marks = [...fell].map(([d, n]) => `<i class="fell${n > 1 ? ' many' : ''}" style="top:${at(d)}" title="${n} fell at depth ${d}"></i>`).join('');
      const best = w.deepest > 1 && w.deepest !== depth ? `<i class="best" style="top:${at(w.deepest)}"><b>best ${w.deepest}</b></i>` : '';
      el.innerHTML = `<div class="shaft">${ticks.join('')}${marks}${best}<i class="here"><b></b></i></div>`;
    }
    const here = el.querySelector<HTMLElement>('.here');
    if (here) {
      here.style.top = at(depth);
      const b = here.querySelector('b')!;
      const label = String(depth);
      if (b.textContent !== label) b.textContent = label;
    }
  }

  /** A bar over a decision while watching: the hero is waiting, or you can hand these over for good. */
  private watchAskHTML(kind: AskKind): string {
    const what = { shrine: 'rule shrines', schism: 'schism shrines', levelup: 'level-ups' }[kind];
    return `<div class="watch-ask"><span>The hero is waiting for your call.</span><button class="ghost" data-cmd="watch-handover" data-kind="${kind}">Let the hero decide ${what} from now on</button></div>`;
  }

  // -------------------------------------------------------------------------
  // Auto-travel (tap a spot on the map)
  // -------------------------------------------------------------------------

  private startTravel(target: Pos) {
    const game = this.game;
    if (!game || game.run.over || game.run.pending || this.overlays.length) return;
    if (this.watch) this.stopWatch('You take the wheel. Tap Watch to hand it back.');
    this.stopTravel(null);
    const p = game.run.player;
    if (target.x === p.x && target.y === p.y) return;
    if (!canTravelTo(game, target)) {
      game.log(game.lex.t(game.has('darkness') ? 'travel.unknown' : 'travel.unreachable'), 'dim');
      this.refresh();
      return;
    }
    const adjacent = game.run.monsters.find((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) === 1);
    if (adjacent) {
      {
        const n = game.monsterName(adjacent);
        game.log(game.lex.t('travel.adjacent', { a: article(n), foe: n }), 'dim');
      }
      this.refresh();
      return;
    }
    this.look = null;
    // Foes already nearby when you set off don't stop you — new arrivals do.
    this.travel = { target, timer: 0, known: new Set(nearbyThreats(game).map((m) => m.id)) };
    if (this.renderer) this.renderer.travelTarget = target;
    this.travelTick();
  }

  /** End a journey; `why` (if any) is logged so the stop never looks like a bug. */
  private stopTravel(why: string | null) {
    if (!this.travel) return;
    window.clearTimeout(this.travel.timer);
    this.travel = null;
    if (this.renderer) this.renderer.travelTarget = null;
    if (why && this.game) {
      this.game.log(why, 'info');
      this.refresh();
    } else this.draw();
  }

  private travelTick() {
    const game = this.game;
    const t = this.travel;
    if (!game || !t) return;
    const p = game.run.player;
    const step = travelStep(game, t.target);
    if (!step) return this.stopTravel(game.lex.t('travel.blocked'));
    const hp = p.hp;
    const from = { x: p.x, y: p.y };
    this.act({ type: 'move', dx: step.x, dy: step.y }, true);
    if (this.travel !== t) return;

    if (game.run.over || game.run.pending || this.overlays.length) return this.stopTravel(null);
    if (p.x === from.x && p.y === from.y) return this.stopTravel(game.lex.t('travel.inway'));
    if (p.hp < hp) return this.stopTravel(game.lex.t('travel.hurt'));
    if (p.x === t.target.x && p.y === t.target.y) return this.stopTravel(null);
    const threats = nearbyThreats(game);
    const arrived = threats.find((m) => !t.known.has(m.id));
    const adjacent = threats.find((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) === 1);
    const stopFor = adjacent ?? arrived;
    if (stopFor) {
      const name = game.monsterName(stopFor);
      const why = adjacent
        ? game.lex.t('travel.upon', { A: article(name) === 'an' ? 'An' : 'A', foe: name })
        : game.lex.t('travel.spot', { a: article(name), foe: name, glyph: game.lex.foe(stopFor.kind).glyph });
      this.toast(why, 'bad');
      return this.stopTravel(why);
    }
    t.timer = window.setTimeout(() => this.travelTick(), TRAVEL_STEP_MS[this.options.travelSpeed]);
  }

  /**
   * Drag the map to look around; a press that barely moves is a tap, which
   * walks to the tapped spot (one step if it's next to you); press and hold to
   * describe the tile. Two fingers pinch to zoom (and pan with their midpoint),
   * and a quick two-finger tap switches between the whole floor and a close-up;
   * on a computer the mouse wheel or a trackpad pinch zooms, and M switches.
   */
  private bindMapGestures(canvas: HTMLCanvasElement, board: HTMLElement) {
    const SLOP = 8;
    const local = (x: number, y: number) => {
      const rect = canvas.getBoundingClientRect();
      return { x: x - rect.left, y: y - rect.top };
    };
    // Fingers on the map, and the pinch they make when there are two.
    const fingers = new Map<number, { x: number; y: number }>();
    let pinch: { d0: number; z0: number; w: { x: number; y: number }; t0: number; moved: boolean; m0: { x: number; y: number } } | null = null;
    /** After a pinch, ignore the map until every finger is up (no stray tap or drag). */
    let settling = false;
    const pinchState = () => {
      const [a, b] = [...fingers.values()];
      return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), m: local((a.x + b.x) / 2, (a.y + b.y) / 2) };
    };
    const zoomed = () => {
      saveZoom(this.renderer?.zoom ?? 1);
      this.scheduleDraw();
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size !== 2 || !this.renderer) return;
      // A second finger turns whatever the first was doing into a pinch.
      const d = this.drag;
      if (d) {
        window.clearTimeout(d.hold);
        this.drag = null;
        board.classList.remove('dragging');
      }
      const { d: d0, m } = pinchState();
      pinch = { d0, z0: this.renderer.zoom, w: this.renderer.worldAt(m.x, m.y), t0: performance.now(), moved: false, m0: m };
      settling = true;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pinch || fingers.size < 2 || !this.renderer) return;
      const { d, m } = pinchState();
      // Until the fingers really move, this may still be a two-finger tap.
      if (!pinch.moved) {
        if (Math.abs(d - pinch.d0) < SLOP * 2 && Math.hypot(m.x - pinch.m0.x, m.y - pinch.m0.y) < SLOP * 2) return;
        pinch.moved = true;
      }
      this.renderer.zoomTo((pinch.z0 * d) / pinch.d0, m.x, m.y, pinch.w);
      this.scheduleDraw();
    });
    const lift = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      if (pinch && fingers.size < 2) {
        // Two fingers down and up again without moving: switch whole floor / close-up.
        const tapped = !pinch.moved && performance.now() - pinch.t0 < TWO_FINGER_TAP_MS;
        pinch = null;
        if (tapped) this.toggleZoom();
        else zoomed();
      }
      if (fingers.size === 0) settling = false;
    };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
    // Mouse wheel and trackpad pinch (which browsers send as a wheel with Ctrl held).
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.renderer) return;
        e.preventDefault();
        const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
        const p = local(e.clientX, e.clientY);
        if (this.renderer.zoomTo(this.renderer.zoom * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002)), p.x, p.y)) zoomed();
      },
      { passive: false },
    );
    // Safari on a Mac pinches with its own gesture events.
    let gz = 1;
    const gesture = (e: Event & { scale?: number; clientX?: number; clientY?: number }) => {
      e.preventDefault();
      if (!this.renderer || fingers.size || e.scale === undefined) return;
      if (e.type === 'gesturestart') gz = this.renderer.zoom;
      const p = local(e.clientX ?? 0, e.clientY ?? 0);
      if (this.renderer.zoomTo(gz * e.scale, p.x, p.y)) zoomed();
    };
    for (const t of ['gesturestart', 'gesturechange']) canvas.addEventListener(t, gesture as EventListener);
    const tileFor = (e: PointerEvent) => {
      const f = this.game?.run.floor;
      if (!f || !this.renderer) return null;
      const rect = canvas.getBoundingClientRect();
      return this.renderer.tileAt(e.clientX - rect.left, e.clientY - rect.top, f.w, f.h);
    };
    // Long-press on touch would otherwise open the browser's own context menu.
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      if (pinch || settling || this.drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const stopper = !!this.travel;
      if (stopper) this.stopTravel(this.game?.lex.t('travel.stop') ?? null);
      const d = {
        id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY,
        moved: false, hold: 0, held: false, stopper,
      };
      const tile = tileFor(e);
      if (!stopper && tile) {
        d.hold = window.setTimeout(() => {
          if (this.drag !== d || d.moved) return;
          d.held = true;
          try {
            if (this.options.vibrate) navigator.vibrate?.(12);
          } catch {
            /* not allowed here; the card is feedback enough */
          }
          this.peek(tile);
        }, HOLD_MS[this.options.holdDelay]);
      }
      this.drag = d;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId || !this.renderer) return;
      if (d.held || (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < SLOP)) return;
      d.moved = true;
      window.clearTimeout(d.hold);
      board.classList.add('dragging');
      this.renderer.panBy(e.clientX - d.x, e.clientY - d.y);
      d.x = e.clientX;
      d.y = e.clientY;
      this.scheduleDraw();
    });
    const end = (e: PointerEvent, cancelled: boolean) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null;
      window.clearTimeout(d.hold);
      board.classList.remove('dragging');
      if (!cancelled && !d.moved && !d.held && !d.stopper) this.onTap(e, canvas);
    };
    canvas.addEventListener('pointerup', (e) => end(e, false));
    canvas.addEventListener('pointercancel', (e) => end(e, true));
    // Mouse hover describes the tile under the pointer (an option; never on touch).
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || this.drag || this.look || !this.options.hoverInspect) return;
      const t = tileFor(e);
      if (t?.x === this.hover?.x && t?.y === this.hover?.y) return;
      this.hover = t;
      this.renderLook();
      this.scheduleDraw();
    });
    canvas.addEventListener('pointerleave', (e) => {
      // A lifted finger "leaves" too; only a mouse moving off the map ends hover.
      if (!this.hover || e.pointerType !== 'mouse') return;
      this.hover = null;
      this.renderLook();
      this.scheduleDraw();
    });
  }

  /** Switch the map between the whole floor and a close-up on the hero. */
  private toggleZoom() {
    if (!this.renderer) return;
    saveZoom(this.renderer.toggleZoom());
    this.animate();
  }

  private onTap(e: PointerEvent, canvas: HTMLCanvasElement) {
    const game = this.game;
    if (!game || !this.renderer || game.run.pending || this.overlays.length) return;
    const rect = canvas.getBoundingClientRect();
    const f = game.run.floor;
    const t = this.renderer.tileAt(e.clientX - rect.left, e.clientY - rect.top, f.w, f.h);
    if (!t) return;
    if (this.look) {
      this.setLook(t);
      return;
    }
    const p = game.run.player;
    // Tapping a foe your means can reach harms it from where you stand.
    if (this.canAim() && game.targets().some((m) => m.x === t.x && m.y === t.y)) {
      this.fire(t);
      return;
    }
    // A tap clears whatever a long press was showing.
    if (this.hover && e.pointerType !== 'mouse') {
      this.hover = null;
      this.renderLook();
    }
    const dx = Math.sign(t.x - p.x);
    const dy = Math.sign(t.y - p.y);
    if (dx === 0 && dy === 0) {
      if (this.stairsHere()) this.tryStairs();
      else this.act({ type: 'wait' });
      return;
    }
    // Further than one step: walk the whole way there, unless a foe is already
    // at your side (then one deliberate step) or the spot can't be reached.
    const far = Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y)) > 1;
    const engaged = game.run.monsters.some((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) === 1);
    if (far && !engaged && canTravelTo(game, t)) this.startTravel(t);
    else this.act({ type: 'move', dx, dy });
  }

  /** Long press: describe a tile without entering Look mode. The next tap clears it. */
  private peek(t: Pos) {
    this.hover = t;
    this.peeked = true;
    this.renderLook();
    this.scheduleDraw();
  }

  private onClick(e: MouseEvent) {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]');
    if (!btn || (btn as HTMLButtonElement).disabled) return;
    const d = btn.dataset;
    const world = d.world ? this.store.world(d.world) : null;
    if (d.cmd?.startsWith('exp-')) return this.exp.onCmd(d.cmd, d);
    switch (d.cmd) {
      case 'new-world': {
        // Classic worlds; ?seed= and ?almanac= pin them for testing (dials need the simulator for now).
        const url = worldOptsFromUrl(location.search);
        const w = createWorld(url.seed ?? randomSeed(), { almanac: url.opts.almanac });
        this.store.saveWorld(w);
        this.begin(w, null);
        break;
      }
      case 'heir':
        if (world) this.heir(world);
        break;
      case 'begin': {
        if (!world) break;
        const form = this.root.querySelector<HTMLFormElement>('#repeal-form');
        const choice = form ? (new FormData(form).get('repeal') as string) : '';
        this.begin(world, (choice || null) as RuleId | null);
        break;
      }
      case 'resume': {
        const run = world && this.store.run(world.id);
        if (world && run) this.play(new Game(world, run, this.options.plainLabels));
        break;
      }
      case 'delete-world':
        // Two-step in the page itself: embedded viewers suppress confirm() dialogs.
        if (!world) break;
        if (btn.dataset.armed) {
          this.store.deleteWorld(world.id);
          this.title();
        } else {
          btn.dataset.armed = '1';
          btn.textContent = `Forget ${world.name} for good?`;
          btn.classList.add('armed');
        }
        break;
      case 'title':
        this.title();
        break;
      case 'leave':
        this.save();
        this.title();
        break;
      case 'move':
        this.act({ type: 'move', dx: Number(d.dx), dy: Number(d.dy) });
        break;
      case 'wait':
        this.act({ type: 'wait' });
        break;
      case 'descend':
        this.tryStairs('down');
        break;
      case 'stairs':
        this.tryStairs();
        break;
      case 'stairs-confirmed': {
        const top = this.overlays.shift();
        this.act({ type: top?.kind === 'confirm-stairs' && top.dir === 'up' ? 'ascend' : 'descend' });
        break;
      }
      case 'pickup':
        this.act({ type: 'pickup', id: d.id ? Number(d.id) : undefined });
        break;
      case 'look':
        this.toggleLook();
        break;
      case 'fire':
        this.fire();
        break;
      case 'look-fire': {
        const t = this.look;
        this.setLook(null);
        if (t) this.fire(t);
        break;
      }
      case 'schism':
        this.act({ type: 'schism', harm: (d.harm || null) as HarmId | null });
        break;
      case 'buy':
        this.act({ type: 'buy', id: Number(d.id) });
        break;
      case 'sell':
        this.act({ type: 'sell', id: Number(d.id) });
        break;
      case 'leave-shop':
        this.act({ type: 'leaveShop' });
        break;
      case 'reroll':
        this.act({ type: 'reroll' });
        break;
      case 'look-walk': {
        const t = this.look;
        this.setLook(null);
        if (t) this.startTravel(t);
        break;
      }
      case 'options':
        this.openOverlay({ kind: 'options' });
        break;
      case 'use':
        this.act({ type: 'use', id: Number(d.id) });
        break;
      case 'equip':
        this.act({ type: 'equip', id: Number(d.id) });
        break;
      case 'unequip':
        this.act({ type: 'unequip', slot: d.slot as 'weapon' | 'armor' });
        break;
      case 'drop':
        this.act({ type: 'drop', id: Number(d.id) });
        break;
      case 'ability':
        this.spellsNew = false;
        this.act({ type: 'ability', ability: d.ability as 'cleave' | 'mend' });
        break;
      case 'shrine':
        this.act({ type: 'shrine', rule: (d.rule || null) as RuleId | null });
        break;
      case 'levelup':
        this.act({ type: 'levelup', stat: d.stat as 'str' | 'agi' | 'vit' });
        break;
      case 'codex':
        this.openOverlay({ kind: 'codex' });
        break;
      case 'help':
        this.openOverlay({ kind: 'help' });
        break;
      case 'history':
        this.openOverlay({ kind: 'history' });
        break;
      case 'dismiss':
        this.dismissOverlay();
        break;
      case 'watch':
        if (this.watch) this.stopWatch(null);
        else this.startWatch();
        break;
      case 'replay':
        this.playReplay();
        break;
      case 'watch-speed':
        this.watchSpeed = (this.watchSpeed + 1) % WATCH_MS.length;
        this.refresh();
        break;
      case 'watch-handover':
        this.watchAsk[d.kind as AskKind] = false;
        this.renderOverlay();
        break;
      case 'recenter':
        this.renderer?.recenter();
        this.draw();
        break;
      case 'sheet':
        // A tab inside the open sheet only switches; the bar's buttons toggle.
        this.toggleSheet(d.tab ? true : undefined, d.sheet as 'pack' | 'stats' | undefined);
        break;
      case 'stats':
        // The HP readout in the top bar: Stats on a phone, nothing to open on a wide screen.
        if (this.root.querySelector('.pad-stats') && getComputedStyle(this.root.querySelector('.pad-stats')!).display !== 'none') this.toggleSheet(true, 'stats');
        break;
    }
  }
}

/** Map zoom from pinch or wheel, remembered between visits. */
const ZOOM_KEY = 'unfolding.zoom';
/** Two fingers that land and lift within this long, without moving, toggle the zoom. */
const TWO_FINGER_TAP_MS = 350;
function loadZoom(): number {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY));
    return z > 0.1 && z < 10 ? z : 1;
  } catch {
    return 1;
  }
}
function saveZoom(z: number) {
  try {
    localStorage.setItem(ZOOM_KEY, String(Math.round(z * 1000) / 1000));
  } catch {
    /* private mode: zoom just isn't remembered */
  }
}
