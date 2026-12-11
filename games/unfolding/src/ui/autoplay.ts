/**
 * Watch mode (the hero plays itself under your Orders) and auto-travel (tap a
 * far spot to walk there). UI layer: timers and pacing around Game.act().
 */
import { article, Game } from '../engine/game.ts';
import { canTravelTo, nearbyThreats, travelStep } from '../engine/travel.ts';
import { type Pos } from '../engine/types.ts';
import { TRAVEL_STEP_MS } from './options.ts';
import { explorerAction } from '../__tests__/bot.ts';
import { Rng } from '../engine/rng.ts';
import { styleOrders, toExplorer, type Orders } from '../sim/batch.ts';
import type { App } from './app.ts';
import { HIGHLIGHTS, lingers, newPace, watchSlowFor } from './highlights.ts';

/** Watch mode: how long between the hero's moves at each speed. */
/** Phil (2026-12-09, 1× added 2026-12-11): 1×, 2×, 4×, 8×, 16×, each twice the last. */
export const WATCH_MS = [450, 225, 112, 56, 28];
export const WATCH_LABEL = ['1×', '2×', '4×', '8×', '16×'];
/** The 2× pace Highlights drops to. */
export const WATCH_2X = 1;
/** Decisions the hero leaves to you while you watch, until you hand them over. */
export type AskKind = 'shrine' | 'schism' | 'levelup';
/** Player actions that take the wheel back from the hero. */
export const TAKES_WHEEL = new Set(['move', 'wait', 'fire', 'descend', 'ascend', 'pickup', 'ability']);

/** The behaviour set on the opening card (bet 004), else your Orders from the Run batches page, or the explorer's habits. */
export function orders(app: App): Orders {
  const run = app.game?.run;
  if (run?.orders) return run.orders;
  return run?.style ? styleOrders(run.style) : app.exp.ordersFor(app.game?.world.id);
}

export function startWatch(app: App) {
  const game = app.game;
  if (!game || game.run.over) return;
  stopTravel(app, null);
  app.look = null;
  app.watch = { timer: 0, rng: new Rng((Date.now() ^ game.run.turn) >>> 0), waiting: false, pace: newPace(game), slow: null, linger: false };
  app.toast('The hero plays on under your Orders.', 'info');
  app.refresh();
  watchTick(app);
}

export function stopWatch(app: App, why: string | null) {
  if (!app.watch) return;
  window.clearTimeout(app.watch.timer);
  app.watch = null;
  if (why && app.game) {
    app.game.log(why, 'info');
  }
  if (app.game) {
    app.save(); // fast Watch only saves about once a second
    app.refresh();
    app.renderOverlay();
  }
}

export function watchTick(app: App) {
  const game = app.game;
  const w = app.watch;
  if (!game || !w) return;
  const later = (ms: number) => {
    if (app.watch === w) w.timer = window.setTimeout(() => watchTick(app), ms);
  };
  if (game.run.over) return stopWatch(app, null);
  // The Pack or Stats sheet is open: hold still, and carry on at the same speed once it closes.
  if (app.root.querySelector('.sheet-open')) return later(200);
  const top = app.overlays[0];
  if (top) {
    // News of a new rule or a story: let it show for a moment, then carry on.
    if (top.kind === 'banner' || top.kind === 'axiom' || top.kind === 'story' || top.kind === 'opening') {
      w.timer = window.setTimeout(() => {
        if (app.watch !== w) return;
        app.dismissOverlay();
        watchTick(app);
      }, 1800);
      return;
    }
    return later(300); // Options, help or the codex are open: wait.
  }
  const pending = game.run.pending?.kind;
  if (pending === 'shrine' || pending === 'schism' || pending === 'levelup') {
    if (app.watchAsk[pending]) {
      if (!w.waiting) {
        w.waiting = true;
        app.toast('Your call.', 'rule');
        app.renderOverlay();
      }
      return later(250);
    }
  }
  w.waiting = false;
  app.act(explorerAction(game, w.rng, toExplorer(orders(app))), 'watch');
  // Bet 013: Highlights at 4× and faster drops to 2× for the moments worth watching;
  // B-12, B-13: at any speed, a trade or new gear lingers so you can see it.
  const was = w.slow;
  const why = app.watchHighlights ? watchSlowFor(game, w.pace) : null;
  const linger = !!why && lingers(w.pace);
  w.slow = why && (linger || app.watchSpeed > WATCH_2X) ? why : null;
  w.linger = linger;
  if (w.slow !== was) app.refresh();
  later(linger ? HIGHLIGHTS.lingerMs : w.slow ? WATCH_MS[WATCH_2X] : WATCH_MS[app.watchSpeed]);
}

/**
 * Watch mode's depth marker: a shaft down the map's right edge with the hero's
 * lantern at the current depth, the world's record, and a mark where each
 * earlier heir fell. The lantern slides down as the run goes deeper.
 */
export function renderGauge(el: HTMLElement, game: Game) {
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
    const marks = [...fell].map(([d, n]) => `<i class="fell${n > 1 ? ' many' : ''}" style="top:${at(d)}" title="${n} fell on floor ${d}"></i>`).join('');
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
export function watchAskHTML(kind: AskKind): string {
  const what = { shrine: 'rule shrines', schism: 'schism shrines', levelup: 'level-ups' }[kind];
  return `<div class="watch-ask"><span>The hero is waiting for your call.</span><button class="ghost" data-cmd="watch-handover" data-kind="${kind}">Let the hero decide ${what} from now on</button></div>`;
}

export function startTravel(app: App, target: Pos) {
  const game = app.game;
  if (!game || game.run.over || game.run.pending || app.overlays.length) return;
  if (app.watch) stopWatch(app, 'You take the wheel. Tap Watch to hand it back.');
  stopTravel(app, null);
  const p = game.run.player;
  if (target.x === p.x && target.y === p.y) return;
  if (!canTravelTo(game, target)) {
    game.log(game.lex.t(game.has('darkness') ? 'travel.unknown' : 'travel.unreachable'), 'dim');
    app.refresh();
    return;
  }
  const adjacent = game.run.monsters.find((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) === 1);
  if (adjacent) {
    {
      const n = game.monsterName(adjacent);
      game.log(game.lex.t('travel.adjacent', { a: article(n), foe: n }), 'dim');
    }
    app.refresh();
    return;
  }
  app.look = null;
  // Foes already nearby when you set off don't stop you — new arrivals do.
  app.travel = { target, timer: 0, known: new Set(nearbyThreats(game).map((m) => m.id)) };
  if (app.renderer) app.renderer.travelTarget = target;
  travelTick(app);
}

/** End a journey; `why` (if any) is logged so the stop never looks like a bug. */
export function stopTravel(app: App, why: string | null) {
  if (!app.travel) return;
  window.clearTimeout(app.travel.timer);
  app.travel = null;
  if (app.renderer) app.renderer.travelTarget = null;
  if (why && app.game) {
    app.game.log(why, 'info');
    app.refresh();
  } else app.draw();
}

export function travelTick(app: App) {
  const game = app.game;
  const t = app.travel;
  if (!game || !t) return;
  const p = game.run.player;
  const step = travelStep(game, t.target);
  if (!step) return stopTravel(app, game.lex.t('travel.blocked'));
  const hp = p.hp;
  const from = { x: p.x, y: p.y };
  app.act({ type: 'move', dx: step.x, dy: step.y }, true);
  if (app.travel !== t) return;

  if (game.run.over || game.run.pending || app.overlays.length) return stopTravel(app, null);
  if (p.x === from.x && p.y === from.y) return stopTravel(app, game.lex.t('travel.inway'));
  if (p.hp < hp) return stopTravel(app, game.lex.t('travel.hurt'));
  if (p.x === t.target.x && p.y === t.target.y) return stopTravel(app, null);
  const threats = nearbyThreats(game);
  const arrived = threats.find((m) => !t.known.has(m.id));
  const adjacent = threats.find((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) === 1);
  const stopFor = adjacent ?? arrived;
  if (stopFor) {
    const name = game.monsterName(stopFor);
    const why = adjacent
      ? game.lex.t('travel.upon', { A: article(name) === 'an' ? 'An' : 'A', foe: name })
      : game.lex.t('travel.spot', { a: article(name), foe: name, glyph: game.lex.foe(stopFor.kind).glyph });
    app.toast(why, 'bad');
    return stopTravel(app, why);
  }
  t.timer = window.setTimeout(() => travelTick(app), TRAVEL_STEP_MS[app.options.travelSpeed]);
}
