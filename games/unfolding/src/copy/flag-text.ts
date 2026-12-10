/**
 * Bet 027 slice 2 (I-31): the words for skill flags and the gear that needs them. Behaviour
 * lives in engine/flags.ts. Log lines are second person ("you"); the log retells them about
 * the character when the AI plays (copy/voice.ts).
 */
import type { SkillFlag } from '../engine/flags.ts';
import type { Item } from '../engine/types.ts';
import { fill } from './fill.ts';

export interface FlagWords {
  name: string;
  /** What the flag opens, in a short line for the Hero step and hero page. */
  opens: string;
  /** The word put before a flagged piece's name, by kind ("Great long sword"). */
  prefix: Partial<Record<Item['kind'], string>>;
}

export const FLAG_WORDS: Record<SkillFlag, FlagWords> = {
  heavy: { name: 'Heavy arms', opens: 'great weapons and plated armour', prefix: { weapon: 'Great', armor: 'Plated' } },
  locks: { name: 'Locks', opens: 'fine blades', prefix: { weapon: 'Fine' } },
  wild: { name: 'Wildcraft', opens: 'hunting bows and woodland armour', prefix: { bow: 'Hunting', armor: 'Woodland' } },
  runes: { name: 'Runes', opens: 'rune staffs', prefix: { staff: 'Rune' } },
};

/** "Great long sword": a flagged piece's name. */
export function flaggedName(name: string, flag: SkillFlag, kind: Item['kind'] | undefined): string {
  const pre = (kind && FLAG_WORDS[flag].prefix[kind]) ?? FLAG_WORDS[flag].name;
  return `${pre} ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
}

export const FLAG_UI = {
  /** A pack fact for a piece this hero can use: "Heavy arms". */
  yours: (flag: SkillFlag) => `${FLAG_WORDS[flag].name} (yours)`,
  /** A pack fact for a piece this hero can't use. */
  needs: (flag: SkillFlag) => `Needs ${FLAG_WORDS[flag].name}`,
  /** The Hero step and hero page: "Skill: Heavy arms (great weapons and plated armour)". */
  skill: (flag: SkillFlag) => `Skill: ${FLAG_WORDS[flag].name} (${FLAG_WORDS[flag].opens})`,
};

export const FLAG_MESSAGES = {
  cannot: 'You can\'t use the {item}: it needs {flag}.',
};

export function skillMessage(id: keyof typeof FLAG_MESSAGES, vars: { item: string; flag: SkillFlag }): string {
  return fill(FLAG_MESSAGES[id], { item: vars.item, flag: FLAG_WORDS[vars.flag].name });
}
