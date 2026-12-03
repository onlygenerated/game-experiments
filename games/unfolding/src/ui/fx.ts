/**
 * Spell and hit effects for the map: missiles that fly along a path, rings,
 * and short-lived particles. Positions are in tile units (fractional), so
 * effects stay put on the map while the camera moves. Everything is drawn
 * additively over the lighting so it glows in the dark.
 */
import { alpha } from './art/color.ts';
import { glow } from './art/sprites.ts';

type Ctx = CanvasRenderingContext2D;
type Pt = { x: number; y: number };

export type MissileKind = 'arrow' | 'bolt' | 'foe';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Pull toward +y in tiles/s² (negative rises). */
  g: number;
  t0: number;
  life: number;
  size: number;
  color: string;
}

interface Missile {
  path: Pt[];
  kind: MissileKind;
  color: string;
  t0: number;
  dur: number;
  /** Last trail particle time, so trails emit at a steady rate. */
  emitted: number;
  landed: boolean;
}

interface Ring {
  x: number;
  y: number;
  t0: number;
  dur: number;
  r0: number;
  r1: number;
  color: string;
  width: number;
}

interface Sweep {
  x: number;
  y: number;
  t0: number;
  dur: number;
  color: string;
}

/** Phones get fewer particles; the look survives, the frame rate does too. */
const MAX_PARTICLES = 160;

export class Fx {
  private parts: Particle[] = [];
  private missiles: Missile[] = [];
  private rings: Ring[] = [];
  private sweeps: Sweep[] = [];
  /** A seeded-enough jitter so bursts don't look stamped. */
  private n = 1;

  private rand() {
    this.n = (this.n * 16807) % 2147483647;
    return this.n / 2147483647;
  }

  clear() {
    this.parts = [];
    this.missiles = [];
    this.rings = [];
    this.sweeps = [];
  }

  get busy(): boolean {
    return this.parts.length > 0 || this.missiles.length > 0 || this.rings.length > 0 || this.sweeps.length > 0;
  }

  /** How long a missile takes to fly a path, in ms. */
  static flight(kind: MissileKind, tiles: number): number {
    const per = kind === 'bolt' ? 32 : kind === 'arrow' ? 22 : 30;
    return Math.max(90, Math.min(260, tiles * per));
  }

  missile(from: Pt, path: Pt[], kind: MissileKind, color: string, delay = 0) {
    const pts = [from, ...path];
    const len = pts.reduce((s, p, i) => (i ? s + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);
    const now = performance.now() + delay;
    this.missiles.push({ path: pts, kind, color, t0: now, dur: Fx.flight(kind, len), emitted: now, landed: false });
  }

  burst(x: number, y: number, color: string, count: number, speed = 2.2, life = 380, size = 0.06, g = 0, delay = 0) {
    const now = performance.now() + delay;
    for (let i = 0; i < count; i++) {
      const a = this.rand() * Math.PI * 2;
      const v = speed * (0.35 + this.rand() * 0.65);
      this.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g, t0: now, life: life * (0.6 + this.rand() * 0.5), size: size * (0.6 + this.rand() * 0.7), color });
    }
  }

  /** Motes that drift upward from around a point: healing, a level-up. */
  rise(x: number, y: number, color: string, count: number, spread = 0.4, life = 900) {
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      this.push({
        x: x + (this.rand() - 0.5) * spread * 2,
        y: y + (this.rand() - 0.2) * spread,
        vx: (this.rand() - 0.5) * 0.3,
        vy: -0.6 - this.rand() * 0.9,
        g: 0,
        t0: now + this.rand() * 220,
        life: life * (0.6 + this.rand() * 0.5),
        size: 0.04 + this.rand() * 0.04,
        color,
      });
    }
  }

  ring(x: number, y: number, color: string, r0: number, r1: number, dur: number, width = 0.08, delay = 0) {
    this.rings.push({ x, y, t0: performance.now() + delay, dur, r0, r1, color, width });
  }

  /** A blade's arc swept all the way round a point: Cleave. */
  sweep(x: number, y: number, color: string) {
    this.sweeps.push({ x, y, t0: performance.now(), dur: 280, color });
  }

  private push(p: Particle) {
    if (this.parts.length >= MAX_PARTICLES) this.parts.shift();
    this.parts.push(p);
  }

  private pointAt(m: Missile, k: number): Pt {
    const pts = m.path;
    if (pts.length === 1) return pts[0];
    const segs = pts.length - 1;
    const f = Math.min(segs - 1e-6, k * segs);
    const i = Math.floor(f);
    const u = f - i;
    return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * u, y: pts[i].y + (pts[i + 1].y - pts[i].y) * u };
  }

  /**
   * Advance and draw. `sx`/`sy` turn tile coordinates (of a tile's centre
   * when given x + 0.5) into canvas pixels; c is the tile size.
   */
  draw(ctx: Ctx, now: number, sx: (x: number) => number, sy: (y: number) => number, c: number) {
    if (!this.busy) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Missiles: a glowing head and a fading tail, shedding sparks.
    this.missiles = this.missiles.filter((m) => {
      if (now < m.t0) return true;
      const k = Math.min(1, (now - m.t0) / m.dur);
      const head = this.pointAt(m, k);
      const tail = this.pointAt(m, Math.max(0, k - (m.kind === 'arrow' ? 0.18 : 0.3)));
      const X = sx(head.x + 0.5);
      const Y = sy(head.y + 0.5);
      const g = ctx.createLinearGradient(sx(tail.x + 0.5), sy(tail.y + 0.5), X, Y);
      g.addColorStop(0, alpha(m.color, 0));
      g.addColorStop(1, alpha(m.color, 0.9));
      ctx.strokeStyle = g;
      ctx.lineWidth = Math.max(2, c * (m.kind === 'bolt' ? 0.16 : 0.07));
      ctx.beginPath();
      ctx.moveTo(sx(tail.x + 0.5), sy(tail.y + 0.5));
      ctx.lineTo(X, Y);
      ctx.stroke();
      glow(ctx, X, Y, c * (m.kind === 'bolt' ? 0.75 : 0.4), m.color, 0.8);
      if (m.kind === 'bolt') {
        ctx.fillStyle = alpha('#ffffff', 0.9);
        ctx.beginPath();
        ctx.arc(X, Y, Math.max(2, c * 0.08), 0, Math.PI * 2);
        ctx.fill();
      }
      const every = m.kind === 'bolt' ? 14 : 30;
      while (m.emitted + every < now) {
        m.emitted += every;
        const at = this.pointAt(m, Math.min(1, (m.emitted - m.t0) / m.dur));
        this.push({ x: at.x, y: at.y, vx: (this.rand() - 0.5) * 0.8, vy: (this.rand() - 0.5) * 0.8, g: 0, t0: m.emitted, life: m.kind === 'bolt' ? 360 : 240, size: m.kind === 'bolt' ? 0.09 : 0.045, color: m.color });
      }
      if (k >= 1 && !m.landed) {
        m.landed = true;
        const end = m.path[m.path.length - 1];
        this.burst(end.x, end.y, m.color, m.kind === 'bolt' ? 16 : 8, m.kind === 'bolt' ? 2.6 : 1.8);
        if (m.kind === 'bolt') this.ring(end.x, end.y, m.color, 0.1, 0.7, 260, 0.06);
      }
      return k < 1;
    });

    // Rings: expanding, thinning circles.
    this.rings = this.rings.filter((r) => {
      if (now < r.t0) return true;
      const k = (now - r.t0) / r.dur;
      if (k >= 1) return false;
      const e = 1 - (1 - k) * (1 - k);
      ctx.strokeStyle = alpha(r.color, 0.85 * (1 - k));
      ctx.lineWidth = Math.max(1.5, c * r.width * (1 - k * 0.6));
      ctx.beginPath();
      ctx.arc(sx(r.x + 0.5), sy(r.y + 0.5), c * (r.r0 + (r.r1 - r.r0) * e), 0, Math.PI * 2);
      ctx.stroke();
      return true;
    });

    // Sweeps: a bright crescent turning once around the hero.
    this.sweeps = this.sweeps.filter((s) => {
      const k = (now - s.t0) / s.dur;
      if (k >= 1) return false;
      const X = sx(s.x + 0.5);
      const Y = sy(s.y + 0.5);
      const a = -Math.PI / 2 + k * Math.PI * 2;
      ctx.strokeStyle = alpha(s.color, 0.9 * (1 - k * 0.7));
      ctx.lineWidth = Math.max(3, c * 0.14);
      ctx.beginPath();
      ctx.arc(X, Y, c * 0.95, a - 1.3, a);
      ctx.stroke();
      ctx.strokeStyle = alpha('#ffffff', 0.6 * (1 - k));
      ctx.lineWidth = Math.max(1.5, c * 0.05);
      ctx.beginPath();
      ctx.arc(X, Y, c * 0.95, a - 0.5, a);
      ctx.stroke();
      return true;
    });

    // Particles.
    let last = '';
    this.parts = this.parts.filter((p) => {
      const age = now - p.t0;
      if (age < 0) return true;
      if (age > p.life) return false;
      const s = age / 1000;
      const k = age / p.life;
      const x = p.x + p.vx * s * (1 - k * 0.5);
      const y = p.y + p.vy * s * (1 - k * 0.5) + 0.5 * p.g * s * s;
      const a = (1 - k) * (k < 0.1 ? k / 0.1 : 1);
      const key = `${p.color}${a.toFixed(2)}`;
      if (key !== last) {
        ctx.fillStyle = alpha(p.color, a);
        last = key;
      }
      const r = Math.max(1, c * p.size * (1 - k * 0.4));
      ctx.fillRect(sx(x + 0.5) - r, sy(y + 0.5) - r, r * 2, r * 2);
      return true;
    });
    ctx.restore();
  }
}
