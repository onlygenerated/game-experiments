/**
 * Pointer input on the map canvas: tap to walk, long press to describe, pinch
 * and wheel to zoom, two-finger tap to toggle the whole floor. UI layer.
 */
import { canTravelTo } from '../../engine/travel.ts';
import { type Pos } from '../../engine/types.ts';
import { HOLD_MS } from '../options.ts';
import type { App } from '../app.ts';

/** Map zoom from pinch or wheel, remembered between visits. */
const ZOOM_KEY = 'unfolding.zoom';
/** Two fingers that land and lift within this long, without moving, toggle the zoom. */
const TWO_FINGER_TAP_MS = 350;
export function loadZoom(): number {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY));
    return z > 0.1 && z < 10 ? z : 1;
  } catch {
    return 1;
  }
}
export function saveZoom(z: number) {
  try {
    localStorage.setItem(ZOOM_KEY, String(Math.round(z * 1000) / 1000));
  } catch {
    /* private mode: zoom just isn't remembered */
  }
}

/**
 * Drag the map to look around; a press that barely moves is a tap, which
 * walks to the tapped spot (one step if it's next to you); press and hold to
 * describe the tile. Two fingers pinch to zoom (and pan with their midpoint),
 * and a quick two-finger tap switches between the whole floor and a close-up;
 * on a computer the mouse wheel or a trackpad pinch zooms, and M switches.
 */
export function bindMapGestures(app: App, canvas: HTMLCanvasElement, board: HTMLElement) {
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
    saveZoom(app.renderer?.camera.zoom ?? 1);
    app.scheduleDraw();
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size !== 2 || !app.renderer) return;
    // A second finger turns whatever the first was doing into a pinch.
    const d = app.drag;
    if (d) {
      window.clearTimeout(d.hold);
      app.drag = null;
      board.classList.remove('dragging');
    }
    const { d: d0, m } = pinchState();
    pinch = { d0, z0: app.renderer.camera.zoom, w: app.renderer.camera.worldAt(m.x, m.y), t0: performance.now(), moved: false, m0: m };
    settling = true;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pinch || fingers.size < 2 || !app.renderer) return;
    const { d, m } = pinchState();
    // Until the fingers really move, app may still be a two-finger tap.
    if (!pinch.moved) {
      if (Math.abs(d - pinch.d0) < SLOP * 2 && Math.hypot(m.x - pinch.m0.x, m.y - pinch.m0.y) < SLOP * 2) return;
      pinch.moved = true;
    }
    app.renderer.camera.zoomTo((pinch.z0 * d) / pinch.d0, m.x, m.y, pinch.w);
    app.scheduleDraw();
  });
  const lift = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return;
    if (pinch && fingers.size < 2) {
      // Two fingers down and up again without moving: switch whole floor / close-up.
      const tapped = !pinch.moved && performance.now() - pinch.t0 < TWO_FINGER_TAP_MS;
      pinch = null;
      if (tapped) toggleZoom(app);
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
      if (!app.renderer) return;
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      const p = local(e.clientX, e.clientY);
      if (app.renderer.camera.zoomTo(app.renderer.camera.zoom * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002)), p.x, p.y)) zoomed();
    },
    { passive: false },
  );
  // Safari on a Mac pinches with its own gesture events.
  let gz = 1;
  const gesture = (e: Event & { scale?: number; clientX?: number; clientY?: number }) => {
    e.preventDefault();
    if (!app.renderer || fingers.size || e.scale === undefined) return;
    if (e.type === 'gesturestart') gz = app.renderer.camera.zoom;
    const p = local(e.clientX ?? 0, e.clientY ?? 0);
    if (app.renderer.camera.zoomTo(gz * e.scale, p.x, p.y)) zoomed();
  };
  for (const t of ['gesturestart', 'gesturechange']) canvas.addEventListener(t, gesture as EventListener);
  const tileFor = (e: PointerEvent) => {
    const f = app.game?.run.floor;
    if (!f || !app.renderer) return null;
    const rect = canvas.getBoundingClientRect();
    return app.renderer.camera.tileAt(e.clientX - rect.left, e.clientY - rect.top, f.w, f.h);
  };
  // Long-press on touch would otherwise open the browser's own context menu.
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (pinch || settling || app.drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const stopper = !!app.travel;
    if (stopper) app.stopTravel(app.game?.lex.t('travel.stop') ?? null);
    const d = {
      id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY,
      moved: false, hold: 0, held: false, stopper,
    };
    const tile = tileFor(e);
    if (!stopper && tile) {
      d.hold = window.setTimeout(() => {
        if (app.drag !== d || d.moved) return;
        d.held = true;
        try {
          if (app.options.vibrate) navigator.vibrate?.(12);
        } catch {
          /* not allowed here; the card is feedback enough */
        }
        peek(app, tile);
      }, HOLD_MS[app.options.holdDelay]);
    }
    app.drag = d;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const d = app.drag;
    if (!d || d.id !== e.pointerId || !app.renderer) return;
    if (d.held || (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < SLOP)) return;
    d.moved = true;
    window.clearTimeout(d.hold);
    board.classList.add('dragging');
    app.renderer.camera.panBy(e.clientX - d.x, e.clientY - d.y);
    d.x = e.clientX;
    d.y = e.clientY;
    app.scheduleDraw();
  });
  const end = (e: PointerEvent, cancelled: boolean) => {
    const d = app.drag;
    if (!d || d.id !== e.pointerId) return;
    app.drag = null;
    window.clearTimeout(d.hold);
    board.classList.remove('dragging');
    if (!cancelled && !d.moved && !d.held && !d.stopper) onTap(app, e, canvas);
  };
  canvas.addEventListener('pointerup', (e) => end(e, false));
  canvas.addEventListener('pointercancel', (e) => end(e, true));
  // Mouse hover describes the tile under the pointer (an option; never on touch).
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || app.drag || app.look || !app.options.hoverInspect) return;
    const t = tileFor(e);
    if (t?.x === app.hover?.x && t?.y === app.hover?.y) return;
    app.hover = t;
    app.renderLook();
    app.scheduleDraw();
  });
  canvas.addEventListener('pointerleave', (e) => {
    // A lifted finger "leaves" too; only a mouse moving off the map ends hover.
    if (!app.hover || e.pointerType !== 'mouse') return;
    app.hover = null;
    app.renderLook();
    app.scheduleDraw();
  });
}

/** Switch the map between the whole floor and a close-up on the hero. */
export function toggleZoom(app: App) {
  if (!app.renderer) return;
  saveZoom(app.renderer.camera.toggleZoom());
  app.animate();
}

export function onTap(app: App, e: PointerEvent, canvas: HTMLCanvasElement) {
  const game = app.game;
  if (!game || !app.renderer || game.run.pending || app.overlays.length) return;
  const rect = canvas.getBoundingClientRect();
  const f = game.run.floor;
  const t = app.renderer.camera.tileAt(e.clientX - rect.left, e.clientY - rect.top, f.w, f.h);
  if (!t) return;
  if (app.look) {
    // Aiming a throw: a tap on a foe in reach throws at it; anywhere else moves the cursor.
    if (app.aimThrow !== null && app.aimTargets().some((m) => m.x === t.x && m.y === t.y)) {
      app.setLook(t);
      app.fireAtLook();
      return;
    }
    app.setLook(t);
    return;
  }
  const p = game.run.player;
  // Tapping a foe your means can reach harms it from where you stand.
  // Bet 017: with a bow in a world that strikes, a tap on a foe next to you still swings.
  const nextTo = Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y)) <= 1;
  if (app.canAim() && !(game.shot && nextTo) && game.targets().some((m) => m.x === t.x && m.y === t.y)) {
    app.fire(t);
    return;
  }
  // A tap clears whatever a long press was showing.
  if (app.hover && e.pointerType !== 'mouse') {
    app.hover = null;
    app.renderLook();
  }
  const dx = Math.sign(t.x - p.x);
  const dy = Math.sign(t.y - p.y);
  if (dx === 0 && dy === 0) {
    if (app.stairsHere()) app.tryStairs();
    else app.act({ type: 'wait' });
    return;
  }
  // Further than one step: walk the whole way there, unless a foe is already
  // at your side (then one deliberate step) or the spot can't be reached.
  const far = Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y)) > 1;
  const engaged = game.run.monsters.some((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) === 1);
  if (far && !engaged && canTravelTo(game, t)) app.startTravel(t);
  else app.act({ type: 'move', dx, dy });
}

/** Long press: describe a tile without entering Look mode. The next tap clears it. */
export function peek(app: App, t: Pos) {
  app.hover = t;
  app.peeked = true;
  app.renderLook();
  app.scheduleDraw();
}
