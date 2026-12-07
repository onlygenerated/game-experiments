/**
 * Words for rule dials and the world almanac (classic dungeon terms). Kept out
 * of the engine like every other player-visible word.
 */
import type { AlmanacKey } from '../engine/almanac.ts';

export interface DialWords {
  name: string;
  /** Seeded rules: what they wait for. */
  needs?: string;
  up: string;
  down: string;
  /** What levels 1–4 do, in a line each. */
  levels?: [string, string, string, string];
}

export const DIAL_WORDS: Record<string, DialWords> = {
  peril: {
    name: 'Peril',
    up: 'Damage dealt, XP per kill',
    down: 'Damage taken, foe count',
    levels: [
      'XP ×0.8. All damage ×0.8, 25% fewer foes.',
      'Today.',
      'XP ×1.3, 10% critical hits (×2) for everyone. All damage ×1.25, 25% more foes.',
      'XP ×1.6, first hit on an unhurt target ×2 (both ways). All damage ×1.5.',
    ],
  },
  hunger: {
    name: 'Hunger',
    up: 'Regeneration',
    down: 'Satiety drain',
    levels: [
      'Regen 1 HP / 12 turns. Drain ×0.5.',
      'Today.',
      'Regen ×2. Drain ×1.5; slain foes sometimes leave a meal.',
      'Regen ×3, meals heal 30%. Drain ×2; starving bites every 3 turns.',
    ],
  },
  weight: {
    name: 'Weight',
    needs: 'gear',
    up: 'Stagger, armour absorb',
    down: 'Slow swings and steps over STR',
    levels: [
      'Stagger = weight ×4%. Slow only when weight > STR + 2.',
      'Today.',
      'Stagger ×12%, armour absorbs weight/2. Over STR still slows.',
      'Heavy hits knock down. Gear over STR does nothing.',
    ],
  },
  durability: {
    name: 'Durability',
    needs: 'gear',
    up: 'Forge bonus, final blow',
    down: 'Wear, shattering',
    levels: [
      'Forge +1, final blow ×2. Wear ×0.5.',
      'Today.',
      'Forge +3, final blow ×4. Wear ×1.5.',
      'Final blow ×5. Every item shatters in about 10 uses.',
    ],
  },
  darkness: {
    name: 'Darkness',
    up: 'Sneak attack multiplier',
    down: 'Sight radius',
    levels: [
      'Sneak ×1.5. Sight 7; foes spot you within 6.',
      'Today.',
      'Sneak ×3, foes lose you fast. Sight 3.',
      'Sneak kills unaware foes outright. Sight 1.',
    ],
  },
  growth: {
    name: 'Growth',
    up: 'XP rate, stat points',
    down: 'Foe scaling with depth',
    levels: [
      'XP ×0.8. Foe scaling ×0.8.',
      'Today.',
      'XP ×1.3, 2 stat points per level. Foe scaling ×1.3.',
      'Every 3rd kill offers a stat point. Foe scaling ×1.3.',
    ],
  },
  things: {
    name: 'Things',
    up: 'Items per floor',
    down: 'Foes pick up and use items',
    levels: [
      'Items ×0.75. Foes never touch items.',
      'Today.',
      'Items ×1.4. 20% of foes carry a potion and drink it when hurt.',
      'Items ×2. 35% of foes carry a potion; every carried item drops.',
    ],
  },
  elements: {
    name: 'Elements',
    up: 'Elemental damage, lure-able hazards',
    down: 'Hazard damage, spreading hazards',
    levels: [
      'Opposite element ×1.5. Hazards deal 1.',
      'Today.',
      'Opposite element ×3. Hazards deal 3 and spread every 10 turns; ember foes heal in fire.',
      'Opposite element ×3. Hazards deal 4 and spread every 4 turns.',
    ],
  },
  arcana: {
    name: 'Arcana',
    needs: 'Growth',
    up: 'Mana, spell power',
    down: 'Max HP',
    levels: [
      'Mana ×0.75. Max HP −1.',
      'Today.',
      'Spell power ×1.5, mana ×1.25. Max HP −6.',
      'Mana regen ×3, mana ×1.5. Max HP −8.',
    ],
  },
  bestiary: {
    name: 'Bestiary',
    up: 'Drops from foes',
    down: 'Foe count and variety',
    levels: [
      'Drops ×1.25. Fewer kinds of foe, later.',
      'Today.',
      'Drops ×2. +1 foe per floor, bigger foes sooner.',
      'Drops ×2.5. +2 foes per floor, bigger foes much sooner.',
    ],
  },
  momentum: {
    name: 'Momentum',
    up: 'Knockback, collision damage',
    down: 'You get knocked back too',
  },
  afflictions: {
    name: 'Afflictions',
    needs: 'Elements, Arcana or Traps',
    up: 'Status potency you inflict',
    down: 'Status potency you suffer',
  },
  morale: {
    name: 'Morale',
    up: 'Foes rout and can be spared',
    down: 'Your own nerve breaks',
  },
  noise: {
    name: 'Noise',
    up: 'You hear foes through walls',
    down: 'Your actions draw foes',
  },
  traps: {
    name: 'Traps',
    up: 'Lure foes onto traps',
    down: 'Trap density and damage',
  },
  chemistry: {
    name: 'Chemistry',
    needs: 'Elements',
    up: 'Fire and water spread',
    down: 'It spreads to you too',
  },
  fatigue: {
    name: 'Fatigue',
    up: 'Burst actions',
    down: 'Stamina drain',
  },
  encumbrance: {
    name: 'Encumbrance',
    needs: 'Things',
    up: 'Carry bonus from STR',
    down: 'Overload slows',
  },
  tempo: {
    name: 'Tempo',
    up: 'Speed gaps widen in your favour',
    down: 'And against you',
  },
  commerce: {
    name: 'Commerce',
    needs: 'Things',
    up: 'Gold drops, sell price',
    down: 'Prices',
    levels: [
      'Gold ×0.75. Prices ×0.75.',
      'Today.',
      'Gold ×1.5, sell for 75%. Prices ×1.5.',
      'Gold ×1.5, sell for 75%. Prices ×1.5.',
    ],
  },
};

/** Log lines for dials, with {placeholders}. */
export const DIAL_MESSAGES = {
  rise: '{rule} rises to {name} ({n}).',
  fall: '{rule} falls to {name} ({n}).',
  leave: '{rule} leaves the world.',
  meal: 'The meal heals {n}.',
  lesson: 'A kill worth learning from: one stat point.',
  foeDrinks: 'The {foe} drinks a potion.',
  heavyBlow: 'The {foe} lands a heavy blow.',
  /** The opening rulebook (bet 003), one rule per line. */
  book: '{rule} · {name}: {what}',
  bookPlain: '{rule}: {what}',
  absent: 'Absent here: {rules}.',
} as const;

/** What a rule does at this level, for the opening rulebook: the level's line, or the rule's own tagline at Firm (today's game). */
export function levelWhat(rule: string, lv: number, tagline: string): string {
  const l = DIAL_WORDS[rule]?.levels?.[lv - 1];
  return !l || lv === 2 ? tagline : l;
}

export function dialMessage(key: keyof typeof DIAL_MESSAGES, vars: Record<string, string | number> = {}): string {
  return DIAL_MESSAGES[key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export const ALMANAC_WORDS: Record<AlmanacKey, { label: string; note: string }> = {
  weapon: { label: 'Weapons', note: 'Share of the item mix (normalised).' },
  armor: { label: 'Armour', note: 'Share of the item mix.' },
  potion: { label: 'Potions', note: 'Share of the item mix.' },
  food: { label: 'Food', note: 'Share of the item mix. Lots of food makes high Hunger cheap.' },
  items: { label: 'Items per floor', note: 'Multiplied by the Things level.' },
  gold: { label: 'Gold', note: 'Pile size. Multiplied by the Commerce level.' },
  density: { label: 'Foe density', note: 'Multiplied by the Peril level.' },
  rat: { label: 'Rats', note: 'Common, weak.' },
  bat: { label: 'Bats', note: 'Fast and erratic.' },
  goblin: { label: 'Goblins', note: 'Armoured. From depth 4 (sooner with high Bestiary).' },
  slime: { label: 'Slimes', note: 'Slow and tough. From depth 5.' },
  hazards: { label: 'Hazard stones', note: 'Ember and frost stones per floor. Pairs with Elements.' },
  ember: { label: 'Ember share', note: 'Ember vs frost, for stones, foes and weapons.' },
};
