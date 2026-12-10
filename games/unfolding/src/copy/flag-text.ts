/**
 * Bet 027 slice 2 (I-31): the words for skill flags and the gear that needs them. Behaviour
 * lives in engine/flags.ts. Log lines are second person ("you"); the log retells them about
 * the character when the AI plays (copy/voice.ts).
 */
import { ABILITY, WARD, type SkillFlag } from '../engine/flags.ts';
import type { CharacterId } from '../rules/characters.ts';
import { plus, times } from './numbers.ts';
import type { Item } from '../engine/types.ts';
import { article, fill } from './fill.ts';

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

/** Slice 3: each ward's name and what it does to a hero without the flag, in plain numbers. */
export const WARD_WORDS: Record<SkillFlag, { name: string; does: string }> = {
  heavy: { name: 'thick hide', does: `blows do ${times(WARD.hideMult)} damage` },
  locks: { name: 'lock-bound armour', does: `defense ${plus(WARD.boundDef)}` },
  wild: { name: 'venom', does: `its hits do ${plus(WARD.venom)} damage` },
  runes: { name: 'a rune ward', does: `it heals ${WARD.runeRegen} HP a turn` },
};

/** The boss in sight: "The Rat King has thick hide: without Heavy arms, blows do ×0.5 damage." */
export function wardMessage(ward: SkillFlag, mine: boolean, boss: string): string {
  const W = WARD_WORDS[ward];
  const who = boss.charAt(0).toUpperCase() + boss.slice(1);
  return mine
    ? `${who} has ${W.name}, but your ${FLAG_WORDS[ward].name} gets past it.`
    : `${who} has ${W.name}: without ${FLAG_WORDS[ward].name}, ${W.does}.`;
}

/** For the world card's hard-step line: "its boss has thick hide (Heavy arms gets past it)". */
export function wardLine(ward: SkillFlag): string {
  return `its boss has ${WARD_WORDS[ward].name} (${FLAG_WORDS[ward].name} gets past it)`;
}

/** The floor log: "thick hide (Heavy arms)". */
export function wardLogWord(ward: SkillFlag): string {
  return `${WARD_WORDS[ward].name} (${FLAG_WORDS[ward].name})`;
}

/** Slice 4: the characters' abilities in the log. */
export const ABILITY_MESSAGES = {
  steady: 'You take the {foe}\'s first blow steadily: half damage.',
  forage: 'You forage {a} {item}.',
  locked: 'The {item} is locked in the vault. It needs Locks.',
  picked: 'You pick the vault\'s lock: {a} {item}.',
};

export function abilityMessage(id: keyof typeof ABILITY_MESSAGES, vars: { foe?: string; item?: string }): string {
  return fill(ABILITY_MESSAGES[id], { foe: vars.foe ?? '', item: vars.item ?? '', a: vars.item ? article(vars.item) : '' });
}

/** For the Hero step and hero page: what each character's ability does (the Scholar's is in its blurb). */
export const ABILITY_LINES: Partial<Record<CharacterId, string>> = {
  fighter: `Steady: each foe's first blow does ${times(ABILITY.steady)} damage.`,
  lamplighter: 'Locks: opens the locked vault in treasuries and armouries.',
  forager: `Forage: finds ${ABILITY.forage} food on each new floor where hunger matters.`,
};
