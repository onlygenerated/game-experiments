import { ENCHANTS } from '../engine/enchantments.ts';
import { canUse, flagsOf, wardOn } from '../engine/flags.ts';
import { GATES } from '../engine/gates.ts';
import { BUFF_IDS, hasBuff, type BuffId } from '../engine/buffs.ts';
import { SYNERGY, SYNERGY_PARTS, SYNERGY_IDS, partOn, synergiesWith } from '../engine/synergies.ts';
import { bowShot } from '../engine/ranged.ts';
import { throwShot } from '../engine/throwing.ts';
import { DIRS, distanceMap, idx, passable } from '../engine/dungeon.ts';
import { INVENTORY_CAP, type Action, type Game } from '../engine/game.ts';
import type { Rng } from '../engine/rng.ts';
import { MONSTERS } from '../engine/content.ts';
import { BALANCE } from '../engine/balance.ts';
import { exploredShare } from '../engine/scrolls.ts';
import { isKnown } from '../rules/lore.ts';
import { SCALE_IDS } from '../rules/world-model.ts';
import { T_UP, type Item, type Monster } from '../engine/types.ts';
import { derive } from '../rules/rules.ts';
import { fallenItems, lootersWithFallen } from '../engine/rescue.ts';

/**
 * How to fight, whatever the world's Means of Harm: aim at whatever is in
 * reach, shove what's in the way when there's nothing to aim with, and wait
 * for mana rather than walk into a crowd empty-handed. Null: nothing to fight.
 */
export function fightAction(g: Game, avoid?: Monster): Action | null {
  const p = g.run.player;
  const adjacent = DIRS.find((d) => g.monsterAt(p.x + d.x, p.y + d.y));
  const means = g.means;
  if (means.reach === 'adjacent') {
    // Bet 021: a fire flask for a boss or a bunch; a dart or javelin when it beats the bow.
    const thrown = throwAction(g, avoid, !!adjacent);
    if (thrown) return thrown;
    // Bet 017: with a bow, shoot what is coming; up close, swing unless the bow hits harder.
    const shot = g.shot;
    // Bet 018: a staff with no charges left is no help until one comes back.
    if (shot && !(shot.charged && (shot.from.charges ?? 0) <= 0)) {
      const s = g.stats;
      const bowBetter = shot.dmg / shot.cost > s.attack / s.attackCost;
      const target = g.targets().find((m) => m !== avoid && (!adjacent || bowBetter || cheb(m, p) <= 1));
      if (adjacent && !bowBetter) return { type: 'move', dx: adjacent.x, dy: adjacent.y };
      if (target) return { type: 'fire', x: target.x, y: target.y };
    }
    return adjacent ? { type: 'move', dx: adjacent.x, dy: adjacent.y } : null;
  }
  const loaded = means.cost === 'ammo' ? (p.ammo ?? 0) > 0 : means.cost === 'mana' ? p.mana >= 1 : true;
  const target = g.targets()[0];
  if (target && loaded) return { type: 'fire', x: target.x, y: target.y };
  if (adjacent) return { type: 'move', dx: adjacent.x, dy: adjacent.y };
  // Arcanum, out of mana with foes about: let it come back.
  if (means.cost === 'mana' && target) return { type: 'wait' };
  return null;
}

const cheb = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * Bet 021: when to throw. A fire flask at a boss, or where it would burn two or more foes; a dart
 * or javelin at a foe still walking up when it hits harder than the bow (or there is no bow), or
 * up close when it hits harder than the weapon.
 */
export function throwAction(g: Game, avoid: Monster | undefined, adjacent: boolean): Action | null {
  const p = g.run.player;
  const s = g.stats;
  const bow = g.shot;
  const bowDmg = bow && !(bow.charged && (bow.from.charges ?? 0) <= 0) ? bow.dmg / bow.cost : 0;
  for (const it of p.inventory) {
    if (it.kind !== 'thrown') continue;
    const shot = throwShot(p, it);
    const targets = g.targets(shot).filter((m) => m !== avoid);
    if (!targets.length) continue;
    if (shot.burst) {
      const t = targets.find((m) => m.boss || g.run.monsters.filter((o) => cheb(o, m) <= shot.burst!).length >= 2);
      if (t) return { type: 'throw', id: it.id, x: t.x, y: t.y };
      continue;
    }
    const t = targets[0];
    const close = cheb(t, p) <= 1;
    if (close ? shot.dmg > s.attack / s.attackCost : !adjacent && shot.dmg > bowDmg) return { type: 'throw', id: it.id, x: t.x, y: t.y };
  }
  return null;
}

/** Bet 017: how good a bow is for this hero: shot damage per turn, plus a little for an enchantment. */
export function bowScore(g: Game, it: Item | null | undefined): number {
  if (!it) return 0;
  // Bet 027: a bow or staff that needs a skill flag this hero lacks is no use to them.
  if (!canUse(g.run.player, it)) return -Infinity;
  const shot = bowShot({ ...g.run.player, bow: it });
  if (!shot) return 0;
  // Bet 018: a staff hits harder but only a few times a fight; weigh it down for that.
  if (shot.charged) return (shot.dmg + (shot.pierce ? 1 : 0) + (shot.stun ? 1 : 0)) * STAFF_WEIGHT + shot.range * 0.05;
  const syn = synergiesWith(g.run.player, it, carriedBuffs(g)).length ? SYNERGY.worth : 0;
  return (shot.dmg + (it.enchant ? ENCHANTS.worth : 0) + syn) / shot.cost + shot.range * 0.05;
}

/** Bet 018: how much a staff's bolt counts next to a bow's endless shots when the AI compares them. */
export const STAFF_WEIGHT = 0.6;
const isRanged = (i: Item) => i.kind === 'bow' || i.kind === 'staff';

/** Answer whatever is pending that isn't a rule shrine or a level-up: schisms and shops. */
function pendingAction(g: Game, rng: Rng): Action | null {
  const run = g.run;
  if (run.pending?.kind === 'schism') {
    const offers = run.floor.schism?.offers ?? [];
    return { type: 'schism', harm: offers.length ? rng.pick(offers) : null };
  }
  if (run.pending?.kind === 'shop') {
    const p = run.player;
    const stock = run.floor.merchant?.stock ?? [];
    const want = stock.find((i) => (i.kind === 'potion' || i.kind === 'ammo' || (i.kind === 'food' && g.has('hunger'))) && g.priceOf(i) <= p.gold && (i.kind === 'ammo' || p.inventory.length < 10));
    if (want) return { type: 'buy', id: want.id };
    return { type: 'leaveShop' };
  }
  return null;
}

/**
 * A simple greedy player used by tests to drive real runs: fight what's near,
 * drink when low, take the first shrine offer, otherwise head for the stairs.
 */
/** Per-game memory for the explorer: which rooms of the current floor it has stood in. */
/** A healing potion: the plain one, or the Healing type (bet 008). */
export const isHealing = (i: Item) => i.kind === 'potion' && (i.potion ?? 'healing') === 'healing';
/** I-09: a healing potion the hero knows is one (the AI goes by what the hero knows). */
const healingFor = (g: Game) => (i: Item) => isHealing(i) && g.knows(i);
const typed = (g: Game, type: NonNullable<Item['potion']>) => g.run.player.inventory.find((i) => i.kind === 'potion' && i.potion === type && g.knows(i));

/** Bet 022: the buff potions the hero carries and knows. */
const carriedBuffs = (g: Game): BuffId[] => BUFF_IDS.filter((id) => typed(g, id));

/** Bet 022: would drinking this buff now switch on a synergy (its other part is already active)? */
export function buffCompletes(g: Game, id: BuffId): boolean {
  const p = g.run.player;
  if (!SYNERGY.on) return false;
  return SYNERGY_IDS.some((s) => {
    const parts = SYNERGY_PARTS[s];
    const mine = parts.findIndex((part) => 'buff' in part && part.buff === id);
    // Brewer (any buff) only stretches a buff's length; it doesn't change when to drink.
    return mine >= 0 && partOn(p, parts[1 - mine]);
  });
}
/** I-09: a potion whose type this world hasn't taught yet. */
const untried = (g: Game) => g.run.player.inventory.find((i) => i.kind === 'potion' && !g.knows(i));
/** The floor each game last drank Detection on, so it drinks at most one per floor. */
const detectedOn = new WeakMap<Game, unknown>();

/**
 * When to drink the other potion types (bet 008):
 * Speed when a fight looks hard (two or more foes near, or hurt with a foe next to you);
 * Detection on a fresh floor with no foe in sight; Experience in any quiet moment.
 * Healing and Juice are handled with healing and eating.
 */
export function potionAction(g: Game, phase: 'fight' | 'calm'): Action | null {
  const p = g.run.player;
  const near = g.run.monsters.filter((m) => g.isVisible(m.x, m.y) && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 4);
  if (phase === 'fight') {
    if (p.haste || !near.length) return null;
    const adjacent = near.some((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 1);
    const speed = typed(g, 'speed');
    if (speed && (near.length >= 2 || (adjacent && p.hp < g.stats.maxHp * 0.7))) return { type: 'use', id: speed.id };
    // I-17: Might and Stoneskin for a boss or a crowd, once it's close.
    // Bet 022: when the potion completes a synergy, two foes are crowd enough.
    const boss = near.some((m) => m.boss);
    const worth = (id: BuffId) => boss || near.length >= (buffCompletes(g, id) ? 2 : 3);
    const might = typed(g, 'might');
    if (worth('might') && might && !hasBuff(p, 'might')) return { type: 'use', id: might.id };
    const stone = typed(g, 'stoneskin');
    if (worth('stoneskin') && stone && !hasBuff(p, 'stoneskin')) return { type: 'use', id: stone.id };
    return null;
  }
  // I-17: Regeneration while badly hurt, with no healing at hand.
  const regen = typed(g, 'regeneration');
  // Bet 022: with Deep Mending or Herbalist waiting to line up, drink it sooner (below 70%).
  const regenAt = buffCompletes(g, 'regeneration') ? 0.7 : 0.5;
  if (regen && !hasBuff(p, 'regeneration') && p.hp < g.stats.maxHp * regenAt && !p.inventory.some(healingFor(g))) return { type: 'use', id: regen.id };
  if (near.length) return null;
  // I-09: try an untried potion in a quiet moment once hurt, so a Healing one isn't wasted at full HP.
  const unknown = untried(g);
  if (unknown && p.hp < g.stats.maxHp) return { type: 'use', id: unknown.id };
  const xp = typed(g, 'experience');
  if (xp) return { type: 'use', id: xp.id };
  const det = typed(g, 'detection');
  if (det && !p.detect && detectedOn.get(g) !== g.run.floor && !g.run.monsters.some((m) => g.isVisible(m.x, m.y))) {
    detectedOn.set(g, g.run.floor);
    return { type: 'use', id: det.id };
  }
  return null;
}

/**
 * When to read scrolls (bet 015), in a quiet moment with no foe near: Enchant Weapon or
 * Armour once there is something to enchant; Magic Mapping on a fresh floor (under a quarter
 * explored); Light while a floor is still mostly unexplored. Teleportation is kept for
 * escapes (see `escapeAction`).
 */
export function scrollAction(g: Game): Action | null {
  const p = g.run.player;
  const scrolls = p.inventory.filter((i) => i.kind === 'scroll');
  if (!scrolls.length) return null;
  if (g.run.monsters.some((m) => g.isVisible(m.x, m.y) && Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 4)) return null;
  // Bet 015 slice 2: only kinds this world has taught; an unread one is tried in a quiet moment.
  const of = (id: NonNullable<Item['scroll']>) => (g.scrollKnown(id) ? scrolls.find((i) => i.scroll === id) : undefined);
  const unread = scrolls.find((i) => i.scroll && !g.scrollKnown(i.scroll));
  const explored = exploredShare(g.run.floor);
  const pick =
    (p.weapon && of('enchantWeapon')) ||
    (p.armor && of('enchantArmour')) ||
    (explored < 0.25 && of('mapping')) ||
    (!p.light && explored < 0.6 && of('light')) ||
    // Identify, once known: when two or more things in the pack are still unknown.
    (p.inventory.filter((i) => !g.knows(i) || (i.curse && !i.curseKnown)).length >= 2 && of('identify')) ||
    // Bet 026: Insight, once known, while the world still hides a scale.
    (!!g.world.model && SCALE_IDS.some((s) => !isKnown(g.world.lore, s)) && of('insight')) ||
    unread ||
    null;
  return pick ? { type: 'use', id: pick.id } : null;
}

/** Bet 015: badly hurt, nothing to heal with and a foe next to you: read Teleportation (or gamble on an unread scroll). */
export function escapeAction(g: Game): Action | null {
  const p = g.run.player;
  // A known Teleportation; failing that, an unread scroll is worth the gamble.
  const tele =
    p.inventory.find((i) => i.kind === 'scroll' && i.scroll === 'teleport' && g.scrollKnown('teleport')) ??
    p.inventory.find((i) => i.kind === 'scroll' && !!i.scroll && !g.scrollKnown(i.scroll));
  if (!tele || p.inventory.some(healingFor(g))) return null;
  const adjacent = g.run.monsters.some((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= 1);
  return adjacent ? { type: 'use', id: tele.id } : null;
}

/**
 * Bosses: can the hero win a straight fight? Compares the turns each side needs to kill the
 * other: the hero's hits (healing potions count as HP, a Speed potion halves the hero's turns)
 * against the boss's. A rough guess, as a person would make from the numbers they can see.
 */
export function canBeatBoss(g: Game, boss: Monster): boolean {
  const p = g.run.player;
  const s = g.stats;
  let heroDmg = Math.max(1, Math.ceil(s.attack * BALANCE.harm.power[g.ctx.harm]) - boss.def);
  // Bet 019: a weapon that slays the boss's kind (the help from another world on the hard step).
  if (p.weapon?.enchant === 'slaying' && p.weapon.slays === boss.kind) heroDmg = Math.ceil(heroDmg * ENCHANTS.slayMult);
  // Bet 027 slice 3: a ward this hero has no skill for makes the fight harder.
  const ward = wardOn(boss, p);
  heroDmg = Math.max(1, Math.ceil(heroDmg * ward.dmgMult) - ward.def - ward.regen);
  const bossDmg = Math.max(1, boss.atk - s.defense) + ward.venom;
  const heals = p.inventory.filter(healingFor(g)).length;
  const hp = p.hp + heals * Math.max(BALANCE.potion.heal, Math.round(s.maxHp * BALANCE.potions.healing));
  const fast = p.haste || typed(g, 'speed') ? 2 : 1;
  const heroTurns = (Math.ceil(boss.hp / heroDmg) * s.attackCost) / fast;
  const bossTurns = Math.ceil(hp / bossDmg) / MONSTERS[boss.kind].speed;
  return heroTurns <= bossTurns * BOSS_MARGIN;
}
/** Fight a boss only if the hero kills it in this share of the time it would take the boss. */
export const BOSS_MARGIN = 0.75;

/**
 * Bosses guard the stairs down. Fight one that looks beatable (drinking Speed first when it
 * gets close); otherwise keep away from it while there is anything else to do, and if it has
 * noticed you, drink Speed and run past it for the stairs. Null: no boss to worry about.
 * Returns 'avoid' when the explorer should steer around the boss but act as usual.
 */
export function bossAction(g: Game, rng: Rng): Action | 'avoid' | null {
  const run = g.run;
  const p = run.player;
  const f = run.floor;
  const boss = run.monsters.find((m) => m.boss && m.spotted);
  if (!boss) return null;
  const d = Math.max(Math.abs(boss.x - p.x), Math.abs(boss.y - p.y));
  const speed = typed(g, 'speed');
  // Bet 019: carrying a weapon that slays the boss's kind: wield it (unless a curse holds the one you have).
  const slays = (i: Item | null | undefined) => i?.kind === 'weapon' && i.enchant === 'slaying' && i.slays === boss.kind && canUse(p, i);
  if (!slays(p.weapon) && !p.weapon?.curse) {
    const slayer = p.inventory.find(slays);
    if (slayer) return { type: 'equip', id: slayer.id };
  }
  // Bet 014: the Warden is the quest, so fight it whatever the odds.
  if (boss.warden || canBeatBoss(g, boss)) {
    if (boss.aware && d <= 3 && speed && !p.haste) return { type: 'use', id: speed.id };
    return null;
  }
  // Locked stairs with the key still out, or a quest world's last stairs (they lead nowhere): no running past it.
  if (f.key || questHere(g)) return 'avoid';
  if (!boss.aware) return 'avoid';
  if (speed && !p.haste) return { type: 'use', id: speed.id };
  if (p.x === f.stairs.x && p.y === f.stairs.y) return { type: 'descend' };
  return stepToward(g, f.stairs, rng);
}
/** Bet 014: on a quest world's last floor the stairs lead nowhere; the Warden or the relic wins it. */
export function questHere(g: Game): boolean {
  return g.questFloor(g.run.depth) && g.quest().goal !== 'bottom';
}

/** How far from a boss the explorer keeps while avoiding it. */
export const BOSS_BERTH = 6;

const seenRooms = new WeakMap<Game, { floor: unknown; layout: unknown; rooms: Set<number> }>();
/** Floors whose merchant the explorer has already visited. */
const visitedShop = new WeakSet<object>();

/**
 * B-18 (Phil's playtest, 2026-12-11): where the explorer stood lately on this floor, and the
 * targets it gave up on there. Two branches that pull opposite ways (explore toward a room past
 * a sleeping boss, then sneak away from the boss toward the stairs) made it step back and forth
 * between two tiles forever.
 */
const trails = new WeakMap<Game, { floor: unknown; at: string[]; banned: Set<string>; turn?: number; goal?: { x: number; y: number } }>();
/** Moves back and forth between the same two tiles before the explorer gives up its target. */
export const LOOP_TURNS = 10;

function trailOf(g: Game) {
  let t = trails.get(g);
  if (!t || t.floor !== g.run.floor) trails.set(g, (t = { floor: g.run.floor, at: [], banned: new Set() }));
  return t;
}

/** Note where the hero stands this turn (explorerAction does; so does any other AI that moves them, e.g. toward a portal). */
export function noteStep(g: Game) {
  const t = trailOf(g);
  // Once a turn, however many AI layers look at it.
  if (t.turn === g.run.turn) return;
  t.turn = g.run.turn;
  t.at.push(`${g.run.player.x},${g.run.player.y}`);
  if (t.at.length > LOOP_TURNS * 2) t.at.shift();
}

/** Bouncing between exactly two tiles (A, B, A, B, ...) for LOOP_TURNS moves. */
export function bouncing(g: Game): boolean {
  const at = trailOf(g).at;
  if (at.length < LOOP_TURNS) return false;
  const last = at.slice(-LOOP_TURNS);
  return new Set(last).size === 2 && last.every((k, i) => i < 2 || k === last[i - 2]);
}

/** The thing the hero can best spare to make room in a full pack. */
function spareItem(g: Game): Item | undefined {
  const p = g.run.player;
  const inv = p.inventory;
  const spares = inv.filter((i) => i.kind === 'weapon' || i.kind === 'armor');
  const food = inv.filter((i) => i.kind === 'food');
  return (
    inv.find((i) => !canUse(p, i)) ??
    inv.find(isRanged) ??
    spares.find((i) => i.kind === 'armor') ??
    spares[0] ??
    (food.length > 2 ? food[0] : undefined) ??
    inv.find((i) => i.kind !== 'food' && !isHealing(i)) ??
    inv[0]
  );
}

/**
 * A thorough player: visits every room before descending, eats when Hungry,
 * drinks below 40% HP, fights what comes to it. Closer to how a person plays
 * than the greedy bot, so it's what the balance probe uses.
 */
export interface ExplorerOpts {
  /** false: refuse every rule shrine. */
  shrines?: boolean;
  /** Drink (or Mend) below this share of max HP. Default 0.4. */
  healBelow?: number;
  /** Eat below this satiety. Default 250. */
  eatBelow?: number;
  /** Which stat to raise at a level-up. Default random. */
  levelStat?: 'str' | 'agi' | 'vit' | 'random';
  /** From this depth on, skip unexplored rooms and head for the stairs. Default never. */
  diveFrom?: number;
  /** Hurt below this share of HP with nothing to heal: make for the stairs. Default never (0). */
  fleeBelow?: number;
  /** Equip better arms. Default true. */
  equip?: boolean;
  /** Visit merchants. Default true. */
  shop?: boolean;
  /** Told which habit chose each action, for a run's story. */
  why?: (habit: string) => void;
}

export function explorerAction(g: Game, rng: Rng, opts: ExplorerOpts = {}): Action {
  const why = opts.why ?? (() => {});
  const run = g.run;
  const p = run.player;
  const f = run.floor;
  noteStep(g);
  const trail = trailOf(g);
  const other = pendingAction(g, rng);
  if (other) return other;
  if (run.pending?.kind === 'shrine') {
    const offers = f.shrine?.offers ?? [];
    if (opts.shrines === false) {
      // Refuse for good: mark it so the explorer stops walking back to it.
      if (f.shrine) f.shrine.used = true;
      return { type: 'shrine', rule: null };
    }
    // A full-rulebook world's shrine only tunes: raise a rule for the shrine's heal.
    const raise = (f.shrine?.tunes ?? []).filter((t) => t.dir > 0);
    if (!offers.length && raise.length) {
      const t = rng.pick(raise);
      return { type: 'tune', rule: t.rule, dir: t.dir };
    }
    // Nothing worth taking: leave it for good, so Watch doesn't walk back to it forever.
    if (!offers.length && f.shrine) f.shrine.used = true;
    return { type: 'shrine', rule: offers.length ? rng.pick(offers) : null };
  }
  if (run.pending?.kind === 'levelup') {
    const st = opts.levelStat && opts.levelStat !== 'random' ? opts.levelStat : rng.pick(['str', 'agi', 'vit'] as const);
    return { type: 'levelup', stat: st };
  }
  const s = g.stats;
  if (g.has('peril') && p.hp < s.maxHp * (opts.healBelow ?? 0.4)) {
    // I-09: with no known healing, an untried potion is worth the gamble.
    const potion = p.inventory.find(healingFor(g)) ?? untried(g);
    why('heal');
    if (potion) return { type: 'use', id: potion.id };
    if (g.has('arcana') && p.mana >= 3) return { type: 'ability', ability: 'mend' };
    const escape = escapeAction(g);
    if (escape) return escape;
  }
  if (g.has('hunger') && p.satiety < (opts.eatBelow ?? 250)) {
    const food = p.inventory.find((i) => i.kind === 'food') ?? typed(g, 'juice');
    why('eat');
    if (food) return { type: 'use', id: food.id };
  }
  // Badly hurt with nothing to heal: make for the stairs and take them.
  if (opts.fleeBelow && !questHere(g) && g.has('peril') && p.hp < s.maxHp * opts.fleeBelow && !p.inventory.some(healingFor(g))) {
    why('flee');
    if (f.key) return stepToward(g, f.key, rng);
    if (p.x === f.stairs.x && p.y === f.stairs.y) return { type: 'descend' };
    return stepToward(g, f.stairs, rng);
  }
  if (g.has('arms') && opts.equip !== false) {
    why('equip');
    // Judge gear by what it actually does under the current rules, as a person would.
    const better = (kind: 'weapon' | 'armor') => {
      // Bet 016: a cursed piece won't come off, so don't keep trying.
      if (p[kind]?.curse) return undefined;
      const score = (it: Item | null) => gearScore(g, kind, it);
      const now = score(p[kind]);
      return p.inventory.filter((i) => i.kind === kind).find((i) => score(i) > now + 0.01);
    };
    const w = better('weapon') ?? (!p.weapon ? p.inventory.find((i) => i.kind === 'weapon' && canUse(p, i)) : undefined);
    if (w) return { type: 'equip', id: w.id };
    const a = better('armor');
    if (a) return { type: 'equip', id: a.id };
    // Bet 017: take up a bow, or a better one (never past a curse).
    if (!p.bow?.curse) {
      const bow = p.inventory.find((i) => isRanged(i) && bowScore(g, i) > bowScore(g, p.bow) + 0.01);
      if (bow) return { type: 'equip', id: bow.id };
    }
  }
  const bossPlan = bossAction(g, rng);
  if (bossPlan && bossPlan !== 'avoid') {
    why('boss');
    return bossPlan;
  }
  const boss = bossPlan === 'avoid' ? run.monsters.find((m) => m.boss) : undefined;
  const clear = (t: { x: number; y: number }) => !boss || Math.max(Math.abs(boss.x - t.x), Math.abs(boss.y - t.y)) > BOSS_BERTH;
  // Sneaking past a sleeping boss: don't stop to swing at it.
  if (boss && Math.max(Math.abs(boss.x - p.x), Math.abs(boss.y - p.y)) <= 2 && !f.key && !questHere(g)) {
    why('boss');
    if (p.x === f.stairs.x && p.y === f.stairs.y) return { type: 'descend' };
    return stepToward(g, f.stairs, rng);
  }
  why('fight');
  const quaff = potionAction(g, 'fight') ?? potionAction(g, 'calm') ?? scrollAction(g);
  if (quaff) return quaff;
  const fight = fightAction(g, boss);
  if (fight) return fight;
  // Bet 019 slice 2: on an errand for help, fetch the weapon, then wait in the portal to go home.
  if (p.errand) {
    const want = g.errandItem();
    if (want && !g.errandDone()) {
      why('errand');
      // B-18: standing on it with a full pack, walking on can't take it: make room, then take it.
      if (want.x === p.x && want.y === p.y) {
        const spare = p.inventory.length >= INVENTORY_CAP ? spareItem(g) : undefined;
        return spare ? { type: 'drop', id: spare.id } : { type: 'pickup', id: want.item.id };
      }
      return stepToward(g, want, rng);
    }
    if (g.errandDone() && f.portal) {
      why('errand');
      if (g.onPortal()) return { type: 'wait' };
      return stepToward(g, f.portal, rng);
    }
  }
  // Bet 030: rejoining a fallen hero's world: their things first, and the looter carrying them.
  const rescue = rescueAction(g, rng);
  if (rescue) {
    why('rescue');
    return rescue;
  }
  why(run.depth >= (opts.diveFrom ?? Infinity) ? 'dive' : 'explore');
  // Like a person, drop spare arms (keeping one spare weapon) rather than walk past food with a full pack.
  const spares = p.inventory.filter((i) => i.kind === 'weapon' || i.kind === 'armor');
  // Bet 027: gear this hero can never use goes first.
  const junk = p.inventory.find((i) => !canUse(p, i)) ?? p.inventory.find(isRanged) ?? spares.find((i) => i.kind === 'armor') ?? (spares.length > 1 ? spares[0] : undefined);
  if (junk && p.inventory.length >= 10 && !g.itemsHere().length) return { type: 'drop', id: junk.id };
  // Bet 016: gear for a cursed slot is dead weight until the curse lifts; shed it early so food still fits.
  const useless = spares.find((i) => (i.kind === 'armor' ? p.armor : p.weapon)?.curse);
  if (useless && p.inventory.length >= 8 && !g.itemsHere().length) return { type: 'drop', id: useless.id };

  let mem = seenRooms.get(g);
  // A floor that rearranged itself (Drift) is a new floor to explore.
  if (!mem || mem.floor !== f || mem.layout !== f.rooms) seenRooms.set(g, (mem = { floor: f, layout: f.rooms, rooms: new Set() }));
  f.rooms.forEach((r, i) => {
    if (p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h) mem!.rooms.add(i);
  });
  // A room's centre, or (in a cave, where the centre may be rock) the open tile nearest it.
  const centre = (i: number) => {
    const r = f.rooms[i];
    const c = { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
    if (passable(f, c.x, c.y)) return c;
    let best = c;
    let bd = Infinity;
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        const d = Math.abs(x - c.x) + Math.abs(y - c.y);
        if (d < bd && passable(f, x, y)) {
          bd = d;
          best = { x, y };
        }
      }
    return best;
  };
  // Once a floor has drifted, its rooms will only move again: head for the stairs, which stay put.
  const diving = run.depth >= (opts.diveFrom ?? Infinity);
  const unseen = f.shifts || diving ? [] : f.rooms.map((_, i) => i).filter((i) => !mem!.rooms.has(i) && clear(centre(i)));
  const loot = run.items
    .filter((i) => {
      // Bet 027 slice 4: a vault's locked piece only for a hero with Locks.
      if (i.locked && !flagsOf(p).includes('locks')) return false;
      if (i.item.kind === 'gold' || i.item.kind === 'ammo') return true;
      // Bet 021: darts and javelins it threw (or a stack it already carries) join the stack.
      if (i.item.kind === 'thrown' && p.inventory.some((x) => x.kind === 'thrown' && x.key === i.item.key)) return true;
      if (p.inventory.length >= 10) return false;
      // Bet 017: a bow only if it beats the one carried (and the bow slot isn't cursed).
      if (isRanged(i.item)) return g.has('arms') && !p.bow?.curse && bowScore(g, i.item) > bowScore(g, p.bow) + 0.01;
      if (i.item.kind !== 'weapon' && i.item.kind !== 'armor') return true;
      if (!g.has('arms')) return false;
      const kind = i.item.kind;
      // Bet 016: nothing new for a slot held by a curse.
      if (p[kind]?.curse) return false;
      const spareWeapon = kind === 'weapon' && canUse(p, i.item) && !p.inventory.some((x) => x.kind === 'weapon');
      return spareWeapon || gearScore(g, kind, i.item) > gearScore(g, kind, p[kind]) + 0.01;
    })
    .filter(clear)
    .map((i) => ({ x: i.x, y: i.y }));
  const shrine = f.shrine && !f.shrine.used ? [f.shrine.pos] : [];
  if (f.schism && g.schismOpen(f.schism)) shrine.push(f.schism.pos);
  // Visit a merchant once per floor, with something to spend.
  const shop = opts.shop !== false && f.merchant && g.has('commerce') && p.gold >= 15 && !visitedShop.has(f) ? [f.merchant.pos] : [];
  if (f.merchant && p.x === f.merchant.pos.x && p.y === f.merchant.pos.y) visitedShop.add(f);
  // B-18: a target the hero kept turning back from is given up for this floor.
  const open = (ts: { x: number; y: number }[]) => ts.filter((t) => !trail.banned.has(`${t.x},${t.y}`));
  const target = diving ? undefined : exploreTarget(g, trail, open(loot), open([...shrine, ...shop]), open(unseen.map(centre)));
  headingFor.set(g, target && trail.goal);
  if (!target) {
    // Bet 014: the quest floor's relic, or its Warden.
    if (f.relic) return stepToward(g, f.relic, rng);
    const warden = g.warden();
    if (warden) {
      why('boss');
      return stepToward(g, warden, rng);
    }
    // Locked stairs (bet 008): fetch the key first.
    if (f.key) return stepToward(g, f.key, rng);
    if (p.x === f.stairs.x && p.y === f.stairs.y) return { type: 'descend' };
    return stepToward(g, f.stairs, rng);
  }
  return stepToward(g, target, rng);
}

/** Where the explorer last headed to explore (loot, a stop or a room), for probes. */
const headingFor = new WeakMap<Game, { x: number; y: number } | undefined>();
export const exploreHeading = (g: Game) => headingFor.get(g);

/** B-28: how many steps nearer a room an item, shrine or merchant counts, so the explorer picks up what is close and leaves what is across the floor for later. */
export const EXPLORE = { pull: 5, detour: 3 } as const;

/**
 * B-28: where the explorer heads next. Like a careful player it keeps the target it chose until
 * it gets there or the target is gone (picked up, room seen, given up), instead of re-picking
 * the nearest every turn and flipping between far ones. On the way it steps aside only for
 * loot a few steps off. A fresh pick weighs everything by path distance, items and stops
 * counting EXPLORE.pull steps nearer, so it clears the rooms around it before crossing the floor.
 */
function exploreTarget(
  g: Game,
  trail: ReturnType<typeof trailOf>,
  loot: { x: number; y: number }[],
  stops: { x: number; y: number }[],
  rooms: { x: number; y: number }[],
): { x: number; y: number } | undefined {
  const f = g.run.floor;
  const dist = distanceMap(f, g.run.player);
  const d = (t: { x: number; y: number }) => dist[idx(f, t.x, t.y)];
  const same = (a: { x: number; y: number }, b?: { x: number; y: number }) => !!b && a.x === b.x && a.y === b.y;
  const goal = trail.goal;
  const all = [...loot, ...stops, ...rooms];
  // Bouncing (B-18): give up the goal for this floor.
  if (goal && bouncing(g)) {
    trail.banned.add(`${goal.x},${goal.y}`);
    trail.at.length = 0;
    trail.goal = undefined;
    return exploreTarget(g, trail, loot.filter((t) => !same(t, goal)), stops.filter((t) => !same(t, goal)), rooms.filter((t) => !same(t, goal)));
  }
  if (goal && all.some((t) => same(t, goal)) && d(goal) > 0) {
    const aside = loot.filter((t) => !same(t, goal) && d(t) > 0 && d(t) <= EXPLORE.detour).sort((a, b) => d(a) - d(b))[0];
    return aside ?? goal;
  }
  const score = (t: { x: number; y: number }, pull: number) => d(t) - pull;
  const ranked = [...loot.map((t) => ({ t, s: score(t, EXPLORE.pull) })), ...stops.map((t) => ({ t, s: score(t, EXPLORE.pull) })), ...rooms.map((t) => ({ t, s: score(t, 0) }))]
    .filter((c) => d(c.t) > 0)
    .sort((a, b) => a.s - b.s);
  trail.goal = ranked[0]?.t;
  return trail.goal;
}

/**
 * Bet 030: on the floor where the last hero fell, go for their things (what fits in the pack),
 * or after a looter seen carrying some. Moving into the looter attacks it. Null: nothing to fetch.
 */
function rescueAction(g: Game, rng: Rng): Action | null {
  const run = g.run;
  const p = run.player;
  if (!run.recover) return null;
  const pile = fallenItems(run).filter((fi) => !fi.locked && (fi.item.kind === 'gold' || p.inventory.length < 11));
  if (pile.some((fi) => fi.x === p.x && fi.y === p.y)) return { type: 'pickup' };
  const thieves = lootersWithFallen(run).filter((m) => g.isVisible(m.x, m.y));
  const spots = [...pile.map((fi) => ({ x: fi.x, y: fi.y })), ...thieves.map((m) => ({ x: m.x, y: m.y }))];
  if (!spots.length) return null;
  const dist = distanceMap(run.floor, p);
  const reach = spots.filter((s) => dist[idx(run.floor, s.x, s.y)] > 0).sort((a, b) => dist[idx(run.floor, a.x, a.y)] - dist[idx(run.floor, b.x, b.y)]);
  return reach.length ? stepToward(g, reach[0], rng) : null;
}

/** A known trap: an ember or frost stone the hero has seen, while Elements makes them hurt. */
export function knownTrap(g: Game, i: number): boolean {
  const f = g.run.floor;
  return g.has('elements') && !!f.glimmer[i] && !!f.explored[i];
}

/** B-28: distances to `target` that never cross a known trap (the hero's own tile and the target excepted). Null when there are none to avoid. */
function carefulMap(g: Game, target: { x: number; y: number }): Int16Array | null {
  const f = g.run.floor;
  if (!g.has('elements')) return null;
  const p = g.run.player;
  const from = idx(f, target.x, target.y);
  const here = idx(f, p.x, p.y);
  const dist = new Int16Array(f.w * f.h).fill(-1);
  dist[from] = 0;
  const q = [from];
  for (let qi = 0; qi < q.length; qi++) {
    const i = q[qi];
    const x = i % f.w;
    const y = (i - x) / f.w;
    for (const d of DIRS) {
      const nx = x + d.x;
      const ny = y + d.y;
      if (!passable(f, nx, ny)) continue;
      const ni = idx(f, nx, ny);
      if (dist[ni] !== -1 || (ni !== here && knownTrap(g, ni))) continue;
      dist[ni] = dist[i] + 1;
      q.push(ni);
    }
  }
  return dist;
}

function stepToward(g: Game, target: { x: number; y: number }, rng: Rng): Action {
  const f = g.run.floor;
  const p = g.run.player;
  // B-28: around known ember and frost stones when another way exists, as auto-travel does.
  let dist = carefulMap(g, target);
  if (!dist || dist[idx(f, p.x, p.y)] <= 0) dist = distanceMap(f, target);
  let best: { dx: number; dy: number } | null = null;
  let bestD = dist[idx(f, p.x, p.y)];
  for (const d of DIRS) {
    const nx = p.x + d.x;
    const ny = p.y + d.y;
    if (nx < 0 || ny < 0 || nx >= f.w || ny >= f.h) continue;
    const nd = dist[idx(f, nx, ny)];
    if (nd >= 0 && nd < bestD) {
      bestD = nd;
      best = { dx: d.x, dy: d.y };
    }
  }
  if (best) return { type: 'move', ...best };
  // B-18: already there: a random step only walks off it to walk back next turn.
  if (bestD === 0) return { type: 'wait' };
  const d = rng.pick(DIRS);
  return { type: 'move', dx: d.x, dy: d.y };
}

/** How good a weapon (attack per turn, plus stagger) or armour (defense, halved if it slows you) is right now. */
function gearScore(g: Game, kind: 'weapon' | 'armor', it: Item | null): number {
  const p = g.run.player;
  // Bet 027: gear that needs a skill flag this hero lacks is no use to them.
  if (!canUse(p, it)) return -Infinity;
  const d = derive({ ...p, [kind]: it }, g.ctx);
  // Bet 016: an enchantment counts for a little, as a person would weigh it.
  let extra = it?.enchant ? ENCHANTS.worth : 0;
  // Bet 022: more if it completes a synergy with the character or a buff potion in the pack.
  if (synergiesWith(p, it, carriedBuffs(g)).length) extra += SYNERGY.worth;
  // Bet 019: in a world with a hard step, a weapon that slays its Ruling family is worth much more.
  if (kind === 'weapon' && g.eases(it)) extra += d.attack * GATES.family;
  return kind === 'weapon' ? ((d.attack + extra) / d.attackCost) * (1 + d.stagger) : (d.defense + extra) / d.moveCost;
}

export function botAction(g: Game, rng: Rng): Action {
  const run = g.run;
  const p = run.player;
  const other = pendingAction(g, rng);
  if (other) return other;
  if (run.pending?.kind === 'shrine') {
    const offers = run.floor.shrine?.offers ?? [];
    const raise = (run.floor.shrine?.tunes ?? []).find((t) => t.dir > 0);
    if (!offers.length && raise) return { type: 'tune', rule: raise.rule, dir: raise.dir };
    return { type: 'shrine', rule: offers.length ? offers[0] : null };
  }
  if (run.pending?.kind === 'levelup') return { type: 'levelup', stat: rng.pick(['str', 'agi', 'vit'] as const) };

  const s = g.stats;
  if (p.hp < s.maxHp * 0.4) {
    const potion = p.inventory.find(healingFor(g)) ?? untried(g);
    if (potion) return { type: 'use', id: potion.id };
    if (g.has('arcana') && p.mana >= 3) return { type: 'ability', ability: 'mend' };
  }
  if (g.has('hunger') && p.satiety < 150) {
    const food = p.inventory.find((i) => i.kind === 'food');
    if (food) return { type: 'use', id: food.id };
  }
  if (g.has('arms')) {
    const w = p.inventory.find((i) => i.kind === 'weapon' && canUse(p, i) && !p.weapon?.curse && (i.atk ?? 0) > (p.weapon?.atk ?? 0));
    if (w) return { type: 'equip', id: w.id };
    const a = p.inventory.find((i) => i.kind === 'armor' && canUse(p, i) && !p.armor?.curse && (i.def ?? 0) > (p.armor?.def ?? 0));
    if (a) return { type: 'equip', id: a.id };
  }
  const fight = fightAction(g);
  if (fight) return fight;
  const f = run.floor;
  if (p.x === f.stairs.x && p.y === f.stairs.y && rng.chance(0.7)) return { type: 'descend' };
  // Now and then, go back up — exercises remembered floors.
  if (f.tiles[idx(f, p.x, p.y)] === T_UP && rng.chance(0.08)) return { type: 'ascend' };

  // Head for a target: an unused shrine, the nearest item, otherwise the stairs.
  const targets = [
    ...(f.shrine && !f.shrine.used && rng.chance(0.8) ? [f.shrine.pos] : []),
    ...run.items.filter((i) => !(i.locked && !flagsOf(p).includes('locks')) && (i.item.kind === 'gold' || p.inventory.length < 12)).map((i) => ({ x: i.x, y: i.y })),
    ...(f.key ? [f.key] : []),
    // Bet 014: a quest world's relic or Warden before its last stairs.
    ...(f.relic ? [f.relic] : []),
    ...(g.warden() ? [g.warden()!] : []),
    f.stairs,
  ];
  const target = targets[0];
  const dist = distanceMap(f, target);
  let best: { dx: number; dy: number } | null = null;
  let bestD = dist[idx(f, p.x, p.y)];
  for (const d of DIRS) {
    const nx = p.x + d.x;
    const ny = p.y + d.y;
    if (nx < 0 || ny < 0 || nx >= f.w || ny >= f.h) continue;
    const nd = dist[idx(f, nx, ny)];
    if (nd >= 0 && nd < bestD) {
      bestD = nd;
      best = { dx: d.x, dy: d.y };
    }
  }
  if (best && rng.chance(0.9)) return { type: 'move', ...best };
  const d = rng.pick(DIRS);
  return { type: 'move', dx: d.x, dy: d.y };
}
