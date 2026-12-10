/** I-17: the words for temporary buffs (numbers in engine/buffs.ts). */
import { BUFFS, type BuffId } from '../engine/buffs.ts';

export const BUFF_WORDS: Record<BuffId, { name: string; does: string; ends: string }> = {
  might: { name: 'Might', does: `Attack ${BUFFS.might}x for ${BUFFS.turns.might} turns`, ends: 'Your strength drains back to normal.' },
  stoneskin: { name: 'Stoneskin', does: `Defense +${BUFFS.stoneskin} for ${BUFFS.turns.stoneskin} turns`, ends: 'Your skin softens again.' },
  regeneration: { name: 'Regeneration', does: `+1 HP every ${BUFFS.regenEvery} turns for ${BUFFS.turns.regeneration} turns`, ends: 'Your wounds stop knitting.' },
};

/** The log line when a buff runs out. */
export function buffEnds(id: BuffId): string {
  return BUFF_WORDS[id].ends;
}

/** The play screen's buff chip: "Might · 24 turns left" (hover / screen reader text). */
export function buffLeft(id: BuffId, turns: number): string {
  return `${BUFF_WORDS[id].name} · ${turns} ${turns === 1 ? 'turn' : 'turns'} left`;
}
