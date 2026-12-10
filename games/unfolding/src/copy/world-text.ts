/**
 * Words for world variables (bet 008): descriptor values, scale names and the
 * words at each end, shares and flags. Behaviour lives in rules/world-model.ts.
 *
 * For the world card: `worldCard(model)` gives every row with its words and
 * numbers, in display order. Modifiers are plain numbers (DECISIONS 2026-12-08).
 */
import { BUFF_WORDS } from './buff-text.ts';
import { BUFFS } from '../engine/buffs.ts';
import type { MonsterKind, SpecialKind } from '../engine/types.ts';
import {
  SCALE_EFFECT,
  worldSheet,
  type FlagId,
  type GoalId,
  type FloorTypeId,
  type PotionId,
  type ScaleId,
  type SettingId,
  type WorldModel,
  type WorldSheet,
} from '../rules/world-model.ts';
import { BALANCE } from '../engine/balance.ts';
import { hashSeed, Rng } from '../engine/rng.ts';
import { pct, plus, times } from './numbers.ts';

export const DESCRIPTOR_NAMES = { setting: 'Setting', family: 'Ruling family', layout: 'Floors', goal: 'Goal' } as const;

export const SETTING_WORDS: Record<SettingId, string> = { caves: 'Caves', crypt: 'Crypt', fortress: 'Fortress', mines: 'Mines', sewers: 'Sewers' };
export const FAMILY_WORDS: Record<MonsterKind, string> = { rat: 'Rats', bat: 'Bats', goblin: 'Goblins', slime: 'Slimes' };
/** Floor types (I-07): name, and the line logged when you arrive on one. */
export const FLOOR_TYPE_WORDS: Record<FloorTypeId, { name: string; arrive: string }> = {
  rooms: { name: 'Rooms and corridors', arrive: 'Rooms joined by corridors.' },
  caverns: { name: 'Caverns', arrive: 'Open caverns, no doors.' },
  maze: { name: 'Maze', arrive: 'A maze of narrow passages.' },
  hall: { name: 'Pillared hall', arrive: 'One great hall, held up by pillars.' },
  warrens: { name: 'Warrens', arrive: 'Warrens: many small rooms, packed close.' },
  ruins: { name: 'Ruins', arrive: 'Ruins: the walls have fallen in places.' },
};

/** The floor mix in words: "Mostly Caverns, some Maze" (types under 10% left out). */
export function floorMixWords(rows: { id: FloorTypeId; part: number }[]): string {
  const sorted = rows.filter((r) => r.part >= 0.1).sort((a, b) => b.part - a.part);
  if (!sorted.length) return FLOOR_TYPE_WORDS.rooms.name;
  if (sorted.length === 1 || sorted[0].part >= 0.85) return `${FLOOR_TYPE_WORDS[sorted[0].id].name} only`;
  const [a, ...rest] = sorted;
  return `${a.part >= 0.5 ? 'Mostly ' : ''}${FLOOR_TYPE_WORDS[a.id].name}, ${a.part >= 0.5 ? 'some ' : ''}${rest.map((r) => FLOOR_TYPE_WORDS[r.id].name).join(', ')}`;
}
/** The Goal descriptor (bet 014), as the world card shows it. `questLine()` adds the name and floor. */
export const GOAL_WORDS: Record<GoalId, string> = { bottom: 'Reach the bottom', slay: 'Slay the Warden', relic: 'Recover the relic' };

/** A number from SCALE_EFFECT, at 0 or 100, as plain text. */
const ends = <S extends ScaleId>(s: S, key: keyof (typeof SCALE_EFFECT)[S], fmt: (n: number) => string) => {
  const [a, , c] = SCALE_EFFECT[s][key] as readonly [number, number, number];
  return `${fmt(a)} to ${fmt(c)}`;
};
const tiles = (n: number) => `${n}`;
const pctOf = (n: number) => `${Math.round(n * 100)}%`;

export interface ScaleWords {
  name: string;
  /** The word at 0 and at 100. */
  low: string;
  high: string;
  /** What it changes, with its range in plain numbers. */
  does: string;
}

export const SCALE_WORDS: Record<ScaleId, ScaleWords> = {
  density: { name: 'Density', low: 'Sparse', high: 'Swarming', does: `Monsters per floor ${ends('density', 'foes', times)}` },
  toughness: { name: 'Toughness', low: 'Weak', high: 'Brutal', does: `Monster HP ${ends('toughness', 'hp', times)}, monster attack ${ends('toughness', 'atk', plus)}` },
  ramp: { name: 'Ramp', low: 'Gentle', high: 'Steep', does: `How fast monsters grow as you go down ${ends('ramp', 'foeScale', times)}` },
  aggression: {
    name: 'Aggression',
    low: 'Docile',
    high: 'Relentless',
    does: `Monsters notice you from ${ends('aggression', 'notice', tiles)} tiles and lose you ${ends('aggression', 'lose', pctOf)} of turns out of sight`,
  },
  abundance: { name: 'Abundance', low: 'Scarce', high: 'Plentiful', does: `Items per floor ${ends('abundance', 'items', times)}` },
  weapons: { name: 'Weapons', low: 'Few', high: 'Many', does: `Weapons' share of items ${ends('weapons', 'share', times)}` },
  armour: { name: 'Armour', low: 'Few', high: 'Many', does: `Armour's share of items ${ends('armour', 'share', times)}` },
  potions: { name: 'Potions', low: 'Few', high: 'Many', does: `Potions' share of items ${ends('potions', 'share', times)}` },
  food: { name: 'Food', low: 'Little', high: 'Lots', does: `Food's share of items ${ends('food', 'share', times)}` },
  appetite: { name: 'Appetite', low: 'Slow', high: 'Fast', does: `Hunger ${ends('appetite', 'drain', times)}` },
  light: { name: 'Light', low: 'Dark', high: 'Bright', does: `Sight ${ends('light', 'sight', tiles)} tiles` },
  growth: { name: 'Growth', low: 'Slow', high: 'Fast', does: `XP ${ends('growth', 'xp', times)}` },
  magic: { name: 'Magic', low: 'Plain', high: 'Enchanted', does: `Enchanted gear ${ends('magic', 'enchant', times)}, cursed gear ${ends('magic', 'curse', times)}` },
};

const P = BALANCE.potions;

export const POTION_WORDS: Record<PotionId, { name: string; item: string; does: string }> = {
  healing: { name: 'Healing', item: 'Potion of Healing', does: `Restores ${pct(P.healing)} of max HP (at least ${BALANCE.potion.heal})` },
  speed: { name: 'Speed', item: 'Potion of Speed', does: `You act twice per turn for ${P.speedTurns} turns` },
  detection: { name: 'Detection', item: 'Potion of Detection', does: `Shows every monster on the floor for ${P.detectTurns} turns` },
  juice: { name: 'Juice', item: 'Fruit Juice', does: `Fills ${pct(P.juice)} of your hunger bar` },
  experience: { name: 'Experience', item: 'Potion of Experience', does: 'Gives enough XP for the next level' },
  // I-17: temporary buffs.
  might: { name: 'Might', item: 'Potion of Might', does: BUFF_WORDS.might.does },
  stoneskin: { name: 'Stoneskin', item: 'Potion of Stoneskin', does: BUFF_WORDS.stoneskin.does },
  regeneration: { name: 'Regeneration', item: 'Potion of Regeneration', does: BUFF_WORDS.regeneration.does },
};

/** Log lines when a potion is drunk ({n}: HP or hunger regained). */
export const POTION_MESSAGES: Record<PotionId | 'speedEnds' | 'detectEnds', string> = {
  healing: 'You drink the Potion of Healing and recover {n} HP.',
  speed: `Everything slows around you: you act twice per turn for ${P.speedTurns} turns.`,
  detection: `You sense every monster on this floor for ${P.detectTurns} turns.`,
  juice: 'You drink the Fruit Juice. Hunger +{n}.',
  experience: 'Knowledge floods in.',
  might: `Power surges through your arms: attack ${BUFFS.might}x for ${BUFFS.turns.might} turns.`,
  stoneskin: `Your skin hardens like stone: defence +${BUFFS.stoneskin} for ${BUFFS.turns.stoneskin} turns.`,
  regeneration: `Warmth spreads through you: +1 HP every ${BUFFS.regenEvery} turns for ${BUFFS.turns.regeneration} turns.`,
  speedEnds: 'The world catches up with you.',
  detectEnds: 'Your sense of the monsters fades.',
};

/** Log lines for the flags. */
export const FLAG_MESSAGES = {
  locked: 'The stairs down are locked. The key lies somewhere on this floor.',
  keyHere: 'A key lies somewhere on this floor; the stairs down are locked without it.',
  keyFound: 'You pick up the key. The stairs down are open.',
  hunterComes: '{foe} has followed you down.',
  hunterFirst: 'Something is following you.',
  hunterDies: '{foe} is dead. Nothing follows you now.',
  hunterName: 'the hunting {foe}',
} as const;

/** Bosses (BALANCE.bosses): each Ruling family's boss, and what the log says about it. */
export const BOSS_NAMES: Record<MonsterKind, string> = {
  rat: 'the Rat King',
  bat: 'the Bat Matriarch',
  goblin: 'the Goblin Warlord',
  slime: 'the Slime Mother',
};

export const BOSS_MESSAGES = {
  near: 'Something big guards the stairs down on this floor.',
  seen: '{Boss} guards the stairs down.',
  dies: '{Boss} is dead. It dropped something.',
} as const;

export function bossMessage(id: keyof typeof BOSS_MESSAGES, boss: string): string {
  return BOSS_MESSAGES[id].replace('{Boss}', boss.charAt(0).toUpperCase() + boss.slice(1));
}

export function flagMessage(id: keyof typeof FLAG_MESSAGES, vars: Record<string, string> = {}): string {
  return FLAG_MESSAGES[id].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

/** Bet 011: special rooms and rare items. */
export const SPECIAL_WORDS: Record<SpecialKind, { name: string; found: string }> = {
  treasury: { name: 'Treasury', found: 'A treasury: gold and a rare piece, and something guarding them.' },
  armoury: { name: 'Armoury', found: 'An armoury: racks of weapons and armour.' },
  larder: { name: 'Larder', found: 'A larder: food and potions, left behind.' },
  den: { name: 'Den', found: 'A den: monsters asleep on a hoard of gold.' },
};

export const RARE_WORDS = { prefix: 'Masterwork', seen: 'Something rare catches the light: {item}.' } as const;

export function rareName(name: string): string {
  return `${RARE_WORDS.prefix} ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
}

export function potionMessage(id: keyof typeof POTION_MESSAGES, n = 0): string {
  return POTION_MESSAGES[id].replace('{n}', String(n));
}

export const FLAG_WORDS: Record<FlagId, { name: string; does: string }> = {
  hunted: { name: 'Hunted', does: 'One unique monster follows you down, floor after floor.' },
  'locked-stairs': { name: 'Locked stairs', does: 'The way down opens only when the key on the floor is found.' },
};

/** A world card's rows: the sheet's numbers with their words. */
export interface WorldCard {
  descriptors: { key: keyof typeof DESCRIPTOR_NAMES; label: string; value: string }[];
  scales: (WorldSheet['scales'][number] & ScaleWords)[];
  families: (WorldSheet['families'][number] & { name: string })[];
  potions: (WorldSheet['potions'][number] & { name: string; does: string })[];
  /** Floor types (I-07): each one's share and its part of the floors. */
  floors: (WorldSheet['floors'][number] & { name: string })[];
  flags: { id: FlagId; name: string; does: string }[];
}

/** Everything the world card shows, words and numbers, in display order. */
export function worldCard(m: WorldModel): WorldCard {
  const sheet = worldSheet(m);
  const d = sheet.descriptors;
  return {
    descriptors: [
      { key: 'setting', label: DESCRIPTOR_NAMES.setting, value: SETTING_WORDS[d.setting] },
      { key: 'family', label: DESCRIPTOR_NAMES.family, value: FAMILY_WORDS[d.family] },
      { key: 'layout', label: DESCRIPTOR_NAMES.layout, value: floorMixWords(sheet.floors) },
      { key: 'goal', label: DESCRIPTOR_NAMES.goal, value: GOAL_WORDS[d.goal] },
    ],
    scales: sheet.scales.map((r) => ({ ...r, ...SCALE_WORDS[r.id] })),
    families: sheet.families.map((r) => ({ ...r, name: FAMILY_WORDS[r.id] })),
    potions: sheet.potions.map((r) => ({ ...r, ...POTION_WORDS[r.id] })),
    floors: sheet.floors.map((r) => ({ ...r, name: FLOOR_TYPE_WORDS[r.id].name })),
    flags: sheet.flags.map((id) => ({ id, ...FLAG_WORDS[id] })),
  };
}

/** The world in a few short lines, for the opening story and the log. */
export function worldLines(m: WorldModel): string[] {
  // The opening log, read once: setting and ruling family, then only what's unusual and any
  // twists. The goal follows as its own line, and the floor type when you arrive.
  const c = worldCard(m);
  const of = (k: string) => c.descriptors.find((d) => d.key === k)?.value;
  const out = [[of('setting'), of('family')].filter(Boolean).join(' · ')];
  const odd = c.scales.filter((s) => s.outlier);
  if (odd.length) out.push(odd.map((s) => `${s.name} ${s.value} (${s.outlier === 'low' ? s.low : s.high})`).join(', '));
  for (const f of c.flags) out.push(`${f.name}: ${f.does}`);
  return out;
}

// ---------------------------------------------------------------------------
// World quests (bet 014)
// ---------------------------------------------------------------------------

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

export const QUEST_WORDS = {
  /** The quest in one line, with its floor (opening story, world card, map). */
  line: {
    bottom: 'Goal: reach the bottom, floor {n}.',
    slay: 'Goal: slay {Target} on floor {n}.',
    relic: 'Goal: recover {target} from floor {n}.',
  },
  /** Short, for a progress chip: "Slay Gnawbone, the Rat King · floor 12". */
  short: { bottom: 'Reach floor {n}', slay: 'Slay {Target} · floor {n}', relic: 'Recover {target} · floor {n}' },
} as const;

export const QUEST_MESSAGES = {
  slayNear: '{Target} waits on this floor, by the last stairs. Slay it to win the world.',
  slayBlocked: '{Target} still lives. Slay it first.',
  slayDone: '{Target} is slain. The world is won.',
  relicNear: '{Target} lies somewhere on this floor, guarded. Find it to win the world.',
  relicSeen: 'There it is: {target}.',
  relicBlocked: '{Target} is still on this floor. Find it first.',
  relicDone: 'You hold {target}. The world is won.',
  bottomDone: 'You reach the bottom, floor {n}. The world is won.',
  causeBottom: 'reached the bottom on floor {n}',
  bottomNear: 'This is the bottom floor. The Heart of the Deep waits at its far end: reach it to win the world.',
  bottomHere: 'The Heart of the Deep beats here. Go down to win the world.',
  bottomLook: 'The bottom of the world. Stand on it and go down to win.',
  causeSlay: 'slew {target} on floor {n}',
  causeRelic: 'recovered {target} on floor {n}',
} as const;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fillQuest = (t: string, target: string, n: number) => t.replace('{Target}', cap(target)).replace('{target}', target).replace('{n}', String(n));

export function questMessage(id: keyof typeof QUEST_MESSAGES, target: string, n = 0): string {
  return fillQuest(QUEST_MESSAGES[id], target, n);
}

/** The quest in one line ("Goal: slay Gnawbone, the Rat King on floor 12."), or short for a chip. */
export function questLine(goal: GoalId, target: string | null, depth: number, short = false): string {
  return fillQuest((short ? QUEST_WORDS.short : QUEST_WORDS.line)[goal], target ?? '', depth);
}
