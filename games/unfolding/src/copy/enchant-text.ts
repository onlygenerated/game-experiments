/**
 * Bet 016: the words for enchantments on weapons and armour. Log lines are second person
 * ("you"); the log retells them about the character when the AI plays (copy/voice.ts).
 */
import { ENCHANTS as E, type CurseId, type EnchantId } from '../engine/enchantments.ts';
import type { Item, MonsterKind } from '../engine/types.ts';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Plural foe names for Slaying ("Goblin-slaying", "+100% damage to goblins"). */
export const SLAY_FOES: Record<MonsterKind, { one: string; many: string }> = {
  rat: { one: 'Rat', many: 'rats' },
  bat: { one: 'Bat', many: 'bats' },
  goblin: { one: 'Goblin', many: 'goblins' },
  slime: { one: 'Slime', many: 'slimes' },
};

/**
 * `name`: the enchantment's name. Weapons wear it in front ("Keen short sword"), armour after
 * ("Leather armour of Thorns"). `does`: the one line the pack shows.
 */
export const ENCHANT_WORDS: Record<EnchantId, { name: string; does: string }> = {
  keen: { name: 'Keen', does: `${pct(E.keenChance)} chance a hit does ${E.keenMult}x damage` },
  vampiric: { name: 'Vampiric', does: `+${E.vampiric} HP back on every hit` },
  stunning: { name: 'Stunning', does: `${pct(E.stunChance)} chance a hit stuns the foe for 1 turn` },
  slaying: { name: 'Slaying', does: `${E.slayMult}x damage to {foes}` },
  thorns: { name: 'Thorns', does: `A foe that hits you up close takes ${E.thorns} damage` },
  vitality: { name: 'Vitality', does: `Max HP +${E.vitality}` },
  evasion: { name: 'Evasion', does: `Foes' chance to hit you -${pct(1 - E.evasion)}` },
  mending: { name: 'Mending', does: `+1 HP every ${E.mendEvery} turns` },
  seeing: { name: 'Seeing', does: `Sight +${E.seeing} tiles` },
};

/** Curses: weapons wear the name in front, armour after, like enchantments. */
export const CURSE_WORDS: Record<CurseId, { name: string; does: string }> = {
  mercy: { name: 'Merciful', does: `${pct(E.mercyChance)} chance a hit heals the foe ${E.mercyHeal} HP` },
  clumsy: { name: 'Clumsy', does: `${pct(E.clumsyMiss)} chance a swing misses` },
  thirsting: { name: 'Thirsting', does: `${pct(E.thirstChance)} chance a hit costs you ${E.thirst} HP` },
  frailty: { name: 'Frailty', does: `Max HP -${E.frailty}` },
  vulnerability: { name: 'Vulnerability', does: `+${E.vulnerability} damage from every blow that lands on you` },
  gloom: { name: 'Gloom', does: `Sight -${E.gloom} tiles` },
};

/** What a known curse does, for the pack and the log. */
export function curseDoes(item: Pick<Item, 'curse'>): string {
  return item.curse ? CURSE_WORDS[item.curse].does : '';
}

/** Log lines for curses. */
export const CURSE_MESSAGES = {
  revealed: 'Your {item} is cursed and won’t come off ({does}). An Enchant scroll will lift it.',
  stuck: 'Your {item} is cursed and won’t come off.',
  lifted: 'The curse on your {item} lifts.',
  clumsy: 'Your weapon twists in your grip and misses the {foe}.',
  thirsting: 'Your weapon drinks from you: -{n} HP.',
  mercy: 'Your blow mends the {foe}: +{n} HP.',
} as const;

export function curseMessage(id: keyof typeof CURSE_MESSAGES, vars: { item?: string; foe?: string; n?: number; does?: string } = {}): string {
  const item = vars.item ? vars.item.charAt(0).toLowerCase() + vars.item.slice(1) : '';
  return CURSE_MESSAGES[id].replace('{item}', item).replace('{foe}', vars.foe ?? '').replace('{n}', String(vars.n ?? '')).replace('{does}', vars.does ?? '');
}

/** The pack's note on a known curse. */
export const CURSED_NOTE = 'Cursed: won’t come off until an Enchant scroll lifts it';

/** An enchanted piece's name: "Keen short sword", "Goblin-slaying mace", "Leather armour of Thorns". */
export function enchantName(name: string, item: Pick<Item, 'kind' | 'enchant' | 'slays'> & Partial<Pick<Item, 'curse' | 'curseKnown'>>): string {
  // A known curse names the piece the same way: "Clumsy short sword", "Leather armour of Gloom".
  if (item.curse && item.curseKnown) {
    const w = CURSE_WORDS[item.curse].name;
    return item.kind === 'armor' ? `${name} of ${w}` : `${w} ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  }
  const id = item.enchant;
  if (!id) return name;
  if (item.kind === 'armor') return `${name} of ${ENCHANT_WORDS[id].name}`;
  const lower = name.charAt(0).toLowerCase() + name.slice(1);
  const prefix = id === 'slaying' && item.slays ? `${SLAY_FOES[item.slays].one}-slaying` : ENCHANT_WORDS[id].name;
  return `${prefix} ${lower}`;
}

/** The pack's line for what an enchantment does. */
export function enchantDoes(item: Pick<Item, 'enchant' | 'slays'> & Partial<Pick<Item, 'curse' | 'curseKnown'>>): string | null {
  if (item.curse && item.curseKnown) return `${CURSED_NOTE}. ${curseDoes(item)}`;
  if (!item.enchant) return null;
  const line = ENCHANT_WORDS[item.enchant].does;
  return line.replace('{foes}', item.slays ? SLAY_FOES[item.slays].many : 'one kind of foe');
}

/** Notes added to an attack's log line ("You hit the rat for 4 (keen)."). */
export const ENCHANT_NOTES = { keen: 'keen', slaying: 'slaying' } as const;

/** Log lines for enchantments at work. */
export const ENCHANT_MESSAGES = {
  vampiric: 'Your weapon drinks: +{n} HP.',
  stunning: 'The {foe} is stunned.',
  thorns: 'Thorns: the {foe} takes {n} damage.',
} as const;

export function enchantMessage(id: keyof typeof ENCHANT_MESSAGES, vars: { foe?: string; n?: number } = {}): string {
  return ENCHANT_MESSAGES[id].replace('{foe}', vars.foe ?? '').replace('{n}', String(vars.n ?? ''));
}
