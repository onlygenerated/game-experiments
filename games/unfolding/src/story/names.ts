/**
 * Story stream: the names a world's quest gives (bet 014). Each Ruling family's Warden and the
 * lost relics. Which one a world gets is picked from its seed.
 */
import type { MonsterKind } from '../engine/types.ts';
import { hashSeed, Rng } from '../engine/rng.ts';
import type { GoalId } from '../rules/world-model.ts';
import { BOSS_NAMES } from '../copy/world-text.ts';

/** Each Ruling family's Warden takes one of these names, then its boss title. */
export const WARDEN_NAMES: Record<MonsterKind, string[]> = {
  rat: ['Gnawbone', 'Old Notch', 'Skrell', 'Matted Tom'],
  bat: ['Shrike', 'Velvet', 'Nightwing', 'Old Hush'],
  goblin: ['Grukk', 'Snagtooth', 'Brannoc', 'Iron Mag'],
  slime: ['Gloam', 'the Grey Tide', 'Ooze-of-Ages', 'Mirewell'],
};

export const RELIC_NAMES = ['the Ember Crown', 'the Moonstone Chalice', 'the Iron Codex', 'the Sunken Bell', 'the Glass Heart', 'the Lantern of Hours'];

/** What a quest world is after, by name: its Warden ("Gnawbone, the Rat King") or its relic. Null: reach the bottom. */
export function questTarget(seed: number, goal: GoalId, family: MonsterKind): string | null {
  const rng = new Rng(hashSeed(seed, 'quest-name'));
  if (goal === 'slay') return `${rng.pick(WARDEN_NAMES[family])}, ${BOSS_NAMES[family]}`;
  if (goal === 'relic') return rng.pick(RELIC_NAMES);
  return null;
}
