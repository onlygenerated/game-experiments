/**
 * Floors and walls for the illustrated map, in a three-quarter view: walls
 * with a floor below them show a brick face, the rest show their top, and
 * floors take a soft shadow under walls. Colours come from the premise's
 * Tileset, lifted so they read under the lighting pass.
 */
import type { Tileset } from '../../theme/premise.ts';
import { alpha, darken, lighten, luma, mix } from './color.ts';

type Ctx = CanvasRenderingContext2D;

export interface Palette {
  floor: string;
  floorAlt: string;
  grout: string;
  wallTop: string;
  wallFace: string;
  mortar: string;
  rim: string;
  /** Wall interiors, away from any floor. */
  rock: string;
  decor: string[];
}

const LIGHT = '#e0d6c4';
const palettes = new WeakMap<Tileset, Palette>();

export function palette(T: Tileset): Palette {
  let p = palettes.get(T);
  if (p) return p;
  // Premise floors are near-black for glyphs; lift them so lighting has room to work.
  const lift = (c: string, t: number) => mix(c, LIGHT, Math.max(0, t - luma(c) * 0.6));
  const floor = lift(T.floor, 0.24);
  const floorAlt = T.floorAlt ? lift(T.floorAlt, 0.27) : floor;
  const face = lift(T.wall, 0.32);
  p = {
    floor,
    floorAlt,
    grout: darken(floor, 0.38),
    wallTop: darken(lift(T.wall, 0.12), 0.15),
    wallFace: face,
    mortar: darken(face, 0.42),
    rim: lighten(T.wallEdge, 0.18),
    rock: mix(darken(lift(T.wall, 0.12), 0.4), T.void, 0.35),
    decor: T.decor.map((d) => lighten(d.color, 0.28)),
  };
  palettes.set(T, p);
  return p;
}

/** A fixed 0..1 value per tile and salt, so decorations stay put from frame to frame. */
export function tileHash(seed: number, depth: number, x: number, y: number, salt = 0): number {
  let h = (seed ^ Math.imul(depth + salt * 977, 0x9e3779b1) ^ Math.imul(x, 0x85ebca6b) ^ Math.imul(y, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface Around {
  /** Walls to the north, west and east of a floor tile (for shadows). */
  n: boolean;
  w: boolean;
  e: boolean;
}

export function drawFloor(ctx: Ctx, sx: number, sy: number, c: number, P: Palette, alt: boolean, h: number, h2: number, cave: boolean, around: Around) {
  const base = alt ? P.floorAlt : P.floor;
  ctx.fillStyle = h < 0.5 ? mix(base, '#000000', (0.5 - h) * 0.1) : mix(base, '#ffffff', (h - 0.5) * 0.06);
  ctx.fillRect(sx, sy, c, c);
  const g = Math.max(1, Math.round(c * 0.045));
  if (cave) {
    // Uneven ground: a couple of darker hollows instead of flagstones.
    ctx.fillStyle = alpha(P.grout, 0.35);
    ctx.beginPath();
    ctx.ellipse(sx + c * (0.2 + h2 * 0.5), sy + c * (0.25 + h * 0.5), c * 0.16, c * 0.08, h * 3, 0, Math.PI * 2);
    ctx.fill();
    if (h2 > 0.5) {
      ctx.beginPath();
      ctx.ellipse(sx + c * (0.75 - h * 0.3), sy + c * (0.7 - h2 * 0.2), c * 0.1, c * 0.05, h2 * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Flagstones: grout on two sides, a bevel highlight on the others,
    // and now and then a stone split in two.
    ctx.fillStyle = alpha(P.grout, 0.55);
    ctx.fillRect(sx, sy + c - g, c, g);
    ctx.fillRect(sx + c - g, sy, g, c);
    ctx.fillStyle = alpha(LIGHT, 0.07);
    ctx.fillRect(sx, sy, c - g, g);
    ctx.fillRect(sx, sy, g, c - g);
    if (h2 < 0.22) {
      ctx.fillStyle = alpha(P.grout, 0.55);
      if (h2 < 0.11) ctx.fillRect(sx + Math.round(c * 0.5), sy, g, c);
      else ctx.fillRect(sx, sy + Math.round(c * 0.5), c, g);
    }
  }
  if (around.n) {
    const sh = ctx.createLinearGradient(0, sy, 0, sy + c * 0.45);
    sh.addColorStop(0, 'rgba(0,0,0,0.5)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(sx, sy, c, c * 0.45);
  }
  if (around.w) {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(sx, sy, c * 0.12, c);
  }
  if (around.e) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(sx + c * 0.9, sy, c * 0.1, c);
  }
}

/**
 * A wall tile. `face`: a floor lies below it, so its front shows. The
 * open sides get a rim along the top surface's edge.
 */
export function drawWall(ctx: Ctx, sx: number, sy: number, c: number, P: Palette, face: boolean, open: { n: boolean; w: boolean; e: boolean }, x: number, y: number, h: number) {
  ctx.fillStyle = P.wallTop;
  ctx.fillRect(sx, sy, c, c);
  // Top texture: a faint speckle so tops aren't flat slabs.
  ctx.fillStyle = alpha('#000000', 0.12);
  ctx.fillRect(sx + c * (0.15 + h * 0.5), sy + c * (0.2 + ((h * 7) % 1) * 0.3), c * 0.18, c * 0.06);
  const rimW = Math.max(1, Math.round(c * 0.06));
  ctx.fillStyle = P.rim;
  if (open.n) ctx.fillRect(sx, sy, c, rimW);
  if (open.w) ctx.fillRect(sx, sy, rimW, face ? c * 0.4 : c);
  if (open.e) ctx.fillRect(sx + c - rimW, sy, rimW, face ? c * 0.4 : c);
  if (!face) return;
  // The front face: brick courses, lit from above, darker toward the floor.
  const top = sy + Math.round(c * 0.38);
  const hgt = sy + c - top;
  ctx.fillStyle = P.rim;
  ctx.fillRect(sx, top - rimW, c, rimW);
  const g = ctx.createLinearGradient(0, top, 0, sy + c);
  g.addColorStop(0, lighten(P.wallFace, 0.08));
  g.addColorStop(1, darken(P.wallFace, 0.3));
  ctx.fillStyle = g;
  ctx.fillRect(sx, top, c, hgt);
  const rows = 3;
  const rh = hgt / rows;
  const m = Math.max(1, Math.round(c * 0.035));
  ctx.fillStyle = P.mortar;
  for (let r = 0; r < rows; r++) {
    const ry = top + r * rh;
    if (r) ctx.fillRect(sx, Math.round(ry), c, m);
    const off = (r + x + y) % 2 ? 0.5 : 0;
    for (const bx of [off, off + 0.5, off + 1]) {
      const px = sx + Math.round((bx % 1) * c);
      ctx.fillRect(px, Math.round(ry), m, Math.ceil(rh));
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(sx, sy + c - m * 2, c, m * 2);
}

/** A small cosmetic decoration on plain floor: a pebble, a crack, or a tuft. */
export function drawDecor(ctx: Ctx, sx: number, sy: number, c: number, color: string, kind: number, h: number) {
  const x = sx + c * (0.25 + h * 0.5);
  const y = sy + c * (0.3 + ((h * 13) % 1) * 0.4);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, c * 0.04);
  ctx.lineCap = 'round';
  switch (kind % 3) {
    case 0:
      ctx.beginPath();
      ctx.ellipse(x, y, c * 0.07, c * 0.045, h * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + c * 0.1, y + c * 0.05, c * 0.04, c * 0.03, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 1:
      ctx.beginPath();
      ctx.moveTo(x - c * 0.14, y - c * 0.06);
      ctx.lineTo(x - c * 0.02, y + c * 0.02);
      ctx.lineTo(x + c * 0.04, y - c * 0.05);
      ctx.lineTo(x + c * 0.15, y + c * 0.06);
      ctx.stroke();
      break;
    default:
      for (const k of [-1, 0, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + k * c * 0.05, y + c * 0.06);
        ctx.lineTo(x + k * c * 0.08, y - c * 0.06 - (k ? 0 : c * 0.03));
        ctx.stroke();
      }
  }
  ctx.lineCap = 'butt';
}

/** An awakened element tile: glowing cracks for ember, an icy sheen for frost. */
export function drawHazard(ctx: Ctx, sx: number, sy: number, c: number, el: 'ember' | 'frost', tint: string, color: string, h: number, t: number) {
  ctx.fillStyle = alpha(tint, 0.75);
  ctx.fillRect(sx + 1, sy + 1, c - 2, c - 2);
  ctx.lineCap = 'round';
  if (el === 'ember') {
    const pulse = 0.7 + 0.3 * Math.sin(t * 3 + h * 9);
    ctx.strokeStyle = alpha('#ffb347', pulse);
    ctx.lineWidth = Math.max(1, c * 0.05);
    ctx.beginPath();
    ctx.moveTo(sx + c * 0.15, sy + c * (0.3 + h * 0.3));
    ctx.lineTo(sx + c * 0.45, sy + c * 0.5);
    ctx.lineTo(sx + c * 0.6, sy + c * 0.25);
    ctx.moveTo(sx + c * 0.45, sy + c * 0.5);
    ctx.lineTo(sx + c * (0.7 + h * 0.15), sy + c * 0.85);
    ctx.stroke();
  } else {
    ctx.strokeStyle = alpha('#f0faff', 0.7);
    ctx.lineWidth = Math.max(1, c * 0.035);
    ctx.beginPath();
    ctx.moveTo(sx + c * 0.2, sy + c * 0.75);
    ctx.lineTo(sx + c * 0.55, sy + c * 0.2);
    ctx.moveTo(sx + c * 0.45, sy + c * 0.85);
    ctx.lineTo(sx + c * 0.8, sy + c * 0.35);
    ctx.stroke();
    ctx.strokeStyle = alpha(color, 0.8);
    ctx.strokeRect(sx + c * 0.1, sy + c * 0.1, c * 0.8, c * 0.8);
  }
  ctx.lineCap = 'butt';
}
