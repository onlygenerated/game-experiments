/**
 * Every [data-cmd] button in the game's DOM, from the title screen to the
 * action bar and modals. UI layer.
 */
import { Game } from '../../engine/game.ts';
import type { RuleId } from '../../engine/types.ts';
import { createWorld, randomSeed, worldOptsFromUrl } from '../../engine/world.ts';
import { type HarmId } from '../../rules/harm.ts';
import type { App } from '../app.ts';
import { WATCH_MS, type AskKind } from '../autoplay.ts';
import { saveStatsBig } from '../watch-stats.ts';
import { saveWatchHighlights } from '../highlights.ts';
import type { RaceId } from '../../rules/races.ts';
import { descendWatching, openingStep, pickCharacter, pickHero, pickRace, pickStyle, setOrder, toggleDepot, type OpeningStep } from '../opening.ts';
import type { CharacterId, StyleId } from '../../rules/characters.ts';

export function onClick(app: App, e: MouseEvent) {
  const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-cmd]');
  if (!btn || (btn as HTMLButtonElement).disabled) return;
  const d = btn.dataset;
  const world = d.world ? app.store.world(d.world) : null;
  if (d.cmd?.startsWith('exp-')) return app.exp.onCmd(d.cmd, d);
  if (d.cmd === 'dash-open') return app.dash.show();
  if (d.cmd?.startsWith('dash-')) return app.dash.onCmd(d.cmd, d);
  switch (d.cmd) {
    case 'new-world': {
      // Classic worlds with their full rulebook; ?seed= and ?almanac= pin them, ?rulebook=0 gives the old bare start.
      const url = worldOptsFromUrl(location.search);
      const w = createWorld(url.seed ?? randomSeed(), { almanac: url.opts.almanac, rulebook: url.opts.rulebook });
      app.store.saveWorld(w);
      app.begin(w, null);
      break;
    }
    case 'heir':
      if (world) app.heir(world);
      break;
    case 'begin': {
      if (!world) break;
      const form = app.root.querySelector<HTMLFormElement>('#repeal-form');
      const choice = form ? (new FormData(form).get('repeal') as string) : '';
      app.begin(world, (choice || null) as RuleId | null);
      break;
    }
    case 'resume': {
      const run = world && app.store.run(world.id);
      if (world && run) app.play(new Game(world, run, app.options.plainLabels));
      break;
    }
    case 'delete-world':
      // Two-step in the page itself: embedded viewers suppress confirm() dialogs.
      if (!world) break;
      if (btn.dataset.armed) {
        app.store.deleteWorld(world.id);
        app.title();
      } else {
        btn.dataset.armed = '1';
        btn.textContent = `Forget ${world.name} for good?`;
        btn.classList.add('armed');
      }
      break;
    case 'title':
      app.title();
      break;
    case 'leave':
      app.save();
      app.title();
      break;
    case 'move':
      app.act({ type: 'move', dx: Number(d.dx), dy: Number(d.dy) });
      break;
    case 'wait':
      app.act({ type: 'wait' });
      break;
    case 'descend':
      app.tryStairs('down');
      break;
    case 'stairs':
      app.tryStairs();
      break;
    case 'portal-cross':
      app.overlays.shift();
      if (d.world) app.crossPortal(d.world);
      break;
    case 'stairs-confirmed': {
      const top = app.overlays.shift();
      app.act({ type: top?.kind === 'confirm-stairs' && top.dir === 'up' ? 'ascend' : 'descend' });
      break;
    }
    case 'pickup':
      app.act({ type: 'pickup', id: d.id ? Number(d.id) : undefined });
      break;
    case 'look':
      app.toggleLook();
      break;
    case 'fire':
      app.fire();
      break;
    case 'look-fire':
      app.fireAtLook();
      break;
    case 'throw-aim':
      app.startThrowAim(Number(d.id));
      break;
    case 'schism':
      app.act({ type: 'schism', harm: (d.harm || null) as HarmId | null });
      break;
    case 'buy':
      app.shopPick = Number(d.id);
      app.act({ type: 'buy', id: Number(d.id) });
      break;
    case 'sell':
      app.shopPick = Number(d.id);
      app.act({ type: 'sell', id: Number(d.id) });
      break;
    case 'leave-shop':
      app.shopPick = null;
      app.act({ type: 'leaveShop' });
      break;
    case 'reroll':
      app.act({ type: 'reroll' });
      break;
    case 'look-walk': {
      const t = app.look;
      app.setLook(null);
      if (t) app.startTravel(t);
      break;
    }
    case 'options':
      app.openOverlay({ kind: 'options' });
      break;
    case 'use':
      app.act({ type: 'use', id: Number(d.id) });
      break;
    case 'equip':
      app.act({ type: 'equip', id: Number(d.id) });
      break;
    case 'unequip':
      app.act({ type: 'unequip', slot: d.slot as 'weapon' | 'armor' | 'bow' });
      break;
    case 'drop':
      app.act({ type: 'drop', id: Number(d.id) });
      break;
    case 'ability':
      app.spellsNew = false;
      app.act({ type: 'ability', ability: d.ability as 'cleave' | 'mend' });
      break;
    case 'shrine':
      app.act({ type: 'shrine', rule: (d.rule || null) as RuleId | null });
      break;
    case 'levelup':
      app.act({ type: 'levelup', stat: d.stat as 'str' | 'agi' | 'vit' });
      break;
    case 'codex':
      app.openOverlay({ kind: 'codex' });
      break;
    case 'help':
      app.openOverlay({ kind: 'help' });
      break;
    case 'history':
      app.openOverlay({ kind: 'history' });
      break;
    case 'dismiss':
      app.dismissOverlay();
      break;
    case 'pick-char':
      pickCharacter(app, d.char as CharacterId);
      break;
    case 'pick-race':
      pickRace(app, d.race as RaceId);
      break;
    case 'pick-hero':
      pickHero(app, d.hero ?? '');
      break;
    case 'take-depot':
      toggleDepot(app, d.entry ?? '');
      break;
    case 'pick-style':
      pickStyle(app, d.style as StyleId);
      break;
    case 'opening-step':
      openingStep(app, d.step as OpeningStep);
      break;
    case 'set-order':
      setOrder(app, d.key ?? '', Number(d.i));
      break;
    case 'descend-watch':
      descendWatching(app);
      break;
    case 'watch':
      if (app.watch) app.stopWatch(null);
      else app.startWatch();
      break;
    case 'replay':
      app.playReplay();
      break;
    case 'watch-stats-size':
      app.liveStatsBig = !app.liveStatsBig;
      saveStatsBig(app.liveStatsBig);
      app.refresh();
      break;
    case 'watch-highlights':
      toggleHighlights(app);
      break;
    case 'watch-speed':
      stepWatchSpeed(app, 1, true);
      break;
    case 'watch-handover':
      app.watchAsk[d.kind as AskKind] = false;
      app.renderOverlay();
      break;
    case 'recenter':
      app.renderer?.camera.recenter();
      app.draw();
      break;
    case 'sheet':
      // A tab inside the open sheet only switches; the bar's buttons toggle.
      app.toggleSheet(d.tab ? true : undefined, d.sheet as 'pack' | 'stats' | undefined);
      break;
    case 'stats':
      // The HP readout in the top bar: Stats on a phone, nothing to open on a wide screen.
      if (app.root.querySelector('.pad-stats') && getComputedStyle(app.root.querySelector('.pad-stats')!).display !== 'none') app.toggleSheet(true, 'stats');
      break;
  }
}

/** Watch's Highlights switch (button and Shift+H). */
export function toggleHighlights(app: App) {
  app.watchHighlights = !app.watchHighlights;
  saveWatchHighlights(app.watchHighlights);
  if (app.watch) app.watch.slow = null;
  app.refresh();
}

/** Watch's speed: one step slower (-1) or faster (+1). `wrap`: the button goes round from 16× to 2×; keys stop at the ends. */
export function stepWatchSpeed(app: App, by: 1 | -1, wrap = false) {
  const n = WATCH_MS.length;
  const next = wrap ? (app.watchSpeed + by + n) % n : Math.max(0, Math.min(n - 1, app.watchSpeed + by));
  if (next === app.watchSpeed) return;
  app.watchSpeed = next;
  app.refresh();
}
