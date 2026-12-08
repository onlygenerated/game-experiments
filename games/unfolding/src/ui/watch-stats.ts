/**
 * Watch mode's live stats (idea I-04): a small card over the map's top-left
 * corner that tells you at a glance how the hero is doing under your Orders.
 *
 * - Health: a sparkline of HP (as a share of max) over the last WINDOW turns,
 *   with the average beside it.
 * - Damage: dealt vs taken per turn over the same window, as two bars.
 * - Pack: how many of the pack's slots are filled.
 *
 * Worked out in the UI by comparing state before and after each action (the
 * same way the floating numbers are), so the engine needs no new hooks.
 */
import { INVENTORY_CAP, type Game } from '../engine/game.ts';

/** How many turns the rolling numbers look back over. */
export const WINDOW = 40;

interface Sample {
  /** HP as a share of max, 0..1. */
  hp: number;
  dealt: number;
  taken: number;
}

export class WatchStats {
  samples: Sample[] = [];
  /** Which run the samples belong to (a new heir starts fresh). */
  private game: Game | null = null;

  /** Record one action's outcome. `foesBefore` is each foe's HP before the action. */
  record(game: Game, before: { hp: number; depth: number }, foesBefore: Map<number, { hp: number }>) {
    if (game !== this.game) {
      this.game = game;
      this.samples = [];
    }
    const p = game.run.player;
    let dealt = 0;
    // Changing floors swaps the whole monster list, so foes "vanish" without being hurt.
    if (game.run.depth === before.depth) {
      const alive = new Map(game.run.monsters.map((m) => [m.id, m.hp]));
      for (const [id, was] of foesBefore) {
        const now = alive.get(id);
        dealt += now === undefined ? was.hp : Math.max(0, was.hp - now);
      }
    }
    const taken = Math.max(0, before.hp - p.hp);
    const max = Math.max(1, game.stats.maxHp);
    this.samples.push({ hp: Math.max(0, Math.min(1, p.hp / max)), dealt, taken });
    if (this.samples.length > WINDOW) this.samples.splice(0, this.samples.length - WINDOW);
  }

  reset() {
    this.samples = [];
    this.game = null;
  }

  /** Rolling averages over the window. */
  summary() {
    const n = this.samples.length;
    if (!n) return { n, hp: 0, dealt: 0, taken: 0 };
    let hp = 0;
    let dealt = 0;
    let taken = 0;
    for (const s of this.samples) {
      hp += s.hp;
      dealt += s.dealt;
      taken += s.taken;
    }
    return { n, hp: hp / n, dealt: dealt / n, taken: taken / n };
  }
}

/** Green when healthy, amber when worn, red when in danger. */
function tone(share: number): string {
  return share >= 0.6 ? 'good' : share >= 0.3 ? 'warn' : 'bad';
}

const fmt = (v: number) => (v >= 10 ? v.toFixed(0) : v.toFixed(1));

/** The sparkline's path: HP share over the window, newest at the right. */
function sparkPath(samples: Sample[], w: number, h: number): { line: string; area: string } {
  const pts = samples.length === 1 ? [samples[0], samples[0]] : samples;
  const step = w / Math.max(1, WINDOW - 1);
  const x0 = w - (pts.length - 1) * step;
  const xy = pts.map((s, i) => `${(x0 + i * step).toFixed(1)},${(h - 1 - s.hp * (h - 2)).toFixed(1)}`);
  const line = `M${xy.join('L')}`;
  return { line, area: `${line}L${w},${h}L${x0.toFixed(1)},${h}Z` };
}

/** Whether the card is shown large (saved per browser). */
const BIG_KEY = 'unfolding.statsBig';
export function loadStatsBig(): boolean {
  try {
    return localStorage.getItem(BIG_KEY) === '1';
  } catch {
    return false;
  }
}
export function saveStatsBig(on: boolean) {
  try {
    localStorage.setItem(BIG_KEY, on ? '1' : '0');
  } catch {
    /* private mode: the size just isn't remembered */
  }
}

/**
 * The card's contents. Small: three rows of glyph, graphic and number. Large
 * (tap the card): wider graphics, bigger numbers and a word under each row.
 */
export function watchStatsHTML(game: Game, stats: WatchStats, big = false): string {
  const s = stats.summary();
  const p = game.run.player;
  const max = Math.max(1, game.stats.maxHp);
  const now = Math.max(0, Math.min(1, p.hp / max));
  const W = big ? 180 : 110;
  const H = big ? 44 : 26;
  const spark = stats.samples.length ? sparkPath(stats.samples, W, H) : null;
  const dangerY = (H - 1 - 0.3 * (H - 2)).toFixed(1);
  const avg = s.n ? s.hp : now;
  const note = (t: string) => (big ? `<small class="ws-note">${t}</small>` : '');
  const hpRow = `<div class="ws-row" title="Health: average over the last ${s.n} turns (now ${p.hp}/${max})">
      <span class="ws-ico ws-hp">♥</span>
      <svg class="ws-spark ${tone(now)}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
        <line x1="0" x2="${W}" y1="${dangerY}" y2="${dangerY}" class="ws-danger"/>
        ${spark ? `<path d="${spark.area}" class="ws-area"/><path d="${spark.line}" class="ws-line"/>` : ''}
      </svg>
      <b class="ws-num ${tone(avg)}">${Math.round(avg * 100)}%</b>
      ${note(`Health, last ${WINDOW} turns · now ${p.hp}/${max}`)}
    </div>`;
  // Dealt vs taken share one scale, so the longer bar is who's winning.
  const top = Math.max(s.dealt, s.taken, 0.5);
  const bar = (v: number, cls: string) => `<i class="ws-bar ${cls}"><i style="width:${((v / top) * 100).toFixed(0)}%"></i></i>`;
  const dmgRow = `<div class="ws-row ws-dmg" title="Damage per turn over the last ${s.n} turns: dealt (top) and taken (bottom)">
      <span class="ws-ico">⚔</span>
      <span class="ws-bars">${bar(s.dealt, 'out')}${bar(s.taken, 'in')}</span>
      <span class="ws-pair"><b class="out">${fmt(s.dealt)}</b><b class="in">${fmt(s.taken)}</b></span>
      ${note('Damage per turn: <span class="out">dealt</span> · <span class="in">taken</span>')}
    </div>`;
  const used = p.inventory.length;
  const cells = Array.from({ length: INVENTORY_CAP }, (_, i) => `<i${i < used ? ' class="on"' : ''}></i>`).join('');
  const packRow = `<div class="ws-row" title="Pack: ${used} of ${INVENTORY_CAP} slots filled">
      <span class="ws-ico">▣</span>
      <span class="ws-pack${used >= INVENTORY_CAP ? ' full' : ''}">${cells}</span>
      <b class="ws-num">${used}/${INVENTORY_CAP}</b>
      ${note('Pack slots filled')}
    </div>`;
  const toggle = `<span class="ws-toggle" aria-hidden="true">${big ? '−' : '+'}</span>`;
  return toggle + hpRow + dmgRow + packRow;
}
