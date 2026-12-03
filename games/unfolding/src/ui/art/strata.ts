/**
 * Floor variety by depth: every few depths the dungeon changes its stone and
 * what lies about. A stratum tints the premise's palette and adds props
 * (moss, bones, crystals, embers, puddles). Purely cosmetic: nothing here
 * touches the rules.
 */
import { alpha, darken, lighten, mix } from './color.ts';
import type { Palette } from './tiles.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export type PropKind = 'moss' | 'mushroom' | 'bones' | 'skull' | 'web' | 'crystal' | 'ash' | 'ember' | 'puddle' | 'chain';

export interface Stratum {
  name: string;
  /** Colour mixed into floors and walls, and how strongly. */
  tint: string;
  amount: number;
  /** Props on plain floor, picked by a fixed hash. */
  props: PropKind[];
  /** Fraction of plain floor tiles that carry a prop. */
  density: number;
  /** What grows or hangs on wall faces. */
  wallProp: 'moss' | 'web' | 'crystal' | 'drip' | null;
  /** The colour of the stratum's props. */
  accent: string;
  /** Props that give off light, and its colour. */
  light: string | null;
}

const STRATA: Stratum[] = [
  { name: 'Upper halls', tint: '#000000', amount: 0, props: ['chain', 'bones'], density: 0.02, wallProp: null, accent: '#b9b0a0', light: null },
  { name: 'Mossy cellars', tint: '#3f6b3a', amount: 0.2, props: ['moss', 'moss', 'mushroom'], density: 0.09, wallProp: 'moss', accent: '#7fbf5f', light: '#9be37a' },
  { name: 'Ossuary', tint: '#8a7a5c', amount: 0.16, props: ['bones', 'skull', 'web', 'bones'], density: 0.08, wallProp: 'web', accent: '#e6dcc4', light: null },
  { name: 'Crystal grotto', tint: '#4a4f8f', amount: 0.24, props: ['crystal', 'crystal', 'puddle'], density: 0.07, wallProp: 'crystal', accent: '#8fd8ff', light: '#7ec8ff' },
  { name: 'Ember deeps', tint: '#7a2f1f', amount: 0.22, props: ['ash', 'ember', 'ash', 'bones'], density: 0.08, wallProp: 'drip', accent: '#ff8a3d', light: '#ff7a33' },
  { name: 'Drowned vaults', tint: '#1f5f66', amount: 0.22, props: ['puddle', 'puddle', 'moss', 'chain'], density: 0.09, wallProp: 'drip', accent: '#6fd3d0', light: null },
];

/** How many depths share a stratum. */
export const STRATUM_DEPTHS = 3;

export function stratumIndex(depth: number): number {
  const band = Math.floor(Math.max(0, depth - 1) / STRATUM_DEPTHS);
  // After the last stratum, cycle through the deeper ones again.
  return band < STRATA.length ? band : 1 + ((band - 1) % (STRATA.length - 1));
}

export function stratum(depth: number): Stratum {
  return STRATA[stratumIndex(depth)];
}

const tinted = new WeakMap<Palette, Map<number, Palette>>();

/** The premise palette with this stratum's tint worked into the stone. Deeper bands also darken a touch. */
export function strataPalette(P: Palette, depth: number): Palette {
  const k = stratumIndex(depth);
  let m = tinted.get(P);
  if (!m) tinted.set(P, (m = new Map()));
  let out = m.get(k);
  if (out) return out;
  const s = STRATA[k];
  const band = Math.floor(Math.max(0, depth - 1) / STRATUM_DEPTHS);
  const dim = Math.min(0.18, band * 0.025);
  const t = (c: string, a = 1) => darken(mix(c, s.tint, s.amount * a), dim);
  out = {
    floor: t(P.floor),
    floorAlt: t(P.floorAlt),
    grout: t(P.grout, 0.6),
    wallTop: t(P.wallTop, 0.8),
    wallFace: t(P.wallFace),
    mortar: t(P.mortar, 0.6),
    rim: t(P.rim, 0.5),
    rock: t(P.rock, 0.5),
    decor: P.decor.map((d) => (s.amount ? mix(d, s.accent, 0.35) : d)),
  };
  m.set(k, out);
  return out;
}

/** A prop on plain floor. (sx, sy): the tile's corner; h, h2: its fixed hashes. */
export function drawProp(ctx: Ctx, kind: PropKind, sx: number, sy: number, c: number, s: Stratum, h: number, h2: number, t: number, still: boolean) {
  const x = sx + c * (0.28 + h2 * 0.44);
  const y = sy + c * (0.35 + ((h * 17) % 1) * 0.35);
  const lw = Math.max(1, c * 0.045);
  ctx.lineCap = 'round';
  switch (kind) {
    case 'moss': {
      ctx.fillStyle = alpha(s.accent, 0.32);
      for (let n = 0; n < 4; n++) {
        const a = h * 9 + n * 1.7;
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * c * 0.12, y + Math.sin(a) * c * 0.08, c * (0.13 - n * 0.02), c * (0.08 - n * 0.01), a, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = alpha(lighten(s.accent, 0.3), 0.45);
      ctx.beginPath();
      ctx.arc(x + c * 0.05, y - c * 0.03, c * 0.03, 0, TAU);
      ctx.arc(x - c * 0.08, y + c * 0.04, c * 0.025, 0, TAU);
      ctx.fill();
      break;
    }
    case 'mushroom': {
      for (const [ox, sz] of [[0, 1], [c * 0.1, 0.7], [-c * 0.09, 0.55]] as const) {
        const r = c * 0.07 * sz;
        ctx.fillStyle = '#d8cdb4';
        ctx.fillRect(x + ox - r * 0.25, y - r * 0.2, r * 0.5, r * 1.3);
        ctx.fillStyle = s.light ?? s.accent;
        ctx.beginPath();
        ctx.ellipse(x + ox, y - r * 0.2, r, r * 0.6, 0, Math.PI, TAU);
        ctx.fill();
      }
      break;
    }
    case 'bones': {
      ctx.strokeStyle = alpha(s.accent, 0.8);
      ctx.lineWidth = Math.max(1.2, c * 0.05);
      const a = h * TAU;
      for (const k of [0, 1]) {
        const b = a + k * 1.9;
        const len = c * (0.13 - k * 0.03);
        const x0 = x - Math.cos(b) * len;
        const y0 = y - Math.sin(b) * len * 0.6;
        const x1 = x + Math.cos(b) * len;
        const y1 = y + Math.sin(b) * len * 0.6;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.fillStyle = alpha(s.accent, 0.85);
        for (const [px, py] of [[x0, y0], [x1, y1]]) {
          ctx.beginPath();
          ctx.arc(px, py, lw * 0.9, 0, TAU);
          ctx.fill();
        }
      }
      break;
    }
    case 'skull': {
      const r = c * 0.09;
      ctx.fillStyle = alpha(s.accent, 0.85);
      ctx.beginPath();
      ctx.arc(x, y, r, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(x + r * 0.6, y + r * 0.9);
      ctx.lineTo(x - r * 0.6, y + r * 0.9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(20,14,10,0.85)';
      ctx.beginPath();
      ctx.arc(x - r * 0.38, y + r * 0.1, r * 0.24, 0, TAU);
      ctx.arc(x + r * 0.38, y + r * 0.1, r * 0.24, 0, TAU);
      ctx.fill();
      break;
    }
    case 'web': {
      // A cobweb in the tile's upper-left corner.
      const R = c * 0.42;
      ctx.strokeStyle = alpha('#e8e4da', 0.22);
      ctx.lineWidth = Math.max(0.8, c * 0.02);
      ctx.beginPath();
      for (let n = 0; n <= 4; n++) {
        const a = (n / 4) * (Math.PI / 2);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(a) * R, sy + Math.sin(a) * R);
      }
      for (const f of [0.35, 0.65, 0.95]) {
        for (let n = 0; n < 4; n++) {
          const a0 = (n / 4) * (Math.PI / 2);
          const a1 = ((n + 1) / 4) * (Math.PI / 2);
          ctx.moveTo(sx + Math.cos(a0) * R * f, sy + Math.sin(a0) * R * f);
          ctx.quadraticCurveTo(sx + Math.cos((a0 + a1) / 2) * R * f * 0.8, sy + Math.sin((a0 + a1) / 2) * R * f * 0.8, sx + Math.cos(a1) * R * f, sy + Math.sin(a1) * R * f);
        }
      }
      ctx.stroke();
      break;
    }
    case 'crystal': {
      const base = s.light ?? s.accent;
      const shards: [number, number, number][] = [[0, 0.26, 0], [c * 0.08, 0.17, 0.35], [-c * 0.08, 0.14, -0.4]];
      for (const [ox, hgt, lean] of shards) {
        const H = c * hgt;
        const W = c * 0.05;
        const bx = x + ox;
        const by = y + c * 0.08;
        ctx.fillStyle = mix(base, '#1a1f3a', 0.35);
        ctx.beginPath();
        ctx.moveTo(bx - W, by);
        ctx.lineTo(bx - W * 0.6 + lean * H * 0.3, by - H * 0.75);
        ctx.lineTo(bx + lean * H * 0.4, by - H);
        ctx.lineTo(bx + W * 0.6 + lean * H * 0.3, by - H * 0.75);
        ctx.lineTo(bx + W, by);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = alpha(lighten(base, 0.5), 0.8);
        ctx.beginPath();
        ctx.moveTo(bx - W * 0.2, by);
        ctx.lineTo(bx + lean * H * 0.4, by - H);
        ctx.lineTo(bx + W * 0.5 + lean * H * 0.3, by - H * 0.75);
        ctx.lineTo(bx + W * 0.5, by);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'ash': {
      ctx.fillStyle = 'rgba(30,22,20,0.45)';
      ctx.beginPath();
      ctx.ellipse(x, y, c * 0.2, c * 0.1, h * 3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(160,150,140,0.25)';
      for (let n = 0; n < 4; n++) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(h * 20 + n * 2) * c * 0.12, y + Math.sin(h * 20 + n * 2) * c * 0.06, Math.max(0.8, c * 0.02), 0, TAU);
        ctx.fill();
      }
      break;
    }
    case 'ember': {
      const pulse = still ? 0.8 : 0.6 + 0.4 * Math.sin(t * 2.3 + h * 11);
      ctx.fillStyle = 'rgba(25,14,10,0.6)';
      ctx.beginPath();
      ctx.ellipse(x, y, c * 0.11, c * 0.07, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = alpha(s.accent, 0.55 + 0.4 * pulse);
      for (let n = 0; n < 3; n++) {
        ctx.beginPath();
        ctx.arc(x + (n - 1) * c * 0.05, y + ((n * 7) % 3 - 1) * c * 0.02, Math.max(1, c * 0.025), 0, TAU);
        ctx.fill();
      }
      break;
    }
    case 'puddle': {
      ctx.fillStyle = alpha(mix(s.accent, '#0b1418', 0.6), 0.55);
      ctx.beginPath();
      ctx.ellipse(x, y + c * 0.05, c * (0.18 + h * 0.08), c * (0.09 + h2 * 0.04), h * 0.6, 0, TAU);
      ctx.fill();
      // A ripple now and then.
      const rk = still ? 0.5 : ((t * 0.5 + h * 7) % 2.2) / 2.2;
      if (rk < 1) {
        ctx.strokeStyle = alpha(lighten(s.accent, 0.4), 0.35 * (1 - rk));
        ctx.lineWidth = Math.max(0.8, c * 0.02);
        ctx.beginPath();
        ctx.ellipse(x, y + c * 0.05, c * 0.15 * rk + 1, c * 0.07 * rk + 0.5, h * 0.6, 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = alpha('#ffffff', 0.12);
      ctx.beginPath();
      ctx.ellipse(x - c * 0.05, y + c * 0.02, c * 0.05, c * 0.015, 0, 0, TAU);
      ctx.fill();
      break;
    }
    case 'chain': {
      ctx.strokeStyle = alpha(s.accent, 0.6);
      ctx.lineWidth = Math.max(1, c * 0.03);
      for (let n = 0; n < 4; n++) {
        ctx.beginPath();
        ctx.ellipse(x - c * 0.12 + n * c * 0.075, y + Math.sin(n * 1.3 + h * 5) * c * 0.03, c * 0.045, c * 0.03, n % 2 ? 0 : Math.PI / 2, 0, TAU);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.lineCap = 'butt';
}

/** Growth on a wall's front face: moss hanging over the bricks, a web in the corner, crystals in the mortar, damp streaks. */
export function drawWallProp(ctx: Ctx, sx: number, sy: number, c: number, s: Stratum, h: number) {
  if (!s.wallProp) return;
  const top = sy + c * 0.38;
  switch (s.wallProp) {
    case 'moss': {
      ctx.fillStyle = alpha(s.accent, 0.4);
      ctx.beginPath();
      ctx.moveTo(sx, top);
      const n = 5;
      for (let k = 0; k <= n; k++) {
        const x = sx + (k / n) * c;
        const len = c * (0.06 + ((h * (k + 3) * 7.3) % 1) * 0.22);
        ctx.lineTo(x - c * 0.05, top + len);
        ctx.lineTo(x, top + len * 0.4);
      }
      ctx.lineTo(sx + c, top);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'web':
      drawProp(ctx, 'web', sx, top, c * 0.8, s, h, h, 0, true);
      break;
    case 'crystal': {
      ctx.fillStyle = alpha(s.light ?? s.accent, 0.75);
      const x = sx + c * (0.2 + h * 0.6);
      const y = top + c * 0.35;
      ctx.beginPath();
      ctx.moveTo(x, y - c * 0.12);
      ctx.lineTo(x + c * 0.05, y);
      ctx.lineTo(x, y + c * 0.06);
      ctx.lineTo(x - c * 0.05, y);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'drip': {
      ctx.fillStyle = alpha(mix(s.accent, '#000000', 0.5), 0.35);
      const x = sx + c * (0.15 + h * 0.7);
      ctx.fillRect(x, top, Math.max(1, c * 0.05), c * (0.3 + h * 0.25));
      break;
    }
  }
}
