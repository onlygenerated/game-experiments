/**
 * Bet 029 (I-32): the words for the shared depot: the Depot page on home and "Take from the
 * depot" on the Hero step. Behaviour lives in engine/depot.ts.
 */
import { fill } from './fill.ts';
import { enchantedName } from './scrolls-text.ts';

export const DEPOT_WORDS = {
  /** Home: the button and the page. */
  button: 'Depot',
  title: 'The depot',
  note: 'Shared by all your heroes. A hero who wins a world brings one thing home to it; a hero setting off can take one thing from it. If a hero falls, what they took lies where they fell, for another hero to use there.',
  empty: 'Nothing here yet. Win a world and its hero brings one thing home.',
  /** "Held" entries: a hero on a Hero step has picked it but not set off. */
  held: 'taken by {name}, not set off yet',
  /** The Hero step. */
  take: 'Take from the depot',
  takeNote: { one: 'Pick 1 thing to take. If they fall, it stays where they fell.', many: 'Pick up to {n} things to take. If they fall, they stay where they fell.' },
  takeFull: 'They carry as much as they can take. Tap a picked thing to put it back.',
  takeEmpty: 'The depot is empty.',
  /** On the win screen and a hero's page, over the "bring one thing home" chips. */
  keepNote: 'Everything else stays behind. It goes into the depot, for any hero. You can change it until a hero takes it.',
  keepSettled: 'In the depot (or taken by a hero already).',
  brings: 'Brought home to the depot',
} as const;

/** "Short sword +1", for the depot (outside any world). */
export function depotItemName(name: string, plus: number | undefined): string {
  return enchantedName(name, plus);
}

/** "from Ada, won Gloomhold". */
export function depotFromLine(hero: string, world: string): string {
  return world ? fill('from {hero}, won {world}', { hero, world }) : fill('from {hero}', { hero });
}

/** "taken by Ada, not set off yet". */
export function depotHeldLine(name: string): string {
  return fill(DEPOT_WORDS.held, { name });
}

/** The Hero step's note: how many things a hero can take. */
export function takeNote(limit: number): string {
  return limit === 1 ? DEPOT_WORDS.takeNote.one : fill(DEPOT_WORDS.takeNote.many, { n: limit });
}
