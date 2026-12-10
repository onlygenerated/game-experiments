/**
 * Story intros (bet 026): who offers a world, what they say about it, and the hints they drop.
 * All story words live here, in one file, so they can move to a Story stream later.
 * Which hints a world gets is picked in rules/story.ts from its real values.
 *
 * A story: the teller, the place, who rules it, the goal, then each hint, then a closing ask.
 * Setting, Ruling family and Goal are told plainly; the scales only as hints, never numbers.
 */
import type { MonsterKind } from '../engine/types.ts';
import { CHARACTERS, type CharacterId } from '../rules/characters.ts';
import { storyOf, type Hint } from '../rules/story.ts';
import type { GoalId, ScaleId, SettingId, WorldModel } from '../rules/world-model.ts';
import { fill } from './fill.ts';
import { FAMILY_WORDS } from './world-text.ts';

/** Who can offer a world in each setting: two each, picked by the world's seed. */
export const STORY_TELLERS: Record<SettingId, { name: string; role: string }[]> = {
  caves: [
    { name: 'Hesk', role: 'a shepherd' },
    { name: 'Old Wynn', role: 'a hermit' },
  ],
  crypt: [
    { name: 'Maud', role: 'the gravedigger' },
    { name: 'Brother Alder', role: 'a priest' },
  ],
  fortress: [
    { name: 'Rhosk', role: 'a deserter' },
    { name: 'Ilse', role: 'the quartermaster' },
  ],
  mines: [
    { name: 'Dorran', role: 'the foreman' },
    { name: 'Pell', role: 'a miner' },
  ],
  sewers: [
    { name: 'Nib', role: 'the ratcatcher' },
    { name: 'Sal', role: 'a dredger' },
  ],
};

export const STORY_WORDS = {
  /** Heading over the story on the World screen, world page and About this world. */
  title: 'The offer',
  /** "Maud, the gravedigger" */
  teller: '{name}, {role}',
  /** Where it is (one per setting). */
  place: {
    caves: 'There is a cave mouth past the ridge, and it goes down a long way.',
    crypt: 'Under the old chapel lies a crypt, deeper than any crypt should be.',
    fortress: 'The old fortress on the hill goes down further than its walls go up.',
    mines: 'The deep mine was shut when the miners stopped coming up.',
    sewers: 'There is a way into the sewers under the market, and below them, older tunnels.',
  } satisfies Record<SettingId, string>,
  /** Who rules it ({family}: "Rats"). */
  family: '{family} rule it now.',
  /** What they want ({target}: the Warden or relic, {n}: its floor). */
  goal: {
    bottom: 'Nobody has reached the bottom. It lies {n} floors down. Get there and the place is yours.',
    slay: '{Target} leads them, on floor {n}. Kill it and the rest will scatter.',
    relic: '{Target} was lost down there, on floor {n}. Bring it back to me.',
  } satisfies Record<GoalId, string>,
  /** A mild hint wraps its clause in one of these (picked by the world's seed). */
  mild: ['Some say {clause}.', "I've heard {clause}.", 'They tell me {clause}.'],
  /** When nothing stands out. */
  quiet: "Beyond that, it's an ordinary hole in the ground, as far as I know.",
  /** Last line. */
  ask: 'Who will you send?',
  /** Before the hints on the world page, for a world already under way. */
  recall: 'What {name} told you:',
} as const;

/**
 * One clause per scale and end, as the teller says it (no capital, no full stop). A strong hint
 * says it outright; a mild one wraps it ("Some say ...").
 */
export const SCALE_HINTS: Record<ScaleId, { high: string; low: string }> = {
  density: { high: "the halls crawl with them, and you're never fighting just one", low: 'you can walk a long way down there without meeting a soul' },
  toughness: { high: 'the things down there are brutes, hard to kill and harder to stop', low: 'the things down there go down easy, if you can hit them' },
  ramp: { high: 'every floor down is worse than the one before, and quickly', low: 'the deep floors are hardly worse than the first' },
  aggression: { high: 'once they catch your scent, they never let go', low: 'the things down there keep to themselves if you let them' },
  abundance: { high: 'the floors are littered with what others left behind', low: 'the place has been picked clean' },
  weapons: { high: 'blades lie everywhere, dropped by those who went before', low: 'a good blade is rare down there, so bring a strong arm' },
  armour: { high: 'there is mail and plate rusting in every corner', low: 'hardly a scrap of armour is left down there' },
  potions: { high: 'the old alchemists left their bottles all over', low: 'potions are scarce, and nobody brews down there' },
  food: { high: 'there is food enough down there for an army', low: 'there is nothing to eat down there, so pack what you can' },
  appetite: { high: 'the air down there leaves you starving', low: 'you hardly feel hungry down there, strange as it is' },
  light: { high: 'it is bright down there, so nothing hides from you, nor you from it', low: 'it is pitch dark, and you will see little past your own hand' },
  growth: { high: 'those who come back from there come back stronger', low: 'nobody learns much down there; you come back as you went' },
  magic: { high: 'half the gear down there hums with old magic, good and bad', low: 'there is no magic down there, not a trace' },
};

/** The twists, told outright. */
export const FLAG_HINTS = {
  hunted: 'And something down there hunts. It will follow you, floor after floor.',
  'locked-stairs': 'Mind the stairs: they are locked, and the key lies somewhere on each floor.',
} as const;

/**
 * What each end of a scale means to a hero, in a few words, for the Hero step's "Thrives with" and
 * "Struggles with" (in place of fit badges): you match these against the story.
 */
export const SCALE_END_SHORT: Record<ScaleId, { high: string; low: string }> = {
  density: { high: 'crowds of monsters', low: 'empty halls' },
  toughness: { high: 'tough monsters', low: 'weak monsters' },
  ramp: { high: 'steep deep floors', low: 'gentle deep floors' },
  aggression: { high: 'monsters that hunt hard', low: 'monsters that keep away' },
  abundance: { high: 'plenty of loot', low: 'little loot' },
  weapons: { high: 'many weapons', low: 'few weapons' },
  armour: { high: 'much armour', low: 'little armour' },
  potions: { high: 'many potions', low: 'few potions' },
  food: { high: 'lots of food', low: 'little food' },
  appetite: { high: 'fast hunger', low: 'slow hunger' },
  light: { high: 'bright floors', low: 'dark floors' },
  growth: { high: 'fast learning', low: 'slow learning' },
  magic: { high: 'enchanted gear', low: 'plain gear' },
};

export const LEANING_WORDS = { thrives: 'Thrives with {list}.', struggles: 'Struggles with {list}.' } as const;

/** "Thrives with many weapons, much armour." and "Struggles with dark floors, fast hunger." */
export function leaningLines(id: CharacterId): string[] {
  const c = CHARACTERS[id];
  const list = (ps: typeof c.likes) => ps.map((p) => SCALE_END_SHORT[p.scale][p.end]).join(', ');
  return [c.likes.length && fill(LEANING_WORDS.thrives, { list: list(c.likes) }), c.dislikes.length && fill(LEANING_WORDS.struggles, { list: list(c.dislikes) })].filter(
    (l): l is string => !!l,
  );
}

const capFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** One hint as a sentence. */
export function hintLine(h: Hint, roll: number): string {
  if (h.kind === 'flag') return FLAG_HINTS[h.flag];
  const clause = SCALE_HINTS[h.scale][h.end];
  if (h.strength === 'strong') return `${capFirst(clause)}.`;
  const wraps = STORY_WORDS.mild;
  return fill(wraps[(roll + h.scale.length) % wraps.length], { clause });
}

export interface StoryText {
  /** "Maud, the gravedigger" */
  teller: string;
  /** Just the name, for "What Maud told you". */
  name: string;
  /** Everything they say, in order. */
  lines: string[];
  /** Only the hint lines (for a short recap). */
  hints: string[];
}

/**
 * A world's story in words. `target` is the Warden or relic name (questTarget), `depth` the goal's floor.
 */
export function storyText(m: WorldModel, seed: number, target: string | null, depth: number): StoryText {
  const s = storyOf(m, seed);
  const d = m.descriptors;
  const tellers = STORY_TELLERS[d.setting];
  const who = tellers[s.roll % tellers.length];
  const hints = s.hints.map((h) => hintLine(h, s.roll));
  const lines = [
    STORY_WORDS.place[d.setting],
    fill(STORY_WORDS.family, { family: FAMILY_WORDS[d.family as MonsterKind] }),
    fill(STORY_WORDS.goal[d.goal], { target: target ?? '', n: depth }),
    ...(hints.length ? hints : [STORY_WORDS.quiet]),
    STORY_WORDS.ask,
  ];
  return { teller: fill(STORY_WORDS.teller, who), name: who.name, lines, hints };
}
