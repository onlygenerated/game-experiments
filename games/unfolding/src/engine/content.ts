import { alt, has, RULE_ORDER, RULES, type RuleCtx } from '../rules/rules.ts';
import { rollFlag } from './flags.ts';
import type { Lexicon } from '../copy/lexicon.ts';
import { BALANCE as B } from './balance.ts';
import { idx, randomFloorTile } from './dungeon.ts';
import type { Rng } from './rng.ts';
import { dial, levelOf, scaleCount } from '../rules/dials.ts';
import { foeWeight, itemFactor, pickElement } from './almanac.ts';
import { magicOdds, potionWeights } from '../rules/world-model.ts';
import { SCROLL_IDS, SCROLLS, type ScrollId } from './scrolls.ts';
import { enchantedName } from '../copy/scrolls-text.ts';
import { rollEnchant } from './enchantments.ts';
import { GATES } from './gates.ts';
import { BOWS, pickBow, STAFFS } from './ranged.ts';
import { pickThrown, THROWN } from './throwing.ts';
import { thrownLabel } from '../copy/throw-text.ts';
import type { Element, Floor, FloorItem, Item, ItemKind, Monster, MonsterKind } from './types.ts';

/** Arms genotypes. Their names come from the premise, index for index. */
interface ArmsDef {
  value: number;
  weight: number;
  dur: number;
  minDepth: number;
}

// Attack grows with weight, so the best weapons are exactly the ones Weight punishes.
export const WEAPONS: ArmsDef[] = [
  { value: 2, weight: 1, dur: 30, minDepth: 1 },
  { value: 3, weight: 2, dur: 40, minDepth: 1 },
  { value: 4, weight: 3, dur: 35, minDepth: 2 },
  { value: 6, weight: 5, dur: 30, minDepth: 3 },
  { value: 8, weight: 6, dur: 45, minDepth: 3 },
  { value: 10, weight: 8, dur: 50, minDepth: 5 },
];

export const ARMORS: ArmsDef[] = [
  { value: 1, weight: 1, dur: 40, minDepth: 1 },
  { value: 2, weight: 3, dur: 50, minDepth: 2 },
  { value: 4, weight: 5, dur: 60, minDepth: 4 },
];

/** Foe genotypes. Names, glyphs and colours come from the premise. */
export interface MonsterDef {
  hp: number;
  atk: number;
  def: number;
  xp: number;
  /** Ticks per action: 2 = acts twice per turn, 0.5 = every other turn. */
  speed: number;
  erratic: boolean;
  /** Volley only: keeps its distance and shoots back. */
  skirmish?: boolean;
}

export const MONSTERS: Record<MonsterKind, MonsterDef> = {
  rat: { hp: 3, atk: 1, def: 0, xp: 2, speed: 1, erratic: false },
  bat: { hp: 4, atk: 2, def: 0, xp: 3, speed: 2, erratic: true },
  // Under Volley, goblins keep their distance and shoot back.
  goblin: { hp: 8, atk: 3, def: 1, xp: 5, speed: 1, erratic: false, skirmish: true },
  slime: { hp: 12, atk: 2, def: 0, xp: 4, speed: 0.5, erratic: false },
};

export interface GenCtx {
  rng: Rng;
  ctx: RuleCtx;
  /** The world's words: what generated things are called. */
  lex: Lexicon;
  nextId: () => number;
  /** Bet 019: Slaying found here never slays this family (the world's Ruling family). */
  noSlay?: MonsterKind;
  /** Bet 019: monsters made here are this many floors deeper (the hard step). */
  deeper?: number;
  /** Bet 019: the hard step is the Ruling family's stronghold: most foes are of this kind. */
  stronghold?: MonsterKind;
}

/** Index into the table of an arms entry for this depth. */
function pickArms(table: ArmsDef[], depth: number, rng: Rng): number {
  const ok = table.map((d, i) => [d, i] as const).filter(([d]) => d.minDepth <= depth + 1);
  // Favour the newest-unlocked entries so deeper floors feel like an upgrade.
  return rng.weighted(ok.map(([, i], k) => [i, 1 + k] as [number, number]));
}

export function makeItem(kind: ItemKind, depth: number, g: GenCtx): Item {
  const { rng } = g;
  const base = { id: g.nextId(), kind, weight: 0, element: null as Element | null, dur: 0, maxDur: 0 };
  switch (kind) {
    case 'potion': {
      // Bet 008: a world of variables splits its potions among five types by their shares.
      // Other worlds (and a world whose only potions are Healing) draw nothing, as before.
      const weights = g.ctx.model ? potionWeights(g.ctx.model).filter(([, w]) => w > 0) : [];
      if (!weights.length || (weights.length === 1 && weights[0][0] === 'healing')) {
        return { ...base, key: 'potion', name: g.lex.premise.items.restorative, heal: B.potion.heal, ...(weights.length ? { potion: 'healing' as const } : {}) };
      }
      const type = rng.weighted(weights);
      return { ...base, key: `potion:${type}`, name: g.lex.premise.items.restorative, potion: type, ...(type === 'healing' ? { heal: B.potion.heal } : {}) };
    }
    case 'scroll': {
      // Bet 015: one of the five scrolls, by SCROLLS.weights.
      const type = rng.weighted(SCROLL_IDS.map((id) => [id, SCROLLS.weights[id]] as [ScrollId, number]));
      return { ...base, key: `scroll:${type}`, name: 'scroll', scroll: type };
    }
    case 'gold':
    {
      const amount = rng.int(B.loot.goldPile[0], B.loot.goldPile[1]) + depth * B.loot.goldPerDepth;
      // The almanac's gold, times the Commerce level.
      const f = (g.ctx.almanac?.gold ?? 1) * (has(g.ctx, 'commerce') ? dial(g.ctx, 'commerce').gold : 1);
      return { ...base, key: 'gold', name: g.lex.premise.items.currency, amount: f === 1 ? amount : Math.max(1, Math.round(amount * f)) };
    }
    case 'ammo':
      return { ...base, key: 'ammo', name: g.lex.role('ammos'), amount: rng.int(B.harm.ammoPile[0], B.harm.ammoPile[1]) };
    case 'food': {
      const i = rng.weighted(B.food.kinds.map((k, i) => [i, k[1]] as [number, number]));
      return { ...base, key: `food:${i}`, name: g.lex.premise.items.foods[i], nourish: B.food.kinds[i][0] };
    }
    case 'bow': {
      // Bet 017: a launcher; its shots never run out. Enchanted or cursed like a weapon.
      const i = pickBow(depth, (w) => rng.weighted(w));
      const def = BOWS[i];
      const item: Item = { ...base, key: `bow:${i}`, name: 'bow', atk: def.dmg, range: def.range };
      if (g.ctx.model) rollEnchant(item, depth, rng.state, false, g.noSlay, magicOdds(g.ctx.model));
      // Bet 027: now and then only one character can use it.
      if (g.ctx.model) rollFlag(item, depth, rng.state);
      return item;
    }
    case 'staff': {
      // Bet 018: a staff of bolts, with charges that refill by themselves.
      const i = rng.int(0, STAFFS.length - 1);
      const def = STAFFS[i];
      const staff: Item = { ...base, key: `staff:${i}`, name: 'staff', atk: def.dmg, range: def.range, charges: def.charges, maxCharges: def.charges };
      // Bet 027: now and then only one character can use it.
      if (g.ctx.model) rollFlag(staff, depth, rng.state);
      return staff;
    }
    case 'thrown': {
      // Bet 021: a pile of darts, javelins or fire flasks; one pack slot for the stack.
      const i = pickThrown(depth, (w) => rng.weighted(w));
      const def = THROWN[i];
      return { ...base, key: `thrown:${i}`, name: 'thrown', atk: def.dmg, range: def.range, amount: rng.int(def.pile[0], def.pile[1]) };
    }
    case 'weapon':
    case 'armor': {
      const table = kind === 'weapon' ? WEAPONS : ARMORS;
      const i = pickArms(table, depth, rng);
      const def = table[i];
      const element = kind === 'weapon' && rng.chance(B.loot.elementalWeaponChance) ? pickElement(g.ctx.almanac, rng) : null;
      const item: Item = {
        ...base,
        key: `${kind}:${i}`,
        name: (kind === 'weapon' ? g.lex.premise.items.weapons : g.lex.premise.items.armors)[i],
        ...(kind === 'weapon' ? { atk: def.value } : { def: def.value }),
        weight: def.weight,
        element,
        dur: def.dur * B.durability.scale,
        maxDur: def.dur * B.durability.scale,
      };
      // Bet 011: in a world of variables, now and then a piece is rare (an extra draw only there, and only while the chance is above 0).
      if (g.ctx.model && B.rare.chance > 0 && rng.chance(B.rare.chance)) makeRare(item, g.noSlay);
      // Bet 016: in a world of variables, some gear carries an enchantment (Masterwork always). Own stream.
      if (g.ctx.model) rollEnchant(item, depth, rng.state, false, g.noSlay, magicOdds(g.ctx.model));
      // Bet 027: now and then only one character can use it (never a Masterwork piece).
      if (g.ctx.model && !item.rare) rollFlag(item, depth, rng.state);
      return item;
    }
  }
}

/** Bet 011: make a weapon or armour rare: better numbers, longer life, its own name. */
export function makeRare(item: Item, noSlay?: MonsterKind): Item {
  if (item.rare || (item.kind !== 'weapon' && item.kind !== 'armor')) return item;
  item.rare = true;
  if (item.kind === 'weapon') item.atk = (item.atk ?? 0) + B.rare.atk;
  else item.def = (item.def ?? 0) + B.rare.def;
  item.dur *= B.rare.dur;
  item.maxDur *= B.rare.dur;
  // Bet 016: Masterwork always carries an enchantment, and is never cursed.
  delete item.curse;
  rollEnchant(item, 0, item.maxDur, true, noSlay);
  return item;
}

export function makeMonster(kind: MonsterKind, depth: number, g: GenCtx, x: number, y: number): Monster {
  const def = MONSTERS[kind];
  // Bet 019: the hard step's foes are made deeper.
  depth += g.deeper ?? 0;
  const growth = has(g.ctx, 'growth');
  // Growth's level scales how fast foes outgrow the shallows.
  const scale = growth ? dial(g.ctx, 'growth').foeScale : 1;
  let hp = def.hp + Math.floor((depth - 1) * B.monsters.hpPerDepth[growth ? 0 : 1] * scale);
  let atk = def.atk + Math.floor(((depth - 1) * scale) / B.monsters.atkEveryDepths[growth ? 0 : 1]);
  // Toughness (world variables): foes' own HP and attack. 1 and +0 everywhere else.
  const T = dial(g.ctx, 'peril');
  if (T.foeHp !== 1) hp = Math.max(1, Math.round(hp * T.foeHp));
  if (T.foeAtk !== 0) atk = Math.max(1, atk + T.foeAtk);
  const m: Monster = {
    id: g.nextId(),
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    atk,
    def: def.def,
    xp: def.xp + depth,
    lvl: depth,
    aware: false,
    stun: 0,
    element: g.rng.chance(B.monsters.elementalChance) ? pickElement(g.ctx.almanac, g.rng) : null,
  };
  // Things at level 3+: foes pick things up too, and some arrive holding a potion.
  const carry = has(g.ctx, 'things') ? dial(g.ctx, 'things').carry : 0;
  if (carry && g.rng.chance(carry)) m.carry = makeItem('potion', depth, g);
  return m;
}

export function monsterKindFor(depth: number, g: GenCtx): MonsterKind {
  if (!has(g.ctx, 'bestiary')) return 'rat';
  // Bet 019: the hard step is the Ruling family's stronghold.
  if (g.stronghold && g.rng.chance(GATES.family)) return g.stronghold;
  // Bestiary's level brings bigger foes sooner (deep) and in greater variety; the almanac sets the mix.
  const B2 = dial(g.ctx, 'bestiary');
  const d = depth + B2.deep;
  const a = g.ctx.almanac;
  const w = (k: MonsterKind, n: number) => [k, (k === 'rat' ? n : n * B2.variety) * foeWeight(a, k)] as [MonsterKind, number];
  const table: [MonsterKind, number][] = [w('rat', 3), w('bat', 2)];
  if (d >= 4) table.push(w('goblin', 2));
  if (d >= 5) table.push(w('slime', 1));
  const live = table.filter(([, n]) => n > 0);
  return live.length ? g.rng.weighted(live) : 'rat';
}

/** Items a rule contributes to one floor. Used at generation and when a rule arrives mid-floor. */
export function itemsForRule(rule: keyof typeof RULES, floor: Floor, g: GenCtx): Item[] {
  return RULES[rule].loot?.(floor.depth, g, makeItem) ?? [];
}

export function scatter(items: Item[], floor: Floor, g: GenCtx, taken: (x: number, y: number) => boolean): FloorItem[] {
  const out: FloorItem[] = [];
  for (const item of items) {
    const p = randomFloorTile(floor, g.rng, (x, y) => taken(x, y) || out.some((o) => o.x === x && o.y === y));
    if (p) out.push({ item, x: p.x, y: p.y });
  }
  return out;
}

/** How many foes a floor holds under Peril. A single room gets a smaller crowd. */
export function monsterCount(floor: Floor, ctx: RuleCtx): number {
  const M = B.monsters;
  let count = Math.min(M.countCap, M.countBase + Math.ceil(floor.depth * M.countPerDepth));
  if (alt(ctx, 'bestiary')) count += M.swarmExtra;
  // Peril's level and the almanac's density multiply; Bestiary's level adds.
  const f = (has(ctx, 'peril') ? dial(ctx, 'peril').foes : 1) * (ctx.almanac?.density ?? 1);
  if (f !== 1) count = Math.min(M.countCap, Math.round(count * f));
  if (has(ctx, 'bestiary')) count += dial(ctx, 'bestiary').extra;
  if (ctx.space === 'caverns' || floor.caverns) count = Math.ceil(count * B.space.caveFoes);
  if (floor.solo) {
    const r = floor.rooms[0];
    count = Math.min(count, Math.max(2, Math.floor((r.w * r.h) / M.soloTilesPerFoe)));
  }
  return count;
}

/** Place `count` foes on open tiles that `avoid` doesn't rule out. */
export function spawnMonsters(floor: Floor, g: GenCtx, count: number, avoid: (x: number, y: number) => boolean): Monster[] {
  const monsters: Monster[] = [];
  const occupied = (x: number, y: number) =>
    avoid(x, y) || monsters.some((m) => m.x === x && m.y === y) || floor.glimmer[idx(floor, x, y)] !== undefined;
  for (let i = 0; i < count; i++) {
    const p = randomFloorTile(floor, g.rng, occupied);
    if (!p) continue;
    monsters.push(makeMonster(monsterKindFor(floor.depth, g), floor.depth, g, p.x, p.y));
  }
  return monsters;
}

/** Loot from every active item-bearing rule. */
export function lootFor(floor: Floor, g: GenCtx): Item[] {
  const loot: Item[] = [];
  for (const rule of RULE_ORDER) {
    if (has(g.ctx, rule) && RULES[rule].loot) loot.push(...itemsForRule(rule, floor, g));
  }
  return scaleLoot(loot, floor.depth, g);
}

/**
 * Things' level and the almanac's item lines resize a floor's loot, kind by
 * kind: fewer means some are left out, more means extra ones of that kind.
 * At level 2 with today's almanac it draws nothing and changes nothing.
 */
export function scaleLoot(loot: Item[], depth: number, g: GenCtx): Item[] {
  const things = levelOf(g.ctx, 'things') ? dial(g.ctx, 'things').items : 1;
  const out: Item[] = [];
  const kinds = [...new Set(loot.map((i) => i.kind))];
  for (const kind of kinds) {
    const of = loot.filter((i) => i.kind === kind);
    const f = kind === 'ammo' ? 1 : things * itemFactor(g.ctx.almanac, kind);
    const n = scaleCount(of.length, f, () => g.rng.next());
    out.push(...of.slice(0, n));
    for (let k = of.length; k < n; k++) out.push(makeItem(kind, depth, g));
  }
  // Keep the original order for what stays, so an unchanged floor scatters the same way.
  return loot.filter((i) => out.includes(i)).concat(out.filter((i) => !loot.includes(i)));
}

export function populate(floor: Floor, g: GenCtx): { monsters: Monster[]; items: FloorItem[] } {
  const near = floor.solo ? 1 : 2;
  const isStart = (x: number, y: number) => Math.abs(x - floor.start.x) <= near && Math.abs(y - floor.start.y) <= near;
  const shrineAt = (x: number, y: number) => !!floor.shrine && floor.shrine.pos.x === x && floor.shrine.pos.y === y;
  const monsters = has(g.ctx, 'peril') ? spawnMonsters(floor, g, monsterCount(floor, g.ctx), (x, y) => isStart(x, y) || shrineAt(x, y)) : [];
  const items = scatter(lootFor(floor, g), floor, g, (x, y) => (x === floor.start.x && y === floor.start.y) || shrineAt(x, y));
  return { monsters, items };
}

/** What an item is called right now: currency shows its amount, and Elements reveals an element. */
export function itemLabel(item: Item, ctx: RuleCtx, lex: Lexicon): string {
  if (item.kind === 'gold') return lex.t('item.currency', { n: item.amount ?? 0 });
  if (item.kind === 'ammo') return lex.t('item.ammo', { n: item.amount ?? 0 });
  if (item.kind === 'thrown') return thrownLabel(item);
  const name = enchantedName(lex.itemName(item), item.plus);
  if (item.element && has(ctx, 'elements')) return lex.t('item.elemental', { Element: lex.element(item.element).Adj, item: name });
  return name;
}

export function itemGlyph(item: Item): string {
  return { potion: '!', gold: '$', weapon: ')', armor: '[', food: '%', ammo: '/', scroll: '?', bow: '}', staff: '/', thrown: '(' }[item.kind];
}
