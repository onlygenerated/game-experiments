/**
 * Bet 017: the words for ranged weapons (bows, slings, crossbows). Log lines are second person
 * ("you"); the log retells them about the character when the AI plays (copy/voice.ts).
 */
import { BOWS, RANGED } from '../engine/ranged.ts';
import type { Item } from '../engine/types.ts';

/** Index for index with engine/ranged.ts BOWS. `shot`: what one shot is called. */
export const BOW_WORDS: { name: string; shot: string }[] = [
  { name: 'Sling', shot: 'stone' },
  { name: 'Short bow', shot: 'arrow' },
  { name: 'Longbow', shot: 'arrow' },
  { name: 'Crossbow', shot: 'bolt' },
];

const indexOf = (item: Pick<Item, 'key'>) => Number(item.key?.split(':')[1] ?? 0);

/** A bow's plain name ("Short bow"). */
export function bowName(item: Pick<Item, 'key'>): string {
  return (BOW_WORDS[indexOf(item)] ?? BOW_WORDS[0]).name;
}

/** The pack's facts for a bow: damage, range, and a slow load. */
export function bowFacts(item: Item, dmgNow: number): string[] {
  const def = BOWS[indexOf(item)] ?? BOWS[0];
  const facts = [`Shot ${dmgNow}`, `Range ${item.range ?? def.range}`];
  if (def.cost > 1) facts.push(`${def.cost} turns a shot`);
  facts.push(`+1 shot damage every ${RANGED.levelsPerDmg} levels`);
  return facts;
}

/** The empty bow slot in the pack. */
export const NO_BOW = 'No bow';
/** The pack's button to take up a bow. */
export const EQUIP_BOW = 'Equip';

/** Log lines for shooting ({shot}: stone, arrow or bolt). */
export const RANGED_MESSAGES = {
  equip: 'You take up the {item}. Fire it at a foe in range; it never runs out.',
  hit: 'Your {shot} hits the {foe} for {n}{notes}.',
  miss: 'Your {shot} misses the {foe}.',
  wide: 'Your {shot} flies wide.',
  none: 'No clear shot at anything.',
} as const;

export function rangedMessage(id: keyof typeof RANGED_MESSAGES, vars: { item?: string; shot?: string; foe?: string; n?: number; notes?: string } = {}): string {
  const item = vars.item ? vars.item.charAt(0).toLowerCase() + vars.item.slice(1) : '';
  return RANGED_MESSAGES[id]
    .replace('{item}', item)
    .replace('{shot}', vars.shot ?? 'shot')
    .replace('{foe}', vars.foe ?? '')
    .replace('{n}', String(vars.n ?? ''))
    .replace('{notes}', vars.notes ?? '');
}

/** What one shot from this bow is called. */
export function shotWord(item: Pick<Item, 'key'>): string {
  return (BOW_WORDS[indexOf(item)] ?? BOW_WORDS[0]).shot;
}
