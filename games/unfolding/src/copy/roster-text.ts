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
  /** Building your own heroes is earned by winning worlds (Phil, 2026-12-10). */
  noneFreeLocked: 'Every hero is busy. Forget a world to free its hero, or win one to build more.',
  buildLocked: 'Winning worlds unlocks building your own heroes.',
  pickHintLocked: 'Pick a hero from your roster. Weigh what each thrives with against the story.',
  pickHint: 'Pick a hero from your roster, or build a new one. Weigh what each thrives with against the story.',
  /** Bet 026: the same hint where there is no roster to pick from. */
  pickNew: 'Pick who descends. Weigh what each thrives with against the story.',
  /** B-16: on every setup step while building a world's hero: leave for home (a kept world waits, New). */
  setupHome: '‹ Home',
  setupHomeLabel: 'Back home; this world waits for its hero',
  /** Home: the button and the page. */
  button: 'Heroes',
  title: 'Your heroes',
  note: 'Send a free hero to a world from its Hero step. Each world has one hero at a time.',
  empty: 'No heroes yet. Create a world to build your first.',
  close: 'Close',
  /** The hero's own page. */
  back: '‹ Heroes',
  stats: 'Stats',
  gear: 'Gear',
  pack: 'Pack',
  packEmpty: 'Nothing in the pack.',
  progress: 'Progress',
  neverSent: 'Not sent to a world yet. Pick them on a new world\'s Hero step.',
  noGear: 'nothing',
  weapon: 'Weapon',
  armour: 'Armour',
  ranged: 'Ranged',
  openWorld: 'Open their world',
  delete: 'Delete hero',
  deleteSure: 'Delete for good?',
  deleteBusy: 'In a world now: forget that world first to delete them.',
  /** Start over, at the foot of the Heroes page. */
  startOver: 'Start over',
  startOverSure: 'Forget every world, hero and unlock?',
  startOverNote: 'Forgets every world, every hero and everything unlocked, then gives you the four starter heroes again.',
  /** I-20: a hero back from a win, on the Hero step chip and the Heroes page. */
  level: 'Level {n}',
  wonCount: { one: 'Won 1 world', many: 'Won {n} worlds' },
  recruit: 'Joined as an unlock',
} as const;

/** "Floor 4 · turn 312 · 18 kills · 140 gold" ("1 kill"). */
export function progressLine(depth: number, turn: number, kills: number, gold: number): string {
  return fill('Floor {depth} · turn {turn} · {kills} · {gold} gold', { depth, turn, kills: kills === 1 ? '1 kill' : `${kills} kills`, gold });
}

/** "Level 3 · XP 40/90 · HP 18/26". */
export function levelLine(level: number, xp: number, need: number, hp: number, maxHp: number): string {
  return fill('Level {level} · XP {xp}/{need} · HP {hp}/{maxHp}', { level, xp, need, hp, maxHp });
}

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
