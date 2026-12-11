/**
 * Words for bet 030 (I-37): a fallen hero's things stay where they fell, another hero can rejoin
 * the world to recover them, and looters race them to it. Behaviour: engine/rescue.ts, game.ts.
 */
import { fill } from './fill.ts';

export const RESCUE_MESSAGES = {
  /** When a hero falls and their things drop. */
  dropped: '{name}’s things lie where they fell.',
  /** The story card and log of a hero rejoining a world whose hero fell. */
  rejoin: 'In {world}, {fallen} fell on floor {n}.',
  rejoinHint: 'What {fallen} carried lies there still, unless something has carried it off. Use it here; only a winner’s one pick comes home.',
  /** B-19: rejoining a world whose hero left through its portal. */
  rejoinLeft: 'In {world}, {fallen} stepped through the portal on floor {n} and did not come back.',
  rejoinLeftHint: 'The floors are as {fallen} left them. The world’s goal is still there for the taking.',
  /** Arriving on the floor where the last hero fell. */
  pileFloor: '{fallen} fell somewhere on this floor. Their things may still be here.',
  /** Picking up a fallen hero's thing. */
  recover: 'You take up {fallen}’s {item}.',
  /** A looter picks something up, in sight. */
  snatch: '{foe} snatches up {item}.',
  /** A looter dies and its haul spills out. */
  spill: '{foe} drops what it carried.',
  /** A looter's name, for Look and describe. */
  looter: 'looting {foe}',
} as const;

export type RescueMessage = keyof typeof RESCUE_MESSAGES;

/** A rescue line with its blanks filled ({name}, {world}, {fallen}, {n}, {foe}, {item}). */
export function rescueMessage(id: RescueMessage, vars: Record<string, string | number> = {}): string {
  return fill(RESCUE_MESSAGES[id], vars);
}

/** Words on home and the world page for a world whose hero fell (bet 030). */
export const RESCUE_SCREEN = {
  send: 'Send a hero',
  /** Under the button: who fell and where their things are. */
  note: '{fallen} fell on floor {n}. A hero you send starts on floor 1 and can use what {fallen} left; only one thing comes home with a winner.',
  /** When nothing of theirs is left out there. */
  noteEmpty: '{fallen} fell on floor {n}. A hero you send starts on floor 1.',
  /** B-19: a world whose hero left through its portal. */
  noteLeft: '{fallen} left through the portal on floor {n}, taking everything with them. A hero you send starts on floor 1, with the floors as {fallen} left them.',
} as const;

/** A world-page line for a fallen world ({fallen}, {n}). */
export function rescueScreen(id: keyof typeof RESCUE_SCREEN, vars: Record<string, string | number> = {}): string {
  return fill(RESCUE_SCREEN[id], vars);
}
