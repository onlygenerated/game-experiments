/**
 * Bet 015: the words for scrolls. Log lines are second person ("you"); the log retells them
 * about the character when the AI plays (copy/voice.ts).
 */
import { SCROLLS, type ScrollId } from '../engine/scrolls.ts';
import type { Lexicon } from './lexicon.ts';

const S = SCROLLS;

export const SCROLL_WORDS: Record<ScrollId, { name: string; item: string; does: string }> = {
  enchantWeapon: { name: 'Enchant Weapon', item: 'Scroll of Enchant Weapon', does: `Your weapon's attack +${S.enchant}, for good` },
  enchantArmour: { name: 'Enchant Armour', item: 'Scroll of Enchant Armour', does: `Your armour's defence +${S.enchant}, for good` },
  teleport: { name: 'Teleportation', item: 'Scroll of Teleportation', does: `Moves you to a random spot on this floor, at least ${S.teleportMin} tiles away` },
  mapping: { name: 'Magic Mapping', item: 'Scroll of Magic Mapping', does: "Shows this floor's whole layout and its stairs (not its monsters or items)" },
  light: { name: 'Light', item: 'Scroll of Light', does: `Sight +${S.lightSight} tiles for ${S.lightTurns} turns` },
  identify: { name: 'Identify', item: 'Scroll of Identify', does: 'Names every unknown potion and scroll in your pack, and shows any curse on gear you carry' },
  insight: { name: 'Insight', item: 'Scroll of Insight', does: `Names ${S.insight} of this world's least-known scales outright` },
};

/** Log lines when a scroll is read ({item}: the weapon or armour it touched). */
export const SCROLL_MESSAGES: Record<ScrollId | 'enchantWeaponNone' | 'enchantArmourNone' | 'teleportFailed' | 'lightEnds' | 'identifyNone' | 'insightNone', string> = {
  enchantWeapon: `You read the Scroll of Enchant Weapon. Your {item} glows: attack +${S.enchant}.`,
  enchantWeaponNone: 'You read the Scroll of Enchant Weapon, but you hold no weapon. The scroll crumbles.',
  enchantArmour: `You read the Scroll of Enchant Armour. Your {item} glows: defence +${S.enchant}.`,
  enchantArmourNone: 'You read the Scroll of Enchant Armour, but you wear no armour. The scroll crumbles.',
  teleport: 'You read the Scroll of Teleportation and land somewhere else on this floor.',
  teleportFailed: 'You read the Scroll of Teleportation. The air shimmers, but you stay put.',
  mapping: 'You read the Scroll of Magic Mapping. The whole floor appears on your map.',
  light: `You read the Scroll of Light. Sight +${S.lightSight} for ${S.lightTurns} turns.`,
  lightEnds: 'The light around you fades.',
  identify: 'You read the Scroll of Identify. It names {list}.',
  identifyNone: 'You read the Scroll of Identify, but you carry nothing unknown. The scroll crumbles.',
  insight: 'You read the Scroll of Insight. The world shows you what it hides.',
  insightNone: 'You read the Scroll of Insight, but this world has nothing left to show you. The scroll crumbles.',
};

export function scrollMessage(id: keyof typeof SCROLL_MESSAGES, item = ''): string {
  // {list}: names as they are (Identify); {item}: one piece of gear, lower-cased mid-sentence.
  return SCROLL_MESSAGES[id].replace('{list}', item).replace('{item}', item.charAt(0).toLowerCase() + item.slice(1));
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
 * One game's lexicon with its world's knowledge (I-09): an item kind the hero hasn't learned
 * goes by `hidden(item)` (a scroll's label, a potion's look) and has no gloss, which would
 * give the real name away. Everything else is the world's own words.
 */
export function withHiddenNames(lex: Lexicon, hidden: (item: { key?: string }) => string | null): Lexicon {
  const l = Object.create(lex) as Lexicon;
  l.itemName = (item) => hidden(item) ?? lex.itemName(item);
  l.itemGloss = (item) => (hidden(item) ? null : lex.itemGloss(item));
  return l;
}
