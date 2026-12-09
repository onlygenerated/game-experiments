/**
 * Bet 015: the words for scrolls. Log lines are second person ("you"); the log retells them
 * about the character when the AI plays (copy/voice.ts).
 */
import { scrollIdOf, SCROLLS, type ScrollId } from '../engine/scrolls.ts';
import type { Lexicon } from './lexicon.ts';

const S = SCROLLS;

export const SCROLL_WORDS: Record<ScrollId, { name: string; item: string; does: string }> = {
  enchantWeapon: { name: 'Enchant Weapon', item: 'Scroll of Enchant Weapon', does: `Your weapon's attack +${S.enchant}, for good` },
  enchantArmour: { name: 'Enchant Armour', item: 'Scroll of Enchant Armour', does: `Your armour's defence +${S.enchant}, for good` },
  teleport: { name: 'Teleportation', item: 'Scroll of Teleportation', does: `Moves you to a random spot on this floor, at least ${S.teleportMin} tiles away` },
  mapping: { name: 'Magic Mapping', item: 'Scroll of Magic Mapping', does: "Shows this floor's whole layout and its stairs (not its monsters or items)" },
  light: { name: 'Light', item: 'Scroll of Light', does: `Sight +${S.lightSight} tiles for ${S.lightTurns} turns` },
};

/** Log lines when a scroll is read ({item}: the weapon or armour it touched). */
export const SCROLL_MESSAGES: Record<ScrollId | 'enchantWeaponNone' | 'enchantArmourNone' | 'teleportFailed' | 'lightEnds', string> = {
  enchantWeapon: `You read the Scroll of Enchant Weapon. Your {item} glows: attack +${S.enchant}.`,
  enchantWeaponNone: 'You read the Scroll of Enchant Weapon, but you hold no weapon. The scroll crumbles.',
  enchantArmour: `You read the Scroll of Enchant Armour. Your {item} glows: defence +${S.enchant}.`,
  enchantArmourNone: 'You read the Scroll of Enchant Armour, but you wear no armour. The scroll crumbles.',
  teleport: 'You read the Scroll of Teleportation and land somewhere else on this floor.',
  teleportFailed: 'You read the Scroll of Teleportation. The air shimmers, but you stay put.',
  mapping: 'You read the Scroll of Magic Mapping. The whole floor appears on your map.',
  light: `You read the Scroll of Light. Sight +${S.lightSight} for ${S.lightTurns} turns.`,
  lightEnds: 'The light around you fades.',
};

export function scrollMessage(id: keyof typeof SCROLL_MESSAGES, item = ''): string {
  return SCROLL_MESSAGES[id].replace('{item}', item.charAt(0).toLowerCase() + item.slice(1));
}

/** An enchanted piece's name: "Long sword +1". */
export function enchantedName(name: string, plus: number | undefined): string {
  return plus ? `${name} +${plus}` : name;
}

/** The button that reads a scroll. */
export const READ_LABEL = 'Read';

/**
 * Bet 015 slice 2 (I-09): unread scrolls go by a label, shuffled per world, until the hero
 * reads one of that kind. Made-up words, read aloud as the scroll's title.
 */
export const SCROLL_LABELS = [
  'VAREK OSS', 'MUL THENNA', 'ORRO KAI', 'TISH NAVEL', 'ZUMMA RET', 'ELLO DRAVIN',
  'KORVA SUL', 'BEN AMIRRO', 'QUAL OFFE', 'DESSIT NUR', 'YARRA VOSK', 'PELLO GRIM',
] as const;

/** What an unread scroll is called: 'Scroll labelled "VAREK OSS"'. */
export function unknownScrollName(label: string): string {
  return `Scroll labelled "${label}"`;
}

/** Shown in place of what an unread scroll does. */
export const UNKNOWN_SCROLL_DOES = 'Unknown: read it to find out';

/**
 * One game's lexicon with its world's scroll knowledge: unread kinds go by their label, and
 * have no gloss (which would give the real name away). Everything else is the world's own.
 */
export function withScrollNames(lex: Lexicon, isKnown: (id: ScrollId) => boolean, labels: Record<ScrollId, string>): Lexicon {
  const l = Object.create(lex) as Lexicon;
  const unknown = (item: { key?: string }) => {
    const id = scrollIdOf(item);
    return id && !isKnown(id) ? id : null;
  };
  l.itemName = (item) => {
    const id = unknown(item);
    return id ? unknownScrollName(labels[id]) : lex.itemName(item);
  };
  l.itemGloss = (item) => (unknown(item) ? null : lex.itemGloss(item));
  return l;
}
