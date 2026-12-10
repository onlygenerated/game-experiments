/**
 * Procedural sprites for the illustrated map: foes, the player, items and the
 * fixtures on a floor. Everything is drawn from shapes at the tile's size, so
 * it stays crisp at any zoom and needs no image files.
 *
 * Coordinates: (cx, cy) is the centre of the tile, c the tile size in CSS px,
 * t the time in seconds (for idle motion).
 */
import type { Item } from '../../engine/types.ts';
import { alpha, darken, lighten, mix } from './color.ts';
import type { FoeTraits } from './traits.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function shadow(ctx: Ctx, cx: number, cy: number, rx: number, ry = rx * 0.38, a = 0.38) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.fill();
}

/** Additive light blob. Call with globalCompositeOperation = 'lighter'. */
export function glow(ctx: Ctx, cx: number, cy: number, r: number, color: string, a: number) {
  if (r <= 0 || a <= 0) return;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, alpha(color, a));
  g.addColorStop(0.45, alpha(color, a * 0.35));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
}

function bodyFill(ctx: Ctx, cx: number, cy: number, r: number, color: string) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.45, r * 0.1, cx, cy, r * 1.25);
  g.addColorStop(0, lighten(color, 0.35));
  g.addColorStop(0.55, color);
  g.addColorStop(1, darken(color, 0.45));
  return g;
}

// ---------------------------------------------------------------------------
// Foes
// ---------------------------------------------------------------------------

export interface FoePose {
  t: number;
  /** Fixed per foe, so a pack doesn't bob in step. */
  seed: number;
  aware: boolean;
  stunned: boolean;
  /** Last step direction, for sleek foes to point along. */
  facing: { x: number; y: number };
  /** Direction to the player, for where the eyes look. */
  look: { x: number; y: number };
  still: boolean;
}

/** Radius of a foe's body for a tile size. */
export function foeRadius(tr: FoeTraits, c: number): number {
  return c * (0.25 + 0.12 * tr.mass);
}

/** Where a foe's body centre sits this frame (bob, hover, jitter). */
export function foeOffset(tr: FoeTraits, c: number, p: FoePose): { dx: number; dy: number; lift: number } {
  if (p.still) return { dx: 0, dy: 0, lift: tr.erratic ? c * 0.1 : 0 };
  const t = p.t + p.seed * 7.13;
  const speed = tr.pace === 'swift' ? 6 : tr.pace === 'sluggish' ? 1.4 : 3;
  let dy = Math.sin(t * speed) * c * (tr.pace === 'sluggish' ? 0.008 : 0.022);
  let dx = 0;
  let lift = 0;
  if (tr.erratic) {
    lift = c * (0.1 + 0.03 * Math.sin(t * 4.1));
    dx = Math.sin(t * 13.7) * c * 0.025;
    dy += Math.cos(t * 11.3) * c * 0.02;
  }
  if (p.stunned) dx += Math.sin(t * 9) * c * 0.015;
  return { dx, dy, lift };
}

function polygon(ctx: Ctx, cx: number, cy: number, r: number, n: number, rot: number) {
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const a = rot + (k / n) * TAU;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (k) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

/** The body outline, as the current path. */
function bodyPath(ctx: Ctx, tr: FoeTraits, cx: number, cy: number, r: number, p: FoePose) {
  const t = p.t + p.seed * 3.7;
  if (tr.pace === 'swift') {
    // A teardrop: round head toward its heading, a long tapering tail behind.
    const ang = Math.atan2(p.facing.y, p.facing.x);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(-r * 1.75, 0);
    ctx.bezierCurveTo(-r * 0.9, -r * 0.5, -r * 0.2, -r * 0.95, r * 0.35, -r * 0.8);
    ctx.bezierCurveTo(r * 1.05, -r * 0.55, r * 1.05, r * 0.55, r * 0.35, r * 0.8);
    ctx.bezierCurveTo(-r * 0.2, r * 0.95, -r * 0.9, r * 0.5, -r * 1.75, 0);
    ctx.closePath();
    ctx.restore();
    return;
  }
  if (tr.pace === 'sluggish') {
    // A melting dome: round top, flat base with drips; it breathes slowly.
    const squash = p.still ? 0 : Math.sin(t * 1.3) * 0.07;
    const w = r * (1.18 + squash);
    const h = r * (1.0 - squash);
    const base = cy + r * 0.55;
    ctx.beginPath();
    ctx.moveTo(cx - w, base);
    ctx.bezierCurveTo(cx - w, base - h * 1.9, cx + w, base - h * 1.9, cx + w, base);
    const drips = 3;
    for (let k = drips; k >= 1; k--) {
      const x0 = cx - w + ((2 * w) / drips) * k;
      const x1 = x0 - (2 * w) / drips;
      const sag = r * (0.12 + 0.1 * Math.max(0, Math.sin(t * 0.9 + k * 2.1)));
      ctx.quadraticCurveTo((x0 + x1) / 2, base + sag * 1.6, x1, base);
    }
    ctx.closePath();
    return;
  }
  if (tr.sides) {
    polygon(ctx, cx, cy, r * 1.08, tr.sides, -Math.PI / 2 + (tr.sides % 2 ? 0 : Math.PI / tr.sides));
    return;
  }
  // Soft and round, with a slow organic wobble.
  ctx.beginPath();
  const n = 18;
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * TAU;
    const rr = r * (1 + (p.still ? 0 : 0.045 * Math.sin(a * 3 + t * 2.2)));
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr * 0.94;
    if (k) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

function spikes(ctx: Ctx, tr: FoeTraits, cx: number, cy: number, r: number, color: string, p: FoePose) {
  const n = tr.spikes;
  if (!n) return;
  const len = r * tr.spikeLen;
  const swift = tr.pace === 'swift';
  const dome = tr.pace === 'sluggish';
  const heading = Math.atan2(p.facing.y, p.facing.x);
  // Spines spread over the whole body, the top of a dome, or the back of a sleek foe.
  const from = dome ? Math.PI * 1.08 : swift ? heading + Math.PI * 0.45 : 0;
  const span = dome ? Math.PI * 0.84 : swift ? Math.PI * 1.1 : TAU;
  const closed = !dome && !swift;
  const base = r * 0.94;
  const half = Math.min(0.34, ((span / n) * 0.42));
  ctx.fillStyle = darken(color, 0.3);
  ctx.strokeStyle = darken(color, 0.65);
  ctx.lineWidth = Math.max(1, r * 0.06);
  const wiggle = p.still ? 0 : Math.sin(p.t * 2 + p.seed) * 0.05;
  for (let k = 0; k < n; k++) {
    const a = from + wiggle + (closed ? (k / n) * span : ((k + 0.5) / n) * span) - (closed ? Math.PI / 2 : 0);
    const rr = dome ? base * 1.05 : swift ? base * 0.92 : base;
    const ox = dome ? cx : cx;
    const oy = dome ? cy + r * 0.2 : cy;
    const tipR = rr + len;
    ctx.beginPath();
    ctx.moveTo(ox + Math.cos(a - half) * rr, oy + Math.sin(a - half) * rr);
    ctx.lineTo(ox + Math.cos(a) * tipR, oy + Math.sin(a) * tipR);
    ctx.lineTo(ox + Math.cos(a + half) * rr, oy + Math.sin(a + half) * rr);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function wings(ctx: Ctx, cx: number, cy: number, r: number, color: string, p: FoePose, swift: boolean) {
  // Wings spread across the heading: sideways on a round body, above and
  // below a sleek one (whose body runs along its heading).
  ctx.save();
  ctx.translate(cx, cy);
  if (swift) ctx.rotate(Math.atan2(p.facing.y, p.facing.x) + Math.PI / 2);
  cx = 0;
  cy = swift ? r * 0.1 : 0;
  const flap = p.still ? 0.4 : Math.sin(p.t * 22 + p.seed * 5);
  ctx.fillStyle = alpha(darken(color, 0.3), 0.92);
  ctx.strokeStyle = darken(color, 0.7);
  ctx.lineWidth = Math.max(1, r * 0.05);
  for (const side of [-1, 1]) {
    const span = r * (1.85 + 0.3 * flap);
    const up = r * (0.7 - 0.9 * flap);
    ctx.beginPath();
    ctx.moveTo(cx + side * r * 0.4, cy - r * 0.15);
    ctx.lineTo(cx + side * span, cy - up);
    ctx.lineTo(cx + side * span * 0.78, cy + r * 0.1);
    ctx.lineTo(cx + side * span * 0.5, cy - up * 0.2 + r * 0.05);
    ctx.lineTo(cx + side * r * 0.4, cy + r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function streaks(ctx: Ctx, cx: number, cy: number, r: number, color: string, p: FoePose) {
  const ang = Math.atan2(p.facing.y, p.facing.x) + Math.PI;
  ctx.strokeStyle = alpha(lighten(color, 0.3), 0.45);
  ctx.lineWidth = Math.max(1, r * 0.09);
  ctx.lineCap = 'round';
  for (const off of [-0.55, 0, 0.55]) {
    const px = -Math.sin(ang) * off * r;
    const py = Math.cos(ang) * off * r;
    const shift = p.still ? 0 : ((p.t * 3 + off + p.seed) % 1) * r * 0.4;
    const a0 = r * (1.95 + (off ? 0 : 0.2)) + shift;
    const a1 = a0 + r * (off ? 0.55 : 0.8);
    ctx.beginPath();
    ctx.moveTo(cx + px + Math.cos(ang) * a0, cy + py + Math.sin(ang) * a0);
    ctx.lineTo(cx + px + Math.cos(ang) * a1, cy + py + Math.sin(ang) * a1);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function eyes(ctx: Ctx, tr: FoeTraits, cx: number, cy: number, r: number, color: string, p: FoePose) {
  const len = Math.hypot(p.look.x, p.look.y) || 1;
  const lx = p.look.x / len;
  const ly = p.look.y / len;
  let ex = cx;
  let ey = cy - r * 0.24;
  if (tr.pace === 'swift') {
    ex = cx + p.facing.x * r * 0.35;
    ey = cy + p.facing.y * r * 0.35 - r * 0.22;
  } else if (tr.pace === 'sluggish') ey = cy - r * 0.1;
  const dark = darken(color, 0.8);
  ctx.lineWidth = Math.max(1, r * 0.1);
  ctx.lineCap = 'round';
  const one = tr.ranged;
  const er = r * (one ? 0.36 : 0.24);
  const spots = one ? [0] : [-1, 1];
  for (const s of spots) {
    const x = ex + s * r * 0.36;
    const y = ey;
    if (p.stunned) {
      ctx.strokeStyle = dark;
      const k = er * 0.7;
      ctx.beginPath();
      ctx.moveTo(x - k, y - k);
      ctx.lineTo(x + k, y + k);
      ctx.moveTo(x + k, y - k);
      ctx.lineTo(x - k, y + k);
      ctx.stroke();
    } else if (!p.aware) {
      // Asleep or unaware: closed lids.
      ctx.strokeStyle = dark;
      ctx.beginPath();
      ctx.arc(x, y - er * 0.3, er * 0.8, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    } else {
      ctx.fillStyle = one ? '#fff4d6' : '#f4f1ea';
      ctx.beginPath();
      ctx.ellipse(x, y, er, er * (one ? 1 : 1.1), 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = dark;
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.stroke();
      if (one) {
        // A lens: coloured iris that tracks you.
        ctx.fillStyle = '#e8503a';
        ctx.beginPath();
        ctx.arc(x + lx * er * 0.35, y + ly * er * 0.35, er * 0.55, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(x + lx * er * 0.42, y + ly * er * 0.42, er * (one ? 0.28 : 0.5), 0, TAU);
      ctx.fill();
    }
  }
  // Every foe has a mouth full of fangs and, once it knows you're there,
  // angry brows: nothing else on the map has a face like that.
  const my = ey + (one ? er + r * 0.2 : r * 0.42);
  const mw = r * (one ? 0.42 : 0.5);
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(1, r * 0.09);
  if (p.aware && !p.stunned) {
    ctx.fillStyle = '#2a0a0e';
    ctx.beginPath();
    ctx.moveTo(ex - mw, my - r * 0.05);
    ctx.quadraticCurveTo(ex, my + r * 0.42, ex + mw, my - r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbf6ea';
    for (const s of [-1, 1]) {
      const fx = ex + s * mw * 0.45;
      ctx.beginPath();
      ctx.moveTo(fx - r * 0.09, my - r * 0.03);
      ctx.lineTo(fx, my + r * 0.17);
      ctx.lineTo(fx + r * 0.09, my - r * 0.03);
      ctx.closePath();
      ctx.fill();
    }
    ctx.lineWidth = Math.max(1.2, r * 0.11);
    ctx.beginPath();
    for (const s of one ? [-1, 1] : [-1, 1]) {
      const bx = one ? ex + s * er * 0.55 : ex + s * r * 0.36;
      const top = ey - er - r * (one ? 0.06 : 0.1);
      ctx.moveTo(bx - s * r * 0.2, top - r * 0.1);
      ctx.lineTo(bx + s * r * 0.12, top + r * 0.04);
    }
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(ex - mw * 0.6, my);
    ctx.quadraticCurveTo(ex, my + r * (p.stunned ? -0.08 : 0.06), ex + mw * 0.6, my);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

/** The foe's body, spines, wings and eyes. Glows are drawn separately (foeGlow). */
export function drawFoe(ctx: Ctx, cx: number, cy: number, c: number, tr: FoeTraits, color: string, p: FoePose) {
  const r = foeRadius(tr, c);
  const o = foeOffset(tr, c, p);
  const groundY = cy + c * 0.3;
  const sr = r * (tr.pace === 'swift' ? 1.3 : 1.05) * (o.lift ? 0.8 : 1);
  shadow(ctx, cx + o.dx * 0.5, groundY, sr, undefined, o.lift ? 0.25 : 0.4);
  // A red ring on the ground marks every foe as hostile at a glance.
  ctx.strokeStyle = p.aware ? 'rgba(255,80,80,0.85)' : 'rgba(255,110,110,0.5)';
  ctx.lineWidth = Math.max(1.5, c * 0.045);
  ctx.beginPath();
  ctx.ellipse(cx, groundY, Math.min(c * 0.46, sr * 1.12), Math.min(c * 0.17, sr * 0.45), 0, 0, TAU);
  ctx.stroke();
  const bx = cx + o.dx;
  const by = cy + o.dy - o.lift + (tr.pace === 'sluggish' ? c * 0.02 : 0);

  if (tr.pace === 'swift') streaks(ctx, bx, by, r, color, p);
  if (tr.erratic) wings(ctx, bx, by, r, color, p, tr.pace === 'swift');
  spikes(ctx, tr, bx, by, r, color, p);

  bodyPath(ctx, tr, bx, by, r, p);
  ctx.fillStyle = bodyFill(ctx, bx, by, r, color);
  ctx.fill();
  ctx.lineWidth = Math.max(1, c * 0.035 * (1 + tr.armour * 1.5));
  ctx.strokeStyle = darken(color, 0.6);
  ctx.stroke();

  if (tr.sides) {
    // Plating: an inner plate, a bright rim and rivets at the corners.
    const rot = -Math.PI / 2 + (tr.sides % 2 ? 0 : Math.PI / tr.sides);
    polygon(ctx, bx, by, r * 0.68, tr.sides, rot);
    ctx.strokeStyle = alpha(lighten(color, 0.45), 0.55 + tr.armour * 0.3);
    ctx.lineWidth = Math.max(1, c * 0.025 * (1 + tr.armour * 2));
    ctx.stroke();
    ctx.fillStyle = lighten(color, 0.55);
    for (let k = 0; k < tr.sides; k++) {
      const a = rot + (k / tr.sides) * TAU;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r * 0.86, by + Math.sin(a) * r * 0.86, Math.max(0.8, r * 0.07), 0, TAU);
      ctx.fill();
    }
  }

  if (tr.element === 'frost') {
    ctx.fillStyle = 'rgba(220,240,255,0.85)';
    ctx.strokeStyle = 'rgba(120,180,230,0.9)';
    ctx.lineWidth = Math.max(1, r * 0.04);
    for (let k = 0; k < 4; k++) {
      const a = -Math.PI / 2 + (k - 1.5) * 0.7;
      const x = bx + Math.cos(a) * r * 1.05;
      const y = by + Math.sin(a) * r * 1.05;
      polygon(ctx, x, y, r * 0.2, 6, p.t * 0.5 + k);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (tr.element === 'ember') {
    for (let k = 0; k < 3; k++) {
      const x = bx + (k - 1) * r * 0.55;
      const h = r * (0.55 + 0.25 * Math.sin(p.t * 9 + k * 2.3 + p.seed));
      const y = by - r * (tr.pace === 'sluggish' ? 0.75 : 0.85);
      ctx.fillStyle = k === 1 ? '#ffd36b' : '#ff7a33';
      ctx.beginPath();
      ctx.moveTo(x - r * 0.2, y + r * 0.1);
      ctx.quadraticCurveTo(x - r * 0.05, y - h * 0.6, x, y - h);
      ctx.quadraticCurveTo(x + r * 0.05, y - h * 0.6, x + r * 0.2, y + r * 0.1);
      ctx.closePath();
      ctx.fill();
    }
  }

  eyes(ctx, tr, bx, by, r, color, p);

  if (tr.ranged) {
    // Shards it will throw, circling it.
    for (let k = 0; k < 2; k++) {
      const a = p.t * 2.2 + p.seed + k * Math.PI;
      const x = bx + Math.cos(a) * r * 1.45;
      const y = by + Math.sin(a) * r * 0.75;
      ctx.fillStyle = lighten(color, 0.5);
      ctx.strokeStyle = darken(color, 0.6);
      ctx.lineWidth = 1;
      polygon(ctx, x, y, r * 0.22, 4, a);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (tr.magic) {
    ctx.strokeStyle = 'rgba(190,160,255,0.7)';
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.beginPath();
    ctx.ellipse(bx, by + r * 0.2, r * 1.45, r * 0.5, 0, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#e6dcff';
    for (let k = 0; k < 3; k++) {
      const a = p.t * 1.6 + (k / 3) * TAU;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * r * 1.45, by + r * 0.2 + Math.sin(a) * r * 0.5, r * 0.11, 0, TAU);
      ctx.fill();
    }
  }
}

/** Light a foe gives off: elements and magic. Additive pass. */
export function foeGlow(ctx: Ctx, cx: number, cy: number, c: number, tr: FoeTraits, p: FoePose) {
  const o = foeOffset(tr, c, p);
  const x = cx + o.dx;
  const y = cy + o.dy - o.lift;
  const flick = p.still ? 1 : 0.85 + 0.15 * Math.sin(p.t * 11 + p.seed);
  if (tr.element === 'ember') glow(ctx, x, y - c * 0.1, c * 0.9, '#ff7a33', 0.4 * flick);
  if (tr.element === 'frost') glow(ctx, x, y, c * 0.75, '#9fd8ff', 0.3);
  if (tr.magic) glow(ctx, x, y, c * 0.85, '#a98bff', 0.32 * flick);
  if (tr.ranged && p.aware) glow(ctx, x, y - c * 0.04, c * 0.35, '#ff6a4a', 0.35 * flick);
}

// ---------------------------------------------------------------------------
// The player
// ---------------------------------------------------------------------------

export interface PlayerLook {
  t: number;
  facing: { x: number; y: number };
  /** Weapon attack, or 0 when bare-handed. */
  weapon: number;
  weaponColor: string;
  /** Armour defence, or 0. */
  armour: number;
  still: boolean;
}

export const CLOAK = '#4f86c9';
export const TRIM = '#ffe7a3';
export const LANTERN = '#ffcf6e';

/** Where the lantern hangs, relative to the tile centre. */
export function lanternAt(c: number, look: PlayerLook) {
  const side = look.facing.x < 0 ? 1 : -1;
  const sway = look.still ? 0 : Math.sin(look.t * 2.4) * c * 0.015;
  return { x: side * c * 0.27 + sway, y: c * 0.06 };
}

export function drawPlayer(ctx: Ctx, cx: number, cy: number, c: number, look: PlayerLook) {
  const breathe = look.still ? 0 : Math.sin(look.t * 2.2) * c * 0.012;
  const side = look.facing.x < 0 ? -1 : 1;
  shadow(ctx, cx, cy + c * 0.33, c * 0.26);

  // Weapon behind the body on the facing side; longer for harder hitters.
  if (look.weapon > 0) {
    const len = c * (0.26 + Math.min(10, look.weapon) * 0.025);
    const hx = cx + side * c * 0.2;
    const hy = cy + c * 0.12;
    const ang = side > 0 ? -Math.PI * 0.32 : -Math.PI * 0.68;
    const tx = hx + Math.cos(ang) * len;
    const ty = hy + Math.sin(ang) * len;
    ctx.lineCap = 'round';
    ctx.strokeStyle = darken(look.weaponColor, 0.55);
    ctx.lineWidth = Math.max(2, c * 0.075);
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.strokeStyle = look.weaponColor;
    ctx.lineWidth = Math.max(1, c * 0.04);
    ctx.stroke();
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = Math.max(1.5, c * 0.05);
    ctx.beginPath();
    const gx = hx + Math.cos(ang) * c * 0.05;
    const gy = hy + Math.sin(ang) * c * 0.05;
    ctx.moveTo(gx - Math.sin(ang) * c * 0.07, gy + Math.cos(ang) * c * 0.07);
    ctx.lineTo(gx + Math.sin(ang) * c * 0.07, gy - Math.cos(ang) * c * 0.07);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // Cloak: a bell with a hem.
  const top = cy - c * 0.22 + breathe;
  const hem = cy + c * 0.32;
  const w = c * 0.25;
  ctx.beginPath();
  ctx.moveTo(cx - c * 0.09, top);
  ctx.bezierCurveTo(cx - w * 0.9, top + c * 0.12, cx - w * 1.05, hem - c * 0.1, cx - w, hem);
  ctx.quadraticCurveTo(cx, hem + c * 0.05, cx + w, hem);
  ctx.bezierCurveTo(cx + w * 1.05, hem - c * 0.1, cx + w * 0.9, top + c * 0.12, cx + c * 0.09, top);
  ctx.closePath();
  const g = ctx.createLinearGradient(cx - w, top, cx + w, hem);
  g.addColorStop(0, lighten(CLOAK, 0.25));
  g.addColorStop(1, darken(CLOAK, 0.45));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1, c * 0.035);
  ctx.strokeStyle = darken(CLOAK, 0.7);
  ctx.stroke();
  // Hem trim.
  ctx.strokeStyle = TRIM;
  ctx.lineWidth = Math.max(1, c * 0.03);
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.97, hem - c * 0.02);
  ctx.quadraticCurveTo(cx, hem + c * 0.03, cx + w * 0.97, hem - c * 0.02);
  ctx.stroke();

  // Armour: shoulder plates, broader with more defence.
  if (look.armour > 0) {
    const pr = c * (0.07 + Math.min(4, look.armour) * 0.015);
    ctx.fillStyle = '#aebccc';
    ctx.strokeStyle = '#3c4654';
    ctx.lineWidth = Math.max(1, c * 0.03);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + s * c * 0.15, top + c * 0.17, pr * 1.2, pr, s * 0.4, Math.PI, TAU);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Hood and the shadowed face inside it, eyes toward where you last moved.
  const hx = cx;
  const hy = top - c * 0.02;
  const hr = c * 0.16;
  ctx.beginPath();
  ctx.moveTo(hx, hy - hr * 1.35);
  ctx.bezierCurveTo(hx + hr * 1.25, hy - hr * 0.9, hx + hr * 1.2, hy + hr * 0.9, hx, hy + hr);
  ctx.bezierCurveTo(hx - hr * 1.2, hy + hr * 0.9, hx - hr * 1.25, hy - hr * 0.9, hx, hy - hr * 1.35);
  ctx.closePath();
  ctx.fillStyle = mix(CLOAK, '#1a2a40', 0.35);
  ctx.fill();
  ctx.strokeStyle = darken(CLOAK, 0.7);
  ctx.lineWidth = Math.max(1, c * 0.035);
  ctx.stroke();
  const fx = hx + look.facing.x * hr * 0.22;
  const fy = hy + hr * 0.12 + look.facing.y * hr * 0.12;
  ctx.fillStyle = '#0d1018';
  ctx.beginPath();
  ctx.ellipse(fx, fy, hr * 0.62, hr * 0.55, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = TRIM;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(fx + s * hr * 0.25 + look.facing.x * hr * 0.12, fy, Math.max(0.9, hr * 0.11), 0, TAU);
    ctx.fill();
  }

  // Lantern.
  const l = lanternAt(c, look);
  const lx = cx + l.x;
  const ly = cy + l.y;
  ctx.strokeStyle = '#3a2e1c';
  ctx.lineWidth = Math.max(1, c * 0.02);
  ctx.beginPath();
  ctx.moveTo(lx, ly - c * 0.09);
  ctx.lineTo(lx - (l.x > 0 ? c * 0.06 : -c * 0.06), ly - c * 0.13);
  ctx.stroke();
  ctx.fillStyle = '#4a3a22';
  ctx.fillRect(lx - c * 0.05, ly - c * 0.09, c * 0.1, c * 0.025);
  ctx.fillRect(lx - c * 0.05, ly + c * 0.055, c * 0.1, c * 0.025);
  ctx.fillStyle = LANTERN;
  ctx.fillRect(lx - c * 0.04, ly - c * 0.065, c * 0.08, c * 0.12);
}

export function playerGlow(ctx: Ctx, cx: number, cy: number, c: number, look: PlayerLook) {
  const l = lanternAt(c, look);
  const flick = look.still ? 1 : 0.9 + 0.1 * Math.sin(look.t * 13) * Math.sin(look.t * 7.3);
  glow(ctx, cx + l.x, cy + l.y, c * 0.55, LANTERN, 0.55 * flick);
  glow(ctx, cx, cy, c * 2.2, '#ffb45a', 0.06 * flick);
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

function itemIndex(it: Item): number {
  const k = it.key?.split(':')[1];
  return k ? Number(k) || 0 : 0;
}

export function drawItem(ctx: Ctx, cx: number, cy: number, c: number, it: Item, color: string, elementColor: string | null, t: number, still: boolean) {
  const bob = still ? 0 : Math.sin(t * 2 + it.id) * c * 0.025;
  shadow(ctx, cx, cy + c * 0.26, c * 0.2, c * 0.06, 0.32);
  const y = cy + bob;
  const s = c;
  ctx.lineJoin = 'round';
  const outline = (w = 0.035) => {
    ctx.lineWidth = Math.max(1, s * w);
    ctx.strokeStyle = darken(color, 0.7);
    ctx.stroke();
  };
  switch (it.kind) {
    case 'potion': {
      // Round flask, neck, cork, liquid with a highlight.
      ctx.beginPath();
      ctx.arc(cx, y + s * 0.07, s * 0.17, 0, TAU);
      ctx.fillStyle = 'rgba(230,240,255,0.25)';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = color;
      ctx.fillRect(cx - s * 0.2, y + s * 0.03 + Math.sin(t * 3 + it.id) * s * 0.01, s * 0.4, s * 0.3);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(cx, y + s * 0.07, s * 0.17, 0, TAU);
      outline();
      ctx.fillStyle = 'rgba(230,240,255,0.35)';
      ctx.fillRect(cx - s * 0.055, y - s * 0.18, s * 0.11, s * 0.12);
      ctx.strokeRect(cx - s * 0.055, y - s * 0.18, s * 0.11, s * 0.12);
      ctx.fillStyle = '#a07a4a';
      ctx.fillRect(cx - s * 0.065, y - s * 0.24, s * 0.13, s * 0.07);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(cx - s * 0.07, y + s * 0.01, s * 0.04, 0, TAU);
      ctx.fill();
      break;
    }
    case 'scroll': {
      // Bet 015: a parchment sheet with rolled ends and a few lines of writing.
      const w = s * 0.34;
      const h = s * 0.26;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.rect(cx - w / 2, y - h / 2, w, h);
      ctx.fill();
      outline();
      for (const ex of [cx - w / 2, cx + w / 2]) {
        ctx.beginPath();
        ctx.ellipse(ex, y, s * 0.045, h / 2 + s * 0.03, 0, 0, TAU);
        ctx.fillStyle = darken(color, 0.85);
        ctx.fill();
        outline(0.03);
      }
      ctx.strokeStyle = 'rgba(90,60,40,0.7)';
      ctx.lineWidth = Math.max(1, s * 0.02);
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.3, y + k * h * 0.25);
        ctx.lineTo(cx + w * (k === 1 ? 0.1 : 0.3), y + k * h * 0.25);
        ctx.stroke();
      }
      break;
    }
    case 'gold': {
      const coin = (x: number, yy: number) => {
        ctx.beginPath();
        ctx.ellipse(x, yy, s * 0.13, s * 0.06, 0, 0, TAU);
        ctx.fillStyle = darken(color, 0.25);
        ctx.fill();
        outline(0.025);
        ctx.beginPath();
        ctx.ellipse(x, yy - s * 0.02, s * 0.13, s * 0.06, 0, 0, TAU);
        ctx.fillStyle = color;
        ctx.fill();
        outline(0.025);
      };
      coin(cx - s * 0.09, y + s * 0.15);
      coin(cx + s * 0.1, y + s * 0.13);
      coin(cx - s * 0.09, y + s * 0.09);
      coin(cx + s * 0.1, y + s * 0.07);
      coin(cx, y + s * 0.02);
      coin(cx, y - s * 0.04);
      ctx.fillStyle = '#fff8d8';
      const tw = still ? 0.5 : (Math.sin(t * 2.5 + it.id) + 1) / 2;
      ctx.globalAlpha *= tw;
      ctx.beginPath();
      ctx.moveTo(cx + s * 0.05, y - s * 0.14);
      ctx.lineTo(cx + s * 0.065, y - s * 0.07);
      ctx.lineTo(cx + s * 0.08, y - s * 0.14);
      ctx.lineTo(cx + s * 0.065, y - s * 0.21);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha /= tw || 1;
      break;
    }
    case 'ammo': {
      ctx.lineCap = 'round';
      for (const k of [-1, 0, 1]) {
        const x = cx + k * s * 0.07;
        ctx.strokeStyle = '#8a6a3a';
        ctx.lineWidth = Math.max(1, s * 0.035);
        ctx.beginPath();
        ctx.moveTo(x - s * 0.06, y + s * 0.2);
        ctx.lineTo(x + s * 0.06, y - s * 0.16);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x + s * 0.09, y - s * 0.25);
        ctx.lineTo(x + s * 0.02, y - s * 0.15);
        ctx.lineTo(x + s * 0.1, y - s * 0.13);
        ctx.closePath();
        ctx.fill();
      }
      ctx.lineCap = 'butt';
      break;
    }
    case 'bow': {
      // Bet 017: a bent stave and its string on the diagonal (a sling is a short loop).
      const sling = it.key === 'bow:0';
      const r = s * (sling ? 0.13 : 0.24);
      ctx.save();
      ctx.translate(cx, y + s * 0.02);
      ctx.rotate(-Math.PI / 4);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.lineWidth = Math.max(1.5, s * 0.055);
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.beginPath();
      const ex = Math.cos(Math.PI * 0.42) * r;
      const ey = Math.sin(Math.PI * 0.42) * r;
      ctx.moveTo(ex, -ey);
      ctx.lineTo(sling ? -r * 0.6 : ex, sling ? 0 : ey);
      if (sling) ctx.lineTo(ex, ey);
      ctx.lineWidth = Math.max(1, s * 0.018);
      ctx.strokeStyle = '#eee6d2';
      ctx.stroke();
      if (it.key === 'bow:3') {
        ctx.fillStyle = darken(color, 0.4);
        ctx.fillRect(-s * 0.02, -s * 0.03, r * 1.1, s * 0.06);
      }
      ctx.lineCap = 'butt';
      ctx.restore();
      break;
    }
    case 'thrown': {
      // Bet 021: a fire flask is a round bottle with a red glow; darts and javelins are shafts with points.
      if (it.key === 'thrown:2') {
        ctx.beginPath();
        ctx.arc(cx, y + s * 0.06, s * 0.15, 0, TAU);
        ctx.fillStyle = '#ff7a3a';
        ctx.fill();
        ctx.strokeStyle = '#7a3a1a';
        ctx.lineWidth = Math.max(1, s * 0.025);
        ctx.stroke();
        ctx.fillStyle = '#c9b48a';
        ctx.fillRect(cx - s * 0.04, y - s * 0.2, s * 0.08, s * 0.12);
        break;
      }
      const jav = it.key === 'thrown:1';
      ctx.save();
      ctx.translate(cx, y + s * 0.02);
      ctx.rotate(-Math.PI / 4);
      const n = jav ? 1 : 3;
      for (let k = 0; k < n; k++) {
        const off = (k - (n - 1) / 2) * s * 0.09;
        const len = s * (jav ? 0.3 : 0.15);
        ctx.fillStyle = jav ? '#9a7a4a' : color;
        ctx.fillRect(-len, off - s * 0.015, len * 2, s * 0.03);
        ctx.beginPath();
        ctx.moveTo(len + s * 0.08, off);
        ctx.lineTo(len, off - s * 0.045);
        ctx.lineTo(len, off + s * 0.045);
        ctx.closePath();
        ctx.fillStyle = '#e8ecf2';
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'staff': {
      // Bet 018: a wooden staff on the diagonal, its tip a glowing orb in the bolt's colour.
      const orb = it.key === 'staff:0' ? '#ff9a4a' : it.key === 'staff:1' ? '#f4e46a' : '#8fd8ff';
      ctx.save();
      ctx.translate(cx, y + s * 0.04);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(-s * 0.025, -s * 0.26, s * 0.05, s * 0.5);
      ctx.beginPath();
      ctx.arc(0, -s * 0.28, s * 0.075, 0, TAU);
      ctx.fillStyle = orb;
      ctx.fill();
      ctx.strokeStyle = darken(orb, 0.5);
      ctx.lineWidth = Math.max(1, s * 0.02);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'weapon': {
      // A blade on the diagonal: heavier weapons are longer and broader.
      const atk = it.atk ?? 2;
      const len = s * (0.28 + atk * 0.022);
      const wid = s * (0.035 + atk * 0.004);
      ctx.save();
      ctx.translate(cx, y + s * 0.04);
      ctx.rotate(-Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-wid, -s * 0.04);
      ctx.lineTo(-wid, -len + wid * 2);
      ctx.lineTo(0, -len);
      ctx.lineTo(wid, -len + wid * 2);
      ctx.lineTo(wid, -s * 0.04);
      ctx.closePath();
      ctx.fillStyle = elementColor ? mix(color, elementColor, 0.6) : color;
      ctx.fill();
      outline(0.03);
      ctx.fillStyle = '#b08a4a';
      ctx.fillRect(-s * 0.11, -s * 0.06, s * 0.22, s * 0.05);
      ctx.fillStyle = '#6a4a2a';
      ctx.fillRect(-s * 0.025, -s * 0.01, s * 0.05, s * 0.14);
      ctx.restore();
      break;
    }
    case 'armor': {
      // A heater shield: bigger for more defence, with a boss.
      const def = it.def ?? 1;
      const w = s * (0.15 + def * 0.02);
      const h = w * 1.25;
      ctx.beginPath();
      ctx.moveTo(cx - w, y - h * 0.6);
      ctx.lineTo(cx + w, y - h * 0.6);
      ctx.lineTo(cx + w, y);
      ctx.quadraticCurveTo(cx + w * 0.8, y + h * 0.6, cx, y + h * 0.85);
      ctx.quadraticCurveTo(cx - w * 0.8, y + h * 0.6, cx - w, y);
      ctx.closePath();
      ctx.fillStyle = bodyFill(ctx, cx, y, w, color);
      ctx.fill();
      outline(0.035);
      ctx.fillStyle = lighten(color, 0.5);
      ctx.beginPath();
      ctx.arc(cx, y - h * 0.05, w * 0.28, 0, TAU);
      ctx.fill();
      break;
    }
    case 'food': {
      const i = itemIndex(it) % 3;
      if (i === 0) {
        // Round fruit with a leaf.
        ctx.beginPath();
        ctx.arc(cx, y + s * 0.05, s * 0.15, 0, TAU);
        ctx.fillStyle = bodyFill(ctx, cx, y + s * 0.05, s * 0.15, color);
        ctx.fill();
        outline();
        ctx.fillStyle = '#6fae55';
        ctx.beginPath();
        ctx.ellipse(cx + s * 0.06, y - s * 0.12, s * 0.07, s * 0.035, -0.5, 0, TAU);
        ctx.fill();
      } else if (i === 1) {
        // A loaf with scores.
        ctx.beginPath();
        ctx.ellipse(cx, y + s * 0.06, s * 0.2, s * 0.12, 0, 0, TAU);
        ctx.fillStyle = bodyFill(ctx, cx, y + s * 0.06, s * 0.2, color);
        ctx.fill();
        outline();
        ctx.strokeStyle = darken(color, 0.4);
        ctx.lineWidth = Math.max(1, s * 0.025);
        for (const k of [-1, 0, 1]) {
          ctx.beginPath();
          ctx.moveTo(cx + k * s * 0.08 - s * 0.03, y + s * 0.0);
          ctx.lineTo(cx + k * s * 0.08 + s * 0.03, y + s * 0.08);
          ctx.stroke();
        }
      } else {
        // A wedge.
        ctx.beginPath();
        ctx.moveTo(cx - s * 0.18, y + s * 0.15);
        ctx.lineTo(cx + s * 0.18, y + s * 0.15);
        ctx.lineTo(cx + s * 0.12, y - s * 0.1);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        outline();
        ctx.fillStyle = darken(color, 0.3);
        ctx.beginPath();
        ctx.arc(cx + s * 0.03, y + s * 0.07, s * 0.03, 0, TAU);
        ctx.fill();
      }
      break;
    }
  }
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Stairs: down is a stairwell into the dark, up is steps rising into light. */
export function drawStairs(ctx: Ctx, sx: number, sy: number, c: number, down: boolean, floor: string, edge: string) {
  const pad = c * 0.1;
  const w = c - pad * 2;
  const n = 4;
  if (down) {
    ctx.fillStyle = '#020204';
    ctx.fillRect(sx + pad, sy + pad, w, w);
    for (let k = 0; k < n; k++) {
      const h = w / n;
      const inset = k * c * 0.035;
      ctx.fillStyle = mix(lighten(floor, 0.25), '#020204', k / n);
      ctx.fillRect(sx + pad + inset, sy + pad + k * h, w - inset * 2, h * 0.62);
    }
    ctx.strokeStyle = edge;
    ctx.lineWidth = Math.max(1, c * 0.05);
    ctx.strokeRect(sx + pad, sy + pad, w, w);
  } else {
    for (let k = 0; k < n; k++) {
      const h = w / n;
      const inset = (n - 1 - k) * c * 0.04;
      ctx.fillStyle = mix(darken(floor, 0.3), lighten(floor, 0.5), 1 - k / n);
      ctx.fillRect(sx + pad + inset, sy + pad + k * h, w - inset * 2, h);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(sx + pad + inset, sy + pad + k * h + h * 0.75, w - inset * 2, h * 0.25);
    }
  }
}

export function drawHeart(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  const beat = still ? 1 : 1 + 0.08 * Math.max(0, Math.sin(t * 5)) ** 8 + 0.04 * Math.sin(t * 2.5);
  const s = c * 0.36 * beat;
  shadow(ctx, cx, cy + c * 0.32, c * 0.28);
  const y = cy - c * 0.02;
  ctx.beginPath();
  ctx.moveTo(cx, y + s * 0.85);
  ctx.bezierCurveTo(cx - s * 1.3, y, cx - s * 0.7, y - s * 1.0, cx, y - s * 0.4);
  ctx.bezierCurveTo(cx + s * 0.7, y - s * 1.0, cx + s * 1.3, y, cx, y + s * 0.85);
  ctx.closePath();
  ctx.fillStyle = bodyFill(ctx, cx, y, s, color);
  ctx.fill();
  ctx.strokeStyle = darken(color, 0.6);
  ctx.lineWidth = Math.max(1, c * 0.04);
  ctx.stroke();
  // Facets.
  ctx.strokeStyle = alpha(lighten(color, 0.5), 0.6);
  ctx.lineWidth = Math.max(1, c * 0.02);
  ctx.beginPath();
  ctx.moveTo(cx, y - s * 0.4);
  ctx.lineTo(cx, y + s * 0.85);
  ctx.moveTo(cx - s * 0.75, y - s * 0.25);
  ctx.lineTo(cx, y + s * 0.2);
  ctx.lineTo(cx + s * 0.75, y - s * 0.25);
  ctx.stroke();
}

export function drawShrine(ctx: Ctx, cx: number, cy: number, c: number, color: string, used: boolean, t: number, still: boolean) {
  shadow(ctx, cx, cy + c * 0.34, c * 0.3);
  // Pedestal.
  const stone = used ? '#4a4652' : '#6d6878';
  ctx.fillStyle = stone;
  ctx.beginPath();
  ctx.moveTo(cx - c * 0.26, cy + c * 0.36);
  ctx.lineTo(cx + c * 0.26, cy + c * 0.36);
  ctx.lineTo(cx + c * 0.17, cy + c * 0.12);
  ctx.lineTo(cx - c * 0.17, cy + c * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lighten(stone, 0.2);
  ctx.fillRect(cx - c * 0.21, cy + c * 0.07, c * 0.42, c * 0.07);
  ctx.fillStyle = darken(stone, 0.3);
  ctx.fillRect(cx - c * 0.26, cy + c * 0.33, c * 0.52, c * 0.04);
  // Floating orb.
  const bob = still || used ? 0 : Math.sin(t * 1.8) * c * 0.03;
  const oy = cy - c * 0.16 + bob;
  const r = c * 0.15;
  ctx.beginPath();
  ctx.arc(cx, oy, r, 0, TAU);
  ctx.fillStyle = used ? '#5a5466' : bodyFill(ctx, cx, oy, r, color);
  ctx.fill();
  ctx.strokeStyle = darken(color, 0.6);
  ctx.lineWidth = Math.max(1, c * 0.03);
  ctx.stroke();
  if (!used) {
    ctx.strokeStyle = alpha(lighten(color, 0.4), 0.7);
    ctx.beginPath();
    ctx.ellipse(cx, oy, r * 1.6, r * 0.45, still ? 0.3 : t * 0.7, 0, TAU);
    ctx.stroke();
  }
}

export function drawSchism(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  shadow(ctx, cx, cy + c * 0.34, c * 0.22);
  const turn = still ? 0.6 : Math.cos(t * 1.4);
  const bob = still ? 0 : Math.sin(t * 2) * c * 0.03;
  const y = cy - c * 0.05 + bob;
  const h = c * 0.36;
  const w = c * 0.2 * (0.35 + 0.65 * Math.abs(turn));
  ctx.beginPath();
  ctx.moveTo(cx, y - h);
  ctx.lineTo(cx + w, y - h * 0.15);
  ctx.lineTo(cx, y + h * 0.75);
  ctx.lineTo(cx - w, y - h * 0.15);
  ctx.closePath();
  const g = ctx.createLinearGradient(cx - w, y, cx + w, y);
  g.addColorStop(0, lighten(color, turn > 0 ? 0.5 : 0.1));
  g.addColorStop(1, darken(color, turn > 0 ? 0.3 : 0.05));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = darken(color, 0.55);
  ctx.lineWidth = Math.max(1, c * 0.03);
  ctx.stroke();
  ctx.strokeStyle = alpha('#ffffff', 0.5);
  ctx.beginPath();
  ctx.moveTo(cx, y - h);
  ctx.lineTo(cx + w * turn * 0.4, y - h * 0.15);
  ctx.lineTo(cx, y + h * 0.75);
  ctx.stroke();
}

export function drawMerchant(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  // A rug, a squat robed figure in a wide hat, a lamp of their own.
  ctx.fillStyle = '#6a2d3a';
  ctx.beginPath();
  ctx.ellipse(cx, cy + c * 0.28, c * 0.42, c * 0.13, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, c * 0.025);
  ctx.beginPath();
  ctx.ellipse(cx, cy + c * 0.28, c * 0.34, c * 0.09, 0, 0, TAU);
  ctx.stroke();
  const sway = still ? 0 : Math.sin(t * 1.5) * c * 0.01;
  ctx.fillStyle = '#7a5aa8';
  ctx.beginPath();
  ctx.moveTo(cx - c * 0.2, cy + c * 0.28);
  ctx.quadraticCurveTo(cx - c * 0.2, cy - c * 0.08, cx + sway, cy - c * 0.12);
  ctx.quadraticCurveTo(cx + c * 0.2, cy - c * 0.08, cx + c * 0.2, cy + c * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2a1d3a';
  ctx.lineWidth = Math.max(1, c * 0.03);
  ctx.stroke();
  ctx.fillStyle = '#0d1018';
  ctx.beginPath();
  ctx.arc(cx + sway, cy - c * 0.12, c * 0.1, 0, TAU);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx + sway, cy - c * 0.2, c * 0.24, c * 0.06, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + sway - c * 0.1, cy - c * 0.2);
  ctx.lineTo(cx + sway, cy - c * 0.38);
  ctx.lineTo(cx + sway + c * 0.1, cy - c * 0.2);
  ctx.fill();
  ctx.fillStyle = '#fff1c0';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + sway + s * c * 0.035, cy - c * 0.11, Math.max(0.8, c * 0.015), 0, TAU);
    ctx.fill();
  }
  // A coin held out.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx + c * 0.24, cy + c * 0.06, c * 0.06, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = darken(color, 0.6);
  ctx.stroke();
}

export function drawGrave(ctx: Ctx, cx: number, cy: number, c: number, color: string, looted: boolean) {
  shadow(ctx, cx, cy + c * 0.32, c * 0.24);
  if (looted) {
    ctx.fillStyle = '#3a2f26';
    ctx.beginPath();
    ctx.ellipse(cx, cy + c * 0.28, c * 0.28, c * 0.1, 0, 0, TAU);
    ctx.fill();
  }
  const w = c * 0.2;
  const top = cy - c * 0.28;
  const base = cy + c * 0.3;
  ctx.beginPath();
  ctx.moveTo(cx - w, base);
  ctx.lineTo(cx - w, top + w);
  ctx.arc(cx, top + w, w, Math.PI, 0);
  ctx.lineTo(cx + w, base);
  ctx.closePath();
  ctx.fillStyle = bodyFill(ctx, cx, cy, c * 0.3, looted ? darken(color, 0.45) : color);
  ctx.fill();
  ctx.strokeStyle = darken(color, 0.7);
  ctx.lineWidth = Math.max(1, c * 0.03);
  ctx.stroke();
  ctx.strokeStyle = darken(color, 0.5);
  ctx.beginPath();
  ctx.moveTo(cx, top + w * 0.6);
  ctx.lineTo(cx, top + w * 2.1);
  ctx.moveTo(cx - w * 0.5, top + w * 1.1);
  ctx.lineTo(cx + w * 0.5, top + w * 1.1);
  ctx.stroke();
}

/** Locked stairs (bet 008): the floor's key, a gold key with a slow bob. */
export function drawKey(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  const bob = still ? 0 : Math.sin(t * 2.2) * c * 0.03;
  shadow(ctx, cx, cy + c * 0.3, c * 0.2);
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, c * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-c * 0.18, 0, c * 0.12, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-c * 0.06, 0);
  ctx.lineTo(c * 0.3, 0);
  ctx.moveTo(c * 0.2, 0);
  ctx.lineTo(c * 0.2, c * 0.1);
  ctx.moveTo(c * 0.28, 0);
  ctx.lineTo(c * 0.28, c * 0.08);
  ctx.stroke();
  ctx.restore();
}

/** Locked stairs (bet 008): a padlock over the stairs until the key is found. */
export function drawLock(ctx: Ctx, sx: number, sy: number, c: number, color: string) {
  const w = c * 0.34;
  const h = c * 0.26;
  const x = sx + c / 2 - w / 2;
  const y = sy + c * 0.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, c * 0.06);
  ctx.beginPath();
  ctx.arc(sx + c / 2, y, w * 0.32, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1a1410';
  ctx.beginPath();
  ctx.arc(sx + c / 2, y + h * 0.42, Math.max(1, c * 0.035), 0, TAU);
  ctx.fill();
}

/** Hunted (bet 008): a red ring under the hunter and a mark over its head, so it reads as the one that follows you. */
export function drawHunterMark(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  const pulse = still ? 1 : 0.75 + 0.25 * Math.sin(t * 4);
  ctx.strokeStyle = alpha(color, 0.9 * pulse);
  ctx.lineWidth = Math.max(1.5, c * 0.06);
  ctx.beginPath();
  ctx.ellipse(cx, cy + c * 0.3, c * 0.36, c * 0.14, 0, 0, TAU);
  ctx.stroke();
  const y = cy - c * 0.52;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - c * 0.13, y - c * 0.1);
  ctx.lineTo(cx + c * 0.13, y - c * 0.1);
  ctx.lineTo(cx, y + c * 0.06);
  ctx.closePath();
  ctx.fill();
}

/**
 * Bet 017 slice 2: a goblin archer carries a small bow at its shoulder (top right), string and
 * nocked arrow, so it reads as one that shoots before it gets close. Drawn still: no pulse.
 */
export function drawArcherMark(ctx: Ctx, cx: number, cy: number, c: number, color: string) {
  const x = cx + c * 0.34;
  const y = cy - c * 0.3;
  const r = c * 0.2;
  const lw = Math.max(1.2, c * 0.05);
  ctx.lineCap = 'round';
  // Dark backing so the bow reads on any floor or foe colour.
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = lw + Math.max(1.5, c * 0.04);
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y, r, -Math.PI / 2.4, Math.PI / 2.4);
  ctx.stroke();
  // The bow's limb, an arc opening to the left.
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y, r, -Math.PI / 2.4, Math.PI / 2.4);
  ctx.stroke();
  // String and arrow.
  const tipY = r * Math.sin(Math.PI / 2.4);
  const sx = x - r * 0.35 + r * Math.cos(Math.PI / 2.4);
  ctx.strokeStyle = alpha('#f4ead2', 0.9);
  ctx.lineWidth = Math.max(0.8, c * 0.022);
  ctx.beginPath();
  ctx.moveTo(sx, y - tipY);
  ctx.lineTo(sx, y + tipY);
  ctx.moveTo(sx - r * 0.25, y);
  ctx.lineTo(x + r * 0.95, y);
  ctx.stroke();
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.moveTo(x + r * 1.15, y);
  ctx.lineTo(x + r * 0.8, y - r * 0.22);
  ctx.lineTo(x + r * 0.8, y + r * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.lineCap = 'butt';
}

/** Bet 010: a boss wears a crown and a gold ring, so it never reads as one of the crowd. */
export function drawBossMark(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  const pulse = still ? 1 : 0.8 + 0.2 * Math.sin(t * 3);
  ctx.strokeStyle = alpha(color, 0.85 * pulse);
  ctx.lineWidth = Math.max(1.5, c * 0.07);
  ctx.beginPath();
  ctx.ellipse(cx, cy + c * 0.3, c * 0.42, c * 0.16, 0, 0, TAU);
  ctx.stroke();
  const w = c * 0.36;
  const y = cy - c * 0.5;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, y + c * 0.12);
  ctx.lineTo(cx - w / 2, y);
  ctx.lineTo(cx - w / 4, y + c * 0.07);
  ctx.lineTo(cx, y - c * 0.04);
  ctx.lineTo(cx + w / 4, y + c * 0.07);
  ctx.lineTo(cx + w / 2, y);
  ctx.lineTo(cx + w / 2, y + c * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = Math.max(1, c * 0.03);
  ctx.strokeStyle = '#2a1d08';
  ctx.stroke();
}

/** Bet 011: a sparkle over a rare item. */
export function drawRareSparkle(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  const k = still ? 1 : 0.6 + 0.4 * Math.sin(t * 4);
  const r = c * 0.12 * k;
  const x = cx + c * 0.24;
  const y = cy - c * 0.22;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 2);
  ctx.lineTo(x + r * 0.5, y - r * 0.5);
  ctx.lineTo(x + r * 2, y);
  ctx.lineTo(x + r * 0.5, y + r * 0.5);
  ctx.lineTo(x, y + r * 2);
  ctx.lineTo(x - r * 0.5, y + r * 0.5);
  ctx.lineTo(x - r * 2, y);
  ctx.lineTo(x - r * 0.5, y - r * 0.5);
  ctx.closePath();
  ctx.fill();
}

/**
 * Bet 030: a fallen hero's things: a soft ring on the floor under the pile, so it reads as theirs
 * from across the room.
 */
export function drawFallenMark(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  const k = still ? 1 : 0.7 + 0.3 * Math.sin(t * 2);
  ctx.strokeStyle = alpha(color, 0.75 * k);
  ctx.lineWidth = Math.max(1.2, c * 0.06);
  ctx.beginPath();
  ctx.ellipse(cx, cy + c * 0.22, c * 0.4, c * 0.16, 0, 0, TAU);
  ctx.stroke();
}

/**
 * Bet 030: a looter carrying something: a small sack at its shoulder (top left), tied at the neck,
 * in `color` (the fallen colour when some of it was a fallen hero's).
 */
export function drawLootMark(ctx: Ctx, cx: number, cy: number, c: number, color: string) {
  const x = cx - c * 0.32;
  const y = cy - c * 0.26;
  const r = c * 0.13;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.3, r + Math.max(1, c * 0.03), 0, TAU);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y + r * 0.3, r, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.5, y - r * 0.9);
  ctx.lineTo(x + r * 0.5, y - r * 0.9);
  ctx.lineTo(x + r * 0.25, y - r * 0.4);
  ctx.lineTo(x - r * 0.25, y - r * 0.4);
  ctx.closePath();
  ctx.fill();
}

/** Bet 014: the quest relic, a gold chalice in a soft halo. */
export function drawRelic(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  const pulse = still ? 1 : 0.75 + 0.25 * Math.sin(t * 2.5);
  ctx.fillStyle = alpha(color, 0.22 * pulse);
  ctx.beginPath();
  ctx.arc(cx, cy, c * 0.46, 0, TAU);
  ctx.fill();
  const w = c * 0.44;
  const top = cy - c * 0.3;
  ctx.fillStyle = color;
  ctx.beginPath();
  // Cup
  ctx.moveTo(cx - w / 2, top);
  ctx.lineTo(cx + w / 2, top);
  ctx.quadraticCurveTo(cx + w / 2, cy + c * 0.05, cx, cy + c * 0.07);
  ctx.quadraticCurveTo(cx - w / 2, cy + c * 0.05, cx - w / 2, top);
  ctx.fill();
  // Stem and foot
  ctx.fillRect(cx - c * 0.04, cy + c * 0.05, c * 0.08, c * 0.16);
  ctx.beginPath();
  ctx.ellipse(cx, cy + c * 0.24, c * 0.17, c * 0.06, 0, 0, TAU);
  ctx.fill();
  // A glint
  ctx.fillStyle = alpha('#ffffff', 0.7 * pulse);
  ctx.fillRect(cx - w / 4, top + c * 0.05, c * 0.05, c * 0.12);
}

/** Bet 005: a portal, an upright swirl of light (it slowly turns unless `still`). */
export function drawPortal(ctx: Ctx, cx: number, cy: number, c: number, color: string, t: number, still: boolean) {
  const spin = still ? 0 : t * 1.6;
  const rx = c * 0.3;
  const ry = c * 0.44;
  ctx.fillStyle = alpha(color, 0.18);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.35, ry * 1.1, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = alpha('#0b0716', 0.85);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.lineWidth = Math.max(1, c * 0.07);
  for (let i = 0; i < 3; i++) {
    const k = 1 - i * 0.28;
    ctx.strokeStyle = alpha(color, 0.95 - i * 0.25);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * k, ry * k, 0, spin + i * 2.1, spin + i * 2.1 + TAU * 0.7);
    ctx.stroke();
  }
}
