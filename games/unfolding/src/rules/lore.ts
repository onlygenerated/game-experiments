/**
 * Bet 026 (I-26): a world's hidden scales become known as heroes run into things.
 *
 * Knowledge belongs to the world (`World.lore`), so every hero sent there adds to it. Each
 * scale collects credits from the things that show it (BALANCE.lore.teach): monsters seen and
 * fought teach Density, Aggression and Toughness; items seen teach Abundance and their own kind;
 * hunger teaches Appetite; new floors teach Ramp and Light; levels teach everything. The hero's
 * character learns the scales they care about faster. Until a scale has enough, it shows as a
 * range around its real value that narrows with each credit; where the real value sits inside
 * the range is fixed per world, so the range doesn't give it away by being centred on it.
 */
import { BALANCE } from '../engine/balance.ts';
import { hashSeed, Rng } from '../engine/rng.ts';
import { CHARACTERS, fitOf, type CharacterId, type Fit } from './characters.ts';
import { storyOf } from './story.ts';
import type { World } from '../engine/types.ts';
import { SCALE_IDS, type ScaleId, type WorldModel } from './world-model.ts';

const L = BALANCE.lore;

export type Lore = Partial<Record<ScaleId, number>>;
/** Something a hero ran into that teaches some scales. */
export type LoreSignal = keyof typeof L.teach;

/** Which signals teach each scale (for the words under the list). */
export function teachersOf(s: ScaleId): LoreSignal[] {
  return (Object.keys(L.teach) as LoreSignal[]).filter((k) => k !== 'level' && s in L.teach[k]);
}

/** The scales a character likes or dislikes: they learn these faster. */
export function ownScales(id: CharacterId | undefined): ScaleId[] {
  if (!id) return [];
  const c = CHARACTERS[id];
  return [...new Set([...c.likes, ...c.dislikes].map((p) => p.scale))];
}

export const isKnown = (lore: Lore | undefined, s: ScaleId) => (lore?.[s] ?? 0) >= L.need - 1e-9;

/**
 * The hero ran into something (`times` of it): add its credits, faster for the character's own
 * scales. Returns the scales that became known just now.
 */
export function learn(lore: Lore, signal: LoreSignal, character?: CharacterId, times = 1): ScaleId[] {
  const own = new Set(ownScales(character));
  const teach = L.teach[signal] as Partial<Record<ScaleId, number>>;
  const now: ScaleId[] = [];
  for (const s of SCALE_IDS) {
    const per = teach[s];
    if (!per) continue;
    const before = lore[s] ?? 0;
    if (before >= L.need) continue;
    // Round to hundredths so many small credits add up exactly.
    const after = Math.min(L.need, Math.round((before + per * times * (own.has(s) ? L.own : 1)) * 100) / 100);
    lore[s] = after;
    if (after >= L.need) now.push(s);
  }
  return now;
}

/**
 * Bet 026: a Scroll of Insight. The `n` least-known scales (fewest credits; ties in a fixed
 * order per world) become known at once. Returns them, least known first.
 */
export function reveal(lore: Lore, n: number, seed: number): ScaleId[] {
  const tie = (s: ScaleId) => new Rng(hashSeed(seed, 'insight', s)).next();
  const open = SCALE_IDS.filter((s) => (lore[s] ?? 0) < L.need).sort((a, b) => (lore[a] ?? 0) - (lore[b] ?? 0) || tie(a) - tie(b));
  const picked = open.slice(0, n);
  for (const s of picked) lore[s] = L.need;
  return picked;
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

/**
 * Bet 026 slice 5: what the AI takes a scale to be, from what this world has shown, never the
 * hidden value. Known: the value. A range: its middle. Unknown: what the story hinted (a strong
 * hint `strong` from 50 toward its end, a mild one `mild`), else 50.
 */
export const BELIEF = { strong: 35, mild: 15 } as const;

export function believedScales(m: WorldModel, lore: Lore | undefined, seed: number): Record<ScaleId, number> {
  const hinted = new Map<ScaleId, number>();
  for (const h of storyOf(m, seed).hints) {
    if (h.kind !== 'scale') continue;
    const d = h.strength === 'strong' ? BELIEF.strong : BELIEF.mild;
    hinted.set(h.scale, 50 + (h.end === 'high' ? d : -d));
  }
  const out = {} as Record<ScaleId, number>;
  for (const k of loreView(m, lore, seed)) {
    out[k.scale] = k.state === 'known' ? k.value : k.state === 'range' ? Math.round((k.lo + k.hi) / 2) : (hinted.get(k.scale) ?? 50);
  }
  return out;
}

/** The world as the AI believes it: the same model with believed scales in place of the real ones. */
export function believedModel(w: Pick<World, 'model' | 'lore' | 'seed'>): WorldModel | undefined {
  return w.model && { ...w.model, scales: believedScales(w.model, w.lore, w.seed) };
}

/**
 * How well a character fits a world as far as anyone knows (the AI's choice of hero and of
 * portal). An old-style world without scales falls back to its rule levels.
 */
export function believedFit(id: CharacterId, w: Pick<World, 'model' | 'lore' | 'seed' | 'rules' | 'levels'>): Fit {
  const model = believedModel(w);
  return model ? fitOf(id, { model }) : fitOf(id, { rules: new Set(w.rules), levels: w.levels });
}
