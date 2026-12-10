/**
 * Story intros (Next up 1, I-26 + I-27; bet 026): a new world arrives as an offer told by
 * someone who knows the place. Setting, Ruling family and Goal are told plainly; the scales
 * and twists stay hidden, and the teller drops a few hints drawn from the world's real values.
 *
 * This file only picks WHICH hints a world gets, from its model and seed. The words (who tells
 * it, what they say) live in copy/story-text.ts.
 *
 * Hints favour the scales the characters care about (their likes and dislikes), so the story
 * can make it plain that one character suits this world better than another, the job fit
 * badges used to do.
 */
import { hashSeed, Rng } from '../engine/rng.ts';
import { CHARACTERS } from './characters.ts';
import { OUTLIER_HIGH, OUTLIER_LOW, type FlagId, type ScaleId, type WorldModel } from './world-model.ts';

/** How sure the teller is: `strong` for a scale past 25 or 75 (an outlier), `mild` for one past 40 or 60. */
export type HintStrength = 'strong' | 'mild';

export type Hint =
  | { kind: 'scale'; scale: ScaleId; end: 'high' | 'low'; strength: HintStrength }
  | { kind: 'flag'; flag: FlagId };

export interface Story {
  /** Picks the teller and the wording variants (copy decides how many there are). */
  roll: number;
  /** The hints, most telling first. Empty when nothing about the world stands out. */
  hints: Hint[];
}

/** At most this many hints about scales; twists (flags) are always told, on top. */
export const STORY_SCALE_HINTS = 3;
/** Mild hints only fill in when fewer than this many strong ones exist. */
export const STORY_MIN_HINTS = 2;
/** A mild hint needs the value at least this far from 50 (60 or 40). */
export const STORY_MILD = 10;
/** Scales a character likes or dislikes rank this much further from 50 when picking hints. */
export const STORY_CHARACTER_BONUS = 15;

/** Scales some character cares about: hints about these tell you who to send. */
const CHARACTER_SCALES: ReadonlySet<ScaleId> = new Set(
  Object.values(CHARACTERS).flatMap((c) => [...c.likes, ...c.dislikes].map((p) => p.scale)),
);

/**
 * The world's story: its hints, picked from the real values. The same model and seed always
 * give the same story, so it needs no saving and old worlds get one too.
 */
export function storyOf(m: WorldModel, seed: number): Story {
  const rng = new Rng(hashSeed(seed, 'story'));
  const roll = rng.int(0, 9999);
  const rank = (s: ScaleId) => Math.abs(m.scales[s] - 50) + (CHARACTER_SCALES.has(s) ? STORY_CHARACTER_BONUS : 0);
  const scales = (Object.keys(m.scales) as ScaleId[]).slice().sort((a, b) => rank(b) - rank(a));
  const strong = scales.filter((s) => m.scales[s] < OUTLIER_LOW || m.scales[s] > OUTLIER_HIGH);
  const mild = scales.filter((s) => !strong.includes(s) && Math.abs(m.scales[s] - 50) >= STORY_MILD);
  const picked: Hint[] = strong.slice(0, STORY_SCALE_HINTS).map((s) => scaleHint(m, s, 'strong'));
  if (picked.length < STORY_MIN_HINTS) for (const s of mild.slice(0, STORY_MIN_HINTS - picked.length)) picked.push(scaleHint(m, s, 'mild'));
  const flags: Hint[] = m.flags.map((flag) => ({ kind: 'flag', flag }));
  return { roll, hints: [...picked, ...flags] };
}

function scaleHint(m: WorldModel, scale: ScaleId, strength: HintStrength): Hint {
  return { kind: 'scale', scale, end: m.scales[scale] >= 50 ? 'high' : 'low', strength };
}
