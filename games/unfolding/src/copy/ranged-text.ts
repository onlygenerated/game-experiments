/**
 * Bet 017: the words for ranged weapons (bows, slings, crossbows). Log lines are second person
 * ("you"); the log retells them about the character when the AI plays (copy/voice.ts).
 */
import { BOWS, RANGED, STAFFS } from '../engine/ranged.ts';
import type { Item } from '../engine/types.ts';
import { fill } from './fill.ts';
import { throwWord } from './throw-text.ts';

/** Index for index with engine/ranged.ts BOWS. `shot`: what one shot is called. */
export const BOW_WORDS: { name: string; shot: string }[] = [
  { name: 'Sling', shot: 'stone' },
  { name: 'Short bow', shot: 'arrow' },
  { name: 'Longbow', shot: 'arrow' },
  { name: 'Crossbow', shot: 'bolt' },
];

const indexOf = (item: Pick<Item, 'key'>) => Number(item.key?.split(':')[1] ?? 0);

/** Bet 018: staffs, index for index with engine/ranged.ts STAFFS. `shot`: what one bolt is called. */
export const STAFF_WORDS: { name: string; shot: string; does: string }[] = [
  { name: 'Staff of Firebolt', shot: 'firebolt', does: 'A bolt of fire' },
  { name: 'Staff of Lightning', shot: 'lightning', does: 'Passes through every foe on its line' },
  { name: 'Staff of Frost', shot: 'frost bolt', does: `Stuns what it hits for ${STAFFS[2].stun} turns` },
];

const isStaff = (item: Pick<Item, 'key'>) => !!item.key?.startsWith('staff');

/** A bow's or staff's plain name ("Short bow", "Staff of Frost"). */
export function bowName(item: Pick<Item, 'key'>): string {
  if (isStaff(item)) return (STAFF_WORDS[indexOf(item)] ?? STAFF_WORDS[0]).name;
  return (BOW_WORDS[indexOf(item)] ?? BOW_WORDS[0]).name;
}

/** Bet 018: the pack's facts for a staff: bolt damage, range, charges and how fast they come back. */
export function staffFacts(item: Item, dmgNow: number): string[] {
  const i = indexOf(item);
  const def = STAFFS[i] ?? STAFFS[0];
  return [
    `Bolt ${dmgNow}`,
    `Range ${item.range ?? def.range}`,
    `Charges ${item.charges ?? 0}/${item.maxCharges ?? def.charges}`,
    `+1 charge every ${def.recharge} turns`,
    (STAFF_WORDS[i] ?? STAFF_WORDS[0]).does,
  ];
}

/** Bet 018: log lines for staffs. */
export const MAGIC_MESSAGES = {
  equip: 'You take up the {item}. It holds {n} charges and gets one back every {turns} turns.',
  empty: 'Your {item} has no charges left. The next comes back in {turns} turns.',
} as const;

export function magicMessage(id: keyof typeof MAGIC_MESSAGES, vars: { item?: string; n?: number; turns?: number } = {}): string {
  const item = vars.item ? vars.item.charAt(0).toLowerCase() + vars.item.slice(1) : '';
  return MAGIC_MESSAGES[id].replace('{item}', item).replace('{n}', String(vars.n ?? '')).replace('{turns}', String(vars.turns ?? ''));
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
  return fill(RANGED_MESSAGES[id], { item, shot: vars.shot ?? 'shot', foe: vars.foe ?? '', n: String(vars.n ?? ''), notes: vars.notes ?? '' });
}

/** What one shot from this bow is called. */
export function shotWord(item: Pick<Item, 'key'>): string {
  if (item.key?.startsWith('thrown')) return throwWord(item);
  if (isStaff(item)) return (STAFF_WORDS[indexOf(item)] ?? STAFF_WORDS[0]).shot;
  return (BOW_WORDS[indexOf(item)] ?? BOW_WORDS[0]).shot;
}
