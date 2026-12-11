/**
 * Keyboard input for the game screen: movement, Look mode, actions and menus.
 * UI layer: reads the App's state and calls its actions; no game rules live here.
 */
import type { App } from '../app.ts';
import { openingEnter } from '../opening.ts';
import { stepWatchSpeed, toggleHighlights } from './clicks.ts';

const KEY_DIRS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0], y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  '8': [0, -1], '2': [0, 1], '4': [-1, 0], '6': [1, 0], '7': [-1, -1], '9': [1, -1], '1': [-1, 1], '3': [1, 1],
  Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
};

export function onKey(app: App, e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k0 = e.key;
  if (k0 === 'Escape' && !app.overlays.length && app.root.querySelector('.sheet-open')) {
    e.preventDefault();
    app.toggleSheet(false);
    return;
  }
  // Options work from any screen.
  if (app.overlays[0]?.kind === 'options') {
    if (k0 === 'Escape' || k0 === 'o' || k0 === 'Enter') {
      e.preventDefault();
      app.dismissOverlay();
    }
    return;
  }
  const game = app.game;
  if (!game) {
    if (k0 === 'o') app.openOverlay({ kind: 'options' });
    return;
  }
  if (app.travel) {
    e.preventDefault();
    app.stopTravel(app.game?.lex.t('travel.stop') ?? null);
    return;
  }
  const k = e.key;
  const top = app.overlays[0];
  const pending = game.run.pending;
  const handled = () => e.preventDefault();

  if (top?.kind === 'confirm-stairs') {
    if (k === 'Enter' || k === (top.dir === 'up' ? '<' : '>')) {
      handled();
      app.overlays.shift();
      app.act({ type: top.dir === 'up' ? 'ascend' : 'descend' });
    } else if (k === 'Escape') {
      handled();
      app.dismissOverlay();
    }
    return;
  }
  if (top?.kind === 'opening') {
    // Bet 004: Enter steps through world, character, behaviour, then descends.
    if (k === 'Enter') {
      handled();
      openingEnter(app);
    } else if (k === 'Escape' && app.dash.setupMode === 'build') {
      // B-16: Escape leaves setup for home, like its Home button.
      handled();
      app.dash.askHome();
    }
    return;
  }
  if (top) {
    if (k === 'Escape' || k === 'Enter' || k === ' ' || (top.kind === 'codex' && k === 'c') || (top.kind === 'help' && k === '?')) {
      handled();
      app.dismissOverlay();
    }
    return;
  }
  if (pending?.kind === 'shrine') {
    const offers = game.run.floor.shrine?.offers ?? [];
    const n = Number(k);
    if (n >= 1 && n <= offers.length) {
      handled();
      app.act({ type: 'shrine', rule: offers[n - 1] });
    } else if (k === 'Escape') {
      handled();
      app.act({ type: 'shrine', rule: null });
    }
    return;
  }
  if (pending?.kind === 'schism') {
    const offers = game.run.floor.schism?.offers ?? [];
    const n = Number(k);
    if (n >= 1 && n <= offers.length) {
      handled();
      app.act({ type: 'schism', harm: offers[n - 1] });
    } else if (k === 'Escape') {
      handled();
      app.act({ type: 'schism', harm: null });
    }
    return;
  }
  if (pending?.kind === 'shop') {
    if (k === 'Escape' || k === 'Enter') {
      handled();
      app.act({ type: 'leaveShop' });
    }
    return;
  }
  if (pending?.kind === 'levelup') {
    const stat = ({ '1': 'str', '2': 'agi', '3': 'vit' } as const)[k as '1' | '2' | '3'];
    if (stat) {
      handled();
      app.act({ type: 'levelup', stat });
    }
    return;
  }
  if (game.run.over) return;

  // Watch: w starts or stops it; [ and ] change its speed, Shift+H its Highlights (desktop has no pad).
  if (k === 'w') {
    handled();
    if (app.watch) app.stopWatch(null);
    else app.startWatch();
    return;
  }
  if (app.watch && (k === '[' || k === ']')) {
    handled();
    stepWatchSpeed(app, k === ']' ? 1 : -1);
    return;
  }
  if (app.watch && k === 'H') {
    handled();
    toggleHighlights(app);
    return;
  }

  // Look mode: movement keys steer the cursor instead of the player.
  if (app.look) {
    const d = KEY_DIRS[k];
    if (d) {
      handled();
      app.moveLook(d[0], d[1]);
      return;
    }
    if (k === 'Escape' || k === ';' || k === 'v') {
      handled();
      app.setLook(null);
      return;
    }
    if (k === 'Tab') {
      handled();
      app.nextAimTarget();
      return;
    }
    // Aiming a throw: Enter or f throws; otherwise Enter walks there and f fires.
    if (app.aimThrow !== null && (k === 'Enter' || k === 'f' || k === 't')) {
      handled();
      app.fireAtLook();
      return;
    }
    if (k === 'Enter') {
      handled();
      const t = app.look;
      app.setLook(null);
      app.startTravel(t);
      return;
    }
    if (k === 'f' && app.canAim()) {
      handled();
      app.fireAtLook();
      return;
    }
    app.setLook(null);
  }

  // Light throttle so a held key doesn't outrun the screen.
  const now = performance.now();
  const repeat = e.repeat && now - app.lastKey < 70;
  const dir = KEY_DIRS[k];
  if (dir) {
    handled();
    if (repeat) return;
    app.lastKey = now;
    app.act({ type: 'move', dx: dir[0], dy: dir[1] });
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
        app.lastKey = now;
        app.act({ type: 'wait' });
      }
      break;
    case '>':
      handled();
      app.tryStairs('down');
      break;
    case '<':
      handled();
      app.tryStairs('up');
      break;
    case 'Enter':
      handled();
      app.tryStairs();
      break;
    case 'g':
    case ',':
      handled();
      app.act({ type: 'pickup' });
      break;
    case ';':
    case 'v':
      handled();
      app.toggleLook();
      break;
    case 'o':
      app.openOverlay({ kind: 'options' });
      break;
    case 'q': {
      const potion = p.inventory.find((i) => i.kind === 'potion');
      if (potion) app.act({ type: 'use', id: potion.id });
      break;
    }
    case 'e': {
      const food = p.inventory.find((i) => i.kind === 'food');
      if (food) app.act({ type: 'use', id: food.id });
      break;
    }
    case 'f':
      handled();
      app.fire();
      break;
    case 't': {
      // Bet 021: aim the first throwing stack in the pack.
      const stack = p.inventory.find((i) => i.kind === 'thrown');
      if (stack) {
        handled();
        app.startThrowAim(stack.id);
      }
      break;
    }
    case 'Tab':
      // Tab with a bow or a reaching means: Look opens on the nearest foe in reach.
      if (app.canAim() && app.aimTargets().length) {
        handled();
        const first = app.aimTargets()[0];
        app.setLook({ x: first.x, y: first.y });
      }
      break;
    case 'm':
      handled();
      app.toggleZoom();
      break;
    case 'z':
      app.spellsNew = false;
      app.act({ type: 'ability', ability: 'cleave' });
      break;
    case 'x':
      app.spellsNew = false;
      app.act({ type: 'ability', ability: 'mend' });
      break;
    case 'c':
      if (game.world.rules.length) {
        app.overlays.unshift({ kind: 'codex' });
        app.renderOverlay();
      }
      break;
    case '?':
      app.overlays.unshift({ kind: 'help' });
      app.renderOverlay();
      break;
  }
}
