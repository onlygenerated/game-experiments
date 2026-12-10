/**
 * Bet 024 (I-27, I-29): the words for the roster of heroes: the Hero step's picker and
 * the Heroes page on home. Behaviour lives in engine/roster.ts.
 */
import type { HeroWhere, RosterHero } from '../engine/roster.ts';
import { fill } from './fill.ts';

export const ROSTER_WORDS = {
  /** The Hero step. */
  ask: 'Who goes?',
  fromRoster: 'From your heroes',
  newHero: 'Or a new hero',
  noneFree: 'Every hero is busy. Build a new one.',
  pickHint: 'Pick a hero from your roster, or build a new one. The badge is how their strengths meet this world.',
  /** Home: the button and the page. */
  button: 'Heroes',
  title: 'Your heroes',
  note: 'Send a free hero to a world from its Hero step. Each world has one hero at a time.',
  empty: 'No heroes yet. Create a world to build your first.',
  close: 'Close',
  /** I-20: a hero back from a win, on the Hero step chip and the Heroes page. */
  level: 'Level {n}',
  wonCount: { one: 'Won 1 world', many: 'Won {n} worlds' },
  recruit: 'Joined as an unlock',
} as const;

/** I-20: "Level 4". */
export function levelTag(n: number): string {
  return fill(ROSTER_WORDS.level, { n });
}

/** I-20: a hero's record: "Level 4 · Won 2 worlds", or '' for a hero who hasn't won yet. */
export function recordLine(hero: RosterHero, wins: number): string {
  if (!wins) return '';
  const lv = hero.kit ? fill(ROSTER_WORDS.level, { n: hero.kit.level }) : '';
  const won = wins === 1 ? ROSTER_WORDS.wonCount.one : fill(ROSTER_WORDS.wonCount.many, { n: wins });
  return [lv, won].filter(Boolean).join(' · ');
}

/** Where a hero is, as one short line: "Free", "Floor 4 of Ashfall · Level 3". */
export function whereLine(w: HeroWhere): string {
  switch (w.state) {
    case 'free':
      return 'Free';
    case 'waiting':
      return fill('Waiting to set off in {world}', { world: w.world });
    case 'out':
      return fill('Floor {depth} of {world} · Level {level}', { depth: w.depth, world: w.world, level: w.level });
    case 'fell':
      return fill('Fell on floor {depth} of {world}', { depth: w.depth, world: w.world });
  }
}
