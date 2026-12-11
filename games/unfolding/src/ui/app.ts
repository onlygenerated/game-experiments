import { portalChoices, portalHTML } from './portal-view.ts';
import { Game, type Action, type GameEvent } from '../engine/game.ts';
import { T_UP, type Item, type LogLine, type Pos } from '../engine/types.ts';
import { throwShot } from '../engine/throwing.ts';
import { THROW_AIM, thrownName } from '../copy/throw-text.ts';
import { itemLabel } from '../engine/content.ts';
import { usedTitle } from '../copy/pack-text.ts';
import type { RuleId, World } from '../engine/types.ts';
import { defaultKV, heirName, Store } from '../engine/world.ts';
import { repealable, RULE_ORDER } from '../rules/rules.ts';
import { lexiconFor } from '../copy/lexicon.ts';
import { causeSentence, SCREEN_WORDS, screenLine } from '../copy/screens.ts';
import { homeLine, openedLine } from '../copy/unlock-text.ts';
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
  type PackNote,
  topbarHTML,
} from './hud.ts';
import { loadOptions, PHONE_BOARD_PX, PHONE_TILES_ACROSS, parseOption, saveOptions, TILE_PX, type Options } from './options.ts';
import { COLORS, Renderer } from './render.ts';
import { Fx, type MissileKind } from './fx.ts';
import { warnHunger } from './hunger.ts';
import { ICON } from './icons.ts';
import { Rng } from '../engine/rng.ts';
import { Expedition } from './expedition.ts';
import { Dashboard } from './dashboard.ts';
import { openingHTML, type OpeningStep } from './opening.ts';
import { alertDefaultsHTML } from './alerts-view.ts';
import * as autoplay from './autoplay.ts';
import { TAKES_WHEEL, WATCH_LABEL, type AskKind } from './autoplay.ts';
import { loadWatchHighlights, type Highlight, type PaceMemo } from './highlights.ts';
import * as clicks from './input/clicks.ts';
import * as gestures from './input/map-gestures.ts';
import { loadZoom } from './input/map-gestures.ts';
import * as keys from './input/keys.ts';
import { loadStatsBig, WatchStats, watchStatsHTML } from './watch-stats.ts';

export type Overlay =
  | { kind: 'banner'; rule: RuleId; how: 'shrine' | 'mastery' | 'milestone' }
  | { kind: 'axiom'; harm: HarmId; how: 'rolled' | 'schism' }
  | { kind: 'story'; title: string; eyebrow: string; lines: string[]; hint?: string }
  | { kind: 'opening'; lines?: string[]; step?: OpeningStep }
  | { kind: 'codex' }
  | { kind: 'help' }
  | { kind: 'history' }
  | { kind: 'options' }
  | { kind: 'confirm-stairs'; dir: 'up' | 'down' }
  | { kind: 'portal' }
  /** Bet 006: on the way home, whether the AI keeps playing this world. */
  | { kind: 'home' }
  /** Bet 012: one world's page, opened from its row on home. */
  | { kind: 'world'; worldId: string }
  /** Bet 024: the roster of heroes, opened from home. */
  | { kind: 'heroes' }
  /** One roster hero's page (stats, gear, pack, progress), over the Heroes page. */
  | { kind: 'hero'; heroId: string }
  /** Bet 029: the shared depot, opened from home. */
  | { kind: 'depot' };

export class App {
  root: HTMLElement;
  store = new Store(defaultKV());
  game: Game | null = null;
  renderer: Renderer | null = null;
  ambientFrame = 0;
  overlays: Overlay[] = [];
  fresh = new Set<string>();
  /** Arcana just arrived: its spell buttons pulse until first used. */
  spellsNew = false;
  hadArcana: boolean | null = null;
  lastKey = 0;
  resizeObs: ResizeObserver | null = null;
  deathTimer = 0;
  drawQueued = false;
  drag: {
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
  travel: { target: Pos; timer: number; known: Set<number> } | null = null;
  /** Watch mode: the hero plays itself under your Orders (from the Run batches page). */
  watch: { timer: number; rng: Rng; waiting: boolean; pace: PaceMemo; slow: Highlight | null; linger: boolean } | null = null;
  watchSpeed = 1;
  /** The item just bought or sold in the open shop: shown selected at once (B-24). */
  shopPick: number | null = null;
  /** Bet 013: at 4× and faster, Watch drops to 2× for the moments worth watching. */
  watchHighlights = loadWatchHighlights();
  /** Watch mode's live stats: rolling health, damage and pack (src/ui/watch-stats.ts). */
  liveStats = new WatchStats();
  liveStatsAt = 0;
  /** The stats card shown large (tap it to switch). */
  liveStatsBig = loadStatsBig();
  /** When the game was last saved, the sidebar last rebuilt, and whether the animation loop is running. */
  savedAt = 0;
  sideAt = 0;
  animLoop = false;
  /** Which decisions pause the hero for you while watching. */
  watchAsk: Record<AskKind, boolean> = { shrine: true, schism: true, levelup: true };
  options: Options;
  /** Expeditions: rungs of ten heirs, quotas and Boons (src/ui/expedition.ts). */
  exp!: Expedition;
  /** Bet 006: several worlds playing at once (src/ui/dashboard.ts). */
  dash!: Dashboard;
  /** Look mode: the tile under the inspection cursor. */
  look: Pos | null = null;
  /** Aiming a throw (bet 021): the thrown stack's id while Look mode picks its target. */
  aimThrow: number | null = null;
  /** What the last item used from the pack did, shown at the top of the Pack until the next action. */
  packNote: PackNote | null = null;
  /** Mouse hover inspection (when Look mode is off). */
  hover: Pos | null = null;
  /** The hover card was opened by a long press (touch), so the next action clears it. */
  peeked = false;

  constructor(root: HTMLElement) {
    this.root = root;
    this.options = loadOptions(this.store.kv);
    this.applyOptions();
    window.addEventListener('keydown', (e) => this.onKey(e));
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('change', (e) => this.onOptionChange(e));
    // Bet 012: the hero's name, typed on the Hero screen, is kept as you type.
    root.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.dataset?.input !== 'hero-name' || !this.game) return;
      const name = el.value.replace(/\s+/g, ' ').trim();
      if (!name) return;
      const p = this.game.run.player;
      p.name = name.slice(0, 24);
      // Bet 024: a roster hero's name is theirs everywhere.
      if (p.heroId) this.dash.many.roster.rename(p.heroId, p.name);
    });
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
    this.dash = new Dashboard(this);
    // A new world is the front door (bet 003). Expeditions are parked: the title
    // only links one that is still going.
    this.title();
  }

  // -------------------------------------------------------------------------
  // Screens
  // -------------------------------------------------------------------------

  /** Home: the list of your worlds and the live ones (bet 006, src/ui/dashboard.ts). */
  title() {
    this.dash.show();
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
        <button class="dash-backfab" data-cmd="dash-home" aria-label="Back home">‹ Home</button>
        <button class="watch-stats" data-cmd="watch-stats-size" hidden aria-label="Live stats: tap to show larger or smaller"></button>
        <div class="watch-bar" role="group" aria-label="Watch controls" hidden>
          <button data-cmd="watch" class="wb-watch" aria-pressed="false">Watch</button>
          <button data-cmd="watch-speed" class="wb-speed" hidden title="Watch speed: click for the next one">2×</button>
          <button data-cmd="watch-highlights" class="wb-hl" hidden aria-pressed="false" title="At 4× and faster, slow to 2× for fights, bosses, finds and new floors">Highlights</button>
        </div>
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
          <button data-cmd="watch-highlights" class="pad-hl" hidden aria-pressed="false" title="At 4× and faster, slow to 2× for fights, bosses, finds and new floors"><span class="lbl">Highlights</span></button>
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
    this.renderer.camera.zoom = loadZoom();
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
   * Flash a line over the map for a moment (new floor, level-ups, stat and rule changes). It's in
   * the log as well; this is just so the good parts aren't missed.
   */
  toast(text: string, tone: string, big = false) {
    const layer = this.root.querySelector<HTMLElement>('.toasts');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = `toast tone-${tone}${big ? ' big' : ''}`;
    el.textContent = text;
    // Keep clear of Watch's live stats card in the map's top-left corner (on a narrow map they'd overlap).
    const ws = this.root.querySelector<HTMLElement>('.watch-stats');
    layer.style.top = '';
    if (ws && !ws.hidden && ws.offsetLeft + ws.offsetWidth > layer.offsetLeft) layer.style.top = `${ws.offsetTop + ws.offsetHeight + 8}px`;
    layer.appendChild(el);
    while (layer.children.length > 3) layer.firstElementChild!.remove();
    window.setTimeout(() => el.remove(), big ? 7000 : 6000);
  }

  death() {
    const game = this.game!;
    if (this.dash.looking) return this.dash.leavePlay(false); // bet 006: back home, where the card shows how it ended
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
    const W = SCREEN_WORDS;
    this.root.innerHTML = `<div class="screen death-screen">
      <span class="eyebrow">${esc(w.name)}</span>
      <h1>${esc(screenLine(W.deadTitle, { name: p.name }))}</h1>
      <p class="lede">${esc(causeSentence(run.cause))}</p>
      ${frames.length > 1 ? `<figure class="replay"><canvas></canvas><figcaption><span>${esc(screenLine(W.lastMoments, { n: run.depth }))}</span><button class="ghost" data-cmd="replay">${W.replay}</button></figcaption></figure>` : ''}
      <dl class="stats wide">
        <div><dt>${W.stat.floor}</dt><dd>${run.depth}</dd></div>
        <div><dt>${W.stat.turns}</dt><dd>${run.turn}</dd></div>
        <div><dt>${W.stat.kills}</dt><dd>${p.kills}</dd></div>
        ${w.model || w.rules.includes('growth') ? `<div><dt>${W.stat.level}</dt><dd>${p.level}</dd></div>` : ''}
      </dl>
      <p class="muted">${esc(screenLine(W.oneHeroEnds, { world: w.name }))}</p>
      <div class="heir-btns">
        <button class="primary big" data-cmd="title">${W.backHome}</button>
      </div></div>`;
    this.game = null;
    this.replay = frames;
    this.playReplay();
  }

  /** The death replay's frames, and its timer. */
  replay: HTMLCanvasElement[] = [];
  replayTimer = 0;

  /** Flip through the last few seconds before the heir fell, then hold on the end. */
  playReplay() {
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
    if (this.dash.looking) return this.dash.leavePlay(false);
    this.save();
    const run = game.run;
    const p = run.player;
    const w = game.world;
    this.teardownPlay();
    const W = SCREEN_WORDS;
    // I-20: a roster hero heads home; the win opens the next unlock (shown here, and as new on the Heroes page).
    let home = '';
    if (p.heroId) {
      this.dash.many.heroes();
      const fresh = this.dash.many.roster.unlocks.fresh();
      home = `<p class="win-home">${esc(homeLine(p.name, p.level))}</p>${this.dash.keepHTML(p.heroId)}${fresh.map((u) => `<p class="win-unlock">${esc(openedLine(u))}</p>`).join('')}`;
    }
    this.root.innerHTML = `<div class="screen death-screen victory-screen">
      <span class="eyebrow">${esc(w.name)}</span>
      ${winHeadHTML(game)}
      <dl class="stats wide">
        <div><dt>${W.stat.floor}</dt><dd>${run.depth}</dd></div>
        <div><dt>${W.stat.turns}</dt><dd>${run.turn}</dd></div>
        <div><dt>${W.stat.kills}</dt><dd>${p.kills}</dd></div>
        ${run.player.level > 1 ? `<div><dt>${W.stat.level}</dt><dd>${p.level}</dd></div>` : ''}
      </dl>
      <p class="muted">${esc(screenLine(W.wonEnds, { name: p.name, world: w.name }))}</p>
      ${home}
      <div class="heir-btns">
        <button class="primary big" data-cmd="title">${W.backHome}</button>
      </div></div>`;
    this.game = null;
  }

  teardownPlay() {
    this.dash?.close();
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
  applyOptions() {
    const o = this.options;
    document.documentElement.classList.toggle('reduce-motion', o.reduceMotion);
    const play = this.root.querySelector<HTMLElement>('.play-screen');
    play?.classList.toggle('pad-always', o.dpad === 'always');
    play?.classList.toggle('pad-never', o.dpad === 'never');
    if (this.game) {
      this.game.autoPickup = o.autoPickup;
      this.game.testing = o.testing;
      this.game.lex = this.game.wordsFor(o.plainLabels);
    }
    if (this.renderer) {
      this.renderer.camera.tileRange = TILE_PX[o.tileSize];
      this.renderer.reduceMotion = o.reduceMotion;
    }
    if (!o.hoverInspect) this.hover = null;
  }

  onOptionChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const key = input.dataset.opt as keyof Options | undefined;
    if (!key) return;
    (this.options as unknown as Record<string, unknown>)[key] = parseOption(key, input.value);
    saveOptions(this.store.kv, this.options);
    this.applyOptions();
    this.layout();
    if (this.game) this.refresh();
  }

  openOverlay(o: Overlay) {
    this.overlays.unshift(o);
    this.renderOverlay();
  }

  // -------------------------------------------------------------------------
  // Look mode and hover inspection
  // -------------------------------------------------------------------------

  setLook(pos: Pos | null) {
    this.look = pos;
    if (!pos) this.aimThrow = null;
    if (pos) {
      this.hover = null;
      this.stopTravel(null);
      this.renderer?.camera.ensureVisible(pos.x, pos.y);
    }
    this.refresh();
  }

  toggleLook() {
    const p = this.game?.run.player;
    this.setLook(this.look || !p ? null : { x: p.x, y: p.y });
  }

  moveLook(dx: number, dy: number) {
    const game = this.game;
    if (!game || !this.look) return;
    const f = game.run.floor;
    this.setLook({
      x: Math.max(0, Math.min(f.w - 1, this.look.x + dx)),
      y: Math.max(0, Math.min(f.h - 1, this.look.y + dy)),
    });
  }

  /** The inspection card under the map: Look mode's cursor, or the hovered tile. */
  renderLook() {
    const slot = this.root.querySelector<HTMLElement>('.lookslot');
    const game = this.game;
    if (!slot || !game) return;
    const at = this.look ?? this.hover;
    const p = game.run.player;
    const thrown = this.aimedThrow();
    const away = !!at && !(at.x === p.x && at.y === p.y);
    const aim = this.look && away ? (thrown ? THROW_AIM.button(thrownName({ key: thrown.key, amount: 1 })) : this.canAim() ? game.lex.t('hud.fire') : null) : null;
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
  canAim(): boolean {
    const g = this.game;
    // Bet 017: a bow lets any hero aim, whatever the world's means.
    return !!g && g.has('peril') && g.harmSettled && (aims(g.ctx.harm) || !!g.shot);
  }

  /** The thrown stack being aimed, if it is still in the pack. */
  aimedThrow(): Item | null {
    const id = this.aimThrow;
    return id === null ? null : (this.game?.run.player.inventory.find((i) => i.id === id && i.kind === 'thrown') ?? null);
  }

  /** Foes the current aim can reach, nearest first: the throw being aimed, else the bow or means. */
  aimTargets(): Pos[] {
    const g = this.game;
    if (!g) return [];
    const t = this.aimedThrow();
    if (t) return g.targets(throwShot(g.run.player, t));
    return this.canAim() ? g.targets() : [];
  }

  /**
   * Bet 021: aim a throw. Look mode opens on the nearest foe in reach (Tab steps to the next);
   * its button, Enter or f throws there. Phones: the Pack sheet closes so the map shows.
   */
  startThrowAim(id: number) {
    const g = this.game;
    if (!g || g.run.over) return;
    if (this.root.querySelector('.sheet-open')) this.toggleSheet(false);
    this.aimThrow = id;
    const p = g.run.player;
    const first = this.aimTargets()[0];
    this.setLook(first ? { x: first.x, y: first.y } : { x: p.x, y: p.y });
  }

  /** Tab in Look mode: the cursor jumps to the next foe in reach. */
  nextAimTarget() {
    const ts = this.aimTargets();
    if (!ts.length) return;
    const at = this.look;
    const i = at ? ts.findIndex((t) => t.x === at.x && t.y === at.y) : -1;
    const t = ts[(i + 1) % ts.length];
    this.setLook({ x: t.x, y: t.y });
  }

  /** Look mode's Aim button / Enter / f: throw the aimed stack there, or fire. */
  fireAtLook() {
    const t = this.look;
    const item = this.aimedThrow();
    this.setLook(null);
    if (!t) return;
    if (item) this.act({ type: 'throw', id: item.id, x: t.x, y: t.y });
    else this.fire(t);
  }

  /** Aimed harm: at a tile, or at the nearest foe in reach. */
  fire(at?: Pos) {
    if (!this.canAim()) return;
    this.act(at ? { type: 'fire', x: at.x, y: at.y } : { type: 'fire' });
  }

  /**
   * Phones: open or close a sheet over the map. Pack shows only what you
   * carry (equipped, underfoot, pack); Stats shows you (vitals, character,
   * abilities). Rules live in the Codex. Tapping the open sheet's button
   * again closes it; the other button switches sheets.
   */
  toggleSheet(open?: boolean, which?: 'pack' | 'stats') {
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
  stairsHere(): 'up' | 'down' | null {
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
  tryStairs(dir?: 'up' | 'down') {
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

  layout() {
    const board = this.root.querySelector<HTMLElement>('.board');
    if (!board || !this.renderer || !this.game) return;
    const r = board.getBoundingClientRect();
    this.renderer.resize(Math.max(100, r.width), Math.max(100, r.height));
    this.renderer.camera.followCell =
      r.width < PHONE_BOARD_PX ? Math.max(24, Math.min(56, Math.floor(r.width / PHONE_TILES_ACROSS[this.options.tileSize]))) : null;
    this.draw();
  }

  draw() {
    if (!this.game || !this.renderer) return;
    this.renderer.draw(this.game);
    const btn = this.root.querySelector<HTMLElement>('.recenter');
    if (btn) btn.hidden = !this.renderer.camera.panned;
  }

  /** Coalesce redraws during a drag to one per frame. */
  scheduleDraw() {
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
    // 8× and 16× Watch draw lite (no glows or vignette, fewer pixels) to stay smooth on phones (B-05).
    const fast = !!this.watch && this.watchSpeed >= 3;
    this.renderer?.setLite(fast);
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
    // Bet 018: a staff shows its charges beside the target.
    const staff = game.run.player.bow?.kind === 'staff' && game.shot ? game.run.player.bow : null;
    const charges = staff ? `${staff.charges ?? 0}/${staff.maxCharges ?? 0}` : '';
    const small = [target ? game.monsterName(target) : '', charges].filter(Boolean).join(' · ');
    const html = `${esc(game.lex.t('hud.fire'))}${small ? `<small>${esc(small)}</small>` : ''}`;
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
      const slow = this.watch?.slow;
      const text = slow ? (this.watch?.linger ? slow : `2× · ${slow}`) : WATCH_LABEL[this.watchSpeed];
      const lbl = speedBtn.querySelector('.lbl') ?? speedBtn;
      if (lbl.textContent !== text) lbl.textContent = text;
      speedBtn.classList.toggle('slowed', !!slow);
    }
    const hlBtn = q('.pad-hl');
    if (hlBtn) {
      hlBtn.hidden = !this.watch;
      hlBtn.classList.toggle('on', this.watchHighlights);
      hlBtn.setAttribute('aria-pressed', String(this.watchHighlights));
    }
    // Without the on-screen pad (desktop), the same three controls float over the map's foot.
    const bar = q('.watch-bar');
    if (bar) {
      bar.hidden = padShown || game.run.over;
      const wb = q('.wb-watch');
      if (wb) {
        const label = this.watch ? 'Stop' : 'Watch';
        if (wb.textContent !== label) wb.textContent = label;
        wb.classList.toggle('on', !!this.watch);
        wb.setAttribute('aria-pressed', String(!!this.watch));
      }
      const sb = q('.wb-speed');
      if (sb) {
        sb.hidden = !this.watch;
        const slow = this.watch?.slow;
        const text = slow ? (this.watch?.linger ? slow : `2× · ${slow}`) : WATCH_LABEL[this.watchSpeed];
        if (sb.textContent !== text) sb.textContent = text;
        sb.classList.toggle('slowed', !!slow);
      }
      const hb = q('.wb-hl');
      if (hb) {
        hb.hidden = !this.watch;
        hb.classList.toggle('on', this.watchHighlights);
        hb.setAttribute('aria-pressed', String(this.watchHighlights));
      }
    }
    q('.play-screen')?.classList.toggle('watching', !!this.watch);
    if (this.renderer) this.renderer.camera.watching = !!this.watch;
    const gauge = q('.depth-gauge');
    if (gauge) {
      gauge.hidden = !this.watch;
      if (this.watch) autoplay.renderGauge(gauge, game);
    }
    const ws = q('.watch-stats');
    if (ws) {
      const wasHidden = ws.hidden;
      ws.hidden = !this.watch;
      // A few updates a second is plenty to read, and stays cheap at 16×.
      const now = performance.now();
      ws.classList.toggle('big', this.liveStatsBig);
      if (this.watch && (ws.hidden !== wasHidden || ws.dataset.big !== String(this.liveStatsBig) || now - this.liveStatsAt >= 300)) {
        ws.dataset.big = String(this.liveStatsBig);
        this.liveStatsAt = now;
        const html = watchStatsHTML(game, this.liveStats, this.liveStatsBig);
        if (ws.dataset.html !== html) {
          ws.innerHTML = html;
          ws.dataset.html = html;
        }
      }
    }
    const lookBtn = q('.pad-look');
    if (lookBtn) {
      lookBtn.classList.toggle('on', !!this.look);
      lookBtn.setAttribute('aria-pressed', String(!!this.look));
    }
    this.renderLook();
    // The sidebar (the Pack/Stats sheet on phones) only changes when its HTML does;
    // at 16× Watch it's rebuilt at most a few times a second.
    const side = q('.side-body')!;
    const nowMs = performance.now();
    if (!fast || nowMs - this.sideAt > 400) {
      this.sideAt = nowMs;
      const sideHtml = sidebarHTML(game, this.fresh, this.packNote);
      if (side.dataset.html !== sideHtml) {
        side.innerHTML = sideHtml;
        side.dataset.html = sideHtml;
      }
    }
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
    // While the animation loop runs it draws the next frame anyway; drawing here too doubles the work.
    if (!this.animLoop) this.draw();
    this.renderOverlay();
  }

  renderOverlay() {
    const game = this.game;
    const el = this.root.querySelector<HTMLElement>('.overlay');
    if (!el) return;
    const top = this.overlays[0];
    let html = '';
    if (top?.kind === 'options') html = optionsHTML(this.options, alertDefaultsHTML(this.dash.many.book.defaults(), this.dash.many.alerting));
    else if (top?.kind === 'help') html = helpHTML(game?.lex);
    else if (top?.kind === 'world') html = this.dash.pageHTML(top.worldId);
    else if (top?.kind === 'heroes') html = this.dash.heroesHTML();
    else if (top?.kind === 'hero') html = this.dash.heroHTML(top.heroId);
    else if (top?.kind === 'depot') html = this.dash.depotHTML();
    else if (!game) html = '';
    else if (top?.kind === 'banner') html = bannerHTML(top.rule, top.how, game.world, game.lex);
    else if (top?.kind === 'axiom') html = axiomBannerHTML(top.harm, top.how, game.lex);
    else if (top?.kind === 'story') html = storyHTML(top);
    else if (top?.kind === 'opening') html = openingHTML(game, this.dash.many.alertsOf(game.world.id), top.lines, top.step, this.dash.setupMode, this.dash.revealing === game.world.id ? (this.dash.offer ? 'offer' : true) : false, this.dash.canSwapHero() ? this.dash.many.freeHeroes(game.world.id) : null, this.options.showScales, this.dash.many.canBuild(), this.dash.canSwapHero() ? this.dash.many.roster.depot : null);
    else if (top?.kind === 'home') html = this.dash.homeHTML();
    else if (top?.kind === 'codex') html = codexHTML(game.world, game.lex, game.run.depth, this.options.showScales);
    else if (top?.kind === 'history') html = historyHTML(game);
    else if (top?.kind === 'confirm-stairs') html = confirmDescendHTML(game, top.dir);
    else if (top?.kind === 'portal') html = game.onPortal() ? portalHTML(game, portalChoices(game, this.store, this.dash.many)) : '';
    else if (game.run.pending?.kind === 'shrine') html = shrineHTML(game);
    else if (game.run.pending?.kind === 'levelup') html = levelupHTML(game);
    else if (game.run.pending?.kind === 'schism') html = schismHTML(game);
    else if (game.run.pending?.kind === 'shop') html = shopHTML(game, this.shopPick);
    const pk = game?.run.pending?.kind;
    if (html && !top && this.watch && (pk === 'shrine' || pk === 'schism' || pk === 'levelup')) html = autoplay.watchAskHTML(pk) + html;
    el.hidden = !html;
    if (el.dataset.html !== html) {
      // The same dialog redrawn keeps its open <details> (Fine-tune, Change, All scales).
      const was = el.querySelector('.modal')?.getAttribute('aria-label');
      const scrollWas = el.querySelector<HTMLElement>('.modal')?.scrollTop ?? 0;
      const open = new Set([...el.querySelectorAll('details[open]')].map((d) => d.className));
      el.innerHTML = html;
      el.dataset.html = html;
      if (open.size && el.querySelector('.modal')?.getAttribute('aria-label') === was) el.querySelectorAll('details').forEach((d) => (d.open = open.has(d.className)));
      // A shop redrawn after a pick keeps its scroll, so the pick stays in view; other dialogs open at the top.
      const keep = top == null && game?.run.pending?.kind === 'shop' && was === el.querySelector('.modal')?.getAttribute('aria-label') ? scrollWas : 0;
      el.querySelector<HTMLElement>('.modal')?.scrollTo(0, keep);
      // The history opens at its newest line, next to where the log was.
      const list = el.querySelector<HTMLElement>('.history-list');
      if (list) list.scrollTop = list.scrollHeight;
    }
  }

  save() {
    const game = this.game;
    if (!game) return;
    this.savedAt = performance.now();
    this.store.saveWorld(game.world);
    // Bet 005: a world whose hero fell or left keeps its run (floors, graves) for a visitor.
    if (game.run.over && game.run.won) {
      // A winner comes home first (their pick into the depot, the win's unlock), then the run goes.
      this.dash.many.roster.comeHome(game.world, game.run, this.store);
      this.store.clearRun(game.world.id);
    }
    else this.store.saveRun(game.snapshot());
  }

  /** Bet 005: the hero steps through the portal into another world, and you go with them. */
  crossPortal(worldId: string) {
    const game = this.game;
    const choice = game ? portalChoices(game, this.store, this.dash.many).find((c) => c.world.id === worldId) : null;
    if (!game || !choice) return;
    this.stopTravel(null);
    if (this.watch) this.stopWatch(null);
    const next = game.crossPortal(choice.world, choice.run, this.options.plainLabels);
    if (!next) return;
    this.save();
    this.store.saveWorld(next.world);
    this.store.saveRun(next.snapshot());
    this.dash.many.adopt(next);
    const events = next.events.splice(0);
    this.play(next);
    this.consumeEvents(events);
    this.renderOverlay();
  }

  /** Apply a player action. Anything the player does directly cancels auto-travel. */
  act(a: Action, fromTravel: boolean | 'watch' = false) {
    const game = this.game;
    if (!fromTravel) this.stopTravel(null);
    if (!fromTravel && this.watch && TAKES_WHEEL.has(a.type)) this.stopWatch('You take the wheel. Tap Watch to hand it back.');
    if (!game || game.run.over) return;
    const p = game.run.player;
    const before = { hp: p.hp, x: p.x, y: p.y, depth: game.run.depth, level: p.level };
    const gearBefore = [p.weapon, p.armor, p.bow];
    const goldBefore = p.gold;
    const shopping = game.run.pending?.kind === 'shop';
    const satietyBefore = p.satiety;
    const foesBefore = new Map(game.run.monsters.map((m) => [m.id, { hp: m.hp, x: m.x, y: m.y }]));
    const target = a.type === 'move' ? game.monsterAt(p.x + a.dx, p.y + a.dy) : undefined;
    // Acting snaps the camera back to the player after a look around, and ends Look mode.
    this.renderer?.camera.recenter();
    this.look = null;
    if (this.peeked) {
      this.peeked = false;
      this.hover = null;
    }
    game.autoPickup = this.options.autoPickup;
    game.aiPlaying = fromTravel === 'watch';
    const lastLine = game.run.log[game.run.log.length - 1];
    const used = a.type === 'use' && !fromTravel ? p.inventory.find((i) => i.id === a.id) : undefined;
    game.act(a);
    warnHunger(game, satietyBefore);
    this.packNote = used && !p.inventory.includes(used) ? this.noteFor(game, used, lastLine) : null;
    if (target && this.renderer) {
      this.renderer.flash(target.x, target.y, COLORS.player);
      this.renderer.lunge(target.x - before.x, target.y - before.y);
    }
    if (p.hp < before.hp && this.renderer) this.renderer.flash(p.x, p.y, COLORS.bad);
    // A missile in the air: the hits it causes land when it does.
    const shot = game.events.find((e) => e.type === 'shot');
    if (this.renderer) this.renderer.hitDelay = shot?.type === 'shot' && this.missileKind() ? Fx.flight(this.missileKind()!, Math.hypot(shot.path[shot.path.length - 1].x - before.x, shot.path[shot.path.length - 1].y - before.y)) : 0;
    this.feedback(game, before, foesBefore);
    this.liveStats.record(game, before, foesBefore);
    this.consumeEvents(game.events.splice(0), before);
    if (p.level > before.level) this.renderer?.sparkle(p.x, p.y, '#ffe7a3');
    // B-12, B-13: while watching, mark the hero when the AI trades or puts on new gear.
    if (fromTravel === 'watch') {
      if (shopping && p.gold !== goldBefore) this.renderer?.sparkle(p.x, p.y, '#ffd36b');
      else if ([p.weapon, p.armor, p.bow].some((it, i) => it !== gearBefore[i])) this.renderer?.sparkle(p.x, p.y, '#9fd3ff');
    }
    if (this.renderer) this.renderer.hitDelay = 0;
    // Fast Watch saves about once a second, not every 40 ms tick (B-05); stopping Watch saves.
    if (fromTravel !== 'watch' || this.watchSpeed < 3 || game.run.over || performance.now() - this.savedAt > 1000) this.save();
    this.refresh();
    if (this.renderer?.animating) this.animate();
    if (game.run.over) {
      this.deathTimer = window.setTimeout(() => this.death(), 900);
    }
  }

  /** The Pack's note for an item just used: its name now (an unknown one shows what it was) and the lines it logged. */
  noteFor(game: Game, item: Item, lastLine: LogLine | undefined): PackNote {
    const log = game.run.log;
    const lines = log.slice(lastLine ? log.lastIndexOf(lastLine) + 1 : 0).slice(0, 4);
    return { title: usedTitle(item.kind, itemLabel(item, game.ctx, game.lex)), lines: lines.map((l) => ({ text: l.text, tone: l.tone })) };
  }

  /**
   * Idle life on the map (creatures breathing, the lantern flickering): a
   * redraw about 24 times a second while nothing else is animating. Browsers
   * pause it in background tabs; Reduce motion turns it off.
   */
  startAmbient() {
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
  feedback(game: Game, before: { hp: number; depth: number }, foesBefore: Map<number, { hp: number; x: number; y: number }>) {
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

  /** Draw every frame until the renderer settles. One loop at a time, however often it's asked for. */
  animate() {
    if (this.animLoop) return;
    this.animLoop = true;
    const step = () => {
      this.draw();
      if (this.renderer?.animating) requestAnimationFrame(step);
      else this.animLoop = false;
    };
    requestAnimationFrame(step);
  }

  /** What the hero's aimed harm looks like in flight, or null when it isn't a missile. */
  missileKind(): MissileKind | null {
    const h = this.game?.ctx.harm;
    return h === 'volley' ? 'arrow' : h === 'arcanum' ? 'bolt' : null;
  }

  consumeEvents(events: GameEvent[], from?: Pos) {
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
      if (e.type === 'story') {
        // Bet 003: a full-rulebook world opens on its rulebook card instead of the plain story;
        // bet 004: every heir does, to pick who descends. An heir's story goes on the card.
        const g = this.game;
        const born = g && g.world.rulebook && g.run.turn === 0;
        this.overlays.push(born ? { kind: 'opening', lines: g.run.gen > 1 ? e.lines : [] } : { kind: 'story', title: e.title, eyebrow: e.eyebrow, lines: e.lines, hint: e.hint });
      }
      if (e.type === 'axiom') this.overlays.push({ kind: 'axiom', harm: e.harm, how: e.how });
      // Bet 005: stepping into the portal asks where to go (only when you are playing, not watching).
      if (e.type === 'portal' && e.step === 'here' && !this.watch) this.overlays.push({ kind: 'portal' });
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

  dismissOverlay() {
    this.overlays.shift();
    this.renderOverlay();
  }

  // -------------------------------------------------------------------------
  // Hand-offs to the input and autoplay modules (src/ui/input/, src/ui/autoplay.ts).
  // Each lives in its own file so UI threads rarely edit the same lines.
  // -------------------------------------------------------------------------

  onKey(e: KeyboardEvent) { keys.onKey(this, e); }
  onClick(e: MouseEvent) { clicks.onClick(this, e); }
  bindMapGestures(canvas: HTMLCanvasElement, board: HTMLElement) { gestures.bindMapGestures(this, canvas, board); }
  toggleZoom() { gestures.toggleZoom(this); }
  startWatch() { autoplay.startWatch(this); }
  stopWatch(why: string | null) { autoplay.stopWatch(this, why); }
  startTravel(target: Pos) { autoplay.startTravel(this, target); }
  stopTravel(why: string | null) { autoplay.stopTravel(this, why); }
}

/**
 * The win screen's heading (bet 014): what the quest asked for and that it was
 * done, "♛ Ines slew Gnawbone, the Rat King". Reach-the-bottom and old-style
 * worlds keep the Heart's words.
 */
function winHeadHTML(game: Game): string {
  const p = game.run.player;
  const W = SCREEN_WORDS;
  const q = game.world.model ? game.quest() : null;
  if (q && q.goal !== 'bottom' && game.run.cause) {
    const did = game.run.cause.replace(/ on (floor|depth) \d+$/, '');
    const goal = q.line.replace(/^Goal: /, '').replace(/\.$/, '');
    return `<h1>♛ ${esc(p.name)} ${esc(did)}</h1>
      <p class="lede">${esc(screenLine(W.wonQuestLine, { goal }))}</p>`;
  }
  if (q) {
    return `<h1>${esc(screenLine(W.wonBottomTitle, { name: p.name }))}</h1>
      <p class="lede">${esc(screenLine(W.wonBottomLine, { n: game.run.depth, world: game.world.name }))}</p>`;
  }
  // Old-style worlds keep the Heart's words.
  const L = game.lex;
  return `<h1>♥ ${esc(p.name)} reached ${esc(L.role('heart'))}</h1>
      <p class="lede">${esc(L.t('heart.win', { name: p.name }))}</p>`;
}
