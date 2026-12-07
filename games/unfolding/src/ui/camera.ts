/**
 * The map camera: tile size, scrolling to follow the hero, drag-to-pan, and
 * pinch/wheel zoom. UI layer; the Renderer owns one and reads `view` each frame.
 * Camera and zoom features belong here, not in render.ts.
 */
import { T_WALL, type Floor } from '../engine/types.ts';

export const ZOOM_CELL = [12, 88] as const;
const ZOOM_GLIDE_MS = 220;

export interface View {
  cell: number;
  /** Canvas size in CSS pixels. */
  w: number;
  h: number;
  /** Map pixel at the canvas's top-left. Negative when the map is centred in a larger canvas. */
  camX: number;
  camY: number;
}

export class Camera {
  view: View = { cell: 20, w: 0, h: 0, camX: 0, camY: 0 };
  /**
   * How far the player has dragged the camera away from following the player, in
   * pixels. Clamped at every draw so it never runs past the map's edges.
   */
  private panX = 0;
  private panY = 0;
  /** Smallest and largest tile size in CSS pixels (the Map tile size option). */
  tileRange: readonly [number, number] = [16, 32];
  /**
   * Phones: a fixed, zoomed-in tile size that follows the player instead of
   * shrinking to fit the floor. Null on wide screens.
   */
  followCell: number | null = null;
  /**
   * Pinch / wheel zoom on top of the usual tile size: 1 is the default view.
   * The tile size it gives is kept between ZOOM_CELL[0] and ZOOM_CELL[1] pixels.
   */
  zoom = 1;
  /** Keep this screen point over the same spot of the floor on the next frame (zoom focus). */
  private baseCell = 20;
  /** The close-up that toggleZoom() returns to, and its glide in progress. */
  private closeZoom = 1;
  private zoomAnim: { from: number; to: number; t0: number } | null = null;
  /** Zooming out stops once the whole floor fits (or tiles reach ZOOM_CELL[0]). */
  private minCell: number = ZOOM_CELL[0];
  private anchor: { sx: number; sy: number; wx: number; wy: number } | null = null;
  /** No glides: zoom and follow snap. */
  reduceMotion = false;
  /**
   * Watch mode: zoom in on wide screens too and let the camera glide after the
   * hero instead of fitting the whole floor.
   */
  watching = false;
  private boundsOf: Floor | null = null;
  private boundsCache: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private cam: { x: number; y: number; t: number; f: Floor | null; cell: number } | null = null;
  private camLag = false;

  /** A zoom glide or follow glide is still settling. */
  get moving(): boolean {
    return !!this.zoomAnim || this.camLag;
  }

  /**
   * Fit the tile size and scroll for this frame: fit what exists of the floor,
   * or follow `pp` (the hero's drawn position, in fractional tiles).
   */
  update(f: Floor, pp: { x: number; y: number }, now: number) {
    const v = this.view;
    const still = this.reduceMotion;
    // Fit what exists of the floor when it can be shown legibly; otherwise follow the player.
    const b = this.bounds(f);
    const fit = Math.floor(Math.min(v.w / (b.x1 - b.x0), v.h / (b.y1 - b.y0)));
    const fitCell = Math.max(this.tileRange[0], Math.min(this.tileRange[1], fit));
    // Watching on a wide screen: come in closer than "fit the floor" so the camera has someone to follow.
    const watchCell = Math.max(fitCell, Math.min(this.tileRange[1] + 12, Math.floor(Math.min(v.w, v.h) / 13)));
    const base = this.followCell ?? (this.watching ? watchCell : fitCell);
    this.baseCell = base;
    if (this.zoomAnim) {
      const k = Math.min(1, (now - this.zoomAnim.t0) / ZOOM_GLIDE_MS);
      const e = k * k * (3 - 2 * k);
      this.zoom = this.zoomAnim.from + (this.zoomAnim.to - this.zoomAnim.from) * e;
      if (k >= 1) this.zoomAnim = null;
    }
    this.minCell = Math.max(ZOOM_CELL[0], fit);
    // Pinch zoom on top: never smaller than the whole floor or the smallest legible tile, nor bigger than a handful of tiles across.
    v.cell = Math.round(Math.max(Math.min(base, this.minCell), Math.min(Math.max(base, ZOOM_CELL[1]), base * this.zoom)));
    const c = v.cell;
    const an = this.anchor;
    this.anchor = null;
    [v.camX, this.panX] = this.axis(v.w, b.x0 * c, b.x1 * c, pp.x * c + c / 2, this.panX, an ? an.wx * c - an.sx : undefined);
    [v.camY, this.panY] = this.axis(v.h, b.y0 * c, b.y1 * c, pp.y * c + c / 2, this.panY, an ? an.wy * c - an.sy : undefined);
    // While watching, the camera glides after the hero rather than locking on, so fast play doesn't judder.
    // A pinch's focus point wins: the map must stay under the fingers.
    {
      const cm = this.cam;
      let x = v.camX;
      let y = v.camY;
      if (this.watching && !still && !an && cm && cm.f === f && cm.cell === c && now - cm.t < 300) {
        const k = 1 - Math.exp(-(now - cm.t) / 110);
        x = cm.x + (v.camX - cm.x) * k;
        y = cm.y + (v.camY - cm.y) * k;
      }
      this.camLag = Math.abs(x - v.camX) + Math.abs(y - v.camY) > 0.5;
      this.cam = { x, y, t: now, f, cell: c };
      v.camX = Math.round(x);
      v.camY = Math.round(y);
    }
  }

  /** The part of the floor that exists (open tiles plus their walls), cached per floor. */
  bounds(f: Floor): { x0: number; y0: number; x1: number; y1: number } {
    if (this.boundsOf === f && this.boundsCache) return this.boundsCache;
    let x0 = f.w, y0 = f.h, x1 = 0, y1 = 0;
    for (let i = 0; i < f.tiles.length; i++) {
      if (f.tiles[i] === T_WALL) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    const b = { x0: Math.max(0, x0 - 1), y0: Math.max(0, y0 - 1), x1: Math.min(f.w, x1 + 2), y1: Math.min(f.h, y1 + 2) };
    this.boundsOf = f;
    this.boundsCache = b;
    return b;
  }

  /** Drag the map: content moves with the finger, so the camera moves the other way. */
  panBy(dx: number, dy: number) {
    this.panX -= dx;
    this.panY -= dy;
  }

  /** Pan just enough that a tile (e.g. the Look cursor) is on screen with a one-tile margin. */
  ensureVisible(x: number, y: number) {
    const v = this.view;
    const c = v.cell;
    const left = x * c - v.camX;
    const top = y * c - v.camY;
    if (left < c) this.panX += left - c;
    else if (left + 2 * c > v.w) this.panX += left + 2 * c - v.w;
    if (top < c) this.panY += top - c;
    else if (top + 2 * c > v.h) this.panY += top + 2 * c - v.h;
  }

  /** The floor position (in fractional tiles) under a canvas-relative point. */
  worldAt(sx: number, sy: number): { x: number; y: number } {
    const v = this.view;
    return { x: (sx + v.camX) / v.cell, y: (sy + v.camY) / v.cell };
  }

  /**
   * Set the zoom, keeping the floor spot `w` (default: whatever is under the
   * point now) under the canvas-relative point (sx, sy). A pinch passes the
   * spot it started on, so moving the fingers pans as well. Returns true if
   * the zoom changed.
   */
  zoomTo(zoom: number, sx: number, sy: number, w?: { x: number; y: number }): boolean {
    this.zoomAnim = null;
    const base = this.baseCell;
    const z = Math.max(Math.min(this.minCell / base, 1), Math.min(Math.max(ZOOM_CELL[1] / base, 1), zoom));
    const at = w ?? (this.anchor ? { x: this.anchor.wx, y: this.anchor.wy } : this.worldAt(sx, sy));
    this.anchor = { sx, sy, wx: at.x, wy: at.y };
    const changed = Math.abs(z - this.zoom) > 1e-4;
    this.zoom = z;
    return changed;
  }

  /**
   * Switch between the whole floor and a close-up on the hero, gliding there.
   * The close-up is the last zoom you used that wasn't the whole floor.
   */
  toggleZoom() {
    const base = this.baseCell;
    const fitZ = Math.min(this.minCell / base, 1);
    const maxZ = Math.max(ZOOM_CELL[1] / base, 1);
    const from = this.zoom;
    const out = from <= fitZ * 1.04;
    if (!out) this.closeZoom = from;
    // A close-up worth the name: at least 1.6× the whole-floor view.
    const close = Math.min(maxZ, Math.max(this.closeZoom, 1, fitZ * 1.6));
    const to = out ? close : fitZ;
    this.anchor = null;
    this.recenter();
    if (this.reduceMotion) this.zoom = to;
    else this.zoomAnim = { from, to, t0: performance.now() };
    return to;
  }

  /** True when the view is zoomed noticeably away from the default. */
  get zoomed(): boolean {
    return Math.abs(this.zoom - 1) > 0.03;
  }

  recenter() {
    this.panX = 0;
    this.panY = 0;
  }

  /** True when the camera has been dragged noticeably away from the player. */
  get panned(): boolean {
    return Math.abs(this.panX) > this.view.cell / 2 || Math.abs(this.panY) > this.view.cell / 2;
  }

  /** Map tile under a canvas-relative point, or null. */
  tileAt(cx: number, cy: number, mapW: number, mapH: number): { x: number; y: number } | null {
    const v = this.view;
    const x = Math.floor((cx + v.camX) / v.cell);
    const y = Math.floor((cy + v.camY) / v.cell);
    if (x < 0 || y < 0 || x >= mapW || y >= mapH) return null;
    return { x, y };
  }

  /**
   * One axis of the camera: centre the map if it fits, otherwise follow the
   * player plus the drag offset, clamped to the map. Returns [cam, clampedPan].
   */
  private axis(size: number, lo: number, hi: number, focus: number, pan: number, want?: number): [number, number] {
    const span = hi - lo;
    if (span <= size) return [lo - Math.floor((size - span) / 2), 0];
    const clamp = (v: number) => Math.max(lo, Math.min(hi - size, v));
    // A zoom focus asks for an exact camera; the pan becomes whatever gets there.
    if (want !== undefined) pan = want - clamp(focus - size / 2);
    // Pan is measured from where the camera would rest, so a player near an
    // edge doesn't count as "panned", and over-dragging past an edge doesn't
    // build up slack that has to be dragged back first.
    const rest = clamp(focus - size / 2);
    const cam = clamp(rest + pan);
    return [Math.round(cam), cam - rest];
  }
}
