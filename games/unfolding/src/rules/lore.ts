/**
 * Bet 026 slice 2 (I-26): a world's hidden scales become known as heroes explore it.
 *
 * Knowledge belongs to the world (`World.lore`), so every hero sent there adds to it. Each
 * scale collects credits (BALANCE.lore): a new floor reached from floor 2 down, more for the
 * scales the hero's character cares about (they read those faster), and every level gained.
 * Until a scale has enough, it shows as a range around its real value that narrows with each
 * credit; where the real value sits inside the range is fixed per world, so the range doesn't
 * give it away by being centred on it.
 */
import { BALANCE } from '../engine/balance.ts';
import { hashSeed, Rng } from '../engine/rng.ts';
import { CHARACTERS, type CharacterId } from './characters.ts';
import { SCALE_IDS, type ScaleId, type WorldModel } from './world-model.ts';

const L = BALANCE.lore;

export type Lore = Partial<Record<ScaleId, number>>;

/** The scales a character likes or dislikes: they learn these faster. */
export function ownScales(id: CharacterId | undefined): ScaleId[] {
  if (!id) return [];
  const c = CHARACTERS[id];
  return [...new Set([...c.likes, ...c.dislikes].map((p) => p.scale))];
}

export const isKnown = (lore: Lore | undefined, s: ScaleId) => (lore?.[s] ?? 0) >= L.need;

/** Add credits; returns the scales that became known just now. */
function credit(lore: Lore, add: (s: ScaleId) => number): ScaleId[] {
  const now: ScaleId[] = [];
  for (const s of SCALE_IDS) {
    const before = lore[s] ?? 0;
    const after = Math.min(L.need, before + add(s));
    if (after !== before) lore[s] = after;
    if (before < L.need && after >= L.need) now.push(s);
  }
  return now;
}

/** A hero reached a new floor (from floor 2 down). */
export function learnFloor(lore: Lore, character: CharacterId | undefined): ScaleId[] {
  const own = new Set(ownScales(character));
  return credit(lore, (s) => L.floor + (own.has(s) ? L.own : 0));
}

/** A hero gained a level. */
export function learnLevel(lore: Lore): ScaleId[] {
  return credit(lore, () => L.levelUp);
}

/** What is known of one scale: nothing yet, a range, or its value. */
export type ScaleKnowledge =
  | { scale: ScaleId; state: 'unknown' }
  | { scale: ScaleId; state: 'range'; lo: number; hi: number; progress: number }
  | { scale: ScaleId; state: 'known'; value: number };

/** Every scale as the hero's side knows it. */
export function loreView(m: WorldModel, lore: Lore | undefined, seed: number): ScaleKnowledge[] {
  return SCALE_IDS.map((s) => {
    const c = lore?.[s] ?? 0;
    const v = m.scales[s];
    if (c >= L.need) return { scale: s, state: 'known', value: v };
    if (c <= 0) return { scale: s, state: 'unknown' };
    const progress = c / L.need;
    const width = 100 * (1 - progress);
    const at = new Rng(hashSeed(seed, 'lore', s)).next();
    const lo = Math.max(0, Math.round(v - at * width));
    const hi = Math.min(100, Math.round(v + (1 - at) * width));
    return { scale: s, state: 'range', lo, hi, progress };
  });
}
