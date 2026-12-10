/**
 * Bet 027 (I-16): the words for races, the body under a hero's character. Behaviour lives in
 * rules/races.ts; the numbers here are read from its BODY table so they can't drift.
 */
import { BODY, RACES, type RaceId } from '../rules/races.ts';
import { CHARACTERS, type CharacterId } from '../rules/characters.ts';
import { CHARACTER_WORDS } from './characters-text.ts';
import { pct, plus, times } from './numbers.ts';

const { human: H, dwarf: D, elf: E, halfling: L } = BODY;

export interface RaceWords {
  name: string;
  /** The body trait in a short line. */
  trait: string;
}

export const RACE_WORDS: Record<RaceId, RaceWords> = {
  human: { name: 'Human', trait: `Hardy: max HP ${plus(H.hp)}.` },
  dwarf: { name: 'Dwarf', trait: `Stout: defense ${plus(D.defense)}.` },
  elf: { name: 'Elf', trait: `Keen eyes: sight ${plus(E.sight)}.` },
  halfling: { name: 'Halfling', trait: `Small and frugal: hunger ${times(L.appetite)}, foes hit ${pct(1 - L.enemyHit)} less often.` },
};

export const RACE_UI = {
  /** The Hero step's second row of chips, for a new hero. */
  pick: 'Race',
};

/** "STR 3 · AGI 1 · VIT 3": a race's own points. */
export function raceStats(id: RaceId): string {
  const r = RACES[id];
  return `STR ${r.str} · AGI ${r.agi} · VIT ${r.vit}`;
}

/** A race and character's points together: "STR 6 · AGI 1 · VIT 3". */
export function heroStats(race: RaceId, character: CharacterId): string {
  const r = RACES[race];
  const c = CHARACTERS[character];
  const H0 = RACES.human;
  return `STR ${c.str + r.str - H0.str} · AGI ${c.agi + r.agi - H0.agi} · VIT ${c.vit + r.vit - H0.vit}`;
}

/** A character's blurb without its leading stat line (the stats now come from race and character together). */
export function characterTrait(character: CharacterId): string {
  return CHARACTER_WORDS[character].blurb.replace(/^STR \d+ · AGI \d+ · VIT \d+\.\s*/, '');
}

/** "Dwarf Fighter", or just "Fighter" for a hero with no race. */
export function raceAndCharacter(character: CharacterId, race?: RaceId): string {
  const c = CHARACTER_WORDS[character].name;
  return race ? `${RACE_WORDS[race].name} ${c}` : c;
}

/** The play screen's title: "Yara · Dwarf Fighter". A plain hero shows just the name. */
export function heroTitleWithRace(name: string, character?: CharacterId, race?: RaceId): string {
  return character ? `${name} · ${raceAndCharacter(character, race)}` : name;
}
