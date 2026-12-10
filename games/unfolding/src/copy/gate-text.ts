/**
 * Bet 019: the words for gated floors (soft gates: a hard step of floors). `{family}` is a
 * monster kind, shown as its Slaying name ("Goblin-slaying"); `{boss}` a boss's name. Log
 * lines are second person ("you"); the log retells them about the character when the AI
 * plays (copy/voice.ts).
 */
import type { Gate } from '../engine/gates.ts';
import type { MonsterKind } from '../engine/types.ts';
import { SLAY_FOES } from './enchant-text.ts';
import { fill } from './fill.ts';
import { wardLine } from './flag-text.ts';

const slayer = (k: MonsterKind) => `${SLAY_FOES[k].one}-slaying`;

export const GATE_MESSAGES = {
  enter: 'The air grows heavy. The next floors are much harder. A {family} weapon would help, but this world has none.',
  boss: '{Boss} looks far stronger than the bosses above. A {family} weapon from another world would help.',
  bossHave: '{Boss} looks far stronger than the bosses above, but you carry a {family} weapon.',
};

export function gateMessage(id: keyof typeof GATE_MESSAGES, vars: { boss?: string; family?: MonsterKind } = {}): string {
  return fill(GATE_MESSAGES[id], { boss: vars.boss ?? '', family: vars.family ? slayer(vars.family) : '' });
}

/** The hard step in one line for the world card and page. */
export function gateLine(gate: Gate): string {
  const floors = gate.from === gate.to ? `Floor ${gate.from}` : `Floors ${gate.from}–${gate.to}`;
  return `${floors}: much harder. A ${slayer(gate.family)} weapon helps (not found here); ${wardLine(gate.ward)}`;
}

/** What lies beside this world's portal, for the world card and page. */
export function giftLine(family: MonsterKind): string {
  return `Beside the portal: a ${slayer(family)} weapon`;
}

/** The pack's lines. */
export const GIFT_WORDS = {
  /** The weapon left beside a portal. */
  pack: 'Left beside a portal. It may help on another world’s hard floors.',
  /** A weapon that slays this world's Ruling family. */
  eases: 'Helps on this world’s hard floors',
};
