/**
 * Bet 015 slice 3 (I-09): an untried potion type goes by how it looks, shuffled per world,
 * until the hero drinks one. Only a world of variables' typed potions; the plain healing
 * potion of other worlds is always known.
 */
export const POTION_LOOKS = [
  'Cloudy blue', 'Fizzing amber', 'Murky green', 'Glowing white', 'Smoky grey', 'Bubbling red',
  'Thick violet', 'Clear', 'Golden', 'Swirling pink', 'Oily black', 'Milky',
] as const;

/** What an untried potion is called: 'Fizzing amber potion'. */
export function unknownPotionName(look: string): string {
  return `${look} potion`;
}

/** Shown in place of what an untried potion does. */
export const UNKNOWN_POTION_DOES = 'Unknown: drink it to find out';

/** Logged after drinking an untried potion whose message doesn't name it. */
export function potionLearned(item: string): string {
  return `That was a ${item}.`;
}
