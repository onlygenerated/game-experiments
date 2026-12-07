import { MONSTERS } from '../engine/content.ts';
import { idx } from '../engine/dungeon.ts';
import type { Game } from '../engine/game.ts';
import { T_HEART, T_STAIRS, T_UP, T_WALL, type Floor } from '../engine/types.ts';
import { alpha, rgb } from './art/color.ts';
import { drawFoe, drawGrave, drawHeart, drawItem, drawMerchant, drawPlayer, drawSchism, drawShrine, drawStairs, foeGlow, foeRadius, glow, playerGlow, type FoePose, type PlayerLook } from './art/sprites.ts';
import { drawProp, drawWallProp, strataPalette, stratum, type PropKind } from './art/strata.ts';
import { drawDecor, drawFloor, drawHazard, drawWall, palette, tileHash } from './art/tiles.ts';
import { foeTraits, type FoeTraits } from './art/traits.ts';
import { Fx, type MissileKind } from './fx.ts';

export const COLORS = {
  void: '#07080c',
  floor: '#11141b',
  floorDot: '#2c3240',
  wall: '#232a37',
  wallEdge: '#323b4c',
  player: '#ffe7a3',
  stairs: '#f2c46d',
  stairsUp: '#b9a27a',
  /** The Heart: the end of an Age. */
  heart: '#ff5c7a',
  shrine: '#c9a2ff',
  shrineUsed: '#4a4458',
  schism: '#7fe0cf',
  merchant: '#f2c46d',
  /** The trail aimed harm leaves, and the auto-target marker. */
  shot: '#ffe7a3',
  target: '#ff8a7a',
  grave: '#cfd3dc',
  /** The stun marker. Foe and hazard colours come from the premise. */
  stun: '#7cc8ff',
  potion: '#ff8fb8',
  gold: '#f2c46d',
  ammo: '#c9d3e0',
  weapon: '#d9dde6',
  armor: '#9fb3c8',
  food: '#d6b48a',
  bad: '#ff8a7a',
};

/** How long a step slides between tiles, and an attack lunges. */
const STEP_MS = 120;
const LUNGE_MS = 170;
const FLOAT_MS = 1100;
const SHAKE_MS = 320;
/** Smallest and largest tile size, in CSS pixels, that pinch or wheel zoom can reach. */
export const ZOOM_CELL = [12, 88] as const;
const ZOOM_GLIDE_MS = 220;
const ARRIVE_MS = 750;
/** A struck body flashes white this long; a slain one fades out over DIE_MS. */
const HURT_MS = 170;
const DIE_MS = 520;
/** Death replay: at most this many frames, at most one per CAPTURE_MS, this wide. */
const CAPTURE_FRAMES = 28;
const CAPTURE_MS = 110;
const CAPTURE_W = 300;

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface View {
  cell: number;
  /** Canvas size in CSS pixels. */
  w: number;
  h: number;
  /** Map pixel at the canvas's top-left. Negative when the map is centred in a larger canvas. */
  camX: number;
  camY: number;
}

interface FoeLook {
  tr: FoeTraits;
  color: string;
  pose: FoePose;
  x: number;
  y: number;
}

interface Slide {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  t0: number;
}

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  view: View = { cell: 20, w: 0, h: 0, camX: 0, camY: 0 };
  /**
   * How far the player has dragged the camera away from following the player, in
   * pixels. Clamped at every draw so it never runs past the map's edges.
   */
  private panX = 0;
  private panY = 0;
  /** Where auto-travel is headed, drawn as a marker. */
  travelTarget: { x: number; y: number } | null = null;
  /** Look mode's cursor, and the tile under a hovering mouse. */
  lookCursor: { x: number; y: number } | null = null;
  hoverCursor: { x: number; y: number } | null = null;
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
  /** No sliding, lunging, bobbing or flicker. */
  reduceMotion = false;
  /** Who "fire" would hit right now (the nearest foe in reach), marked on the map. */
  target: { x: number; y: number } | null = null;
  private trails: { path: { x: number; y: number }[]; until: number }[] = [];
  private boundsOf: Floor | null = null;
  private boundsCache: { x0: number; y0: number; x1: number; y1: number } | null = null;
  /** Tile index → time it should stop flashing (hit feedback). */
  private flashes = new Map<string, number>();
  /** Movement between tiles, per actor ('p' or a monster id). */
  private slides = new Map<string | number, Slide>();
  private facings = new Map<string | number, { x: number; y: number }>();
  private lunges = new Map<string | number, { dx: number; dy: number; t0: number }>();
  private slidesFloor: Floor | null = null;
  private floats: { x: number; y: number; text: string; color: string; t0: number; lift: number }[] = [];
  private shakeT0 = -1e9;
  private shakeStrength = 0;
  private arriveT0 = -1e9;
  /** One pixel per tile, scaled up smoothly: the lighting. */
  private light = document.createElement('canvas');
  private lightImg: ImageData | null = null;
  /** Spell and hit effects. */
  readonly fx = new Fx();
  /** Actor ('p' or monster id) → when it was struck, for the white flash. */
  private hurts = new Map<string | number, number>();
  /** How each visible foe was last drawn, so a slain one can fade out where it fell. */
  private lastFoe = new Map<number, FoeLook>();
  private dying: (FoeLook & { t0: number })[] = [];
  /** Scratch canvas for tinting a single sprite (hit flash, death fade). */
  private sprite = document.createElement('canvas');
  /**
   * Watch mode: zoom in on wide screens too and let the camera glide after the
   * hero instead of fitting the whole floor.
   */
  watching = false;
  private cam: { x: number; y: number; t: number; f: Floor | null; cell: number } | null = null;
  private camLag = false;
  /** Recent frames, small, for the death replay. */
  private frames: { c: HTMLCanvasElement; turn: number }[] = [];
  private pool: HTMLCanvasElement[] = [];
  private lastCapture = 0;
  private lastTurn = -1;
  capturing = true;
  /** Hits land this many ms after the action (while a missile is still in the air). */
  hitDelay = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  /** Draw the line aimed harm just flew along, briefly. */
  shot(path: { x: number; y: number }[]) {
    if (this.reduceMotion || !path.length) return;
    this.trails.push({ path, until: performance.now() + 260 });
  }

  /** A number or word that rises off a tile and fades: damage, healing. */
  float(x: number, y: number, text: string, color: string) {
    // Two numbers on one tile in one turn stack instead of overprinting.
    const now = performance.now();
    const same = this.floats.filter((f) => f.x === x && f.y === y && now - f.t0 < 300).length;
    this.floats.push({ x, y, text, color, t0: now + same * 120 + this.hitDelay, lift: same });
  }

  /** Shake the view: a heavy hit. Strength 0..1. */
  shake(strength: number) {
    if (this.reduceMotion) return;
    this.shakeT0 = performance.now();
    this.shakeStrength = Math.min(1, Math.max(this.shakeStrength * 0.5, strength));
  }

  /** Arriving on a floor: the view opens out of the dark around a burst of lantern light. */
  arrive() {
    if (this.reduceMotion) return;
    this.arriveT0 = performance.now();
  }

  flash(x: number, y: number, color: string) {
    if (this.reduceMotion) return;
    this.flashes.set(`${x},${y},${color}`, performance.now() + 220);
  }

  /** The player (or a foe, by id) lunges toward a tile they attacked. */
  lunge(dx: number, dy: number, who: string | number = 'p') {
    if (this.reduceMotion) return;
    const n = Math.hypot(dx, dy) || 1;
    this.lunges.set(who, { dx: dx / n, dy: dy / n, t0: performance.now() });
  }

  /** A body was struck: it flashes white for a moment and sheds sparks. */
  hurt(who: string | number, x: number, y: number, color: string) {
    if (this.reduceMotion) return;
    this.hurts.set(who, performance.now() + this.hitDelay);
    this.fx.burst(x, y, color, 7, 2.2, 320, 0.05, 0, this.hitDelay);
  }

  /** A foe died: it fades and sinks where it stood, and bursts into motes of its colour. */
  slay(id: number) {
    const f = this.lastFoe.get(id);
    this.lastFoe.delete(id);
    if (!f || this.reduceMotion) return;
    this.dying.push({ ...f, t0: performance.now() + this.hitDelay });
    this.fx.burst(f.x, f.y, f.color, 18, 2.6, 520, 0.07, 3, this.hitDelay);
    this.fx.ring(f.x, f.y, f.color, 0.15, 0.8, 340, 0.06, this.hitDelay);
  }

  /** Aimed harm flies from one tile along a path: an arrow, a bolt, a foe's missile. */
  missile(from: { x: number; y: number }, path: { x: number; y: number }[], kind: MissileKind, color: string) {
    if (this.reduceMotion || !path.length) return;
    this.fx.missile(from, path, kind, color);
  }

  /** Words that wound: rings close in on the target. */
  voice(x: number, y: number, color: string) {
    if (this.reduceMotion) return;
    this.fx.ring(x, y, color, 1.1, 0.2, 300, 0.07);
    this.fx.ring(x, y, color, 1.4, 0.25, 360, 0.05, 90);
    this.fx.burst(x, y, color, 8, 1.4, 360, 0.05);
  }

  /** A spell from the hero: Cleave sweeps a blade around, Mend lifts green motes. */
  cast(ability: 'cleave' | 'mend', x: number, y: number) {
    if (this.reduceMotion) return;
    if (ability === 'cleave') {
      this.fx.sweep(x, y, '#ffd38a');
      this.fx.burst(x, y, '#ffd38a', 14, 3.2, 300, 0.05);
    } else {
      this.fx.rise(x, y, '#8fe39a', 22, 0.45, 1000);
      this.fx.ring(x, y, '#8fe39a', 0.2, 0.9, 520, 0.06);
    }
  }

  /** A burst of light on a tile: the hero levelled up, found something, etc. */
  sparkle(x: number, y: number, color: string) {
    if (this.reduceMotion) return;
    this.fx.rise(x, y, color, 16, 0.4, 900);
    this.fx.ring(x, y, color, 0.2, 1.1, 600, 0.06);
  }

  /** The last few seconds of play, oldest first, for the death replay. */
  replayFrames(): HTMLCanvasElement[] {
    return this.frames.map((f) => f.c);
  }

  /** Keep a small copy of what's on screen now, if something changed since the last one. */
  private capture(turn: number, now: number) {
    if (!this.capturing || this.canvas.width < 2) return;
    const moving = this.animating;
    if (turn === this.lastTurn && !moving) return;
    if (now - this.lastCapture < CAPTURE_MS) return;
    this.lastCapture = now;
    this.lastTurn = turn;
    const scale = Math.min(1, CAPTURE_W / this.view.w);
    const w = Math.max(1, Math.round(this.view.w * scale));
    const h = Math.max(1, Math.round(this.view.h * scale));
    let c = this.frames.length >= CAPTURE_FRAMES ? this.frames.shift()!.c : this.pool.pop();
    if (!c) c = document.createElement('canvas');
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    c.getContext('2d')!.drawImage(this.canvas, 0, 0, w, h);
    this.frames.push({ c, turn });
  }

  /** Draw one sprite through the scratch canvas so it can be tinted as a whole. */
  private tinted(c: number, X: number, Y: number, draw: (ctx: CanvasRenderingContext2D, x: number, y: number) => void, tint: string, amount: number, opts?: { alpha?: number; squash?: number }) {
    const dpr = window.devicePixelRatio || 1;
    const S = Math.ceil(c * 2.4);
    const sp = this.sprite;
    if (sp.width < S * dpr) {
      sp.width = Math.ceil(S * dpr);
      sp.height = Math.ceil(S * dpr);
    }
    const sc = sp.getContext('2d')!;
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.clearRect(0, 0, sp.width, sp.height);
    sc.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(sc, S / 2, S / 2);
    if (amount > 0) {
      sc.globalCompositeOperation = 'source-atop';
      sc.fillStyle = alpha(tint, amount);
      sc.fillRect(0, 0, S, S);
      sc.globalCompositeOperation = 'source-over';
    }
    const ctx = this.ctx;
    const sq = opts?.squash ?? 0;
    ctx.save();
    ctx.globalAlpha = opts?.alpha ?? 1;
    // Squash toward the feet: wider and lower as it falls.
    const w = S * (1 + sq * 0.3);
    const h = S * (1 - sq * 0.6);
    const feet = c * 0.38;
    ctx.drawImage(sp, 0, 0, Math.ceil(S * dpr), Math.ceil(S * dpr), X - w / 2, Y + feet - (S / 2 + feet) * (h / S), w, h);
    ctx.restore();
  }

  resize(w: number, h: number) {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.view.w = w;
    this.view.h = h;
  }

  /** The part of the floor that exists (open tiles plus their walls), cached per floor. */
  private bounds(f: Floor): { x0: number; y0: number; x1: number; y1: number } {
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

  /** Where an actor is drawn this frame, in fractional tiles: it slides from its last tile. */
  private place(key: string | number, x: number, y: number, now: number): { x: number; y: number } {
    let s = this.slides.get(key);
    if (!s) {
      s = { fx: x, fy: y, tx: x, ty: y, t0: 0 };
      this.slides.set(key, s);
    }
    if (s.tx !== x || s.ty !== y) {
      const cur = this.at(s, now);
      const dx = x - s.tx;
      const dy = y - s.ty;
      if (dx || dy) this.facings.set(key, { x: Math.sign(dx), y: Math.sign(dy) });
      // Teleports, stairs and long jumps snap; steps slide.
      const far = Math.abs(x - cur.x) > 1.5 || Math.abs(y - cur.y) > 1.5;
      Object.assign(s, far || this.reduceMotion ? { fx: x, fy: y } : { fx: cur.x, fy: cur.y }, { tx: x, ty: y, t0: now });
    }
    return this.at(s, now);
  }

  /** How far an actor is thrown forward by its attack this frame (a quick bump out and back). */
  private lungeOffset(key: string | number, now: number, c: number): { x: number; y: number } {
    const lg = this.lunges.get(key);
    if (!lg) return { x: 0, y: 0 };
    const k = (now - lg.t0) / LUNGE_MS;
    if (k >= 1) {
      this.lunges.delete(key);
      return { x: 0, y: 0 };
    }
    // Fast out, slower back: the bump reads as a blow, not a wobble.
    const s = (k < 0.35 ? Math.sin((k / 0.35) * Math.PI * 0.5) : Math.cos(((k - 0.35) / 0.65) * Math.PI * 0.5)) * c * 0.3;
    this.facings.set(key, { x: Math.sign(lg.dx), y: Math.sign(lg.dy) });
    return { x: lg.dx * s, y: lg.dy * s };
  }

  /** 1 the moment a body is struck, falling to 0 over HURT_MS. */
  private hurtK(key: string | number, now: number): number {
    const t0 = this.hurts.get(key);
    if (t0 === undefined) return 0;
    const k = (now - t0) / HURT_MS;
    if (k < 0) return 0;
    if (k >= 1) {
      this.hurts.delete(key);
      return 0;
    }
    return 1 - k;
  }

  private at(s: Slide, now: number) {
    const k = Math.min(1, (now - s.t0) / STEP_MS);
    const e = 1 - (1 - k) * (1 - k);
    return { x: s.fx + (s.tx - s.fx) * e, y: s.fy + (s.ty - s.fy) * e };
  }

  draw(game: Game) {
    const { ctx, view: v } = this;
    const run = game.run;
    const f = run.floor;
    const p = run.player;
    const dark = game.has('darkness');
    const elements = game.has('elements');
    const now = performance.now();
    const still = this.reduceMotion;
    const t = still ? 0 : now / 1000;

    if (this.slidesFloor !== f) {
      this.slides.clear();
      this.lunges.clear();
      this.floats = [];
      this.fx.clear();
      this.dying = [];
      this.hurts.clear();
      this.lastFoe.clear();
      this.slidesFloor = f;
    }
    const pp = this.place('p', p.x, p.y, now);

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
    // Shake: a quick decaying jitter on top of the camera, removed again at the end of the frame.
    let shX = 0;
    let shY = 0;
    const sk = (now - this.shakeT0) / SHAKE_MS;
    if (sk < 1 && !still) {
      const amp = c * 0.22 * this.shakeStrength * (1 - sk) ** 2;
      shX = Math.round(Math.sin(now * 0.09) * amp);
      shY = Math.round(Math.cos(now * 0.113) * amp);
      v.camX += shX;
      v.camY += shY;
    }

    const T = game.lex.premise.tiles;
    const S = stratum(run.depth);
    const P = strataPalette(palette(T), run.depth);
    /** Props that shine (crystals, glowcaps, embers), lit in the glow pass. */
    const propLights: { x: number; y: number }[] = [];
    ctx.fillStyle = T.void;
    ctx.fillRect(0, 0, v.w, v.h);

    const x0 = Math.max(0, Math.floor(v.camX / c));
    const y0 = Math.max(0, Math.floor(v.camY / c));
    const x1 = Math.min(f.w, Math.ceil((v.camX + v.w) / c));
    const y1 = Math.min(f.h, Math.ceil((v.camY + v.h) / c));
    const sxOf = (x: number) => x * c - v.camX;
    const syOf = (y: number) => y * c - v.camY;
    const wall = (x: number, y: number) => x < 0 || y < 0 || x >= f.w || y >= f.h || f.tiles[y * f.w + x] === T_WALL;
    const shown = (i: number) => !dark || game.visible.has(i) || f.explored[i] === 1;
    const seed = game.world.seed;
    const cave = !!f.caverns;

    // --- Ground: floors, walls, stairs, hazards, decorations ----------------
    let heartAt: { x: number; y: number } | null = null;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = idx(f, x, y);
        if (!shown(i)) continue;
        const sx = sxOf(x);
        const sy = syOf(y);
        const tl = f.tiles[i];
        const h = tileHash(seed, run.depth, x, y);
        if (tl === T_WALL) {
          if (!this.bordersFloor(f.tiles, f.w, f.h, x, y)) {
            // Deep rock: solid, a shade darker than the wall tops, so masses read as stone, not holes.
            if (x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1) {
              ctx.fillStyle = P.rock;
              ctx.fillRect(sx, sy, c, c);
            }
            continue;
          }
          const face = !wall(x, y + 1);
          drawWall(ctx, sx, sy, c, P, face, { n: !wall(x, y - 1), w: !wall(x - 1, y), e: !wall(x + 1, y) }, x, y, h);
          if (face && S.wallProp && tileHash(seed, run.depth, x, y, 3) < 0.28) {
            drawWallProp(ctx, sx, sy, c, S, tileHash(seed, run.depth, x, y, 4));
            if (S.wallProp === 'crystal' && S.light && game.visible.has(i)) propLights.push({ x, y: y + 0.1 });
          }
          continue;
        }
        const h2 = tileHash(seed, run.depth, x, y, 1);
        drawFloor(ctx, sx, sy, c, P, !!T.floorAlt && (x + y) % 2 === 1, h, h2, cave, { n: wall(x, y - 1), w: wall(x - 1, y), e: wall(x + 1, y) });
        const g = f.glimmer[i];
        if (tl === T_HEART) heartAt = { x, y };
        if (tl === T_STAIRS) drawStairs(ctx, sx, sy, c, true, P.floor, COLORS.stairs);
        else if (tl === T_UP) drawStairs(ctx, sx, sy, c, false, P.floor, COLORS.stairsUp);
        else if (g && elements) {
          const look = game.lex.element(g);
          drawHazard(ctx, sx, sy, c, g, look.tint, look.color, h, t);
        } else if (g) {
          // Dormant: a faint fleck in the stone. Means nothing — yet.
          ctx.fillStyle = alpha(game.lex.element(g).dormant, 0.9);
          ctx.beginPath();
          ctx.arc(sx + c * (0.3 + h * 0.4), sy + c * (0.35 + h2 * 0.3), Math.max(1.2, c * 0.06), 0, Math.PI * 2);
          ctx.fill();
        } else if (tileHash(seed, run.depth, x, y, 2) < S.density) {
          const h3 = tileHash(seed, run.depth, x, y, 2) / S.density;
          let kind: PropKind = S.props[Math.floor(h3 * S.props.length) % S.props.length];
          // Cobwebs hang in corners only.
          if (kind === 'web' && !(wall(x, y - 1) && wall(x - 1, y))) kind = 'bones';
          drawProp(ctx, kind, sx, sy, c, S, h, h2, t, still);
          if (S.light && (kind === 'crystal' || kind === 'mushroom' || kind === 'ember') && game.visible.has(i)) propLights.push({ x, y });
        } else if (P.decor.length && h < T.density * 1.6) {
          const k = Math.floor((h / (T.density * 1.6)) * P.decor.length) % P.decor.length;
          drawDecor(ctx, sx, sy, c, alpha(P.decor[k], 0.75), Math.floor(h2 * 3), h2);
        }
      }
    }

    const canShow = (x: number, y: number) => game.visible.has(idx(f, x, y));
    const remembered = (x: number, y: number) => !dark || f.explored[idx(f, x, y)] === 1;
    const cx = (x: number) => sxOf(x) + c / 2;
    const cy = (y: number) => syOf(y) + c / 2;

    // --- Things on the ground: fixtures, then items --------------------------
    if (heartAt) drawHeart(ctx, cx(heartAt.x), cy(heartAt.y), c, COLORS.heart, t, still);
    if (f.shrine && remembered(f.shrine.pos.x, f.shrine.pos.y)) {
      const s = f.shrine;
      drawShrine(ctx, cx(s.pos.x), cy(s.pos.y), c, COLORS.shrine, s.used, t, still);
    }
    const sc = f.schism;
    const schismOpen = !!sc && game.schismOpen(sc) && remembered(sc.pos.x, sc.pos.y);
    if (sc && schismOpen) drawSchism(ctx, cx(sc.pos.x), cy(sc.pos.y), c, COLORS.schism, t, still);
    const mc = f.merchant;
    const merchantShown = !!mc && game.has('commerce') && remembered(mc.pos.x, mc.pos.y);
    if (mc && merchantShown) drawMerchant(ctx, cx(mc.pos.x), cy(mc.pos.y), c, COLORS.merchant, t, still);
    for (const g of game.floorGraves()) {
      if (remembered(g.x, g.y)) drawGrave(ctx, cx(g.x), cy(g.y), c, COLORS.grave, g.looted);
    }
    const occupied = new Set(run.monsters.filter((m) => canShow(m.x, m.y)).map((m) => idx(f, m.x, m.y)));
    for (const fi of run.items) {
      if (!canShow(fi.x, fi.y) || occupied.has(idx(f, fi.x, fi.y))) continue;
      const el = fi.item.element && elements ? game.lex.element(fi.item.element).color : null;
      drawItem(ctx, cx(fi.x), cy(fi.y), c, fi.item, COLORS[fi.item.kind], el, t, still);
    }

    // --- Actors, back to front -----------------------------------------------
    const ranged = game.ctx.harm === 'volley';
    const actors: { y: number; draw: () => void; glow: () => void; bar?: () => void }[] = [];
    const live = new Set<string | number>(['p']);
    for (const m of run.monsters) {
      if (!canShow(m.x, m.y)) {
        this.slides.delete(m.id);
        this.lastFoe.delete(m.id);
        continue;
      }
      live.add(m.id);
      const at = this.place(m.id, m.x, m.y, now);
      const def = MONSTERS[m.kind];
      const tr = foeTraits({
        maxHp: m.maxHp,
        atk: m.atk,
        def: m.def,
        speed: def.speed,
        erratic: def.erratic,
        ranged: ranged && !!def.skirmish,
        element: elements ? m.element : null,
      });
      const pose: FoePose = {
        t,
        seed: (m.id * 0.618) % 1,
        aware: !dark || m.aware,
        stunned: m.stun > 0,
        facing: this.facings.get(m.id) ?? { x: p.x >= m.x ? 1 : -1, y: 0 },
        look: { x: pp.x - at.x, y: pp.y - at.y },
        still,
      };
      const color = game.lex.foe(m.kind).color;
      const lo = this.lungeOffset(m.id, now, c);
      const X = sxOf(at.x) + c / 2 + lo.x;
      const Y = syOf(at.y) + c / 2 + lo.y;
      this.lastFoe.set(m.id, { tr, color, pose, x: at.x, y: at.y });
      const hk = this.hurtK(m.id, now);
      actors.push({
        y: at.y,
        draw: () =>
          hk > 0 ? this.tinted(c, X, Y, (g, x, y) => drawFoe(g, x, y, c, tr, color, pose), '#ffffff', 0.85 * hk) : drawFoe(ctx, X, Y, c, tr, color, pose),
        glow: () => foeGlow(ctx, X, Y, c, tr, pose),
        bar: () => {
          if (m.hp < m.maxHp) {
            const w = Math.max(c * 0.5, foeRadius(tr, c) * 2);
            const bx = X - w / 2;
            const by = syOf(at.y) + c - Math.max(3, c * 0.08);
            const bh = Math.max(2, Math.round(c * 0.07));
            ctx.fillStyle = 'rgba(10,6,8,0.85)';
            ctx.fillRect(bx - 1, by - 1, w + 2, bh + 2);
            ctx.fillStyle = COLORS.bad;
            ctx.fillRect(bx, by, Math.max(1, (w * m.hp) / m.maxHp), bh);
          }
          if (m.stun > 0) {
            ctx.font = `700 ${Math.round(c * 0.34)}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = COLORS.stun;
            ctx.fillText('z', X + c * 0.32, syOf(at.y) + c * 0.14 + (still ? 0 : Math.sin(t * 3) * c * 0.04));
          }
        },
      });
    }
    for (const k of this.slides.keys()) if (!live.has(k)) this.slides.delete(k);
    // The fallen: fade, sink and flatten where they died.
    this.dying = this.dying.filter((d) => now - d.t0 < DIE_MS);
    for (const d of this.dying) {
      const k = Math.max(0, (now - d.t0) / DIE_MS);
      const X = sxOf(d.x) + c / 2;
      const Y = syOf(d.y) + c / 2;
      actors.push({
        y: d.y - 0.01,
        draw: () => this.tinted(c, X, Y, (g, x, y) => drawFoe(g, x, y, c, d.tr, d.color, { ...d.pose, stunned: false }), k < 0.3 ? '#ffffff' : '#200808', k < 0.3 ? 0.8 * (1 - k / 0.3) : 0.5, { alpha: 1 - k * k, squash: k }),
        glow: () => {},
      });
    }

    const { x: lx, y: ly } = this.lungeOffset('p', now, c);
    const pf = this.facings.get('p') ?? { x: 1, y: 0 };
    const weapon = p.weapon;
    const look: PlayerLook = {
      t,
      facing: pf,
      weapon: weapon?.atk ?? 0,
      weaponColor: weapon?.element && elements ? game.lex.element(weapon.element).color : COLORS.weapon,
      armour: p.armor?.def ?? 0,
      still,
    };
    const PX = sxOf(pp.x) + c / 2 + lx;
    const PY = syOf(pp.y) + c / 2 + ly;
    const phk = this.hurtK('p', now);
    actors.push({
      y: pp.y + 0.01,
      draw: () => (phk > 0 ? this.tinted(c, PX, PY, (g, x, y) => drawPlayer(g, x, y, c, look), '#ff4a3a', 0.6 * phk) : drawPlayer(ctx, PX, PY, c, look)),
      glow: () => playerGlow(ctx, PX, PY, c, look),
    });
    actors.sort((a, b2) => a.y - b2.y);
    for (const a of actors) a.draw();

    // --- Light: one value per tile, smoothed into soft pools ----------------
    const lx0 = Math.max(0, x0 - 1);
    const ly0 = Math.max(0, y0 - 1);
    const lw = Math.min(f.w, x1 + 1) - lx0;
    const lh = Math.min(f.h, y1 + 1) - ly0;
    if (lw > 0 && lh > 0) {
      const L = this.light;
      if (L.width !== lw || L.height !== lh) {
        L.width = lw;
        L.height = lh;
      }
      const lc = L.getContext('2d')!;
      if (!this.lightImg || this.lightImg.width !== lw || this.lightImg.height !== lh) this.lightImg = lc.createImageData(lw, lh);
      const img = this.lightImg;
      const D = img.data;
      const NIGHT = rgb(T.void);
      // Remembered-but-unseen ground takes a cold blue cast, like a memory; the torchlit ring stays warm.
      const MEM = [Math.round(NIGHT[0] * 0.6 + 14), Math.round(NIGHT[1] * 0.6 + 20), Math.round(NIGHT[2] * 0.6 + 40)];
      const EMBER = [26, 14, 6];
      const sight = game.stats.sight;
      const flick = still ? 1 : 1 + 0.035 * Math.sin(t * 7.1) * Math.sin(t * 3.3);
      const R = (dark ? Math.min(sight, 8) + 0.6 : 9) * flick;
      for (let y = 0; y < lh; y++) {
        for (let x = 0; x < lw; x++) {
          const tx = x + lx0;
          const ty = y + ly0;
          const i = ty * f.w + tx;
          let bright: number;
          let col: readonly number[] = NIGHT;
          if (game.visible.has(i)) {
            const d = Math.hypot(tx - pp.x, ty - pp.y);
            const fall = smooth(1.5, R, d);
            bright = dark ? 1 - 0.6 * fall : 1 - 0.22 * smooth(3, R, d);
            // The edge of the torchlight falls off into a warm brown, not grey.
            if (dark) col = [NIGHT[0] + (EMBER[0] - NIGHT[0]) * fall, NIGHT[1] + (EMBER[1] - NIGHT[1]) * fall, NIGHT[2] + (EMBER[2] - NIGHT[2]) * fall];
          } else if (dark) {
            bright = f.explored[i] ? 0.34 : 0;
            col = f.explored[i] ? MEM : NIGHT;
          } else {
            bright = 0.48;
            col = MEM;
          }
          const o = (y * lw + x) * 4;
          D[o] = col[0];
          D[o + 1] = col[1];
          D[o + 2] = col[2];
          D[o + 3] = Math.round((1 - bright) * 255);
        }
      }
      lc.putImageData(img, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(L, sxOf(lx0), syOf(ly0), lw * c, lh * c);
      ctx.restore();
    }

    // --- Glow: light sources shine through the dark --------------------------
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = still ? 1 : 0.8 + 0.2 * Math.sin(t * 2.5);
    if (heartAt) glow(ctx, cx(heartAt.x), cy(heartAt.y), c * 1.8, COLORS.heart, 0.45 * pulse);
    if (f.shrine && !f.shrine.used && remembered(f.shrine.pos.x, f.shrine.pos.y)) glow(ctx, cx(f.shrine.pos.x), cy(f.shrine.pos.y) - c * 0.16, c * 1.3, COLORS.shrine, 0.4 * pulse);
    if (sc && schismOpen) glow(ctx, cx(sc.pos.x), cy(sc.pos.y), c * 1.4, COLORS.schism, 0.38 * pulse);
    if (mc && merchantShown) glow(ctx, cx(mc.pos.x), cy(mc.pos.y), c * 1.1, '#ffcf6e', 0.18);
    const st = f.stairs;
    if (f.tiles[idx(f, st.x, st.y)] === T_STAIRS && remembered(st.x, st.y)) glow(ctx, cx(st.x), cy(st.y), c * 0.9, COLORS.stairs, 0.12);
    if (elements) {
      for (const k in f.glimmer) {
        const i = Number(k);
        if (f.glimmer[i] !== 'ember' || !game.visible.has(i)) continue;
        const gx = i % f.w;
        const gy = (i - gx) / f.w;
        if (gx < x0 - 1 || gx > x1 || gy < y0 - 1 || gy > y1) continue;
        glow(ctx, cx(gx), cy(gy), c * 0.9, '#ff7a33', 0.22 * pulse);
      }
    }
    if (S.light) for (const q of propLights) glow(ctx, cx(q.x), cy(q.y), c * 0.8, S.light, 0.16 * (still ? 1 : 0.85 + 0.15 * Math.sin(t * 1.7 + q.x * 3 + q.y)));
    for (const a of actors) a.glow();
    // Torchlight: a wide, faint warm wash around the hero that breathes with the flame.
    {
      const fl = still ? 1 : 0.88 + 0.12 * Math.sin(t * 9.3) * Math.sin(t * 4.1);
      const TX = sxOf(pp.x) + c / 2 + lx;
      const TY = syOf(pp.y) + c / 2 + ly;
      const tr = c * (dark ? Math.min(game.stats.sight, 8) : 6) * 0.95;
      const tg = ctx.createRadialGradient(TX, TY, c * 0.3, TX, TY, tr);
      tg.addColorStop(0, `rgba(255,170,80,${(0.1 * fl).toFixed(3)})`);
      tg.addColorStop(0.5, `rgba(255,140,60,${(0.045 * fl).toFixed(3)})`);
      tg.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = tg;
      ctx.fillRect(TX - tr, TY - tr, tr * 2, tr * 2);
    }
    ctx.restore();

    this.fx.draw(ctx, now, (x) => x * c - v.camX, (y) => y * c - v.camY, c);

    // A soft vignette pulls the eye to the middle.
    const vg = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.35, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, v.w, v.h);

    // Arrival: the floor fades up from black while the lantern flares gold.
    const ak = (now - this.arriveT0) / ARRIVE_MS;
    if (ak < 1) {
      ctx.fillStyle = `rgba(0,0,0,${((1 - ak) ** 2).toFixed(3)})`;
      ctx.fillRect(0, 0, v.w, v.h);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const PX0 = sxOf(pp.x) + c / 2;
      const PY0 = syOf(pp.y) + c / 2;
      glow(ctx, PX0, PY0, c * (1.2 + ak * 4), '#ffc65a', 0.75 * (1 - ak));
      ctx.strokeStyle = alpha('#ffe7a3', 0.7 * (1 - ak));
      ctx.lineWidth = Math.max(2, c * 0.08);
      ctx.beginPath();
      ctx.arc(PX0, PY0, c * (0.4 + ak * 3), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // --- Markers: drawn over the light so they always read ------------------
    for (const a of actors) a.bar?.();
    if (this.travelTarget) {
      const tt = this.travelTarget;
      ctx.save();
      ctx.strokeStyle = COLORS.shrine;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(cx(tt.x), cy(tt.y) + c * 0.2, c * 0.36, c * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.target && canShow(this.target.x, this.target.y)) {
      // Corner brackets: the nearest foe your means can reach.
      const tg = this.target;
      ctx.fillStyle = COLORS.target;
      const k = Math.max(3, c * 0.25);
      for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        ctx.fillRect(sxOf(tg.x) + qx * (c - k), syOf(tg.y) + qy * (c - 2), k, 2);
        ctx.fillRect(sxOf(tg.x) + qx * (c - 2), syOf(tg.y) + qy * (c - k), 2, k);
      }
    }
    if (this.hoverCursor) {
      const hc = this.hoverCursor;
      ctx.strokeStyle = 'rgba(232, 228, 216, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sxOf(hc.x) + 0.5, syOf(hc.y) + 0.5, c - 1, c - 1);
    }
    if (this.lookCursor) {
      const l = this.lookCursor;
      ctx.strokeStyle = COLORS.shrine;
      ctx.lineWidth = 2;
      ctx.strokeRect(sxOf(l.x) + 1, syOf(l.y) + 1, c - 2, c - 2);
      // Corner ticks make the cursor read as a reticle, not a selection.
      ctx.fillStyle = COLORS.shrine;
      const k = Math.max(3, c * 0.22);
      for (const [qx, qy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        ctx.fillRect(sxOf(l.x) + qx * (c - k), syOf(l.y) + qy * (c - 2), k, 2);
        ctx.fillRect(sxOf(l.x) + qx * (c - 2), syOf(l.y) + qy * (c - k), 2, k);
      }
    }

    this.trails = this.trails.filter((tr) => tr.until > now);
    for (const tr of this.trails) {
      const a = (tr.until - now) / 260;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = alpha(COLORS.shot, 0.8 * a);
      ctx.lineWidth = Math.max(2, c * 0.08);
      ctx.lineCap = 'round';
      ctx.beginPath();
      tr.path.forEach((q, n) => (n ? ctx.lineTo(cx(q.x), cy(q.y)) : ctx.moveTo(cx(q.x), cy(q.y))));
      ctx.stroke();
      const head = tr.path[tr.path.length - 1];
      glow(ctx, cx(head.x), cy(head.y), c * 0.6, COLORS.shot, 0.6 * a);
      ctx.restore();
    }
    for (const [k, until] of this.flashes) {
      if (until < now) {
        this.flashes.delete(k);
        continue;
      }
      // An impact: a burst of short rays that spreads and fades.
      const [fx, fy, color] = k.split(',');
      const prog = 1 - (until - now) / 220;
      const X = cx(Number(fx));
      const Y = cy(Number(fy));
      ctx.globalAlpha = 1 - prog;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, c * 0.06);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let n = 0; n < 8; n++) {
        const a = (n / 8) * Math.PI * 2 + 0.3;
        const r0 = c * (0.18 + prog * 0.25);
        const r1 = r0 + c * 0.14;
        ctx.moveTo(X + Math.cos(a) * r0, Y + Math.sin(a) * r0);
        ctx.lineTo(X + Math.cos(a) * r1, Y + Math.sin(a) * r1);
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    ctx.globalAlpha = 1;

    // Damage and healing numbers rise off their tiles.
    this.floats = this.floats.filter((fl) => now - fl.t0 < FLOAT_MS);
    if (this.floats.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const fl of this.floats) {
        const k = (now - fl.t0) / FLOAT_MS;
        if (k < 0) continue;
        const pop = k < 0.12 ? 0.7 + (k / 0.12) * 0.45 : 1.15 - Math.min(0.15, (k - 0.12) * 0.6);
        const size = Math.round(Math.max(13, c * 0.5) * pop);
        ctx.font = `800 ${size}px 'Alegreya Sans', system-ui, sans-serif`;
        ctx.globalAlpha = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
        const X = sxOf(fl.x) + c / 2;
        const Y = syOf(fl.y) + c * 0.2 - fl.lift * size * 0.9 - (still ? 0 : k * c * 0.7);
        ctx.strokeStyle = 'rgba(10,6,4,0.9)';
        ctx.lineWidth = Math.max(3, size * 0.2);
        ctx.strokeText(fl.text, X, Y);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, X, Y);
      }
      ctx.restore();
    }
    v.camX -= shX;
    v.camY -= shY;
    this.capture(run.turn, now);
  }

  private bordersFloor(tiles: number[], w: number, h: number, x: number, y: number): boolean {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (tiles[ny * w + nx] !== T_WALL) return true;
      }
    }
    return false;
  }

  /** Something is mid-motion: keep drawing every frame until it settles. */
  get animating(): boolean {
    if (this.zoomAnim || this.flashes.size > 0 || this.trails.length > 0 || this.lunges.size > 0 || this.floats.length > 0) return true;
    if (this.fx.busy || this.dying.length > 0 || this.hurts.size > 0 || this.camLag) return true;
    const now = performance.now();
    if (now - this.shakeT0 < SHAKE_MS || now - this.arriveT0 < ARRIVE_MS) return true;
    for (const s of this.slides.values()) if (now - s.t0 < STEP_MS) return true;
    return false;
  }

  /** Idle life (bobbing, flicker) wants a slow redraw even when nothing moves. */
  get ambient(): boolean {
    return !this.reduceMotion;
  }
}
