/**
 * Words for the starting characters and play styles (bet 004). Behaviour lives
 * in rules/characters.ts.
 */
import type { ScaleId } from '../rules/world-model.ts';
import { SCALE_WORDS } from './world-text.ts';
import { TRAIT, type CharacterId, type Fit, type FitReason, type StyleId } from '../rules/characters.ts';
import { plus, times } from './numbers.ts';

const { fighter: F, lamplighter: L, forager: G, scholar: S } = TRAIT;

export interface CharacterWords {
  name: string;
  /** Stats and trait in one short line. */
  blurb: string;
  /** What the trait does with each scale it cares about (bet 008). */
  scales: Partial<Record<ScaleId, string>>;
}

export const CHARACTER_WORDS: Record<CharacterId, CharacterWords> = {
  fighter: {
    name: 'Fighter',
    blurb: `STR 5 · AGI 2 · VIT 3. Hits hard (${plus(F.forge)} damage with a weapon); clanks in the dark (sight ${plus(-F.sightLoss)}), hunger ${times(F.appetite)}.`,
    scales: {
      weapons: `${plus(F.forge)} damage with any weapon, and STR 5 swings the heavy ones`,
      armour: 'STR 5 wears heavy armour easily',
      light: `too loud to sneak, sight ${plus(-F.sightLoss)}`,
      appetite: `hunger ${times(F.appetite)}`,
    },
  },
  lamplighter: {
    name: 'Rogue',
    blurb: `STR 2 · AGI 5 · VIT 3. Keen-eyed and quiet: sight ${plus(L.sight)}, sneak attacks ${plus(L.sneak)}; light blows.`,
    scales: {
      light: `keen eyes: sight ${plus(L.sight)}, sneak attacks ${plus(L.sneak)}`,
      aggression: 'lives by sneaking; monsters that hunt hard find them anyway',
      toughness: 'STR 2: light blows against tough foes',
    },
  },
  forager: {
    name: 'Forager',
    blurb: `STR 3 · AGI 3 · VIT 4. Lives off the land: hunger ${times(G.appetite)}, regeneration ${times(1 / G.regenEvery)}.`,
    scales: {
      appetite: `hunger ${times(G.appetite)}, regeneration ${times(1 / G.regenEvery)}`,
      food: `hunger ${times(G.appetite)}: little food goes further`,
      weapons: 'STR 3: needs a weapon to hit hard',
    },
  },
  scholar: {
    name: 'Scholar',
    blurb: `STR 2 · AGI 4 · VIT 4. Book-learned: potions heal ${times(S.potion)}, mana ${times(S.mana)}, names ${S.reads} hidden scale of each world on arrival; frail in a crowd.`,
    scales: {
      potions: `potions heal ${times(S.potion)}`,
      toughness: 'STR 2: light blows against tough foes',
      density: 'frail when monsters come in crowds',
    },
  },
};

export const STYLE_WORDS: Record<StyleId, { name: string; line: string }> = {
  cautious: { name: 'Cautious', line: 'Heals early, runs for the stairs when hurt.' },
  balanced: { name: 'Balanced', line: 'Explores every room, heals when low.' },
  bold: { name: 'Bold', line: 'Heals late, heads straight down from floor 3.' },
};

export const FIT_WORDS: Record<Fit['verdict'], string> = { good: 'Good fit', mixed: 'Mixed', hard: 'Hard here' };

/** One reason as a short phrase: "Light 18: keen eyes: sight +2, sneak attacks +0.5". */
export function reasonLine(id: CharacterId, r: FitReason, _ruleName?: unknown): string {
  const w = SCALE_WORDS[r.scale];
  const what = CHARACTER_WORDS[id].scales[r.scale] ?? '';
  const endWord = r.value >= 50 ? w.high : w.low;
  if (r.why === 'liked-absent') return `${w.name} ${r.value} (${endWord}): their knack is wasted`;
  if (r.why === 'disliked-absent') return `${w.name} ${r.value} (${endWord}): one less worry`;
  return `${w.name} ${r.value} (${endWord}): ${what}`;
}

/** The hero's name with their character, for the play screen: "Yara · Rogue". A plain hero shows just the name. */
export function heroTitle(name: string, character?: CharacterId): string {
  return character ? `${name} · ${CHARACTER_WORDS[character].name}` : name;
}
