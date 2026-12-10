/**
 * Bet 022: the words for synergies (numbers in engine/synergies.ts). A synergy names both of its
 * parts and the one number that changes, so a chip or log line reads on its own:
 * "Bloodlust (Might + Vampiric): Vampiric heals 3 HP a hit." Log lines are second person; the log
 * retells them about the character when the AI plays (copy/voice.ts).
 */
import { BUFFS } from '../engine/buffs.ts';
import { ENCHANTS as E } from '../engine/enchantments.ts';
import { SYNERGY as S, SYNERGY_PARTS, type SynergyId, type SynergyPart } from '../engine/synergies.ts';
import { BUFF_WORDS } from './buff-text.ts';
import { CHARACTER_WORDS } from './characters-text.ts';
import { ENCHANT_WORDS } from './enchant-text.ts';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** `name`: the pair's name. `does`: the one number that changes, said plainly. */
export const SYNERGY_WORDS: Record<SynergyId, { name: string; does: string }> = {
  bloodlust: { name: 'Bloodlust', does: `Vampiric heals ${S.bloodlust} HP a hit, not ${E.vampiric}` },
  shatter: { name: 'Shatter', does: `Stunned monsters take ${S.shatter}x damage from you` },
  spikedShell: { name: 'Spiked Shell', does: `Thorns does ${S.spikedShell}x damage (${E.thorns * S.spikedShell})` },
  deepMending: { name: 'Deep Mending', does: `Regeneration heals every ${S.deepMending === 1 ? 'turn' : `${S.deepMending} turns`}, not every ${BUFFS.regenEvery}` },
  battleFury: { name: 'Battle Fury', does: `Might is attack ${S.battleFury}x, not ${BUFFS.might}x` },
  cutthroat: { name: 'Cutthroat', does: `Keen's critical chance ${S.cutthroat}x (${pct(E.keenChance * S.cutthroat)})` },
  herbalist: { name: 'Herbalist', does: `Regeneration heals ${S.herbalist} HP each time, not 1` },
  brewer: { name: 'Brewer', does: `Might, Stoneskin and Regeneration last ${S.brewer}x as long` },
};

/** The word for one part of a pair. */
export function partName(part: SynergyPart): string {
  if ('buff' in part) return BUFF_WORDS[part.buff].name;
  if ('enchant' in part) return ENCHANT_WORDS[part.enchant].name;
  if ('character' in part) return CHARACTER_WORDS[part.character].name;
  return 'any potion of Might, Stoneskin or Regeneration';
}

/** "Might + Vampiric". */
export function synergyParts(id: SynergyId): string {
  return SYNERGY_PARTS[id].map(partName).join(' + ');
}

/** The whole pair in one line: "Bloodlust (Might + Vampiric): Vampiric heals 3 HP a hit, not 1". */
export function synergyLine(id: SynergyId): string {
  return `${SYNERGY_WORDS[id].name} (${synergyParts(id)}): ${SYNERGY_WORDS[id].does}`;
}

/** The log line when a pair lines up. */
export function synergyStarts(id: SynergyId): string {
  return `Synergy! ${synergyLine(id)}.`;
}

/** The log line when a pair falls apart. */
export function synergyEnds(id: SynergyId): string {
  return `${SYNERGY_WORDS[id].name} fades.`;
}

/** Notes added to a hit line ("you hit the goblin for 6 (shatter)"). */
export const SYNERGY_NOTES = { shatter: 'shatter' } as const;

/** Words for the synergy chips (stats panel, Home cards) and the pack's pair hints. */
export const SYNERGY_UI = {
  /** A pack item's hint: "Pairs with Might: Bloodlust". */
  pairsWith: (other: string, name: string) => `Pairs with ${other}: ${name}`,
  /** Added to a hint's tooltip when the other part is active now. */
  ready: 'The other part is active now.',
  /** Screen-reader label on the chip row. */
  chips: 'Synergies on',
};
