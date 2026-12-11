import {
  alt,
  BASE_STAT,
  ctxOf,
  derive,
  frontier,
  eligible,
  emergenceOf,
  MASTERY_KILLS,
  MAX_SATIETY,
  RULE_ORDER,
  RULES,
  weightOf,
  type Derived,
  type RuleCtx,
} from '../rules/rules.ts';
import { BALANCE as B } from './balance.ts';
import {
  itemLabel,
  itemsForRule,
  lootFor,
  makeItem,
  makeMonster,
  makeRare,
  monsterKindFor,
  monsterCount,
  MONSTERS,
  populate,
  scatter,
  spawnMonsters,
  type GenCtx,
} from './content.ts';
import { DIRS, distanceMap, driftLayout, generateLayout, idx, passable, randomFloorTile, soloRoom, type LayoutOpts } from './dungeon.ts';
import { ray } from './aim.ts';
import { HARMS, MEANS, type HarmId, type MeansModule } from '../rules/harm.ts';
import { article, lexiconFor, PREMISES, type Lexicon } from '../copy/lexicon.ts';
import type { RuleHost } from '../rules/modules.ts';
import { computeVisible, lineOfSight } from './fov.ts';
import { applyCharacter, TRAIT, type CharacterId, type StyleId } from '../rules/characters.ts';
import type { RaceId } from '../rules/races.ts';
import { ABILITY, canUse, flagsOf, wardOf, wardOn } from './flags.ts';
import { abilityMessage, skillMessage, wardMessage } from '../copy/flag-text.ts';
import { hashSeed, Rng } from './rng.ts';
import { T_FLOOR, T_UP, TRAIL_MAX, type FloorItem, type MonsterKind, type Rect, type Schism, type SpaceId, type TimeId, type Grave, type Item, type Monster, type Player, type Pos, type RuleId, type RunState, type SpecialKind, type SpecialRoom, type Tone, type World, type FloorNote, type StoredFloor, type Crumb } from './types.ts';
import { floorTypeAt, floorWeights, POTION_IDS, type FlagId, type GoalId, type PotionId } from '../rules/world-model.ts';
import { heirName, openRulebook, rollHeart } from './world.ts';
import { openToVisitors, portalDepth } from './portal.ts';
import { giveBuff, tickBuffs } from './buffs.ts';
import { SYNERGY, synergyOn, updateSynergies } from './synergies.ts';
import { SYNERGY_NOTES, synergyEnds, synergyStarts } from '../copy/synergy-text.ts';
import { buffEnds } from '../copy/buff-text.ts';
import { carriesSlayer, GATES, gateOf, giftOf, holdsHelp, needsHelp, onHardStep, type Gate } from './gates.ts';
import { gateMessage } from '../copy/gate-text.ts';
import { portalMessage } from '../copy/portal-text.ts';
import { SPACE, SPACES, TIME, TIMES } from '../rules/axioms.ts';
import { dial, isDialled, levelOf, rulebookRows, type Level } from '../rules/dials.ts';
import { dialMessage, gauge } from '../copy/dials-text.ts';
import { thirdPerson } from '../copy/voice.ts';
import { learn, reveal, type LoreSignal } from '../rules/lore.ts';
import { LORE_WORDS, loreLearned } from '../copy/lore-text.ts';
import { questTarget } from '../story/names.ts';
import { mapFloor, potionLooks, scrollIdOf, scrollLabels, SCROLL_IDS, SCROLLS, type ScrollId } from './scrolls.ts';
import { SCROLL_LABELS, scrollMessage, unknownScrollName, withHiddenNames } from '../copy/scrolls-text.ts';
import { POTION_LOOKS, potionLearned, unknownPotionName } from '../copy/potion-looks.ts';
import { curseDoes, curseMessage, ENCHANT_NOTES, enchantMessage } from '../copy/enchant-text.ts';
import { applyEnchant, ENCHANTS, rollEnchant, stuck, WEAPON_CURSES } from './enchantments.ts';
import { BOWS, bowShot, MAGIC, nextCharge, RANGED, rechargeStaffs, STAFFS, staffDef, type Shot } from './ranged.ts';
import { magicMessage, rangedMessage, shotWord } from '../copy/ranged-text.ts';
import { THROWING, THROWN, throwShot } from './throwing.ts';
import { deeperFor } from './pool.ts';
import { ARCHERS } from './archers.ts';
import { fallenDrop, hasRoom, isFallen, RESCUE } from './rescue.ts';
import { rescueMessage } from '../copy/rescue-text.ts';
import { archerName } from '../copy/archer-text.ts';
import { throwMessage, thrownName } from '../copy/throw-text.ts';
import { BOSS_NAMES, bossMessage, questLine, questMessage, flagMessage, FLOOR_TYPE_WORDS, potionMessage, RARE_WORDS, SPECIAL_WORDS, worldLines } from '../copy/world-text.ts';

export type Action =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'wait' }
  | { type: 'descend' }
  | { type: 'ascend' }
  | { type: 'use'; id: number }
  | { type: 'equip'; id: number }
  | { type: 'unequip'; slot: 'weapon' | 'armor' | 'bow' }
  | { type: 'drop'; id: number }
  /** Pick up one item here (by id), or everything here. */
  | { type: 'pickup'; id?: number }
  | { type: 'ability'; ability: 'cleave' | 'mend' }
  | { type: 'shrine'; rule: RuleId | null }
  /** Dials worlds: take a raise or lower card at the shrine you're answering. */
  | { type: 'tune'; rule: RuleId; dir: 1 | -1 }
  | { type: 'levelup'; stat: 'str' | 'agi' | 'vit' }
  /** Aimed harm: at a tile, or (without one) at the nearest foe in reach. */
  | { type: 'fire'; x?: number; y?: number }
  /** Bet 021: throw one from a stack in the pack, at a tile or (without one) the nearest foe in reach. */
  | { type: 'throw'; id: number; x?: number; y?: number }
  /** Commerce, while trading with a merchant. */
  | { type: 'buy'; id: number }
  | { type: 'sell'; id: number }
  | { type: 'leaveShop' }
  /** Commerce: pay the shrine you're answering to show other offers. */
  | { type: 'reroll' }
  /**
   * Answer a schism shrine: settle the question it asks, or step away (null).
   * `harm` is the option for any family (named for the first one it asked).
   */
  | { type: 'schism'; harm: string | null };

export type GameEvent =
  | { type: 'rule'; rule: RuleId; how: 'shrine' | 'mastery' | 'milestone' }
  /** A rule's level changed: at a shrine (tune), by pressure with depth, or set from outside (the simulator). */
  | { type: 'level'; rule: RuleId; from: number; to: number; how: 'tune' | 'pressure' | 'set' }
  /** The world's Means of Harm became known: rolled at its creation, or chosen at a schism shrine. */
  | { type: 'axiom'; harm: HarmId; how: 'rolled' | 'schism' }
  /** A line worth putting in front of the player for a moment, not just in the log. */
  | { type: 'say'; text: string; tone: Tone }
  /** Something to read before going on: the start of a run. */
  | { type: 'story'; title: string; eyebrow: string; lines: string[]; hint?: string }
  /** Aimed harm flew over these tiles (for the renderer to draw). */
  | { type: 'shot'; path: Pos[] }
  /** A foe struck or shot at the player, hit or miss (for the renderer: a bump or a missile). */
  | { type: 'foeAttack'; id: number; from: Pos; ranged: boolean }
  /** The player spent mana on a spell (for the renderer). */
  | { type: 'cast'; ability: 'cleave' | 'mend' }
  | { type: 'death' }
  /** The player reached the Heart: the world's Age is over. */
  | { type: 'victory' }
  /** The player moved to another floor (either direction). */
  | { type: 'floor'; depth: number }
  /** A boss came into sight for the first time (for "Boss in sight" alerts and the map). */
  | { type: 'boss'; id: number; name: string; depth: number }
  /** Bet 011: the hero stepped into a special room for the first time. */
  | { type: 'room'; kind: SpecialKind; depth: number }
  /** Bet 011: a rare item came into sight for the first time. */
  | { type: 'rare'; id: number; name: string; depth: number }
  /**
   * World quests (bet 014): 'near' on arriving at the quest floor, 'seen' when the relic
   * first comes into sight (the Warden fires `boss`), 'done' when the quest is won
   * (a `victory` event follows).
   */
  | { type: 'quest'; step: 'near' | 'seen' | 'done'; goal: GoalId; target: string | null; depth: number }
  /**
   * Portals (bet 005): 'seen' when the portal first comes into sight, 'here' when the hero
   * steps into it (the UI offers worlds to cross to), 'arrive' when a visitor steps out of
   * it (`from` names the world they came from).
   */
  | { type: 'portal'; step: 'seen' | 'here' | 'arrive'; depth: number; from?: string };

export const INVENTORY_CAP = 12;

/** What stepping onto items does: take everything, take only gold, or just tell you. */
export type AutoPickup = 'all' | 'gold' | 'none';
export const CLEAVE_COST = B.arcana.cleaveCost;
export const MEND_COST = B.arcana.mendCost;

export function newPlayer(name: string): Player {
  return {
    name,
    x: 0,
    y: 0,
    hp: 20,
    str: BASE_STAT,
    agi: BASE_STAT,
    vit: BASE_STAT,
    level: 1,
    xp: 0,
    inventory: [],
    weapon: null,
    armor: null,
    gold: 0,
    satiety: MAX_SATIETY,
    mana: 0,
    kills: 0,
    regenClock: 0,
    manaClock: 0,
    starveClock: 0,
  };
}

/**
 * I-28: the share of a foe's XP a hero of `level` gets: all of it from a foe of their level or
 * above, BALANCE.growth.outlevelledPer less per level they are above it, never under
 * outlevelledMin. A foe with no level (old saves) gives all of it.
 */
export function outlevelled(level: number, foeLevel: number | undefined): number {
  if (foeLevel === undefined || level <= foeLevel) return 1;
  return Math.max(B.growth.outlevelledMin, 1 - B.growth.outlevelledPer * (level - foeLevel));
}

export function xpNeeded(level: number, ctx: RuleCtx): number {
  const xp = levelOf(ctx, 'growth') ? dial(ctx, 'growth').xp : 1;
  const need = B.growth.xpBase * level ** B.growth.xpExp * (alt(ctx, 'growth') ? B.growth.quickMult : 1);
  return Math.round(xp === 1 ? need : need / xp);
}

export { article };

const cheb = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** A typed potion's type, from its key ('potion:speed'); the plain potion ('potion') has none. */
function typedPotionOf(item: { key?: string }): PotionId | null {
  if (!item.key?.startsWith('potion:')) return null;
  const id = item.key.slice(7);
  return (POTION_IDS as readonly string[]).includes(id) ? (id as PotionId) : null;
}

/** Bet 026: which lore signal seeing an item of each kind gives, beyond 'item'. */
const LORE_KIND: Partial<Record<Item['kind'], LoreSignal>> = { weapon: 'weapon', bow: 'weapon', staff: 'weapon', thrown: 'weapon', armor: 'armour', potion: 'potion', food: 'food' };

export class Game implements RuleHost {
  world: World;
  run: RunState;
  rng: Rng;
  events: GameEvent[] = [];
  visible = new Set<number>();
  /** A player preference, not part of the run: set by the UI from its options. */
  autoPickup: AutoPickup = 'all';
  /**
   * Testing mode (a player preference, set by the UI): every new floor is laid
   * out for trying rules quickly. See arrangeForTesting.
   */
  testing = false;
  /**
   * Who is acting (set by the UI, not saved): the log says "you" when the
   * player plays and the character's name when the AI does (copy/voice.ts).
   */
  aiPlaying = false;
  /** The words this world speaks: every message the engine logs comes from here. The UI swaps in Plain labels. */
  lex: Lexicon;
  /**
   * Running totals for the balance probe (damage, healing by source, food in
   * and out, what spawned…). Not saved; nothing in play reads them.
   */
  tally: Record<string, number> = {};

  private count(key: string, n = 1) {
    this.tally[key] = (this.tally[key] ?? 0) + n;
  }

  private countSpawned(items: Item[]) {
    for (const it of items) {
      this.count(`spawn_${it.kind}`);
      if (it.kind === 'food') this.count('satietySpawned', it.nourish ?? 0);
      if (it.kind === 'gold') this.count('goldSpawned', it.amount ?? 0);
    }
  }

  /** `plain`: speak The Plain words (the Plain labels option) instead of the world's own. */
  constructor(world: World, run: RunState, plain = false) {
    this.world = world;
    this.run = run;
    this.lex = this.wordsFor(plain);
    this.rng = new Rng(run.rng);
    if (!world.floorLog && run.turn > 0) world.floorLog = floorLogFrom(run);
    this.refreshVision();
  }

  /** Start a new character in `world`. The world's rulebook carries over untouched. */
  /**
   * Bet 030 (I-37): a new hero rejoins a world whose last hero fell. They start on floor 1 like
   * any hero, but every floor is as the last hero left it, and on the floor where that hero fell
   * lie the things they carried (unless a looter gets there first). Null if `fallen` isn't a run
   * whose hero fell. Sync the roster first (so the fallen hero is stamped and the depot settled),
   * then save the new run.
   */
  static rejoin(world: World, fallen: RunState, plain = false, testing = false): Game | null {
    if (!fallen.over || fallen.won) return null;
    const last = new Game(world, structuredClone(fallen), plain);
    if (!last.run.visited?.[last.run.depth]) last.leaveFloor();
    // B-19: a hero who left through the portal took their things and isn't fallen: nothing to recover.
    const recover = fallen.left ? undefined : { name: fallen.player.name, depth: fallen.depth, heroId: fallen.player.heroId };
    return Game.start(world, plain, testing, { visited: last.run.visited ?? {}, recover, last: { name: fallen.player.name, depth: fallen.depth } });
  }

  static start(world: World, plain = false, testing = false, from?: { visited: RunState['visited']; recover?: RunState['recover']; last: { name: string; depth: number } }): Game {
    world.generation += 1;
    const gen = world.generation;
    const run: RunState = {
      worldId: world.id,
      gen,
      turn: 0,
      depth: 1,
      floor: generateLayout(world.seed, 1, layoutOpts(world, 1)),
      monsters: [],
      items: [],
      player: newPlayer(heirName(world, gen)),
      rng: hashSeed(world.seed, 'run', gen),
      nextId: 1,
      log: [],
      pending: null,
      pendingLevelUps: 0,
      over: false,
      cause: null,
      ...(from ? { visited: from.visited, rejoined: true, ...(from.recover ? { recover: from.recover } : {}) } : {}),
    };
    const game = new Game(world, run, plain);
    game.testing = testing;
    game.enterFloor(1);
    const p = run.player;
    const d = game.stats;
    p.hp = d.maxHp;
    p.mana = d.maxMana;
    if (game.ctx.harm === 'volley') p.ammo = B.harm.startAmmo;
    const L = game.lex;
    const story: string[] = [];
    const lastAge = world.ages?.[world.ages.length - 1];
    if (lastAge && lastAge.gen === gen - 1) {
      const line = L.t('age.begin', { age: world.age ?? 1, name: lastAge.name });
      story.push(line);
      game.log(line, 'rule');
      const reset = B.heart.newAge;
      if (reset !== 'none') {
        const more = L.t(reset === 'all' ? 'age.reset.all' : 'age.reset.rules');
        story.push(more);
        game.log(more, 'dim');
      }
    }
    if (from) {
      // Bet 030: rejoining a world whose hero fell (B-19: or left through the portal).
      const vars = { world: world.name, fallen: from.last.name, n: from.last.depth };
      if (from.recover) story.push(rescueMessage('rejoin', vars), rescueMessage('rejoinHint', vars));
      else story.push(rescueMessage('rejoinLeft', vars), rescueMessage('rejoinLeftHint', vars));
      for (const line of story) game.log(line, 'rule');
    } else if (world.rulebook && gen === 1) {
      // Bet 003: the world opens with its whole rulebook, read out once.
      story.push(L.premise.pitch, ...game.rulebookLines());
      for (const line of game.rulebookLines()) game.log(line, 'rule');
    } else if (world.rules.length === 0) {
      story.push(L.premise.pitch, L.t('start.fresh'));
      game.log(L.t('start.fresh'), 'info');
      game.log(L.t('start.hint'), 'dim');
    } else {
      const line = L.t('start.heir', { name: p.name, world: world.name, n: world.rules.length });
      story.push(line);
      game.log(line, 'info');
    }
    // Borrowed things are announced to every heir: the world explains its own oddities.
    for (const { bundle, from } of world.genome?.intrusions ?? []) {
      const line = `${L.premise.seep} ${L.t(`intrusion.${bundle}`, { donor: PREMISES[from].name })}`;
      story.push(line);
      game.log(line, 'dim');
    }
    game.events.push({
      type: 'story',
      title: world.rules.length === 0 ? world.name : p.name,
      // A full-rulebook world has one hero and no heirs, so the eyebrow is just the world.
      eyebrow:
        world.rules.length === 0
          ? PREMISES[world.genome?.premise ?? 'old-stone'].name
          : world.rulebook
            ? world.name
            : `${world.name} · ${L.t('hud.heir', { n: gen })}`,
      lines: story,
      hint: world.rules.length === 0 ? L.t('start.hint') : undefined,
    });
    return game;
  }

  get ctx(): RuleCtx {
    return ctxOf(this.world);
  }

  get stats(): Derived {
    return derive(this.run.player, this.ctx);
  }

  /** Bet 004: who this hero is. Only before the first turn; resets HP and mana to the new character's. */
  chooseCharacter(id: CharacterId, race?: RaceId): boolean {
    if (this.run.turn !== 0 || this.run.over) return false;
    const p = this.run.player;
    applyCharacter(p, id, race ?? p.race);
    const d = this.stats;
    p.hp = d.maxHp;
    p.mana = d.maxMana;
    return true;
  }

  /** Bet 004: how the AI plays this hero when you watch. Can change at any time. */
  chooseStyle(style: StyleId) {
    this.run.style = style;
  }

  has(id: RuleId): boolean {
    return this.world.rules.includes(id);
  }

  /** How harm works in this world right now (Strike while a schism is still open). */
  get means(): MeansModule {
    return MEANS[this.ctx.harm];
  }

  /**
   * Bet 017: the aimed attack the hero can make on top of the world's means: a bow's shot in a
   * world where harm is done up close. Null without a bow (or in a parked old-rules world that
   * already aims). Ranged magic (I-23) will add its own Shot here.
   */
  get shot(): Shot | null {
    if (this.means.reach !== 'adjacent' || !this.has('arms')) return null;
    return bowShot(this.run.player);
  }

  /** Can the hero aim at something further than arm's length right now? */
  get canFire(): boolean {
    return this.means.reach !== 'adjacent' || !!this.shot;
  }

  /** The question a schism shrine asks, if its question is still open. */
  schismOpen(sc: Schism | null | undefined): boolean {
    if (!sc || sc.used) return false;
    return !this.world.genome?.axioms[sc.family ?? 'harm'];
  }

  /** Has this world settled its Means of Harm? Open worlds wait for a schism shrine. */
  get harmSettled(): boolean {
    return !!this.world.genome?.axioms.harm;
  }

  /** Persistable state, with the RNG position folded in. */
  snapshot(): RunState {
    this.run.rng = this.rng.state;
    return this.run;
  }

  /**
   * Log a line; `show` also flashes it over the map. Keep `show` for milestones (level-ups, stat
   * changes, rule changes, finds that matter), not routine events like a kill (Phil, 2026-12-08).
   */
  log(text: string, tone: Tone = 'info', show = false) {
    if (this.aiPlaying) text = thirdPerson(text, this.run.player.name);
    if (show) this.events.push({ type: 'say', text, tone });
    this.run.log.push({ text, tone, turn: this.run.turn });
    if (this.run.log.length > 80) this.run.log.splice(0, this.run.log.length - 80);
  }

  monsterAt(x: number, y: number): Monster | undefined {
    return this.run.monsters.find((m) => m.x === x && m.y === y);
  }

  graveAt(x: number, y: number): Grave | undefined {
    return this.floorGraves().find((g) => g.x === x && g.y === y);
  }

  /** Graves of earlier heirs on this floor. */
  /** Graves of earlier heirs on this floor — only those in parts of it that exist under the current rules. */
  floorGraves(): Grave[] {
    const f = this.run.floor;
    return this.world.graves.filter(
      (g) => g.depth === this.run.depth && g.gen < this.run.gen && passable(f, g.x, g.y),
    );
  }

  isVisible(x: number, y: number): boolean {
    return this.visible.has(idx(this.run.floor, x, y));
  }

  refreshVision() {
    const { floor, player } = this.run;
    this.visible = computeVisible(floor, player, this.stats.sight + (player.light ? SCROLLS.lightSight : 0));
    for (const i of this.visible) floor.explored[i] = 1;
    // Detection (bet 008): every monster's tile shows, without exploring it.
    if (player.detect) for (const m of this.run.monsters) this.visible.add(idx(floor, m.x, m.y));
    // A boss's first sighting is a milestone: flash it, and tell the UI (alerts).
    for (const m of this.run.monsters) {
      if (!m.boss || m.spotted || !this.visible.has(idx(floor, m.x, m.y))) continue;
      m.spotted = true;
      if (!this.note().boss) this.note().boss = 'seen';
      const name = this.monsterName(m);
      this.log(bossMessage('seen', name), 'bad', true);
      this.events.push({ type: 'boss', id: m.id, name, depth: this.run.depth });
      // Bet 019: the hard step's boss says what would help.
      if (m.gatekeeper) {
        const p = this.run.player;
        const have = [p.weapon, p.bow, ...p.inventory].some((i) => this.eases(i));
        this.log(gateMessage(have ? 'bossHave' : 'boss', { boss: name, family: m.kind }), 'rule', true);
        // Bet 027 slice 3: and what its ward does, or that this hero's skill breaks it.
        if (m.ward) {
          this.note().ward = m.ward;
          this.log(wardMessage(m.ward, flagsOf(p).includes(m.ward), name), 'rule', true);
        }
      }
    }
    // Bet 014: the relic, the first time it comes into sight.
    const relic = floor.relic;
    if (relic && !floor.relicSeen && this.visible.has(idx(floor, relic.x, relic.y))) {
      floor.relicSeen = true;
      this.note().relic = true;
      const q = this.quest();
      this.log(questMessage('relicSeen', q.target ?? ''), 'good', true);
      this.events.push({ type: 'quest', step: 'seen', goal: q.goal, target: q.target, depth: this.run.depth });
    }
    // Bet 005: the portal, the first time it comes into sight.
    const portal = floor.portal;
    if (portal && !floor.portalSeen && this.visible.has(idx(floor, portal.x, portal.y))) {
      floor.portalSeen = true;
      this.note().portal = true;
      this.log(portalMessage('seen'), 'rule', true);
      this.events.push({ type: 'portal', step: 'seen', depth: this.run.depth });
    }
    // I-25: a shop in sight goes in the floor log.
    const mc = floor.merchant;
    if (mc && !this.note().shop && this.visible.has(idx(floor, mc.pos.x, mc.pos.y))) this.note().shop = true;
    this.noteSights();
    this.noteTrail();
    // Bet 011: a rare item is news the first time it comes into sight.
    for (const fi of this.run.items) {
      if (!fi.item.rare || fi.item.spotted || !this.visible.has(idx(floor, fi.x, fi.y))) continue;
      fi.item.spotted = true;
      const name = this.lex.itemName(fi.item);
      this.log(RARE_WORDS.seen.replace('{item}', name), 'good', true);
      this.events.push({ type: 'rare', id: fi.item.id, name, depth: this.run.depth });
    }
  }

  /** B-25: landmarks the hero has walked up to (within a step, or inside a special room), in time order. */
  private noteTrail() {
    if (this.run.turn === 0) return;
    const { floor, player: p, depth } = this.run;
    const near = (q?: Pos | null) => !!q && Math.abs(q.x - p.x) <= 1 && Math.abs(q.y - p.y) <= 1;
    const here: Crumb['kind'][] = [];
    if (near(floor.merchant?.pos)) here.push('shop');
    if (near(floor.stairs)) here.push('stairs');
    if (near(floor.portal)) here.push('portal');
    if (near(floor.relic)) here.push('relic');
    const sp = this.specialRoomHere();
    if (sp) here.push(sp.kind);
    const trail = (this.world.trail ??= []);
    for (const kind of here) {
      // Standing by the same landmark turn after turn leaves one crumb, not many.
      if (trail.slice(-3).some((c) => c.depth === depth && c.kind === kind)) continue;
      trail.push({ depth, kind });
    }
    if (trail.length > TRAIL_MAX) trail.splice(0, trail.length - TRAIL_MAX);
  }

  /** I-25: this floor's line in the world's floor log, made on first use. */
  private note(depth = this.run.depth): FloorNote {
    const log = (this.world.floorLog ??= {});
    return (log[depth] ??= {});
  }

  /** Bet 011: the special room the hero is standing in, if any. */
  specialRoomHere(): SpecialRoom | null {
    const s = this.run.floor.special;
    const p = this.run.player;
    return s && inRect(s.room, p.x, p.y) ? s : null;
  }

  /** Bet 011: rare items lying in sight right now. */
  rareInSight(): FloorItem[] {
    return this.run.items.filter((fi) => fi.item.rare && this.isVisible(fi.x, fi.y));
  }

  genCtx(tag: string | number): GenCtx {
    const rng = new Rng(hashSeed(this.world.seed, this.run.gen, this.run.depth, tag));
    // Bet 019: Slaying found here never slays the Ruling family; the hard step's foes come deeper.
    const hard = onHardStep(this.world, this.run.depth) && this.has('peril');
    const family = this.world.model?.descriptors.family;
    // I-36: a harder world's foes are all made deeper, by its difficulty.
    const deeper = (hard ? GATES.deeper : 0) + deeperFor(this.world.model?.difficulty);
    return { rng, ctx: this.ctx, lex: this.lex, nextId: () => this.run.nextId++, noSlay: family, deeper, stronghold: hard ? family : undefined };
  }

  /**
   * Arrive on a floor: `down` puts you on its stairs up (where you start),
   * `up` on its stairs down. A floor you've been to comes back as you left
   * it, then catches up on any rules the world adopted since.
   */
  private enterFloor(depth: number, via: 'down' | 'up' | 'portal' = 'down') {
    const run = this.run;
    run.depth = depth;
    const stored = run.visited?.[depth];
    const arrive = () => {
      const at = via === 'portal' && run.floor.portal ? run.floor.portal : via === 'up' ? run.floor.stairs : run.floor.start;
      run.player.x = at.x;
      run.player.y = at.y;
    };
    if (stored) {
      delete run.visited![depth];
      run.floor = stored.floor;
      run.monsters = stored.monsters;
      run.items = stored.items;
      arrive();
      const missed = RULE_ORDER.filter((r) => this.has(r) && !stored.rules.includes(r));
      for (const r of missed) this.reinterpretFloor(r);
      if (missed.length) this.log(this.lex.t('floor.changed'), 'dim');
    } else {
      run.floor = generateLayout(this.world.seed, depth, layoutOpts(this.world, depth));
      // A full-rulebook world has no shrines for now (Phil, 2026-12-07): the book is whole from the start.
      if (this.world.rulebook) run.floor.shrine = null;
      const { monsters, items } = populate(run.floor, this.genCtx('populate'));
      run.monsters = monsters;
      run.items = items;
      this.countSpawned(items.map((fi) => fi.item));
      this.count('floorsEntered');
      // Bet 026: a new floor shows how steep and how dark this world is.
      if (depth >= 2) this.teach('floor');
      this.placeSchism();
      if (this.has('commerce')) this.placeMerchant();
      if (this.flag('locked-stairs') && !run.floor.heart) this.placeKey();
      if (this.bossFloor(depth)) this.placeBoss();
      if (this.questFloor(depth) && this.quest().goal === 'relic') this.placeRelic();
      this.placeSpecial();
      if (depth === portalDepth(this.world)) this.placePortal();
      this.placeScrolls();
      this.placeBows();
      this.placeThrown();
      this.placeArchers();
      this.placeLooters();
      if (this.testing) this.arrangeForTesting(true);
    }
    arrive();
    if (this.flag('hunted') && !run.hunter?.dead && depth >= 2) run.hunterClock = B.flags.hunterDelay;
    // I-07: a world whose floors vary says what shape this one is.
    if (run.floor.type && !stored && this.floorsVary()) this.log(FLOOR_TYPE_WORDS[run.floor.type].arrive, 'info');
    if (run.floor.key && !stored) this.log(flagMessage('keyHere'), 'rule');
    if (run.floor.portal && !stored && via !== 'portal') this.log(portalMessage('near'), 'rule');
    if (!stored && run.monsters.some((m) => m.boss)) this.log(bossMessage('near', ''), 'rule');
    // Bet 019: stepping onto the hard step.
    if (!stored && via === 'down' && this.gate()?.from === depth) this.log(gateMessage('enter', { family: this.gate()!.family }), 'rule', true);
    this.clearArrival();
    this.world.deepest = Math.max(this.world.deepest, depth);
    // I-25: the floor log knows a floor once a hero reaches it.
    const note = this.note(depth);
    if (run.floor.type) note.type = run.floor.type;
    if (onHardStep(this.world, depth) && this.has('peril')) note.hard = true;
    if (run.floor.heart) note.bottom = true;
    this.refreshVision();
    if (run.floor.heart && !stored) {
      const q = this.quest();
      if (q.goal === 'bottom') this.log(this.world.model ? questMessage('bottomNear', '') : this.lex.t('heart.near'), 'rule', true);
      else {
        this.log(questMessage(q.goal === 'slay' ? 'slayNear' : 'relicNear', q.target ?? ''), 'rule', true);
        this.events.push({ type: 'quest', step: 'near', goal: q.goal, target: q.target, depth });
      }
    }
    // Bet 030: the floor where the last hero fell.
    if (run.recover?.depth === depth && run.items.some((fi) => isFallen(fi.item)) || run.recover?.depth === depth && run.monsters.some((m) => m.loot?.some(isFallen)))
      this.log(rescueMessage('pileFloor', { fallen: run.recover!.name }), 'rule', true);
    if (stored) return;
    // Bet 027 slice 4: a Forager finds food on each new floor where hunger matters.
    if (run.player.character === 'forager' && depth >= 2 && this.has('hunger') && run.player.inventory.length < INVENTORY_CAP) {
      for (let i = 0; i < ABILITY.forage; i++) {
        const food = makeItem('food', depth, this.genCtx('forage'));
        run.player.inventory.push(food);
        this.log(abilityMessage('forage', { item: itemLabel(food, this.ctx, this.lex) }), 'good');
      }
    }
    const graves = this.floorGraves().filter((g) => !g.looted);
    if (graves.length) this.log(graves.length === 1 ? this.lex.t('graves.one') : this.lex.t('graves.many', { n: graves.length }), 'dim', true);
  }

  /** Nothing may be standing where the player arrives: shoo it to the nearest open tile. */
  private clearArrival() {
    const { player: p, floor: f } = this.run;
    const m = this.monsterAt(p.x, p.y);
    if (!m) return;
    const dist = distanceMap(f, p);
    let best = -1;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] <= 0) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      if (this.monsterAt(x, y)) continue;
      if (best < 0 || dist[i] < dist[best]) best = i;
    }
    if (best >= 0) {
      m.x = best % f.w;
      m.y = (best - m.x) / f.w;
    }
  }

  /** Would this floor's shrine offer anything if you stepped on it now? */
  shrineWouldOffer(): boolean {
    const sh = this.run.floor.shrine;
    if (!sh || sh.used) return false;
    if (sh.offers?.length) return true;
    if (this.world.dials && (sh.tunes ?? this.tuneCards()).length) return true;
    return frontier(new Set(this.world.rules), { depth: this.run.depth, emergence: this.world.emergence ?? {}, pool: this.world.genome?.pool }).length > 0;
  }

  /** Taking any stairs: an unanswered shrine goes dark, and the floor is kept for your return. */
  private leaveFloor() {
    const run = this.run;
    const sh = run.floor.shrine;
    if (sh && !sh.used) {
      if (this.shrineWouldOffer()) this.log(this.lex.t('shrine.dark'), 'dim');
      sh.used = true;
      sh.dark = true;
    }
    // The hunter doesn't stay behind: it keeps its wounds and follows you.
    const hunter = run.monsters.find((m) => m.hunter);
    if (hunter) {
      run.hunter = { hp: hunter.hp, maxHp: hunter.maxHp };
      run.monsters = run.monsters.filter((m) => m !== hunter);
    }
    run.hunterClock = undefined;
    run.visited = run.visited ?? {};
    run.visited[run.depth] = { floor: run.floor, monsters: run.monsters, items: run.items, rules: [...this.world.rules] };
  }

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  /** Apply one player action. Returns true if it did anything. */
  act(a: Action): boolean {
    const run = this.run;
    if (run.over) return false;
    if (run.pending) {
      if (run.pending.kind === 'shrine' && a.type === 'shrine') return this.resolveShrine(a.rule);
      if (run.pending.kind === 'shrine' && a.type === 'reroll') return this.reroll();
      if (run.pending.kind === 'shrine' && a.type === 'tune') return this.resolveTune(a.rule, a.dir);
      if (run.pending.kind === 'shop') {
        if (a.type === 'buy') return this.buy(a.id);
        if (a.type === 'sell') return this.sell(a.id);
        if (a.type === 'leaveShop') {
          run.pending = null;
          this.log(this.lex.t('shop.leave'), 'dim');
          this.settlePending();
          return true;
        }
      }
      if (run.pending.kind === 'levelup' && a.type === 'levelup') return this.resolveLevelUp(a.stat);
      if (run.pending.kind === 'schism' && a.type === 'schism') return this.resolveSchism(a.harm);
      return false;
    }
    let cost = 0;
    switch (a.type) {
      case 'move':
        cost = this.move(a.dx, a.dy);
        break;
      case 'wait':
        cost = 1;
        break;
      case 'descend':
        return this.descend();
      case 'ascend':
        return this.ascend();
      case 'use':
        cost = this.use(a.id);
        break;
      case 'equip':
        cost = this.equip(a.id);
        break;
      case 'unequip':
        cost = this.unequip(a.slot);
        break;
      case 'drop':
        cost = this.drop(a.id);
        break;
      case 'pickup':
        cost = this.pickup(a.id);
        break;
      case 'ability':
        cost = this.ability(a.ability);
        break;
      case 'fire':
        cost = this.fire(a.x === undefined || a.y === undefined ? undefined : { x: a.x, y: a.y });
        break;
      case 'throw':
        cost = this.throwItem(a.id, a.x === undefined || a.y === undefined ? undefined : { x: a.x, y: a.y });
        break;
      default:
        return false;
    }
    if (cost > 0) {
      // Speed (bet 008): every other action is free; the world doesn't move.
      const p = run.player;
      if (p.haste && !p.hasteSpent) {
        p.hasteSpent = true;
        this.refreshVision();
      } else {
        if (p.haste) p.hasteSpent = false;
        this.passTime(cost);
      }
    }
    this.settlePending();
    return cost > 0 || run.pending !== null;
  }

  private settlePending() {
    if (!this.run.pending && this.run.pendingLevelUps > 0 && !this.run.over) this.run.pending = { kind: 'levelup' };
  }

  private move(dx: number, dy: number): number {
    const { player: p, floor } = this.run;
    const nx = p.x + dx;
    const ny = p.y + dy;
    const m = this.monsterAt(nx, ny);
    if (m) {
      if (this.means.bump === 'harm') this.harm(m);
      else this.shove(m, dx, dy);
      return this.stats.attackCost;
    }
    if (!passable(floor, nx, ny)) return 0;
    const cost = this.stats.moveCost;
    p.x = nx;
    p.y = ny;
    return cost + this.enterTile();
  }

  /** Effects of stepping onto the player's current tile. Returns extra turns lost. */
  private enterTile(): number {
    const { player: p, floor } = this.run;
    let extra = 0;
    if (floor.key && floor.key.x === p.x && floor.key.y === p.y) {
      floor.key = null;
      this.count('keysFound');
      this.log(flagMessage('keyFound'), 'good', true);
    }
    if (floor.relic && floor.relic.x === p.x && floor.relic.y === p.y) {
      floor.relic = null;
      const q = this.quest();
      this.winQuest(questMessage('relicDone', q.target ?? ''), questMessage('causeRelic', q.target ?? '', this.run.depth));
      return extra;
    }
    if (floor.portal && floor.portal.x === p.x && floor.portal.y === p.y) {
      this.log(portalMessage('here'), 'rule');
      this.events.push({ type: 'portal', step: 'here', depth: this.run.depth });
    }
    const sp = floor.special;
    if (sp && !sp.found && inRect(sp.room, p.x, p.y)) {
      sp.found = true;
      this.note().room = sp.kind;
      this.count('specialRooms');
      this.log(SPECIAL_WORDS[sp.kind].found, 'rule', true);
      this.events.push({ type: 'room', kind: sp.kind, depth: this.run.depth });
    }
    const left: string[] = [];
    for (const fi of this.itemsHere()) {
      const counted = fi.item.kind === 'gold' || fi.item.kind === 'ammo' || fi.item.kind === 'thrown';
      const auto = this.autoPickup === 'all' || (this.autoPickup === 'gold' && counted);
      if (auto && this.take(fi, true)) continue;
      const label = itemLabel(fi.item, this.ctx, this.lex);
      left.push(counted ? label : `${article(label)} ${label}`);
    }
    if (left.length) this.log(this.lex.t('pickup.see', { what: this.lex.list(left) }), 'info');
    const g = floor.glimmer[idx(floor, p.x, p.y)];
    if (g) {
      if (this.has('elements')) {
        if (g === 'frost') {
          this.log(this.lex.t('frost.you'), 'bad');
          extra += 1;
        }
      } else {
        this.log(this.lex.t(g === 'ember' ? 'glimmer.ember' : 'glimmer.frost'), 'dim');
      }
    }
    if (p.x === floor.stairs.x && p.y === floor.stairs.y) {
      const q = floor.heart ? this.quest() : null;
      // A quest world's last stairs (bet 014): the quest wins it, not the stairs.
      if (q && q.goal !== 'bottom') this.log(questMessage(q.goal === 'slay' ? 'slayBlocked' : 'relicBlocked', q.target ?? ''), 'rule');
      else if (floor.heart && this.world.model) this.log(questMessage('bottomHere', ''), 'rule');
      else this.log(this.lex.t(floor.heart ? 'heart.here' : 'stairs.down.here'), floor.heart ? 'rule' : 'info');
    }
    if (floor.tiles[idx(floor, p.x, p.y)] === T_UP) this.log(this.lex.t('stairs.up.here', { n: this.run.depth - 1 }), 'info');
    const sh = floor.shrine;
    if (sh && !sh.used && sh.pos.x === p.x && sh.pos.y === p.y) this.openShrine();
    const mc = floor.merchant;
    if (mc && mc.pos.x === p.x && mc.pos.y === p.y && this.has('commerce')) {
      this.log(this.lex.t(mc.stock.length ? 'shop.open' : 'shop.empty'), 'info');
      this.run.pending = { kind: 'shop' };
    }
    const sc = floor.schism;
    if (this.schismOpen(sc) && sc!.pos.x === p.x && sc!.pos.y === p.y) {
      const fam = sc!.family ?? 'harm';
      this.log(this.lex.t(fam === 'harm' ? 'schism.open' : `schism.open.${fam}`), 'rule');
      this.run.pending = { kind: 'schism' };
    }
    const grave = this.graveAt(p.x, p.y);
    if (grave) this.visitGrave(grave);
    return extra;
  }

  private descend(): boolean {
    const { player: p, floor } = this.run;
    if (p.x !== floor.stairs.x || p.y !== floor.stairs.y) {
      this.log(this.lex.t('stairs.down.none'), 'dim');
      return false;
    }
    if (floor.key) {
      this.log(flagMessage('locked'), 'bad', true);
      return false;
    }
    if (floor.heart) {
      const q = this.quest();
      if (q.goal !== 'bottom') {
        // A quest world's last stairs lead nowhere: the quest is the way to win.
        this.log(questMessage(q.goal === 'slay' ? 'slayBlocked' : 'relicBlocked', q.target ?? ''), 'dim', true);
        return false;
      }
      this.reachHeart();
      return true;
    }
    this.leaveFloor();
    const depth = this.run.depth + 1;
    // Imposed rules arrive by themselves once they've emerged and can stand.
    for (const id of RULE_ORDER) {
      if (!RULES[id].imposed || emergenceOf(this.world, id) > depth) continue;
      if (eligible(id, new Set(this.world.rules), this.world.genome?.pool)) this.adopt(id, 'milestone');
    }
    this.enterFloor(depth, 'down');
    this.events.push({ type: 'floor', depth });
    this.log(this.lex.t('stairs.descend', { n: depth }), 'info');
    this.wakeStartingRules();
    this.pressure(depth);
    return true;
  }

  private ascend(): boolean {
    const { player: p, floor } = this.run;
    if (this.run.depth <= 1 || floor.tiles[idx(floor, p.x, p.y)] !== T_UP) {
      this.log(this.lex.t('stairs.up.none'), 'dim');
      return false;
    }
    this.leaveFloor();
    const depth = this.run.depth - 1;
    this.enterFloor(depth, 'up');
    this.events.push({ type: 'floor', depth });
    this.log(this.lex.t('stairs.ascend', { n: depth }), 'info');
    return true;
  }

  private use(id: number): number {
    const p = this.run.player;
    const item = p.inventory.find((i) => i.id === id);
    if (!item) return 0;
    // Bet 021: using a throwing stack throws one at the nearest foe in reach.
    if (item.kind === 'thrown') return this.throwItem(id);
    if (item.kind === 'scroll') {
      this.read(item);
    } else if (item.kind === 'potion' && item.potion) {
      this.drinkTyped(item);
    } else if (item.kind === 'potion') {
      const heal = Math.round((item.heal ?? 0) * (alt(this.ctx, 'things') ? B.potion.generousMult : 1) * this.stats.potion);
      const before = p.hp;
      p.hp = Math.min(this.stats.maxHp, p.hp + heal);
      this.count('healPotion', p.hp - before);
      this.count('potionsDrunk');
      this.log(this.lex.t('drink', { n: p.hp - before }), 'good');
    } else if (item.kind === 'food') {
      if (!this.has('hunger')) {
        this.log(this.lex.t('eat.never'), 'dim');
        return 0;
      }
      const before = p.satiety;
      p.satiety = Math.min(MAX_SATIETY, p.satiety + (item.nourish ?? 0));
      this.count('satietyEaten', p.satiety - before);
      this.count('satietyWasted', (item.nourish ?? 0) - (p.satiety - before));
      this.count('foodEaten');
      this.log(this.lex.t('eat', { item: this.lex.itemName(item) }), 'good');
      // Hunger at level 4: a meal heals at once.
      const meal = dial(this.ctx, 'hunger').mealHeal;
      if (meal) {
        const hp = p.hp;
        p.hp = Math.min(this.stats.maxHp, p.hp + Math.ceil(this.stats.maxHp * meal));
        if (p.hp > hp) this.log(dialMessage('meal', { n: p.hp - hp }), 'good');
      }
    } else {
      return this.equip(id);
    }
    p.inventory = p.inventory.filter((i) => i !== item);
    return 1;
  }

  /** Whether this world's floors come in more than one type (I-07). */
  floorsVary(): boolean {
    return !!this.world.model && floorWeights(this.world.model).filter(([, w]) => w > 0).length > 1;
  }

  /** A world-variables flag (bet 008) this world has. */
  flag(id: FlagId): boolean {
    return !!this.world.model?.flags.includes(id);
  }

  /** Locked stairs: the key lies on an open tile well away from the stairs (on its own stream, so the floor itself is unchanged). */
  private placeKey() {
    const run = this.run;
    const f = run.floor;
    const rng = new Rng(hashSeed(this.world.seed, run.depth, 'key'));
    const dist = distanceMap(f, f.stairs);
    let far = 0;
    for (let i = 0; i < dist.length; i++) far = Math.max(far, dist[i]);
    const taken = (x: number, y: number) =>
      (x === f.start.x && y === f.start.y) || run.items.some((fi) => fi.x === x && fi.y === y) || (!!f.merchant && f.merchant.pos.x === x && f.merchant.pos.y === y);
    const spots: Pos[] = [];
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] < far * B.flags.keyFar || f.tiles[i] !== T_FLOOR) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      if (!taken(x, y)) spots.push({ x, y });
    }
    f.key = spots.length ? rng.pick(spots) : null;
  }

  /** Does this floor get a boss? Worlds of variables only: every `every`th floor, and the Heart's. */
  bossFloor(depth: number): boolean {
    if (!this.world.model || !this.has('peril')) return false;
    return depth % B.bosses.every === 0 || (!!this.world.heart && depth === this.world.heart);
  }

  /** The boss you can see right now, if any (the bot and the UI ask). */
  bossInSight(): Monster | undefined {
    return this.run.monsters.find((m) => m.boss && this.isVisible(m.x, m.y));
  }

  /**
   * World quests (bet 014): what this world is after. `goal` from the world's Goal
   * descriptor (older worlds: reach the bottom), `target` the Warden's or relic's name,
   * `depth` the quest floor (the world's last, its Heart), `line` and `short` the words for
   * the screens, `done` once won.
   */
  quest(): { goal: GoalId; target: string | null; depth: number; line: string; short: string; done: boolean } {
    const m = this.world.model;
    const goal: GoalId = m?.descriptors.goal ?? 'bottom';
    const target = m ? questTarget(this.world.seed, goal, m.descriptors.family) : null;
    const depth = this.world.heart ?? 0;
    return { goal, target, depth, line: questLine(goal, target, depth), short: questLine(goal, target, depth, true), done: !!this.run.won };
  }

  /** Is this the quest floor (the world's last)? */
  questFloor(depth: number): boolean {
    return !!this.world.heart && depth === this.world.heart;
  }

  /** The Warden on this floor, alive, if any. */
  warden(): Monster | undefined {
    return this.run.monsters.find((m) => m.warden);
  }

  /** Bet 005: is the hero standing in this floor's portal? */
  onPortal(): boolean {
    const { floor: f, player: p } = this.run;
    return !this.run.over && !!f.portal && f.portal.x === p.x && f.portal.y === p.y;
  }

  /** Bet 005: the portal stands on an open tile well away from where you arrive and from the stairs. */
  private placePortal() {
    const run = this.run;
    const f = run.floor;
    const rng = new Rng(hashSeed(this.world.seed, run.depth, 'portal-spot'));
    const start = distanceMap(f, f.start);
    const stairs = distanceMap(f, f.stairs);
    let far = 0;
    for (let i = 0; i < start.length; i++) far = Math.max(far, start[i]);
    const busy = (x: number, y: number) =>
      (x === f.stairs.x && y === f.stairs.y) ||
      (x === f.start.x && y === f.start.y) ||
      !!this.monsterAt(x, y) ||
      run.items.some((fi) => fi.x === x && fi.y === y) ||
      (!!f.merchant && f.merchant.pos.x === x && f.merchant.pos.y === y) ||
      (!!f.shrine && f.shrine.pos.x === x && f.shrine.pos.y === y) ||
      (!!f.key && f.key.x === x && f.key.y === y);
    const open: Pos[] = [];
    const spots: Pos[] = [];
    for (let i = 0; i < start.length; i++) {
      if (f.tiles[i] !== T_FLOOR || start[i] <= 0) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      if (busy(x, y)) continue;
      open.push({ x, y });
      if (start[i] >= far * B.portals.far && stairs[i] >= 3) spots.push({ x, y });
    }
    const pool = spots.length ? spots : open;
    f.portal = pool.length ? rng.pick(pool) : null;
    this.placeGift();
  }

  /**
   * Bet 019: a weapon lies beside the portal, carrying this world's gift enchantment (never
   * its key), so a hero locked out of another world's gate has somewhere to look.
   */
  private placeGift() {
    const run = this.run;
    const f = run.floor;
    if (!f.portal || !this.has('arms')) return;
    const g = this.genCtx('gate-gift');
    const dist = distanceMap(f, f.portal);
    let best = -1;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] <= 0 || f.tiles[i] !== T_FLOOR) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      if ((x === f.stairs.x && y === f.stairs.y) || (x === f.start.x && y === f.start.y) || run.items.some((fi) => fi.x === x && fi.y === y)) continue;
      if (best < 0 || dist[i] < dist[best]) best = i;
    }
    if (best < 0) return;
    const item = makeItem('weapon', run.depth, g);
    delete item.curse;
    applyEnchant(item, 'slaying', g.rng);
    item.slays = giftOf(this.world);
    item.gift = true;
    const x = best % f.w;
    run.items.push({ item, x, y: (best - x) / f.w });
    this.countSpawned([item]);
  }

  /** Bet 019: this world's hard step (its floors and the family a weapon from elsewhere should slay), or null. */
  gate(): Gate | null {
    if (!this.has('peril')) return null;
    return gateOf(this.world);
  }

  /**
   * Bet 019 slice 2: the world a hero on an errand should go back to, once they carry what they came
   * for or it isn't on this floor any more (someone took it). Null: no errand, or not done yet.
   */
  errandDone(): string | null {
    const e = this.run.player.errand;
    if (!e) return null;
    if (carriesSlayer(this.run.player, e.family)) return e.home;
    return this.errandItem() ? null : e.home;
  }

  /** Bet 019 slice 2: the weapon the hero's errand is for, lying on this floor, if any. */
  errandItem(): FloorItem | undefined {
    const e = this.run.player.errand;
    return e ? this.run.items.find((fi) => fi.item.kind === 'weapon' && fi.item.enchant === 'slaying' && fi.item.slays === e.family) : undefined;
  }

  /** Bet 019: is this a weapon (or bow) that slays the hard step's family, the help from another world? */
  eases(w: Item | null | undefined): boolean {
    const gate = this.gate();
    return !!gate && w?.enchant === 'slaying' && w.slays === gate.family;
  }

  /**
   * Bet 005: step out of this world through its portal, into `to` (whose saved run is
   * `toRun`, or null if it has none). The hero takes everything they carry and arrives on
   * `to`'s portal floor, in its portal; `to`'s quest is theirs now. This run ends for this
   * world (over, with `left` set) and the world waits for a visitor. Returns the game in
   * `to`, or null if the hero isn't in a portal or `to` can't take a visitor. Save both
   * runs and both worlds afterwards.
   */
  crossPortal(to: World, toRun: RunState | null, plain = false): Game | null {
    if (!this.onPortal() || to.id === this.world.id || !openToVisitors(to, toRun)) return null;
    const run = this.run;
    const hero = run.player;
    this.leaveFloor();
    this.log(portalMessage('leave', { world: this.world.name }), 'rule');
    run.over = true;
    run.cause = portalMessage('causeLeft', { world: to.name });
    run.left = { to: to.id, toName: to.name, name: hero.name };
    // Bet 019 slice 2: crossing to a world that holds the help this one's hard step needs is an errand.
    if (needsHelp(this.world, hero, run.depth) && holdsHelp(to, this.world)) {
      hero.errand = { home: this.world.id, family: gateOf(this.world)!.family };
      hero.helpTried = [...(hero.helpTried ?? []), to.id];
    }
    this.snapshot();
    return Game.arrive(to, toRun, structuredClone(hero), run, this.world, plain);
  }

  /** Bet 005: a hero from `from` steps out of `world`'s portal (see crossPortal). */
  private static arrive(world: World, run: RunState | null, hero: Player, came: RunState, from: World, plain: boolean): Game {
    const depth = portalDepth(world)!;
    let game: Game;
    if (!run || (!run.over && !run.recover)) {
      // No hero has set off here yet: the world's dungeon starts fresh, with the visitor as its hero.
      game = Game.start(world, plain);
      game.events = [];
    } else {
      game = new Game(world, run, plain);
      // The floor the last hero fell (or left) on stays as it was.
      if (!game.run.visited?.[game.run.depth]) game.leaveFloor();
    }
    const r = game.run;
    // A hero walking back into the world they left is home again, not a visitor.
    const home = r.left?.name === hero.name;
    // Bet 019 slice 2: back home, the errand is over (with the weapon or without).
    if (hero.errand?.home === world.id) delete hero.errand;
    r.player = hero;
    r.over = false;
    r.won = undefined;
    r.cause = null;
    r.left = undefined;
    r.pending = null;
    r.pendingLevelUps = came.pendingLevelUps;
    r.style = came.style;
    r.orders = came.orders;
    // A visitor has set off: the world is taken (openToVisitors reads turn 0 as "nobody has").
    r.turn = Math.max(r.turn, 1);
    r.visitor = home ? undefined : { from: from.id, fromName: from.name };
    game.enterFloor(depth, 'portal');
    // Another world, other rules: what the hero can hold may change.
    const d = game.stats;
    hero.hp = Math.max(1, Math.min(hero.hp, d.maxHp));
    hero.mana = Math.min(hero.mana, d.maxMana);
    const lines = [portalMessage('arrive', { name: hero.name, from: from.name, world: world.name })];
    if (!home) lines.push(portalMessage('arriveHelp', { world: world.name }));
    if (world.model) lines.push(game.quest().line);
    for (const line of lines) game.log(line, 'rule');
    game.events.push({ type: 'story', title: hero.name, eyebrow: world.name, lines });
    game.events.push({ type: 'portal', step: 'arrive', depth, from: from.name });
    return game;
  }

  /** Bet 014: a Relic world's relic lies far from the stairs, with sleeping guards of the Ruling family around it. */
  private placeRelic() {
    const run = this.run;
    const f = run.floor;
    const Q = B.quests.relic;
    const rng = new Rng(hashSeed(this.world.seed, run.depth, 'relic'));
    const from = distanceMap(f, f.stairs);
    const start = distanceMap(f, f.start);
    let far = 0;
    for (let i = 0; i < from.length; i++) far = Math.max(far, from[i]);
    const taken = (x: number, y: number) =>
      (x === f.start.x && y === f.start.y) || !!this.monsterAt(x, y) || run.items.some((fi) => fi.x === x && fi.y === y) || (!!f.merchant && f.merchant.pos.x === x && f.merchant.pos.y === y);
    const spots: Pos[] = [];
    for (let i = 0; i < from.length; i++) {
      if (from[i] < far * Q.far || start[i] < far * Q.far * 0.5 || f.tiles[i] !== T_FLOOR) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      if (!taken(x, y)) spots.push({ x, y });
    }
    if (!spots.length) {
      // A cramped floor: the farthest open tile from the stairs.
      let best = -1;
      for (let i = 0; i < from.length; i++) if (f.tiles[i] === T_FLOOR && (best < 0 || from[i] > from[best])) best = i;
      if (best >= 0) spots.push({ x: best % f.w, y: Math.floor(best / f.w) });
    }
    f.relic = spots.length ? rng.pick(spots) : null;
    if (!f.relic) return;
    // Its guards sleep on the open tiles nearest it.
    const near = distanceMap(f, f.relic);
    const around: Pos[] = [];
    for (let i = 0; i < near.length; i++) {
      if (near[i] <= 0 || near[i] > 4) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      if (!taken(x, y)) around.push({ x, y });
    }
    around.sort((a, b) => near[idx(f, a.x, a.y)] - near[idx(f, b.x, b.y)]);
    const kind = this.world.model?.descriptors.family ?? 'rat';
    const g = this.genCtx('relic-guards');
    const n = rng.int(Q.guards[0], Q.guards[1]);
    for (let i = 0; i < n && around.length; i++) {
      const at = around.splice(rng.int(0, Math.min(3, around.length - 1)), 1)[0];
      const m = makeMonster(kind, run.depth + Q.guardDepth, g, at.x, at.y);
      m.aware = false;
      run.monsters.push(m);
    }
  }

  /** A boss of the Ruling family takes its post on the free tile nearest the stairs down. */
  private placeBoss() {
    const run = this.run;
    const f = run.floor;
    const kind = this.world.model?.descriptors.family ?? 'rat';
    const Bo = B.bosses;
    const g = this.genCtx('boss');
    const m = makeMonster(kind, run.depth + Bo.depth, g, f.stairs.x, f.stairs.y);
    m.boss = true;
    // Bet 014: on a Slay world's last floor, the boss is the Warden the quest is after.
    const W = this.questFloor(run.depth) && this.quest().goal === 'slay' ? B.quests.warden : null;
    if (W) m.warden = true;
    // Bet 019: the hard step's boss is tougher still (a Warden keeps its own numbers).
    const hard = !W && this.gate()?.to === run.depth;
    if (hard) m.gatekeeper = true;
    // Bet 027 slice 3: and warded; only the matching skill flag ignores it.
    if (hard) m.ward = wardOf(this.world.seed);
    m.maxHp = m.hp = m.maxHp * (W ? W.hp : hard ? GATES.boss.hp : Bo.hp);
    m.atk += W ? W.atk : hard ? GATES.boss.atk : Bo.atk;
    m.xp *= W ? W.xp : Bo.xp;
    m.element = null;
    m.carry = null;
    const dist = distanceMap(f, f.stairs);
    let best = -1;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] <= 0) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      if (this.monsterAt(x, y) || (x === f.start.x && y === f.start.y) || (f.key && f.key.x === x && f.key.y === y)) continue;
      if (best < 0 || dist[i] < dist[best]) best = i;
    }
    if (best < 0) return;
    m.x = best % f.w;
    m.y = (best - m.x) / f.w;
    run.monsters.push(m);
  }

  /**
   * Bet 011: now and then a floor has a special room: a treasury, armoury,
   * larder or den, filled on its own stream so the rest of the floor is
   * unchanged. Only in a world of variables, from floor 2.
   */
  private placeSpecial() {
    const run = this.run;
    const f = run.floor;
    f.special = null;
    const model = this.world.model;
    if (!model || run.depth < 2 || f.heart) return;
    const g = this.genCtx('special');
    const rng = g.rng;
    if (!rng.chance(B.special.chance)) return;
    const at = (p: Pos | null | undefined, r: Rect) => !!p && inRect(r, p.x, p.y);
    const rooms = f.rooms.filter(
      (r) =>
        r.w * r.h >= 9 &&
        !at(f.start, r) &&
        !at(f.stairs, r) &&
        !at(f.shrine?.pos, r) &&
        !at(f.merchant?.pos, r) &&
        !at(f.schism?.pos, r) &&
        !at(f.key, r),
    );
    if (!rooms.length) return;
    const room = rng.pick(rooms);
    const kinds: Record<SpecialKind, number> = { ...B.special.kinds };
    kinds[SETTING_FAVOURS[model.descriptors.setting]] *= 2;
    const kind = rng.weighted(Object.entries(kinds).map(([k, w]) => [k as SpecialKind, w] as [SpecialKind, number]));
    f.special = { kind, room, found: false };
    const free: Pos[] = [];
    for (let y = room.y; y < room.y + room.h; y++)
      for (let x = room.x; x < room.x + room.w; x++) {
        if (f.tiles[idx(f, x, y)] !== T_FLOOR) continue;
        if (run.items.some((fi) => fi.x === x && fi.y === y) || run.monsters.some((m) => m.x === x && m.y === y)) continue;
        free.push({ x, y });
      }
    rng.shuffle(free);
    const put = (item: Item) => {
      const p = free.pop();
      if (p) run.items.push({ item, x: p.x, y: p.y });
    };
    const sleeper = (kind: MonsterKind) => {
      const p = free.pop();
      if (!p) return;
      const m = makeMonster(kind, run.depth, g, p.x, p.y);
      m.aware = false;
      run.monsters.push(m);
    };
    const n = rng.int(B.special.hoard[0], B.special.hoard[1]);
    const arms = (): Item => makeItem(rng.chance(0.5) ? 'weapon' : 'armor', run.depth, g);
    if (kind === 'treasury') {
      put(makeRare(arms(), g.noSlay));
      for (let i = 0; i < n; i++) put(makeItem('gold', run.depth, g));
      const guards = rng.int(B.special.guards[0], B.special.guards[1]);
      for (let i = 0; i < guards; i++) sleeper(monsterKindFor(run.depth, g));
    } else if (kind === 'armoury') {
      put(makeRare(arms(), g.noSlay));
      for (let i = 1; i < n; i++) put(arms());
    } else if (kind === 'larder') {
      for (let i = 0; i < n; i++) put(makeItem(i % 2 ? 'potion' : 'food', run.depth, g));
    } else {
      const foes = rng.int(B.special.denFoes[0], B.special.denFoes[1]);
      for (let i = 0; i < foes; i++) sleeper(model.descriptors.family);
      for (let i = 0; i < 2; i++) put(makeItem('gold', run.depth, g));
    }
    // Bet 027 slice 4: a treasury or armoury also keeps a locked Masterwork piece (its own draws, so the rest rolls as before).
    if (kind === 'treasury' || kind === 'armoury') {
      const v = this.genCtx('vault');
      for (let i = 0; i < ABILITY.vault; i++) {
        const at = free.pop();
        if (at) run.items.push({ item: makeRare(makeItem(v.rng.chance(0.5) ? 'weapon' : 'armor', run.depth, v), v.noSlay), x: at.x, y: at.y, locked: true });
      }
    }
  }

  /** Hunted: the hunter comes down the stairs you took, as hurt as you left it. */
  private hunterArrives() {
    const run = this.run;
    const f = run.floor;
    const kind = this.world.model?.descriptors.family ?? 'rat';
    const deep = run.depth + B.flags.hunterDepth;
    const m = makeMonster(kind, deep, this.genCtx(`hunter-${run.turn}`), f.start.x, f.start.y);
    m.hunter = true;
    m.maxHp = run.hunter?.maxHp ?? m.maxHp * B.flags.hunterHp;
    m.hp = run.hunter?.hp ?? m.maxHp;
    m.xp *= B.flags.hunterXp;
    m.aware = true;
    m.element = null;
    m.carry = null;
    // Arrive at the stairs up, or the nearest free tile to them.
    const dist = distanceMap(f, f.start);
    let best = -1;
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] < 0) continue;
      const x = i % f.w;
      const y = (i - x) / f.w;
      if (this.monsterAt(x, y) || (x === run.player.x && y === run.player.y)) continue;
      if (best < 0 || dist[i] < dist[best]) best = i;
    }
    if (best < 0) return;
    m.x = best % f.w;
    m.y = (best - m.x) / f.w;
    run.monsters.push(m);
    const first = !run.hunter;
    run.hunter = { hp: m.hp, maxHp: m.maxHp };
    const name = this.monsterName(m);
    this.log(first ? flagMessage('hunterFirst') : flagMessage('hunterComes', { foe: name.charAt(0).toUpperCase() + name.slice(1) }), 'bad', true);
  }

  /**
   * Bet 015: scrolls lie about on floors 2 and down of a world of variables, on their own
   * random stream (so the rest of the floor is as it was), never in a special room.
   */
  private placeScrolls() {
    const run = this.run;
    const f = run.floor;
    if (!this.world.model || run.depth < 2 || f.heart) return;
    const g = this.genCtx('scrolls');
    const rng = g.rng;
    const n = SCROLLS.perFloor.filter((c) => rng.chance(c)).length;
    for (let k = 0; k < n; k++) {
      const at = randomFloorTile(f, rng, (x, y) =>
        (x === f.start.x && y === f.start.y) ||
        (x === f.stairs.x && y === f.stairs.y) ||
        (!!f.portal && x === f.portal.x && y === f.portal.y) ||
        (!!f.special && inRect(f.special.room, x, y)) ||
        run.items.some((fi) => fi.x === x && fi.y === y) ||
        run.monsters.some((m) => m.x === x && m.y === y),
      );
      if (!at) return;
      const item = makeItem('scroll', run.depth, g);
      run.items.push({ item, x: at.x, y: at.y });
      this.countSpawned([item]);
    }
  }

  /**
   * Bet 017: a bow, sling or crossbow lies on floor 1 of every world of variables (a sling or
   * short bow) and now and then deeper down, on its own random stream, never in a special room.
   */
  private placeBows() {
    const run = this.run;
    const f = run.floor;
    if (!this.world.model || !this.has('arms') || f.heart) return;
    const g = this.genCtx('bows');
    // Bet 018: floor 2 always has a staff; deeper, a floor's launcher is a staff this often.
    const place = run.depth === 1 ? RANGED.firstFloor : run.depth === 2 ? MAGIC.secondFloor : g.rng.chance(RANGED.perFloor);
    if (!place) return;
    const staff = run.depth === 2 || (run.depth > 2 && g.rng.chance(MAGIC.staffShare));
    const at = randomFloorTile(f, g.rng, (x, y) =>
      (x === f.start.x && y === f.start.y) ||
      (x === f.stairs.x && y === f.stairs.y) ||
      (!!f.portal && x === f.portal.x && y === f.portal.y) ||
      (!!f.special && inRect(f.special.room, x, y)) ||
      run.items.some((fi) => fi.x === x && fi.y === y) ||
      run.monsters.some((m) => m.x === x && m.y === y),
    );
    if (!at) return;
    const item = makeItem(staff ? 'staff' : 'bow', run.depth, g);
    run.items.push({ item, x: at.x, y: at.y });
    this.countSpawned([item]);
  }

  /**
   * Bet 021: a pile of darts lies on floor 1 of every world of variables, and a pile of darts,
   * javelins or fire flasks on many deeper floors, on its own random stream.
   */
  private placeThrown() {
    const run = this.run;
    const f = run.floor;
    if (!this.world.model || !this.has('arms') || f.heart) return;
    const g = this.genCtx('thrown');
    if (!(run.depth === 1 ? THROWING.firstFloor : g.rng.chance(THROWING.perFloor))) return;
    const at = randomFloorTile(f, g.rng, (x, y) =>
      (x === f.start.x && y === f.start.y) ||
      (x === f.stairs.x && y === f.stairs.y) ||
      (!!f.portal && x === f.portal.x && y === f.portal.y) ||
      (!!f.special && inRect(f.special.room, x, y)) ||
      run.items.some((fi) => fi.x === x && fi.y === y) ||
      run.monsters.some((m) => m.x === x && m.y === y),
    );
    if (!at) return;
    const item = makeItem('thrown', run.depth, g);
    if (run.depth === 1) Object.assign(item, { key: 'thrown:0', atk: THROWN[0].dmg, range: THROWN[0].range, amount: THROWN[0].pile[1] });
    run.items.push({ item, x: at.x, y: at.y });
    this.countSpawned([item]);
  }

  /** Monsters that shoot back: some goblins on floor 2 and down carry a bow, on their own random stream. */
  private placeArchers() {
    const run = this.run;
    if (!this.world.model || run.depth < ARCHERS.fromDepth) return;
    const g = this.genCtx('archers');
    for (const m of run.monsters) {
      if (MONSTERS[m.kind].skirmish && !m.boss && !m.hunter && g.rng.chance(ARCHERS.share)) m.archer = true;
    }
  }

  /** Bet 030 (I-37): some rats and goblins pick up what lies near them, on their own random stream. */
  private placeLooters() {
    if (!this.world.model) return;
    const g = this.genCtx('looters');
    for (const m of this.run.monsters) {
      if (RESCUE.kinds.includes(m.kind) && !m.boss && !m.hunter && !m.archer && g.rng.chance(RESCUE.share)) m.looter = true;
    }
  }

  /** This world's words, with its scroll labels and potion looks for what the hero hasn't learned (I-09). */
  wordsFor(plain: boolean): Lexicon {
    const labels = scrollLabels(this.world.seed, SCROLL_LABELS);
    const looks = potionLooks(this.world.seed, POTION_IDS, POTION_LOOKS);
    return withHiddenNames(lexiconFor(this.world, plain), (item) => {
      const scroll = scrollIdOf(item);
      if (scroll) return this.scrollKnown(scroll) ? null : unknownScrollName(labels[scroll]);
      const potion = typedPotionOf(item);
      return potion && !this.potionKnown(potion) ? unknownPotionName(looks[potion]) : null;
    });
  }

  /** Bet 015 slice 3 (I-09): has the hero drunk this potion type in this world? */
  potionKnown(id: PotionId): boolean {
    return !!this.world.potionsKnown?.includes(id);
  }

  /** Does the hero know what this item is? Untried potion types and unread scroll kinds are not known. */
  knows(item: Item): boolean {
    const scroll = scrollIdOf(item);
    if (scroll) return this.scrollKnown(scroll);
    const potion = typedPotionOf(item);
    return !potion || this.potionKnown(potion);
  }

  /** Bet 015 slice 2 (I-09): has the hero read this kind of scroll in this world? */
  scrollKnown(id: ScrollId): boolean {
    return !!this.world.scrollsKnown?.includes(id);
  }

  /** Bet 015: read a scroll (numbers in engine/scrolls.ts). It is used up either way, and its kind is known from then on. */
  private read(item: Item) {
    const run = this.run;
    const p = run.player;
    const f = run.floor;
    this.count('scrollsRead');
    this.count(`scroll:${item.scroll}`);
    if (item.scroll && !this.scrollKnown(item.scroll)) {
      (this.world.scrollsKnown ??= []).push(item.scroll);
      this.count('scrollsLearned');
    }
    switch (item.scroll) {
      case 'enchantWeapon':
      case 'enchantArmour': {
        const weapon = item.scroll === 'enchantWeapon';
        // Bet 017: Enchant Weapon goes to the bow when the bow is cursed and the weapon isn't, or there's no weapon.
        const toBow = weapon && !!p.bow && ((p.bow.curse && !p.weapon?.curse) || !p.weapon);
        const gear = toBow ? p.bow! : weapon ? p.weapon : p.armor;
        if (!gear) {
          this.log(scrollMessage(weapon ? 'enchantWeaponNone' : 'enchantArmourNone'), 'dim');
          break;
        }
        const name = this.lex.itemName(gear);
        if (weapon) gear.atk = (gear.atk ?? 0) + SCROLLS.enchant;
        else gear.def = (gear.def ?? 0) + SCROLLS.enchant;
        gear.plus = (gear.plus ?? 0) + SCROLLS.enchant;
        this.log(scrollMessage(item.scroll, name), 'good');
        // Bet 016: an Enchant scroll lifts a curse.
        if (gear.curse) {
          delete gear.curse;
          delete gear.curseKnown;
          this.log(curseMessage('lifted', { item: this.lex.itemName(gear) }), 'good');
        }
        break;
      }
      case 'teleport': {
        const from = { x: p.x, y: p.y };
        const far = (x: number, y: number) => Math.max(Math.abs(x - from.x), Math.abs(y - from.y)) < SCROLLS.teleportMin;
        const busy = (x: number, y: number) => run.monsters.some((m) => m.x === x && m.y === y);
        const at = randomFloorTile(f, this.rng, (x, y) => far(x, y) || busy(x, y)) ?? randomFloorTile(f, this.rng, (x, y) => (x === from.x && y === from.y) || busy(x, y));
        if (!at) {
          this.log(scrollMessage('teleportFailed'), 'dim');
          break;
        }
        p.x = at.x;
        p.y = at.y;
        this.log(scrollMessage('teleport'), 'good');
        break;
      }
      case 'mapping':
        mapFloor(f);
        this.log(scrollMessage('mapping'), 'good');
        break;
      case 'light':
        p.light = SCROLLS.lightTurns;
        this.log(scrollMessage('light'), 'good');
        break;
      case 'identify':
        this.identifyPack();
        break;
      case 'insight': {
        // Bet 026: the world's least-known scales, named outright.
        const named = this.world.model ? reveal((this.world.lore ??= {}), SCROLLS.insight, this.world.seed) : [];
        this.log(scrollMessage(named.length ? 'insight' : 'insightNone'), named.length ? 'good' : 'dim');
        for (const s of named) this.log(loreLearned(s, this.world.model!.scales[s]), 'rule');
        break;
      }
    }
    this.refreshVision();
  }

  /**
   * Scroll of Identify: every potion and scroll kind in the pack that this world hasn't taught
   * yet becomes known (for the whole world, as if drunk or read), and a hidden curse on any
   * carried piece of gear shows itself.
   */
  private identifyPack() {
    const p = this.run.player;
    const named: string[] = [];
    for (const it of p.inventory) {
      if (it.kind === 'potion' && it.potion && it.key?.startsWith('potion:') && !this.potionKnown(it.potion)) {
        (this.world.potionsKnown ??= []).push(it.potion);
        named.push(this.lex.itemName(it));
      } else if (it.kind === 'scroll' && it.scroll && !this.scrollKnown(it.scroll)) {
        (this.world.scrollsKnown ??= []).push(it.scroll);
        named.push(this.lex.itemName(it));
      } else if (it.curse && !it.curseKnown) {
        it.curseKnown = true;
        named.push(this.lex.itemName(it));
      }
    }
    this.count('identified', named.length);
    if (named.length) this.log(scrollMessage('identify', this.lex.list(named)), 'good');
    else this.log(scrollMessage('identifyNone'), 'dim');
  }

  /** Bet 008: one of the five potion types of a world of variables (numbers in BALANCE.potions). */
  private drinkTyped(item: Item) {
    const p = this.run.player;
    const P = B.potions;
    this.count('potionsDrunk');
    this.count(`potion:${item.potion}`);
    // I-09: drinking one names the type for this world (Healing and Juice say so themselves).
    const learned = !!item.potion && !this.knows(item);
    if (learned) (this.world.potionsKnown ??= []).push(item.potion!);
    switch (item.potion) {
      case 'healing': {
        const before = p.hp;
        p.hp = Math.min(this.stats.maxHp, p.hp + Math.round(Math.max(B.potion.heal, this.stats.maxHp * P.healing) * this.stats.potion));
        this.count('healPotion', p.hp - before);
        this.log(potionMessage('healing', p.hp - before), 'good');
        break;
      }
      case 'speed':
        p.haste = P.speedTurns;
        p.hasteSpent = false;
        this.log(potionMessage('speed'), 'good');
        break;
      case 'detection':
        p.detect = P.detectTurns;
        this.log(potionMessage('detection'), 'good');
        break;
      case 'juice': {
        const before = p.satiety;
        p.satiety = Math.min(MAX_SATIETY, p.satiety + Math.round(MAX_SATIETY * P.juice));
        p.starveClock = 0;
        this.log(potionMessage('juice', Math.round(p.satiety - before)), 'good');
        break;
      }
      case 'experience':
        this.log(potionMessage('experience'), 'good');
        p.xp = Math.max(p.xp, xpNeeded(p.level, this.ctx));
        this.levelUps();
        break;
      // I-17: temporary buffs.
      case 'might':
      case 'stoneskin':
      case 'regeneration':
        giveBuff(p, item.potion);
        this.log(potionMessage(item.potion), 'good');
        break;
    }
    if (learned && item.potion !== 'healing' && item.potion !== 'juice') this.log(potionLearned(this.lex.itemName(item)), 'dim');
  }

  /** Every level the hero's XP has reached. */
  private levelUps() {
    const run = this.run;
    const p = run.player;
    while (p.xp >= xpNeeded(p.level, this.ctx)) {
      p.xp -= xpNeeded(p.level, this.ctx);
      p.level += 1;
      p.hp += 2;
      run.pendingLevelUps += dial(this.ctx, 'growth').points;
      this.log(this.lex.t('levelup.reached', { n: p.level }), 'rule', true);
      this.teach('level');
    }
  }

  /** Bet 026: the hero ran into something that teaches the world's hidden scales; say which became known. */
  private teach(signal: LoreSignal, times = 1) {
    if (!this.world.model) return;
    for (const s of learn((this.world.lore ??= {}), signal, this.run.player.character, times)) this.log(loreLearned(s, this.world.model.scales[s]), 'rule');
  }

  /**
   * Bet 026: a Scholar names the least-known of a world's hidden scales on arriving in it
   * (TRAIT.scholar.reads of them), once per world, through a portal too.
   */
  private readSigns() {
    const p = this.run.player;
    if (p.character !== 'scholar' || p.readWorlds?.includes(this.world.id)) return;
    (p.readWorlds ??= []).push(this.world.id);
    const named = reveal((this.world.lore ??= {}), TRAIT.scholar.reads, this.world.seed);
    if (!named.length) return;
    this.log(LORE_WORDS.scholarReads, 'rule');
    for (const s of named) this.log(loreLearned(s, this.world.model!.scales[s]), 'rule');
  }

  /** Bet 026: monsters and items in sight for the first time teach the world's scales. */
  private noteSights() {
    // Not before the first move: a world on show (or a hero not yet sent) teaches nothing.
    if (!this.world.model || this.run.turn === 0) return;
    this.readSigns();
    const { floor } = this.run;
    for (const m of this.run.monsters) {
      if (m.noted || !this.visible.has(idx(floor, m.x, m.y))) continue;
      m.noted = true;
      this.teach('monster');
    }
    for (const fi of this.run.items) {
      const it = fi.item;
      if (it.noted || it.kind === 'gold' || !this.visible.has(idx(floor, fi.x, fi.y))) continue;
      it.noted = true;
      this.teach('item');
      const kind = LORE_KIND[it.kind];
      if (kind) this.teach(kind);
      if (it.enchant || it.curse) this.teach('enchanted');
    }
  }

  private equip(id: number): number {
    const p = this.run.player;
    const item = p.inventory.find((i) => i.id === id);
    if (!item || (item.kind !== 'weapon' && item.kind !== 'armor' && item.kind !== 'bow' && item.kind !== 'staff') || !this.has('arms')) return 0;
    // Bet 027: gear that needs a skill flag this hero lacks stays in the pack.
    if (!canUse(p, item)) {
      this.log(skillMessage('cannot', { item: itemLabel(item, this.ctx, this.lex), flag: item.needs! }), 'bad');
      return 0;
    }
    // Bet 018: a staff goes in the ranged slot, like a bow.
    const slot = item.kind === 'staff' ? 'bow' : item.kind;
    const old = p[slot] ?? null;
    // Bet 016: a cursed piece won't come off.
    if (stuck(old)) {
      this.log(curseMessage('stuck', { item: itemLabel(old!, this.ctx, this.lex) }), 'bad');
      return 0;
    }
    p[slot] = item;
    p.inventory = p.inventory.filter((i) => i !== item);
    if (old) p.inventory.push(old);
    const label = itemLabel(item, this.ctx, this.lex);
    // B-13: when the AI does it, flash the line over the map too, so it isn't missed at speed.
    const show = this.aiPlaying;
    if (item.kind === 'staff') this.log(magicMessage('equip', { item: label, n: item.maxCharges ?? staffDef(item).charges, turns: staffDef(item).recharge }), 'good', show);
    else if (slot === 'bow') this.log(rangedMessage('equip', { item: label }), 'good', show);
    else this.log(this.lex.t(slot === 'weapon' ? 'equip.weapon' : 'equip.armor', { item: label }), 'good', show);
    if (slot !== 'bow' && this.has('weight') && weightOf(item, this.ctx) > p.str) {
      this.log(this.lex.t(slot === 'weapon' ? 'heavy.weapon' : 'heavy.armor', { item: label }), 'bad');
    }
    // Bet 016: a hidden curse shows itself once you hold or wear it.
    if (item.curse && !item.curseKnown) {
      item.curseKnown = true;
      this.log(curseMessage('revealed', { item: itemLabel(item, this.ctx, this.lex), does: curseDoes(item) }), 'bad', true);
    }
    return 1;
  }

  private unequip(slot: 'weapon' | 'armor' | 'bow'): number {
    const p = this.run.player;
    const item = p[slot];
    if (!item) return 0;
    if (stuck(item)) {
      this.log(curseMessage('stuck', { item: itemLabel(item, this.ctx, this.lex) }), 'bad');
      return 0;
    }
    if (p.inventory.length >= INVENTORY_CAP) {
      this.log(this.lex.t('pack.full'), 'dim');
      return 0;
    }
    p[slot] = null;
    p.inventory.push(item);
    this.log(this.lex.t('unequip', { item: itemLabel(item, this.ctx, this.lex) }), 'info');
    return 1;
  }

  /** Items lying on the player's tile. */
  itemsHere(): FloorItem[] {
    const p = this.run.player;
    return this.run.items.filter((fi) => fi.x === p.x && fi.y === p.y);
  }

  /** Move one floor item into the pack (gold into the purse). False if the pack is full. */
  private take(fi: FloorItem, quietWhenFull: boolean): boolean {
    const p = this.run.player;
    // Bet 027 slice 4: a vault's lock opens only to a hero with Locks.
    if (fi.locked) {
      if (!flagsOf(p).includes('locks')) {
        if (!quietWhenFull) this.log(abilityMessage('locked', { item: itemLabel(fi.item, this.ctx, this.lex) }), 'dim');
        return false;
      }
      if (p.inventory.length >= INVENTORY_CAP) return false;
      delete fi.locked;
      this.log(abilityMessage('picked', { item: itemLabel(fi.item, this.ctx, this.lex) }), 'good', this.aiPlaying);
    }
    if (fi.item.kind === 'gold') {
      p.gold += fi.item.amount ?? 0;
      this.log(this.lex.t('pickup.currency', { n: fi.item.amount ?? 0 }), 'good');
    } else if (fi.item.kind === 'ammo') {
      p.ammo = (p.ammo ?? 0) + (fi.item.amount ?? 0);
      this.log(this.lex.t('pickup.ammo', { n: fi.item.amount ?? 0 }), 'good');
    } else if (fi.item.kind === 'thrown' && p.inventory.some((i) => i.kind === 'thrown' && i.key === fi.item.key)) {
      // Bet 021: darts and javelins join the stack of their kind (no new pack slot).
      const stack = p.inventory.find((i) => i.kind === 'thrown' && i.key === fi.item.key)!;
      const n = fi.item.amount ?? 1;
      stack.amount = (stack.amount ?? 0) + n;
      this.log(throwMessage('back', { n, item: thrownName(fi.item) }), 'good');
    } else if (p.inventory.length >= INVENTORY_CAP) {
      if (!quietWhenFull) this.log(this.lex.t('pickup.full', { item: itemLabel(fi.item, this.ctx, this.lex) }), 'dim');
      return false;
    } else {
      p.inventory.push(fi.item);
      // Bet 030: a fallen hero's thing says whose it was (and is this hero's now).
      if (fi.item.fallen) this.log(rescueMessage('recover', { fallen: fi.item.fallen, item: itemLabel(fi.item, this.ctx, this.lex) }), 'good', true);
      else this.log(this.lex.t('pickup.item', { item: itemLabel(fi.item, this.ctx, this.lex) }), 'good');
      delete fi.item.fallen;
    }
    this.run.items = this.run.items.filter((o) => o !== fi);
    return true;
  }

  /** Deliberate pickup costs a turn; walking past is free. */
  private pickup(id?: number): number {
    const here = this.itemsHere().filter((fi) => id === undefined || fi.item.id === id);
    if (!here.length) {
      this.log(this.lex.t('pickup.nothing'), 'dim');
      return 0;
    }
    let took = 0;
    for (const fi of here) if (this.take(fi, false)) took++;
    return took ? 1 : 0;
  }

  private drop(id: number): number {
    const p = this.run.player;
    const item = p.inventory.find((i) => i.id === id);
    if (!item) return 0;
    p.inventory = p.inventory.filter((i) => i !== item);
    this.run.items.push({ item, x: p.x, y: p.y });
    this.log(this.lex.t('drop', { item: itemLabel(item, this.ctx, this.lex) }), 'info');
    return 1;
  }

  private ability(which: 'cleave' | 'mend'): number {
    const p = this.run.player;
    if (!this.has('arcana')) return 0;
    const costMana = which === 'cleave' ? CLEAVE_COST : MEND_COST;
    if (p.mana < costMana) {
      this.log(this.lex.t('ability.nomana', { ability: this.lex.t(which === 'cleave' ? 'ability.cleave' : 'ability.mend'), n: costMana }), 'dim');
      return 0;
    }
    if (which === 'cleave') {
      const targets = this.run.monsters.filter((m) => cheb(m, p) === 1);
      if (!targets.length) {
        this.log(this.lex.t('cleave.none'), 'dim');
        return 0;
      }
      p.mana -= costMana;
      this.events.push({ type: 'cast', ability: 'cleave' });
      this.log(this.lex.t('cleave'), 'good');
      for (const m of targets) if (this.run.monsters.includes(m)) this.harm(m);
      return this.stats.attackCost;
    }
    p.mana -= costMana;
    this.events.push({ type: 'cast', ability: 'mend' });
    const before = p.hp;
    p.hp = Math.min(this.stats.maxHp, p.hp + Math.ceil(this.stats.maxHp * B.arcana.mendFraction * dial(this.ctx, 'arcana').power));
    this.count('healMend', p.hp - before);
    this.log(this.lex.t('mend', { n: p.hp - before }), 'good');
    return 1;
  }

  // -------------------------------------------------------------------------
  // Shrines, rules, level-ups
  // -------------------------------------------------------------------------

  private openShrine() {
    const sh = this.run.floor.shrine!;
    const front = frontier(new Set(this.world.rules), { depth: this.run.depth, emergence: this.world.emergence ?? {}, pool: this.world.genome?.pool });
    if (sh.offers) sh.offers = sh.offers.filter((r) => front.includes(r));
    if (!sh.offers || sh.offers.length === 0) {
      const rng = new Rng(hashSeed(this.world.seed, this.run.gen, this.run.depth, 'shrine', this.world.rules.length));
      // A full-rulebook world is born whole: no new rules to offer (and no shrines are placed).
      sh.offers = this.world.rulebook ? [] : rng.shuffle([...front]).slice(0, 3);
    }
    if (this.world.dials && !sh.tunes) sh.tunes = this.tuneCards();
    if (sh.offers.length === 0 && !sh.tunes?.length) {
      this.log(this.lex.t('shrine.silent'), 'dim');
      sh.used = true;
      return;
    }
    this.log(this.lex.t('shrine.open'), 'rule');
    this.run.pending = { kind: 'shrine' };
  }

  private resolveShrine(rule: RuleId | null): boolean {
    const sh = this.run.floor.shrine;
    this.run.pending = null;
    if (!sh) return true;
    if (rule === null) {
      this.log(this.lex.t('shrine.stepback'), 'dim');
    } else if (sh.offers?.includes(rule)) {
      sh.used = true;
      this.adopt(rule, 'shrine');
      const p = this.run.player;
      this.count('healShrine', this.stats.maxHp - p.hp);
      p.hp = this.stats.maxHp;
      this.log(this.lex.t('shrine.heal'), 'good', true);
    }
    this.settlePending();
    return true;
  }

  /** Bring a rule into the world and let it reinterpret the current floor. */
  adopt(rule: RuleId, how: 'shrine' | 'mastery' | 'milestone') {
    if (this.has(rule)) return;
    // Dials worlds: a rule enters at its starting-rulebook level, else at level 1.
    if (this.world.dials && isDialled(rule)) {
      const lv = this.world.almanac?.start[rule] ?? 1;
      this.world.levels = { ...(this.world.levels ?? {}), [rule]: lv };
    }
    this.world.rules.push(rule);
    this.events.push({ type: 'rule', rule, how });
    const text = this.lex.rule(rule);
    this.log(this.lex.t('rule.new', { rule: text.name, tagline: text.tagline }), 'rule');
    const p = this.run.player;
    this.reinterpretFloor(rule);
    RULES[rule].onAdopt?.(this);
    if (rule === 'halls' && !this.world.genome?.axioms.space && this.placeSchism()) this.log(this.lex.t('schism.appears.space'), 'rule', true);
    if (rule === 'peril') {
      this.revealHarm();
      if (this.harmSettled && !this.world.genome?.axioms.time && this.placeSchism()) this.log(this.lex.t('schism.appears.time'), 'rule', true);
      if (this.world.genome?.axioms.time === 'tide') this.log(this.lex.t('axiom.tide', { name: this.lex.time('tide').name, tagline: this.lex.time('tide').tagline }), 'rule', true);
    }
    p.hp = Math.min(p.hp, this.stats.maxHp);
    this.refreshVision();
    this.wakeStartingRules();
  }

  // -------------------------------------------------------------------------
  // Dials: levels, tuning cards, the starting rulebook, pressure
  // -------------------------------------------------------------------------

  /**
   * The world's rulebook, one short line per rule in the fixed order, with a
   * four-notch gauge: a stand-in until the UI's opening card (bet 003), which
   * reads `rulebookRows` directly.
   */
  rulebookLines(): string[] {
    // Bet 008: a world of variables reads out its descriptors and outliers instead.
    if (this.world.model) return [...worldLines(this.world.model), this.quest().line];
    return rulebookRows(this.ctx).map((r) =>
      dialMessage(r.absent ? 'bookAbsent' : 'book', { rule: this.lex.rule(r.rule).name, gauge: gauge(r.level), n: r.level }),
    );
  }

  level(rule: RuleId): Level {
    return levelOf(this.ctx, rule);
  }

  /**
   * Set a rule's level. 0 takes it out of the world (when nothing depends on
   * it); a level above 0 brings it in if it isn't yet. `how` = 'set' is the
   * simulator's override, which ignores the once-per-floor limit.
   */
  setLevel(rule: RuleId, to: number, how: 'tune' | 'pressure' | 'set' = 'set') {
    const from = this.level(rule);
    const lv = Math.max(0, Math.min(4, Math.round(to))) as Level;
    if (lv === from) return;
    const w = this.world;
    if (lv === 0) {
      if ([...w.rules].some((o) => o !== rule && RULES[o].prereqs.includes(rule))) return;
      w.rules = w.rules.filter((r) => r !== rule);
      if (w.levels) delete w.levels[rule];
    } else {
      w.levels = { ...(w.levels ?? {}), [rule]: lv };
      if (!this.has(rule)) {
        const keep = w.dials;
        // Bring it in the ordinary way, then pin the level asked for.
        this.adopt(rule, 'milestone');
        w.dials = keep;
        w.levels = { ...(w.levels ?? {}), [rule]: lv };
      }
    }
    w.tunedAt = { ...(w.tunedAt ?? {}), [rule]: this.run.depth };
    this.events.push({ type: 'level', rule, from, to: lv, how });
    const name = this.lex.rule(rule).name;
    if (lv === 0) this.log(dialMessage('leave', { rule: name }), 'rule', true);
    else this.log(dialMessage(lv > from ? 'rise' : 'fall', { rule: name, n: lv }), 'rule', true);
    const p = this.run.player;
    p.hp = Math.min(p.hp, this.stats.maxHp);
    this.refreshVision();
  }

  /**
   * A shrine's raise and lower cards: up to two of each, from active dialled
   * rules that haven't moved on this floor. Level 4 needs an Amendment to
   * lower (not built yet), so it is never offered; a rule at 1 can't be
   * lowered further at a shrine.
   */
  tuneCards(): { rule: RuleId; dir: 1 | -1 }[] {
    const w = this.world;
    const moved = (r: RuleId) => w.tunedAt?.[r] === this.run.depth;
    const live = w.rules.filter((r) => isDialled(r) && !moved(r));
    const rng = new Rng(hashSeed(w.seed, this.run.gen, this.run.depth, 'tune', w.rules.length));
    const ups = rng.shuffle(live.filter((r) => this.level(r) < 4)).slice(0, 2);
    const downs = rng.shuffle(live.filter((r) => this.level(r) > 1 && this.level(r) < 4 && !ups.includes(r))).slice(0, 2);
    return [...ups.map((rule) => ({ rule, dir: 1 as const })), ...downs.map((rule) => ({ rule, dir: -1 as const }))];
  }

  /** Raising grants the shrine's boon (a full heal); lowering does not, so cutting a rule always costs something. */
  private resolveTune(rule: RuleId, dir: 1 | -1): boolean {
    const sh = this.run.floor.shrine;
    if (!sh?.tunes?.some((t) => t.rule === rule && t.dir === dir)) return false;
    this.run.pending = null;
    sh.used = true;
    this.setLevel(rule, this.level(rule) + dir, 'tune');
    if (dir > 0) {
      const p = this.run.player;
      this.count('healShrine', this.stats.maxHp - p.hp);
      p.hp = this.stats.maxHp;
      this.log(this.lex.t('shrine.heal'), 'good', true);
    }
    this.settlePending();
    return true;
  }

  /**
   * The sleeping world: rules in the starting rulebook arrive by themselves,
   * already at their rolled level, once they've emerged here and their
   * prerequisites stand. No shrine needed.
   */
  private wakeStartingRules() {
    const w = this.world;
    // The first floor stays the quiet room it always was.
    if (!w.dials || !w.almanac || this.run.depth < 2) return;
    for (const id of RULE_ORDER) {
      if (this.has(id) || !w.almanac.start[id] || emergenceOf(w, id) > this.run.depth) continue;
      if (eligible(id, new Set(w.rules), w.genome?.pool)) this.adopt(id, 'milestone');
    }
  }

  /** Pressure: Peril +1 every 6 floors past depth 6; Bestiary +1 every 5 floors after it emerges. */
  private pressure(depth: number) {
    const w = this.world;
    if (!w.dials) return;
    if (this.has('peril') && depth > 6 && (depth - 6) % 6 === 0 && this.level('peril') < 4) this.setLevel('peril', this.level('peril') + 1, 'pressure');
    const be = emergenceOf(w, 'bestiary');
    if (this.has('bestiary') && depth > be && (depth - be) % 5 === 0 && this.level('bestiary') < 4) this.setLevel('bestiary', this.level('bestiary') + 1, 'pressure');
  }

  // -------------------------------------------------------------------------
  // Commerce
  // -------------------------------------------------------------------------

  /** What a merchant asks for an item here. */
  priceOf(item: Item): number {
    const C = B.commerce;
    const d = this.run.depth;
    const base =
      item.kind === 'potion' ? C.potion[0] + C.potion[1] * d
      : item.kind === 'scroll' ? SCROLLS.price[0] + SCROLLS.price[1] * d
      : item.kind === 'food' ? C.food[0] + C.food[1] * d
      : item.kind === 'weapon' ? C.weapon[0] + C.weapon[1] * (item.atk ?? 0) + C.weapon[2] * d
      : item.kind === 'armor' ? C.armor[0] + C.armor[1] * (item.def ?? 0) + C.armor[2] * d
      : item.kind === 'ammo' ? C.ammoEach * (item.amount ?? 0)
      : item.kind === 'bow' ? RANGED.price[0] + RANGED.price[1] * (item.atk ?? 0)
      : item.kind === 'staff' ? MAGIC.price[0] + MAGIC.price[1] * (item.atk ?? 0)
      : item.kind === 'thrown' ? (THROWING.price[0] + THROWING.price[1] * (item.atk ?? 0)) * (item.amount ?? 1)
      : 0;
    return Math.max(1, Math.round(base * (alt(this.ctx, 'commerce') ? C.discount : 1) * dial(this.ctx, 'commerce').prices));
  }

  /** What a merchant pays for it: half (three quarters with Commerce at 3+). */
  sellPriceOf(item: Item): number {
    return Math.floor(this.priceOf(item) * dial(this.ctx, 'commerce').sell);
  }

  /** What a shrine asks to show other offers, or null if it can't (or already has). */
  rerollCost(): number | null {
    const sh = this.run.floor.shrine;
    if (!this.has('commerce') || !sh || sh.rerolled || sh.used) return null;
    const others = frontier(new Set(this.world.rules), { depth: this.run.depth, emergence: this.world.emergence ?? {}, pool: this.world.genome?.pool })
      .filter((r) => !sh.offers?.includes(r));
    if (!others.length) return null;
    const [base, per] = B.commerce.reroll;
    return Math.round((base + per * this.run.depth) * (alt(this.ctx, 'commerce') ? B.commerce.discount : 1));
  }

  placeMerchant() {
    const run = this.run;
    const f = run.floor;
    if (f.merchant) return;
    const g = this.genCtx('merchant');
    const p = run.player;
    const pos = randomFloorTile(f, g.rng, (x, y) =>
      Math.abs(x - p.x) <= 1 && Math.abs(y - p.y) <= 1 ||
      (x === f.start.x && y === f.start.y) ||
      (x === f.stairs.x && y === f.stairs.y) ||
      (!!f.shrine && f.shrine.pos.x === x && f.shrine.pos.y === y) ||
      (!!f.schism && f.schism.pos.x === x && f.schism.pos.y === y) ||
      run.items.some((fi) => fi.x === x && fi.y === y) ||
      !!this.monsterAt(x, y),
    );
    if (!pos) return;
    delete f.glimmer[idx(f, pos.x, pos.y)];
    const stock: Item[] = [makeItem('potion', run.depth, g), makeItem('potion', run.depth, g)];
    if (this.has('hunger')) stock.push(makeItem('food', run.depth, g));
    if (this.has('arms')) stock.push(makeItem('weapon', run.depth + 1, g), makeItem('armor', run.depth + 1, g));
    if (this.ctx.harm === 'volley') stock.push(makeItem('ammo', run.depth, g));
    f.merchant = { pos, stock };
  }

  private buy(id: number): boolean {
    const p = this.run.player;
    const mc = this.run.floor.merchant;
    const item = mc?.stock.find((i) => i.id === id);
    if (!mc || !item) return false;
    const price = this.priceOf(item);
    if (p.gold < price) {
      this.log(this.lex.t('shop.poor'), 'dim');
      return false;
    }
    if (item.kind === 'ammo') p.ammo = (p.ammo ?? 0) + (item.amount ?? 0);
    else if (p.inventory.length >= INVENTORY_CAP) {
      this.log(this.lex.t('pack.full'), 'dim');
      return false;
    } else p.inventory.push(item);
    p.gold -= price;
    mc.stock = mc.stock.filter((i) => i !== item);
    this.count('goldSpent', price);
    // B-12: the AI's trades flash over the map (you see the shop when you trade yourself).
    this.log(this.lex.t('shop.buy', { item: itemLabel(item, this.ctx, this.lex), n: price }), 'good', this.aiPlaying);
    return true;
  }

  private sell(id: number): boolean {
    const p = this.run.player;
    const mc = this.run.floor.merchant;
    const item = p.inventory.find((i) => i.id === id);
    if (!mc || !item) return false;
    const price = this.sellPriceOf(item);
    p.inventory = p.inventory.filter((i) => i !== item);
    p.gold += price;
    mc.stock.push(item);
    this.log(this.lex.t('shop.sell', { item: itemLabel(item, this.ctx, this.lex), n: price }), 'info', this.aiPlaying);
    return true;
  }

  private reroll(): boolean {
    const sh = this.run.floor.shrine;
    const cost = this.rerollCost();
    const p = this.run.player;
    if (!sh || cost === null) return false;
    if (p.gold < cost) {
      this.log(this.lex.t('shop.poor'), 'dim');
      return false;
    }
    p.gold -= cost;
    this.count('goldSpent', cost);
    sh.rerolled = true;
    const others = frontier(new Set(this.world.rules), { depth: this.run.depth, emergence: this.world.emergence ?? {}, pool: this.world.genome?.pool })
      .filter((r) => !sh.offers?.includes(r));
    const rng = new Rng(hashSeed(this.world.seed, this.run.gen, this.run.depth, 'reroll', this.world.rules.length));
    sh.offers = rng.shuffle(others).slice(0, 3);
    this.log(this.lex.t('shrine.reroll'), 'rule');
    return true;
  }

  // -------------------------------------------------------------------------
  // Means of Harm: revealed with the first foes, or settled at a schism shrine
  // -------------------------------------------------------------------------

  /** Foes have arrived: say how harm works here, or raise a schism shrine to decide it. */
  private revealHarm() {
    const harm = this.world.genome?.axioms.harm;
    if (!harm) {
      this.placeSchism();
      this.log(this.lex.t('schism.appears'), 'rule', true);
      return;
    }
    this.announceHarm(harm, 'rolled');
  }

  private announceHarm(harm: HarmId, how: 'rolled' | 'schism') {
    const m = this.lex.means(harm);
    this.log(this.lex.t('axiom.harm', { name: m.name, tagline: m.tagline }), 'rule');
    this.events.push({ type: 'axiom', harm, how });
    const p = this.run.player;
    if (harm === 'volley') p.ammo = Math.max(p.ammo ?? 0, B.harm.startAmmo);
    if (harm === 'arcanum') p.mana = this.stats.maxMana;
  }

  /**
   * The open question a schism shrine should ask on this floor, if any: how
   * harm works once foes exist, the shape of space once Halls has opened the
   * floors up, how time flows once foes exist. One at a time, in that order.
   */
  private openFamily(): 'harm' | 'space' | 'time' | null {
    const ax = this.world.genome?.axioms ?? {};
    if (this.has('peril') && !ax.harm) return 'harm';
    if (this.has('halls') && !ax.space) return 'space';
    if (this.has('peril') && !ax.time) return 'time';
    return null;
  }

  /** One schism shrine per floor while a question is open, somewhere in the open. */
  private placeSchism(): boolean {
    const f = this.run.floor;
    const family = this.openFamily();
    if (!family) return false;
    // One per floor: a floor whose shrine settled one question raises the next only on a later floor.
    // An unanswered one gives way to a more pressing question (harm, then space, then time).
    const rank = { harm: 0, space: 1, time: 2 };
    if (f.schism && (f.schism.used || (this.schismOpen(f.schism) && rank[f.schism.family ?? 'harm'] <= rank[family]))) return false;
    const g = this.genCtx(family === 'harm' ? 'schism' : `schism-${family}`);
    const p = this.run.player;
    const pos = randomFloorTile(f, g.rng, (x, y) =>
      (x === p.x && y === p.y) ||
      (x === f.start.x && y === f.start.y) ||
      (x === f.stairs.x && y === f.stairs.y) ||
      (!!f.shrine && f.shrine.pos.x === x && f.shrine.pos.y === y) ||
      this.run.items.some((fi) => fi.x === x && fi.y === y) ||
      !!this.monsterAt(x, y),
    );
    if (!pos) return false;
    delete f.glimmer[idx(f, pos.x, pos.y)];
    if (family === 'harm') f.schism = { pos, offers: g.rng.shuffle([...HARMS]).slice(0, B.harm.schismOffers), used: false };
    else f.schism = { pos, family, offers: family === 'space' ? [...SPACES] : [...TIMES], used: false };
    return true;
  }

  private resolveSchism(choice: string | null): boolean {
    const sc = this.run.floor.schism;
    this.run.pending = null;
    if (!sc) return true;
    const fam = sc.family ?? 'harm';
    if (choice === null || !sc.offers.includes(choice)) {
      this.log(this.lex.t('schism.stepback'), 'dim');
    } else if (fam === 'harm') {
      sc.used = true;
      const harm = choice as HarmId;
      this.world.genome.axioms.harm = harm;
      // A new means brings its own words for implements, shots and blows.
      this.lex = this.wordsFor(this.lex.plain);
      this.announceHarm(harm, 'schism');
    } else if (fam === 'space') {
      sc.used = true;
      const space = choice as SpaceId;
      this.world.genome.axioms.space = space;
      const w = this.lex.space(space);
      this.log(this.lex.t('axiom.space', { name: w.name, tagline: w.tagline }), 'rule', true);
      // Caves are dug from the next new floor on; Drift starts here.
      if (space === 'caverns') this.log(this.lex.t('axiom.space.next'), 'dim');
    } else {
      sc.used = true;
      const time = choice as TimeId;
      this.world.genome.axioms.time = time;
      const w = this.lex.time(time);
      this.log(this.lex.t(time === 'tide' ? 'axiom.tide' : 'axiom.time', { name: w.name, tagline: w.tagline }), 'rule', true);
    }
    this.settlePending();
    return true;
  }

  /**
   * Foes the player could harm right now with an aimed use of their means,
   * nearest first. Strike reaches only the adjacent.
   */
  targets(shot: Shot | null = this.shot): Monster[] {
    const { player: p, floor: f, monsters } = this.run;
    const reach = shot ? (shot.pierce ? 'pierce' : 'shot') : this.means.reach;
    const range = shot ? shot.range : this.stats.range;
    let out: Monster[];
    if (reach === 'adjacent') out = monsters.filter((m) => cheb(m, p) === 1);
    else if (reach === 'earshot') {
      const heard = distanceMap(f, p);
      out = monsters.filter((m) => {
        const d = heard[idx(f, m.x, m.y)];
        return d > 0 && d <= range;
      });
    } else {
      out = monsters.filter((m) => {
        if (!this.isVisible(m.x, m.y)) return false;
        const path = ray(f, p, m, range);
        const at = path.findIndex((t) => t.x === m.x && t.y === m.y);
        if (at < 0) return false;
        // A shot stops at the first body; a bolt passes through.
        return reach === 'pierce' || !path.slice(0, at).some((t) => this.monsterAt(t.x, t.y));
      });
    }
    return out.sort((a, b) => cheb(a, p) - cheb(b, p) || a.id - b.id);
  }

  /** Aimed harm. Returns turns spent (0 if nothing happened). */
  private fire(at?: Pos): number {
    const p = this.run.player;
    const f = this.run.floor;
    const means = this.means;
    const s = this.stats;
    if (means.reach === 'adjacent') {
      const shot = this.shot;
      if (!shot) {
        this.log(this.lex.t('fire.strike'), 'dim');
        return 0;
      }
      return this.shoot(shot, at);
    }
    const goal = at ?? this.targets()[0];
    if (!goal || (goal.x === p.x && goal.y === p.y)) {
      this.log(this.lex.t('fire.none'), 'dim');
      return 0;
    }
    if (means.reach === 'earshot') {
      const m = this.monsterAt(goal.x, goal.y);
      const heard = distanceMap(f, p)[idx(f, goal.x, goal.y)];
      if (!m || heard <= 0 || heard > s.range) {
        this.log(this.lex.t('fire.none'), 'dim');
        return 0;
      }
      this.events.push({ type: 'shot', path: [{ x: m.x, y: m.y }] });
      this.harm(m);
      return s.attackCost;
    }
    const path = ray(f, p, goal, s.range);
    if (means.reach === 'shot') {
      if ((p.ammo ?? 0) <= 0) {
        this.log(this.lex.t('volley.empty'), 'dim');
        return 0;
      }
      p.ammo = (p.ammo ?? 0) - 1;
      this.count('shots');
      const hit = path.findIndex((t) => this.monsterAt(t.x, t.y));
      const flown = hit >= 0 ? path.slice(0, hit + 1) : path;
      this.events.push({ type: 'shot', path: flown });
      const land = flown[flown.length - 1] ?? { x: p.x, y: p.y };
      if (hit >= 0) this.harm(this.monsterAt(path[hit].x, path[hit].y)!);
      else this.log(this.lex.t('volley.wide'), 'dim');
      // The spent shot lands where it stopped, unless it broke.
      const brittle = this.has('durability') ? B.harm.ammoBreakDurability : B.harm.ammoBreak;
      if (!this.rng.chance(brittle)) this.dropAmmo(land, 1);
      else this.count('shotsBroken');
      return s.attackCost;
    }
    // Arcanum: a bolt along the line, through every body on it.
    if (p.mana < B.harm.boltCost) {
      this.log(this.lex.t('arcanum.nomana', { n: B.harm.boltCost }), 'dim');
      return 0;
    }
    p.mana -= B.harm.boltCost;
    this.events.push({ type: 'shot', path });
    const struck = path.map((t) => this.monsterAt(t.x, t.y)).filter((m): m is Monster => !!m);
    if (!struck.length) this.log(this.lex.t('arcanum.fizzle'), 'dim');
    for (const m of struck) if (this.run.monsters.includes(m)) this.harm(m);
    return s.attackCost;
  }

  /**
   * Bet 017: fire a Shot along a line at a tile (or the nearest foe in reach). The first body
   * stops it unless it pierces. Ammunition never runs out. Shared by bows and (I-23) ranged magic.
   */
  private shoot(shot: Shot, at?: Pos): number {
    const p = this.run.player;
    const goal = at ?? this.targets()[0];
    const word = shotWord(shot.from);
    if (!goal || (goal.x === p.x && goal.y === p.y)) {
      this.log(rangedMessage('none'), 'dim');
      return 0;
    }
    // Bet 018: a staff spends a charge, and waits for the next when it has none.
    if (shot.charged) {
      const it = shot.from;
      if ((it.charges ?? 0) <= 0) {
        this.log(magicMessage('empty', { item: this.lex.itemName(it), turns: nextCharge(it, this.run.turn) }), 'dim');
        return 0;
      }
      it.charges = (it.charges ?? 0) - 1;
      this.count('bolts');
    }
    const path = ray(this.run.floor, p, goal, shot.range);
    const struck: Monster[] = [];
    let flown = path;
    for (let i = 0; i < path.length; i++) {
      const m = this.monsterAt(path[i].x, path[i].y);
      if (!m) continue;
      struck.push(m);
      if (!shot.pierce) {
        flown = path.slice(0, i + 1);
        break;
      }
    }
    // Bet 021: a throw takes one from the stack; it stops where it hit, or at the end of its line.
    const stop = flown[flown.length - 1] ?? { x: p.x, y: p.y };
    if (shot.thrown) this.spendThrown(shot.from);
    this.count(shot.thrown ? 'throws' : 'shots');
    this.events.push({ type: 'shot', path: flown });
    if (shot.burst) {
      // A flask bursts where it stops: everything within `burst` tiles of there burns (never the hero).
      this.log(throwMessage('burst', { shot: word }), 'info');
      for (const m of this.run.monsters) if (!struck.includes(m) && cheb(m, stop) <= shot.burst) struck.push(m);
    } else if (!struck.length) this.log(rangedMessage('wide', { shot: word }), 'dim');
    for (const m of struck) if (this.run.monsters.includes(m)) this.harm(m, shot);
    if (shot.lands) this.landThrown(shot.from, stop);
    return shot.cost;
  }

  /** Bet 021: throw one from a stack in the pack. Returns turns spent (0 if nothing happened). */
  private throwItem(id: number, at?: Pos): number {
    const p = this.run.player;
    const item = p.inventory.find((i) => i.id === id);
    if (!item || item.kind !== 'thrown') return 0;
    const shot = throwShot(p, item);
    const goal = at ?? this.targets(shot)[0];
    if (!goal) {
      this.log(throwMessage('none'), 'dim');
      return 0;
    }
    return this.shoot(shot, goal);
  }

  /** Bet 021: the throw's stack loses one; an empty stack leaves the pack. */
  private spendThrown(stack: Item) {
    const p = this.run.player;
    stack.amount = (stack.amount ?? 1) - 1;
    if (stack.amount <= 0) p.inventory = p.inventory.filter((i) => i !== stack);
  }

  /** Bet 021: a dart or javelin lands on the floor, joining any of its kind already there. */
  private landThrown(stack: Item, at: Pos) {
    const pile = this.run.items.find((fi) => fi.x === at.x && fi.y === at.y && fi.item.kind === 'thrown' && fi.item.key === stack.key);
    if (pile) pile.item.amount = (pile.item.amount ?? 0) + 1;
    else this.run.items.push({ item: { ...stack, id: this.run.nextId++, amount: 1 }, x: at.x, y: at.y });
  }

  private dropAmmo(at: Pos, n: number) {
    const run = this.run;
    const pile = run.items.find((fi) => fi.x === at.x && fi.y === at.y && fi.item.kind === 'ammo');
    if (pile) {
      pile.item.amount = (pile.item.amount ?? 0) + n;
      return;
    }
    const item: Item = { id: run.nextId++, kind: 'ammo', key: 'ammo', name: this.lex.role('ammos'), amount: n, weight: 0, element: null, dur: 0, maxDur: 0 };
    run.items.push({ item, x: at.x, y: at.y });
  }

  /** Volley and Arcanum: walking into a foe pushes it back a tile, and it loses its footing. */
  private shove(m: Monster, dx: number, dy: number) {
    const f = this.run.floor;
    const nx = m.x + dx;
    const ny = m.y + dy;
    m.aware = true;
    const name = this.monsterName(m);
    if (passable(f, nx, ny) && !this.monsterAt(nx, ny)) {
      m.x = nx;
      m.y = ny;
      m.stun = Math.max(m.stun, 1);
      this.log(this.lex.t('shove', { foe: name }), 'info');
    } else {
      this.log(this.lex.t('shove.stuck', { foe: name }), 'dim');
    }
  }

  /**
   * What a rule does to the current floor when it arrives: the same whether it
   * arrives while you stand here or while you're on another floor.
   */
  private reinterpretFloor(rule: RuleId) {
    RULES[rule].reinterpretFloor?.(this);
  }

  // RuleHost: what rule modules may do to the current floor.

  spawnLoot(rule: RuleId) {
    const run = this.run;
    const p = run.player;
    const taken = (x: number, y: number) =>
      (x === p.x && y === p.y) || run.items.some((fi) => fi.x === x && fi.y === y);
    const items = itemsForRule(rule, run.floor, this.genCtx(`adopt-${rule}`));
    run.items.push(...scatter(items, run.floor, this.genCtx(`scatter-${rule}`), taken));
    this.countSpawned(items);
  }

  spawnFoes(fraction: number, minDistance: number) {
    const run = this.run;
    const p = run.player;
    const f = run.floor;
    const count = Math.max(2, Math.ceil(monsterCount(f, this.ctx) * fraction));
    const sh = f.shrine?.pos;
    run.monsters.push(
      ...spawnMonsters(f, this.genCtx('adopt-peril'), count, (x, y) =>
        cheb({ x, y }, p) < minDistance || (!!sh && sh.x === x && sh.y === y),
      ),
    );
  }

  /**
   * Halls arriving mid-floor: the single room becomes the largest room of the
   * full floor. What you've seen and the shrine you used stay; the stairs move,
   * and the new rooms fill with whatever the active rules put there.
   */
  expandFloor() {
    const run = this.run;
    const old = run.floor;
    if (!old.solo) return;
    const full = generateLayout(this.world.seed, run.depth, { ...layoutOpts(this.world, run.depth), caverns: !!old.caverns });
    full.shrine = old.shrine;
    if (old.shrine) delete full.glimmer[idx(full, old.shrine.pos.x, old.shrine.pos.y)];
    // The stairs up stay where you came in; the down stairs move to the full floor's.
    if (run.depth >= 2) {
      const fs = full.start;
      if (full.tiles[idx(full, fs.x, fs.y)] === T_UP) full.tiles[idx(full, fs.x, fs.y)] = T_FLOOR;
      const os = old.start;
      if (!(os.x === full.stairs.x && os.y === full.stairs.y)) full.tiles[idx(full, os.x, os.y)] = T_UP;
      delete full.glimmer[idx(full, os.x, os.y)];
    }
    full.start = old.start;
    for (let i = 0; i < old.explored.length; i++) if (old.explored[i]) full.explored[i] = 1;
    run.floor = full;
    // The room you were in (under Caverns, the pocket of cave): nothing new spawns in it.
    const room = old.rooms[0] ?? soloRoom(full);
    const p = run.player;
    const inRoom = (x: number, y: number) => x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
    const taken = (x: number, y: number) =>
      inRoom(x, y) || this.run.items.some((fi) => fi.x === x && fi.y === y) || this.monsterAt(x, y) !== undefined;
    const g = this.genCtx('expand');
    if (this.has('peril')) run.monsters.push(...spawnMonsters(full, g, monsterCount(full, this.ctx), taken));
    const loot = lootFor(full, g);
    run.items.push(...scatter(loot, full, g, taken));
    this.countSpawned(loot);
    if (this.testing) this.arrangeForTesting(false);
    if (p.x === full.stairs.x && p.y === full.stairs.y) return;
    this.log(this.lex.t('adopt.halls'), 'dim');
  }

  /**
   * Drift: the floor rearranges itself. The room you stand in (or the few
   * tiles around you, in a corridor), the stairs, the shrine, the merchant
   * and the schism shrine stay put; whatever stood where rock now is moves
   * to the nearest open ground.
   */
  shiftFloor() {
    const run = this.run;
    const old = run.floor;
    const p = run.player;
    const room = old.rooms.find((r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h);
    const keep: Rect = room ?? { x: Math.max(0, p.x - 1), y: Math.max(0, p.y - 1), w: 3, h: 3 };
    const anchors = [old.shrine?.pos, old.merchant?.pos, old.schism?.pos, { x: p.x, y: p.y }].filter((a): a is Pos => !!a);
    const n = (old.shifts ?? 0) + 1;
    const sprawl = this.has('halls') && this.world.variants.halls === 'alt';
    const f = driftLayout(old, hashSeed(this.world.seed, run.gen), n, sprawl, keep, anchors);
    run.floor = f;
    const taken = new Set<number>();
    const settle = (at: Pos): Pos => {
      if (passable(f, at.x, at.y) && !taken.has(idx(f, at.x, at.y))) return at;
      // The nearest open tile, by plain distance.
      let best: Pos | null = null;
      let bd = Infinity;
      for (let y = 0; y < f.h; y++)
        for (let x = 0; x < f.w; x++) {
          if (!passable(f, x, y) || taken.has(idx(f, x, y)) || (x === p.x && y === p.y)) continue;
          const d = Math.max(Math.abs(x - at.x), Math.abs(y - at.y));
          if (d < bd) {
            bd = d;
            best = { x, y };
          }
        }
      return best ?? at;
    };
    for (const m of run.monsters) {
      const at = settle(m);
      m.x = at.x;
      m.y = at.y;
      taken.add(idx(f, m.x, m.y));
    }
    taken.clear();
    for (const fi of run.items) {
      if (passable(f, fi.x, fi.y)) continue;
      const at = settle(fi);
      fi.x = at.x;
      fi.y = at.y;
    }
    this.count('shifts');
    this.log(this.lex.t('drift.shift'), 'rule', true);
    this.refreshVision();
  }

  /**
   * Testing mode: lay this floor out for trying rules quickly. The shrine and
   * the way down move to within 3 tiles of where you arrived; `stock` also
   * puts a sample of every item the world's rules can make within 10 tiles,
   * and (once foes exist) one of every foe, plus both kinds of hazard stone,
   * within 30. Arranged on the floor's own seeded stream, so it replays.
   */
  arrangeForTesting(stock: boolean) {
    const T = B.testing;
    const run = this.run;
    const f = run.floor;
    // A new floor: around where you arrive. Halls opening the floor mid-visit: around you.
    const home = stock ? { x: f.start.x, y: f.start.y } : { x: run.player.x, y: run.player.y };
    const g = this.genCtx(stock ? 'testing' : 'testing-expand');
    const dist = distanceMap(f, home);
    const ring = (lo: number, hi: number) => {
      const out: Pos[] = [];
      for (let i = 0; i < dist.length; i++) {
        if (dist[i] < lo || dist[i] > hi || f.tiles[i] !== T_FLOOR) continue;
        const x = i % f.w;
        out.push({ x, y: (i - x) / f.w });
      }
      return out;
    };
    const used = new Set<number>([idx(f, home.x, home.y)]);
    for (const m of run.monsters) used.add(idx(f, m.x, m.y));
    for (const fi of run.items) used.add(idx(f, fi.x, fi.y));
    const pick = (lo: number, hi: number): Pos | null => {
      const spots = ring(lo, hi).filter((p) => !used.has(idx(f, p.x, p.y)) && !(p.x === f.stairs.x && p.y === f.stairs.y));
      if (!spots.length) return null;
      const p = g.rng.pick(spots);
      used.add(idx(f, p.x, p.y));
      return p;
    };
    // The way down (or the Heart), close by.
    if ((dist[idx(f, f.stairs.x, f.stairs.y)] ?? -1) > T.near || dist[idx(f, f.stairs.x, f.stairs.y)] < 0) {
      const to = pick(2, T.near);
      if (to) {
        const tile = f.tiles[idx(f, f.stairs.x, f.stairs.y)];
        f.tiles[idx(f, f.stairs.x, f.stairs.y)] = T_FLOOR;
        f.tiles[idx(f, to.x, to.y)] = tile;
        delete f.glimmer[idx(f, to.x, to.y)];
        f.stairs = to;
      }
    }
    used.add(idx(f, f.stairs.x, f.stairs.y));
    // The shrine, unanswered, close by.
    if (f.shrine && !f.shrine.used && dist[idx(f, f.shrine.pos.x, f.shrine.pos.y)] > T.near) {
      const to = pick(1, T.near);
      if (to) {
        delete f.glimmer[idx(f, to.x, to.y)];
        f.shrine.pos = to;
      }
    }
    if (f.shrine) used.add(idx(f, f.shrine.pos.x, f.shrine.pos.y));
    // A schism shrine and a merchant, if the floor has them, not far off either.
    for (const [spot, hi] of [[f.schism?.pos, T.near + 2], [f.merchant?.pos, T.items]] as const) {
      if (!spot || (dist[idx(f, spot.x, spot.y)] >= 0 && dist[idx(f, spot.x, spot.y)] <= hi)) continue;
      const to = pick(2, hi);
      if (!to) continue;
      delete f.glimmer[idx(f, to.x, to.y)];
      spot.x = to.x;
      spot.y = to.y;
    }
    if (!stock) return;
    // A sample of every item this world's rules can make.
    const kinds: Item['kind'][] = [];
    if (this.has('things')) kinds.push('potion', 'gold');
    if (this.has('arms')) kinds.push('weapon', 'armor');
    if (this.has('hunger')) kinds.push('food');
    if (this.ctx.harm === 'volley') kinds.push('ammo');
    const items: Item[] = kinds.map((k) => makeItem(k, run.depth, g));
    if (this.has('arms')) {
      // An elemental implement of each kind, so Elements has something to show.
      for (const el of ['ember', 'frost'] as const) items.push({ ...makeItem('weapon', run.depth, g), element: el });
    }
    // Bet 015: one of each scroll, in a world of variables.
    if (this.world.model) for (const id of SCROLL_IDS) items.push({ ...makeItem('scroll', run.depth, g), scroll: id, key: `scroll:${id}` });
    // Bet 016: one enchanted weapon and one enchanted armour, in a world of variables.
    if (this.world.model && this.has('arms')) {
      for (const kind of ['weapon', 'armor'] as const) items.push(rollEnchant(makeItem(kind, run.depth, g), run.depth, g.rng.state, true, g.noSlay));
      // And one cursed weapon (it looks plain until you wield it).
      const cursed = makeItem('weapon', run.depth, g);
      if (!cursed.enchant && !cursed.rare) cursed.curse = g.rng.pick(WEAPON_CURSES);
      items.push(cursed);
      // Bet 017: one of each launcher.
      for (let i = 0; i < BOWS.length; i++) items.push({ ...makeItem('bow', run.depth, g), key: `bow:${i}`, atk: BOWS[i].dmg, range: BOWS[i].range });
      // Bet 018: and one of each staff.
      for (let i = 0; i < STAFFS.length; i++) items.push({ ...makeItem('staff', run.depth, g), key: `staff:${i}`, atk: STAFFS[i].dmg, range: STAFFS[i].range, charges: STAFFS[i].charges, maxCharges: STAFFS[i].charges });
      // Bet 021: and a stack of each throwing weapon.
      for (let i = 0; i < THROWN.length; i++) items.push({ ...makeItem('thrown', run.depth, g), key: `thrown:${i}`, atk: THROWN[i].dmg, range: THROWN[i].range, amount: THROWN[i].pile[1] });
    }
    for (const item of items) {
      const at = pick(1, T.items);
      if (at) run.items.push({ item, x: at.x, y: at.y });
    }
    this.countSpawned(items);
    // One of every foe (and, under Elements, one of each kind), awake to nothing yet.
    if (this.has('peril')) {
      const roster: { kind: MonsterKind; element: Monster['element'] }[] = (['rat', 'bat', 'goblin', 'slime'] as MonsterKind[]).map((kind) => ({ kind, element: null }));
      if (this.has('elements')) roster.push({ kind: 'rat', element: 'ember' }, { kind: 'rat', element: 'frost' });
      for (const r of roster) {
        const at = pick(T.foesFrom, T.far);
        if (!at) continue;
        const m = makeMonster(r.kind, run.depth, g, at.x, at.y);
        m.element = r.element;
        run.monsters.push(m);
      }
    }
    // Both kinds of hazard stone (dormant until Elements).
    for (const el of ['ember', 'frost'] as const) {
      const have = Object.entries(f.glimmer).some(([k, v]) => v === el && (dist[Number(k)] ?? -1) >= 0 && dist[Number(k)] <= T.far);
      if (have) continue;
      const at = pick(2, T.far);
      if (at) f.glimmer[idx(f, at.x, at.y)] = el;
    }
  }

  alertAll() {
    for (const m of this.run.monsters) m.aware = true;
  }

  hurt(n: number, line: string, cause: string) {
    const p = this.run.player;
    p.hp -= n;
    this.count('damageTaken', n);
    this.log(line, 'bad');
    if (p.hp <= 0) this.die(cause);
  }

  // -------------------------------------------------------------------------
  // The Heart (M-55): the end of an Age
  // -------------------------------------------------------------------------

  /**
   * The heir reached the Heart. The run ends in victory, the Age is recorded
   * with its winner, and the world turns to a new Age with a new Heart.
   */
  private reachHeart() {
    // A world with a Goal (bet 014) was won by reaching the bottom; old-style worlds keep the Heart.
    if (this.world.model) return this.winQuest(questMessage('bottomDone', '', this.run.depth), questMessage('causeBottom', '', this.run.depth));
    this.winQuest(this.lex.t('heart.win', { name: this.run.player.name }), this.lex.t('cause.won', { n: this.run.depth }));
  }

  /**
   * The world is won: by reaching the Heart, or (bet 014) by slaying the Warden or taking
   * the relic. The run ends in victory and the Age is recorded with its winner.
   */
  private winQuest(line: string, cause: string) {
    const run = this.run;
    if (run.over) return;
    const p = run.player;
    const w = this.world;
    const age = w.age ?? 1;
    const q = this.quest();
    run.over = true;
    run.won = true;
    run.cause = cause;
    this.log(line, 'good', true);
    if (q.goal !== 'bottom') this.events.push({ type: 'quest', step: 'done', goal: q.goal, target: q.target, depth: run.depth });
    w.history.push({ gen: run.gen, name: p.name, depth: run.depth, level: p.level, turns: run.turn, cause, rules: [...w.rules], won: true, age });
    w.ages = [...(w.ages ?? []), { age, gen: run.gen, name: p.name, depth: run.depth, turns: run.turn, level: p.level, rules: [...w.rules] }];
    w.age = age + 1;
    w.heart = rollHeart(w.seed, w.age, w.model?.descriptors.goal);
    // What a new Age keeps (BALANCE.heart.newAge). Graves, chronicle and look always stay.
    const reset = B.heart.newAge;
    if (reset === 'rules' || reset === 'all') {
      // A rulebook world opens its book again, as it was born; others start bare.
      Object.assign(w, w.rulebook && w.almanac ? openRulebook(w.almanac.start) : { rules: [], levels: {}, tunedAt: {} });
    }
    if (reset === 'all') {
      delete w.genome.axioms.harm;
    }
    this.events.push({ type: 'victory' });
  }

  private resolveLevelUp(stat: 'str' | 'agi' | 'vit'): boolean {
    const p = this.run.player;
    p[stat] += 1;
    if (stat === 'vit') p.hp += 4;
    p.hp = Math.min(p.hp, this.stats.maxHp);
    this.run.pendingLevelUps -= 1;
    this.run.pending = null;
    this.log(this.lex.t('levelup.stat', { stat: this.lex.t(`stat.${stat}`), n: p[stat] }), 'good', true);
    this.settlePending();
    return true;
  }

  private visitGrave(g: Grave) {
    this.log(this.lex.t('grave.epitaph', { name: g.name, gen: g.gen, epitaph: g.epitaph }), 'dim');
    if (g.looted || !g.item) return;
    const usable =
      (g.item.kind === 'weapon' || g.item.kind === 'armor' || g.item.kind === 'bow' || g.item.kind === 'staff') ? this.has('arms')
      : g.item.kind === 'food' ? this.has('hunger')
      : this.has('things');
    if (!usable) {
      this.log(this.lex.t('grave.unusable'), 'dim');
      return;
    }
    if (this.run.player.inventory.length >= INVENTORY_CAP) {
      this.log(this.lex.t('grave.full'), 'dim');
      return;
    }
    g.looted = true;
    this.run.player.inventory.push(g.item);
    this.log(this.lex.t('grave.recover', { item: itemLabel(g.item, this.ctx, this.lex) }), 'good', true);
  }

  // -------------------------------------------------------------------------
  // Combat
  // -------------------------------------------------------------------------

  private wear(): number {
    return alt(this.ctx, 'durability') ? B.durability.brittleWear : 1;
  }

  /** Wear on one use of this item at Durability's level (level 2: 1, or 2 under Brittle). */
  private wearOf(it: Item): number {
    const D = dial(this.ctx, 'durability');
    if (D.shatterIn) return Math.max(this.wear(), Math.ceil(it.maxDur / D.shatterIn));
    const v = this.wear() * D.wear;
    const whole = Math.floor(v);
    return whole + (v > whole && this.rng.chance(v - whole) ? 1 : 0);
  }

  /** Peril scales every blow, yours and theirs. Level 2 changes nothing and draws nothing. */
  private perilScale(n: number): number {
    const f = dial(this.ctx, 'peril').dmg;
    return f === 1 || !this.has('peril') ? n : Math.max(1, Math.round(n * f));
  }

  /** A blow under Peril's level: scaled, maybe a critical (3+), doubled on an unhurt target (4). */
  private perilBlow(n: number, unhurt: boolean, notes: string[]): number {
    if (!this.has('peril')) return n;
    const P = dial(this.ctx, 'peril');
    let d = this.perilScale(n);
    if (P.crit && this.rng.chance(P.crit)) {
      d *= 2;
      notes.push('critical');
    }
    if (P.firstBlow > 1 && unhurt) {
      d *= P.firstBlow;
      notes.push('first');
    }
    return d;
  }

  /** Elements at 3+: one ember stone spreads to a neighbouring open tile. */
  private spreadEmbers() {
    const f = this.run.floor;
    const embers = Object.entries(f.glimmer).filter(([, e]) => e === 'ember').map(([k]) => Number(k));
    if (!embers.length) return;
    const from = this.rng.pick(embers);
    const x = from % f.w;
    const y = (from - x) / f.w;
    const opts = DIRS.map((d) => ({ x: x + d.x, y: y + d.y })).filter(
      (q) => passable(f, q.x, q.y) && f.glimmer[idx(f, q.x, q.y)] === undefined && !(q.x === f.stairs.x && q.y === f.stairs.y) && !(f.shrine && q.x === f.shrine.pos.x && q.y === f.shrine.pos.y),
    );
    if (opts.length) {
      const q = this.rng.pick(opts);
      f.glimmer[idx(f, q.x, q.y)] = 'ember';
    }
  }

  /**
   * Harm one foe with the world's means. Every channel shares this: hit
   * chance, the implement's element, sneak attacks, armour, wear, stagger.
   * The words differ by means; the lexicon picks them.
   */
  private harm(m: Monster, shot?: Shot) {
    const s = this.stats;
    const p = this.run.player;
    const name = this.monsterName(m);
    // Bet 017: a shot hits with its own damage and its own item's enchantments and curses.
    const word = shot ? shotWord(shot.from) : '';
    const sneak = !m.aware && s.sneak > 1;
    m.aware = true;
    if (this.ctx.harm !== 'strike') m.heard = this.run.turn;
    if (this.ctx.harm === 'discourse') this.overheard(m);
    if (s.hit < 1 && !this.rng.chance(s.hit)) {
      this.log(shot ? rangedMessage('miss', { shot: word, foe: name }) : this.lex.t('attack.miss', { foe: name }), 'dim');
      return;
    }
    const w = shot ? shot.from : p.weapon;
    const cursed = w?.curse;
    // Bet 016: a Clumsy weapon now and then twists out of line.
    if (cursed === 'clumsy' && this.rng.chance(ENCHANTS.clumsyMiss)) {
      this.log(curseMessage('clumsy', { foe: name }), 'dim');
      return;
    }
    let dmg = shot ? shot.dmg : Math.ceil(s.attack * B.harm.power[this.ctx.harm]);
    const notes: string[] = [];
    if (!shot && w?.element && m.element && this.has('elements') && this.has('arms')) {
      if (w.element === m.element) {
        dmg = Math.ceil(dmg * B.elements.resist);
        notes.push(this.lex.t('attack.note.resist'));
      } else {
        const weak = dial(this.ctx, 'elements').weak;
        dmg = weak === 2 ? dmg * 2 : Math.ceil(dmg * weak);
        notes.push(this.lex.t('attack.note.weak'));
      }
    }
    if (sneak) {
      dmg = s.sneak === 2 ? dmg * 2 : Math.ceil(dmg * s.sneak);
      notes.push(this.lex.t('attack.note.sneak'));
    }
    // Bet 016: a Slaying weapon against its kind of foe.
    if (w?.enchant === 'slaying' && w.slays === m.kind) {
      dmg = Math.ceil(dmg * ENCHANTS.slayMult);
      notes.push(ENCHANT_NOTES.slaying);
    }
    // Bet 022: Shatter, a stunned foe takes more under Might with a Stunning weapon.
    if (m.stun > 0 && synergyOn(p, 'shatter')) {
      dmg = Math.ceil(dmg * SYNERGY.shatter);
      notes.push(SYNERGY_NOTES.shatter);
    }
    // Bet 027 slice 3: a ward the hero has no flag for: thick hide halves the blow, lock-bound armour adds defense.
    const ward = wardOn(m, p);
    if (ward.dmgMult < 1) dmg = Math.ceil(dmg * ward.dmgMult);
    dmg = Math.max(1, dmg - m.def - ward.def);
    if (!shot && w && this.has('durability') && this.has('arms')) {
      w.dur -= this.wearOf(w);
      if (w.dur <= 0) {
        dmg *= dial(this.ctx, 'durability').finalBlow;
        p.weapon = null;
        notes.push(this.lex.t('attack.note.shatter', { item: this.lex.itemName(w) }));
      }
    }
    dmg = this.perilBlow(dmg, m.hp === m.maxHp, notes);
    // Bet 016: a Keen weapon now and then lands a critical.
    // Bet 022: Cutthroat, a Rogue's Keen weapon lands them more often.
    if (w?.enchant === 'keen' && this.rng.chance(ENCHANTS.keenChance * (synergyOn(p, 'cutthroat') ? SYNERGY.cutthroat : 1))) {
      dmg = Math.ceil(dmg * ENCHANTS.keenMult);
      notes.push(ENCHANT_NOTES.keen);
    }
    // Darkness at level 4: a sneak attack kills any unaware foe outright.
    if (sneak && dial(this.ctx, 'darkness').assassinate && this.has('darkness')) dmg = Math.max(dmg, m.hp);
    m.hp -= dmg;
    const noteText = notes.length ? this.lex.t('attack.notes', { list: notes.join(this.lex.t('list.sep')) }) : '';
    this.log(shot ? rangedMessage('hit', { shot: word, foe: name, n: dmg, notes: noteText }) : this.lex.t('attack.hit', { foe: name, n: dmg, notes: noteText }), 'info');
    // Bet 016: a Vampiric weapon gives back HP on every hit.
    if (w?.enchant === 'vampiric' && p.hp < s.maxHp) {
      // Bet 022: Bloodlust, Might makes a Vampiric weapon drink deeper.
      const back = Math.min(synergyOn(p, 'bloodlust') ? SYNERGY.bloodlust : ENCHANTS.vampiric, s.maxHp - p.hp);
      p.hp += back;
      this.log(enchantMessage('vampiric', { n: back }), 'good');
    }
    // Bet 016: a Thirsting weapon drinks from you (never your last point).
    if (cursed === 'thirsting' && p.hp > 1 && this.rng.chance(ENCHANTS.thirstChance)) {
      const cost = Math.min(ENCHANTS.thirst, p.hp - 1);
      p.hp -= cost;
      this.log(curseMessage('thirsting', { n: cost }), 'bad');
    }
    if (m.hp <= 0) {
      this.kill(m);
      return;
    }
    // Bet 016: a Merciful weapon now and then heals what it hits.
    if (cursed === 'mercy' && this.rng.chance(ENCHANTS.mercyChance)) {
      const back = Math.min(ENCHANTS.mercyHeal, m.maxHp - m.hp);
      if (back > 0) {
        m.hp += back;
        this.log(curseMessage('mercy', { foe: name, n: back }), 'bad');
      }
    }
    // Bet 018: a Frost bolt stuns what it hits.
    if (shot?.stun) {
      m.stun = Math.max(m.stun, shot.stun);
      this.log(enchantMessage('stunning', { foe: name }), 'good');
    }
    // Bet 016: a Stunning weapon may stun what it hits.
    if (w?.enchant === 'stunning' && this.rng.chance(ENCHANTS.stunChance)) {
      m.stun = Math.max(m.stun, 1);
      this.log(enchantMessage('stunning', { foe: name }), 'good');
    }
    if (!shot && s.stagger > 0 && this.rng.chance(s.stagger)) {
      // Weight at level 4: a heavy enough blow knocks the foe down for longer.
      const kd = dial(this.ctx, 'weight').knockdown;
      m.stun = Math.max(m.stun, kd && w && weightOf(w, this.ctx) >= kd ? 2 : 1);
      this.log(this.lex.t('attack.stagger', { foe: name }), 'good');
    }
  }

  /** Discourse: everyone within earshot hears what you said, and turns to look. */
  private overheard(target: Monster) {
    const f = this.run.floor;
    const heard = distanceMap(f, this.run.player);
    let n = 0;
    for (const m of this.run.monsters) {
      if (m === target || m.aware) continue;
      const d = heard[idx(f, m.x, m.y)];
      if (d > 0 && d <= this.stats.range) {
        m.aware = true;
        n++;
      }
    }
    if (n) this.log(this.lex.t('discourse.overheard', { n }), 'dim');
  }

  private monsterAttack(m: Monster, ranged = false) {
    const s = this.stats;
    const p = this.run.player;
    this.events.push({ type: 'foeAttack', id: m.id, from: { x: m.x, y: m.y }, ranged });
    if (ranged) this.count('shotsTaken');
    const name = this.monsterName(m);
    if (s.enemyHit < 1 && !this.rng.chance(s.enemyHit)) {
      this.log(this.lex.t(ranged ? 'foe.shoots.miss' : 'foe.miss', { foe: name }), 'dim');
      return;
    }
    // An archer's shot is softer than a blow, and Strike's guard still applies to it.
    const guard = (!ranged || m.archer) && this.ctx.harm === 'strike' ? B.harm.strikeGuard : 0;
    const atk = ranged && m.archer ? Math.ceil(m.atk * ARCHERS.dmg) : m.atk;
    const notes: string[] = [];
    // Bet 016: armour of Vulnerability lets every blow in harder.
    const weak = p.armor?.curse === 'vulnerability' ? ENCHANTS.vulnerability : 0;
    // Bet 027 slice 3: a Venom ward hits harder unless the hero has Wildcraft.
    const venom = wardOn(m, p).venom;
    let dmg = this.perilBlow(Math.max(1, atk - s.defense - guard) + weak + venom, p.hp >= s.maxHp, notes);
    // Bet 027 slice 4: a Fighter takes each foe's first blow steadily.
    if (p.character === 'fighter' && !m.braced) {
      m.braced = true;
      dmg = Math.max(1, Math.ceil(dmg * ABILITY.steady));
      this.log(abilityMessage('steady', { foe: name }), 'good');
    }
    if (notes.length && this.isVisible(m.x, m.y)) this.log(dialMessage('heavyBlow', { foe: name }), 'bad');
    const a = p.armor;
    if (a && this.has('durability') && this.has('arms')) {
      a.dur -= this.wearOf(a);
      if (a.dur <= 0) {
        p.armor = null;
        this.log(this.lex.t('armor.breaks', { item: this.lex.itemName(a) }), 'bad', true);
      }
    }
    p.hp -= dmg;
    this.count('damageTaken', dmg);
    this.log(this.lex.t(ranged ? 'foe.shoots' : 'foe.hit', { foe: name, n: dmg }), 'bad');
    this.teach('hurt');
    if (p.hp <= 0) return this.die(this.lex.t('cause.slain', { a: article(name), foe: name, n: this.run.depth }));
    // Bet 016: armour of Thorns hurts a foe that hits you up close.
    if (!ranged && p.armor?.enchant === 'thorns' && this.run.monsters.includes(m)) {
      // Bet 022: Spiked Shell, Stoneskin sharpens the Thorns.
      const back = Math.min(ENCHANTS.thorns * (synergyOn(p, 'spikedShell') ? SYNERGY.spikedShell : 1), m.hp);
      m.hp -= back;
      this.log(enchantMessage('thorns', { foe: name, n: back }), 'good');
      if (m.hp <= 0) this.kill(m);
    }
  }

  monsterName(m: Monster): string {
    if (m.hunter) return flagMessage('hunterName', { foe: this.lex.foe(m.kind).name });
    if (m.warden) return this.quest().target ?? BOSS_NAMES[m.kind];
    if (m.boss) return BOSS_NAMES[m.kind];
    const base = this.lex.foe(m.kind).name;
    const named = m.element && this.has('elements') ? this.lex.t('foe.elemental', { element: this.lex.element(m.element).adj, foe: base }) : base;
    const shown = m.archer ? archerName(named) : named;
    return m.looter ? rescueMessage('looter', { foe: shown }) : shown;
  }

  private kill(m: Monster) {
    const run = this.run;
    const p = run.player;
    run.monsters = run.monsters.filter((o) => o !== m);
    p.kills += 1;
    this.teach('kill');
    if (m.hunter) {
      run.hunter = { hp: 0, maxHp: m.maxHp, dead: true };
      run.hunterClock = undefined;
      this.count('hunterKilled');
      const name = this.monsterName(m);
      this.log(flagMessage('hunterDies', { foe: name.charAt(0).toUpperCase() + name.slice(1) }), 'good', true);
    }
    if (m.boss) {
      this.count('bossesKilled');
      this.note().boss = 'slain';
      // Its prize: one piece of arms from deeper down.
      const prize = makeItem(this.rng.chance(0.6) ? 'weapon' : 'armor', run.depth + B.bosses.dropDepth, this.genCtx(`boss-drop-${m.id}`));
      run.items.push({ item: prize, x: m.x, y: m.y });
      this.countSpawned([prize]);
      this.log(bossMessage('dies', this.monsterName(m)), 'good', true);
    }
    if (m.warden) {
      const q = this.quest();
      this.winQuest(questMessage('slayDone', q.target ?? ''), questMessage('causeSlay', q.target ?? '', run.depth));
    }
    // Routine: the log has it; on-screen headlines are kept for milestones.
    this.log(this.lex.t('foe.dies', { foe: this.monsterName(m) }), 'good');
    if (this.has('growth')) {
      // I-28: a foe below the hero's level is worth less (outlevelled()).
      const xp = dial(this.ctx, 'peril').xp * outlevelled(p.level, m.lvl);
      p.xp += xp === 1 ? m.xp : Math.max(1, Math.round(m.xp * xp));
      // Growth at level 4: every third kill also offers a stat point.
      const every = dial(this.ctx, 'growth').bonusEvery;
      if (every && (p.kills % every) === 0) {
        run.pendingLevelUps += 1;
        this.log(dialMessage('lesson'), 'rule');
      }
      this.levelUps();
    }
    const drops: Item[] = [];
    const g: GenCtx = { rng: this.rng, ctx: this.ctx, lex: this.lex, nextId: () => run.nextId++ };
    const D = B.drops;
    // Bestiary's drop bonus (level 2: BALANCE.drops.bestiaryMult).
    const bonus = this.has('bestiary') ? dial(this.ctx, 'bestiary').drops : 1;
    if (this.has('things') && this.rng.chance(D.gold * bonus)) drops.push(makeItem('gold', run.depth, g));
    if (this.has('things') && this.rng.chance(D.potion * bonus)) drops.push(makeItem('potion', run.depth, g));
    if (this.has('hunger') && this.rng.chance(D.food * bonus)) drops.push(makeItem('food', run.depth, g));
    if (this.has('arms') && this.rng.chance(D.arms * bonus)) drops.push(makeItem(this.rng.chance(0.6) ? 'weapon' : 'armor', run.depth, g));
    if (this.ctx.harm === 'volley' && this.rng.chance(B.harm.ammoDrop)) drops.push(makeItem('ammo', run.depth, g));
    // What it carried drops; under high Hunger the body is a meal.
    if (m.carry) drops.push(m.carry);
    // Bet 030: a looter spills everything it picked up.
    if (m.loot?.length) {
      if (this.isVisible(m.x, m.y)) this.log(rescueMessage('spill', { foe: this.monsterName(m) }), 'good');
      drops.push(...m.loot);
      m.loot = [];
    }
    const corpse = this.has('hunger') ? dial(this.ctx, 'hunger').corpse : 0;
    if (corpse && this.rng.chance(corpse)) drops.push(makeItem('food', run.depth, g));
    for (const item of drops) run.items.push({ item, x: m.x, y: m.y });
    this.countSpawned(drops);
    this.count('kills');
    if (!this.has('things') && p.kills >= MASTERY_KILLS) this.adopt('things', 'mastery');
  }

  private die(cause: string) {
    const run = this.run;
    const p = run.player;
    if (run.over) return;
    run.over = true;
    run.cause = cause;
    p.hp = 0;
    this.log(this.lex.t('death', { cause }), 'bad');
    this.world.history.push({
      gen: run.gen,
      name: p.name,
      depth: run.depth,
      level: p.level,
      turns: run.turn,
      cause,
      rules: [...this.world.rules],
    });
    // Bet 030 (I-37): everything the hero carried drops where they fell, for another hero to
    // recover (or a looter to carry off). The grave keeps only the epitaph.
    const things = [p.weapon, p.armor, p.bow, ...p.inventory].filter((x): x is Item => !!x);
    if (p.gold > 0 && this.world.model) things.push({ ...makeItem('gold', run.depth, this.genCtx('fallen-gold')), amount: p.gold });
    const keep = this.world.model ? null : p.weapon ?? p.armor ?? p.inventory.find((i) => i.kind === 'potion') ?? null;
    if (this.world.model) {
      for (const it of things) run.items.push({ item: fallenDrop(structuredClone(it), p.name), x: p.x, y: p.y });
      if (things.length) this.log(rescueMessage('dropped', { name: p.name }), 'dim');
    }
    this.world.graves.push({
      gen: run.gen,
      depth: run.depth,
      x: p.x,
      y: p.y,
      name: p.name,
      epitaph: cause,
      item: keep,
      looted: false,
    });
    this.events.push({ type: 'death' });
  }

  // -------------------------------------------------------------------------
  // Time
  // -------------------------------------------------------------------------

  private passTime(turns: number) {
    for (let t = 0; t < turns && !this.run.over; t++) this.tick();
    this.refreshVision();
  }

  private tick() {
    const run = this.run;
    const p = run.player;
    run.turn += 1;
    // Bet 026: hunger shows how fast this world drains you.
    if (run.turn % B.lore.hungerEvery === 0 && this.has('hunger')) this.teach('hungry');
    if (p.haste && --p.haste === 0) {
      p.hasteSpent = false;
      this.log(potionMessage('speedEnds'), 'dim');
    }
    if (p.detect && --p.detect === 0) this.log(potionMessage('detectEnds'), 'dim');
    if (p.light && --p.light === 0) this.log(scrollMessage('lightEnds'), 'dim');
    // I-17: buffs count down (Regeneration heals as it goes).
    for (const id of tickBuffs(p, run.turn, this.stats.maxHp)) this.log(buffEnds(id), 'dim');
    // Bet 022: say when a pair lines up or falls apart, and count the turns each is on.
    const syn = updateSynergies(p);
    for (const id of syn.started) {
      this.log(synergyStarts(id, run.turn), 'good', true);
      this.count(`synergy:${id}`);
    }
    for (const id of syn.ended) this.log(synergyEnds(id), 'dim');
    for (const id of p.synergies ?? []) this.count(`synergyTurns:${id}`);
    // Bet 016: armour of Mending knits you back together.
    rechargeStaffs(p, run.turn);
    if (p.armor?.enchant === 'mending' && run.turn % ENCHANTS.mendEvery === 0 && p.hp > 0 && p.hp < this.stats.maxHp) p.hp += 1;
    if (run.hunterClock !== undefined && --run.hunterClock <= 0) {
      run.hunterClock = undefined;
      this.hunterArrives();
    }
    const dist = distanceMap(run.floor, p);
    for (const m of [...run.monsters]) {
      if (!run.monsters.includes(m)) continue;
      const speed = MONSTERS[m.kind].speed;
      const acts = speed >= 1 ? speed : run.turn % Math.round(1 / speed) === 0 ? 1 : 0;
      // Speed buys extra movement, never extra attacks.
      for (let k = 0; k < acts && !run.over && run.monsters.includes(m); k++) {
        if (this.monsterAct(m, dist)) break;
      }
      if (run.over) return;
    }
    this.environment();
    if (run.over) return;
    if (this.ctx.harm === 'discourse') this.composure();
    if (this.has('hunger')) {
      const H = B.hunger;
      const Hd = dial(this.ctx, 'hunger');
      p.satiety = Math.max(0, p.satiety - H.drainPerTurn * (alt(this.ctx, 'hunger') ? H.leanMult : 1) * Hd.drain * this.stats.appetite);
      this.count('hungerTurns');
      if (p.satiety <= 0) {
        p.starveClock += 1;
        this.count('starvingTurns');
        if (p.starveClock % Hd.starveEvery === 0) {
          p.hp -= 1;
          this.count('damageStarving');
          this.log(this.lex.t('starving'), 'bad');
          if (p.hp <= 0) return this.die(this.lex.t('cause.starved', { n: run.depth }));
        }
      } else if (p.satiety >= MAX_SATIETY * H.regenAbove) {
        p.regenClock += 1;
        this.count('regenTurns');
        if (p.regenClock >= Math.max(1, Math.round(Hd.regenEvery * this.stats.mend))) {
          p.regenClock = 0;
          const before = p.hp;
          p.hp = Math.min(this.stats.maxHp, p.hp + 1);
          this.count('healRegen', p.hp - before);
        }
      }
    }
    const arcanum = this.ctx.harm === 'arcanum';
    if (this.has('arcana') || arcanum) {
      p.manaClock += 1;
      const every = arcanum
        ? Math.ceil(B.harm.arcanumManaEvery / (this.has('arcana') ? 2 : 1))
        : Math.max(1, Math.round((alt(this.ctx, 'arcana') ? B.arcana.leyManaEvery : B.arcana.manaEvery) / dial(this.ctx, 'arcana').manaRate));
      if (p.manaClock >= every) {
        p.manaClock = 0;
        p.mana = Math.min(this.stats.maxMana, p.mana + 1);
      }
    }
    // Bet 027 slice 3: a Rune ward mends its boss unless the hero has Runes.
    for (const m of run.monsters) {
      const regen = wardOn(m, p).regen;
      if (regen && m.hp < m.maxHp) m.hp = Math.min(m.maxHp, m.hp + regen);
    }
    // Rule and axiom hooks that run every turn.
    for (const id of RULE_ORDER) if (this.has(id) && !run.over) RULES[id].onTurn?.(this);
    if (!run.over) SPACE[this.ctx.space ?? 'rooms'].onTurn?.(this);
    if (!run.over) TIME[this.ctx.time ?? 'turns'].onTurn?.(this);
  }

  /** Discourse: a foe left alone gathers itself again. */
  private composure() {
    const E = B.harm.composureEvery;
    const turn = this.run.turn;
    if (turn % E !== 0) return;
    for (const m of this.run.monsters) {
      if (m.hp < m.maxHp && turn - (m.heard ?? -E) >= E) m.hp += 1;
    }
  }

  /** Ember stones burn whoever stands on them at the end of a turn. */
  private environment() {
    if (!this.has('elements')) return;
    const run = this.run;
    const f = run.floor;
    const E = dial(this.ctx, 'elements');
    const burn0 = alt(this.ctx, 'elements') ? B.elements.wildfireBurn : B.elements.emberBurn;
    const burn = this.perilScale(E.burn === 2 ? burn0 : Math.max(1, Math.round((burn0 * E.burn) / 2)));
    // Strong and Absolute: embers creep across the floor.
    if (E.spreadEvery && run.turn % E.spreadEvery === 0) this.spreadEmbers();
    const p = run.player;
    if (f.glimmer[idx(f, p.x, p.y)] === 'ember') {
      p.hp -= burn;
      this.count('damageTaken', burn);
      this.log(this.lex.t('ember.you', { n: burn }), 'bad');
      if (p.hp <= 0) return this.die(this.lex.t('cause.burned', { a: article(this.lex.element('ember').adj), n: run.depth }));
    }
    for (const m of [...run.monsters]) {
      if (f.glimmer[idx(f, m.x, m.y)] === 'ember' && m.element === 'ember' && E.foeHeal && m.hp < m.maxHp) m.hp += 1;
      if (f.glimmer[idx(f, m.x, m.y)] !== 'ember' || m.element === 'ember') continue;
      m.hp -= burn;
      if (this.isVisible(m.x, m.y)) this.log(this.lex.t('ember.foe', { foe: this.monsterName(m) }), 'good');
      if (m.hp <= 0) this.kill(m);
    }
  }

  /** An archer's line to the hero: in sight, and no other body in the way. */
  private clearShot(m: Monster, p: Pos): boolean {
    const f = this.run.floor;
    if (!lineOfSight(f, m, p)) return false;
    const path = ray(f, m, p, ARCHERS.range);
    const at = path.findIndex((t) => t.x === p.x && t.y === p.y);
    return at >= 0 && !path.slice(0, at).some((t) => this.monsterAt(t.x, t.y));
  }

  /** One monster action. Returns true if it attacked (which ends its turn). */
  /**
   * Bet 030 (I-37): a looter with room picks up what it stands on, or steps toward the nearest
   * thing within reach by path (a fallen hero's things from farther off). Returns true if it acted
   * (picked up or moved); false leaves it to its usual move.
   */
  private loot(m: Monster): boolean {
    const run = this.run;
    const f = run.floor;
    const here = run.items.find((fi) => fi.x === m.x && fi.y === m.y && !fi.locked);
    if (here) {
      run.items = run.items.filter((fi) => fi !== here);
      (m.loot ??= []).push(here.item);
      if (this.isVisible(m.x, m.y)) this.log(rescueMessage('snatch', { foe: this.monsterName(m), item: itemLabel(here.item, this.ctx, this.lex) }), 'bad', isFallen(here.item));
      return true;
    }
    const near = run.items.filter((fi) => !fi.locked && cheb(fi, m) <= (isFallen(fi.item) ? RESCUE.fallenReach : RESCUE.reach));
    if (!near.length) return false;
    const from = distanceMap(f, m);
    let target: FloorItem | null = null;
    let best = Infinity;
    for (const fi of near) {
      const d = from[idx(f, fi.x, fi.y)];
      if (d < 0) continue;
      // A fallen hero's things count as nearer, so they go first.
      const score = isFallen(fi.item) ? d - RESCUE.fallenReach + RESCUE.reach : d;
      if (d <= (isFallen(fi.item) ? RESCUE.fallenReach : RESCUE.reach) && score < best) {
        best = score;
        target = fi;
      }
    }
    if (!target) return false;
    const to = distanceMap(f, target);
    const p = run.player;
    let step: Pos | null = null;
    let bd = to[idx(f, m.x, m.y)];
    if (bd < 0) bd = Infinity;
    for (const d of DIRS) {
      const nx = m.x + d.x;
      const ny = m.y + d.y;
      if (!passable(f, nx, ny) || this.monsterAt(nx, ny) || (nx === p.x && ny === p.y)) continue;
      const nd = to[idx(f, nx, ny)];
      if (nd >= 0 && nd < bd) {
        bd = nd;
        step = d;
      }
    }
    if (!step) return false;
    m.x += step.x;
    m.y += step.y;
    return true;
  }

  private monsterAct(m: Monster, dist: Int16Array): boolean {
    const run = this.run;
    const p = run.player;
    const f = run.floor;
    if (m.stun > 0) {
      m.stun -= 1;
      return false;
    }
    const dark = this.has('darkness');
    // Foes obey Darkness too: they see as far as its level lets them.
    const Dk = dial(this.ctx, 'darkness');
    const notice = dark ? Dk.notice : 8;
    const d2 = (m.x - p.x) ** 2 + (m.y - p.y) ** 2;
    const sees = d2 <= notice * notice && lineOfSight(f, m, p);
    if (!m.aware && sees) m.aware = true;
    else if (m.aware && dark && !sees && this.rng.chance(Dk.lose)) m.aware = false;
    // Things at 3+: a hurt foe drinks the potion it carries.
    if (m.carry?.kind === 'potion' && (m.carry.potion ?? 'healing') === 'healing' && m.hp <= m.maxHp / 2) {
      m.hp = Math.min(m.maxHp, m.hp + (m.carry.heal ?? 0));
      m.carry = null;
      if (this.isVisible(m.x, m.y)) this.log(dialMessage('foeDrinks', { foe: this.monsterName(m) }), 'bad');
      return true;
    }

    if (m.aware && this.ctx.harm === 'volley' && MONSTERS[m.kind].skirmish) {
      const d = cheb(m, p);
      // Keep their distance if they can; shoot when they have a line.
      if (d <= B.harm.skirmishKeep) {
        const away = DIRS.filter((s) => {
          const nx = m.x + s.x;
          const ny = m.y + s.y;
          return passable(f, nx, ny) && !this.monsterAt(nx, ny) && !(nx === p.x && ny === p.y) && cheb({ x: nx, y: ny }, p) > d;
        });
        if (away.length) {
          const s = this.rng.pick(away);
          m.x += s.x;
          m.y += s.y;
          return false;
        }
      }
      if (d > 1 && d <= B.harm.skirmishRange && lineOfSight(f, m, p)) {
        this.monsterAttack(m, true);
        return true;
      }
    }
    // An archer shoots from a few tiles off when it sees the hero along a clear line.
    if (m.aware && m.archer) {
      const d = cheb(m, p);
      if (d > 1 && d <= ARCHERS.range && this.clearShot(m, p)) {
        this.monsterAttack(m, true);
        return true;
      }
    }
    if (m.aware && cheb(m, p) === 1) {
      this.monsterAttack(m);
      return true;
    }
    // Bet 030: a looter goes for things lying near it (a fallen hero's first) before the hero.
    if (hasRoom(m) && this.loot(m)) return true;
    let step: Pos | null = null;
    const free = (x: number, y: number) =>
      passable(f, x, y) && !this.monsterAt(x, y) && !(x === p.x && y === p.y);
    const randomStep = () => {
      const opts = DIRS.filter((d) => free(m.x + d.x, m.y + d.y));
      return opts.length ? this.rng.pick(opts) : null;
    };
    if (m.aware) {
      if (MONSTERS[m.kind].erratic && this.rng.chance(0.4)) step = randomStep();
      else {
        const here = dist[idx(f, m.x, m.y)];
        let best = here < 0 ? Infinity : here;
        for (const d of DIRS) {
          const nx = m.x + d.x;
          const ny = m.y + d.y;
          if (!free(nx, ny)) continue;
          const nd = dist[idx(f, nx, ny)];
          if (nd >= 0 && nd < best) {
            best = nd;
            step = d;
          }
        }
      }
    } else if (!m.boss && this.rng.chance(0.25)) {
      // A boss keeps its post until it notices you.
      step = randomStep();
    }
    if (!step) return false;
    m.x += step.x;
    m.y += step.y;
    if (this.has('elements') && f.glimmer[idx(f, m.x, m.y)] === 'frost' && m.element !== 'frost') {
      m.stun = Math.max(m.stun, 1);
      if (this.isVisible(m.x, m.y)) this.log(this.lex.t('frost.foe', { foe: this.monsterName(m) }), 'good');
    }
    return false;
  }
}

function layoutOpts(world: World, depth: number): LayoutOpts {
  return {
    almanac: world.almanac,
    halls: world.rules.includes('halls'),
    sprawl: world.rules.includes('halls') && world.variants.halls === 'alt',
    caverns: world.genome?.axioms.space === 'caverns',
    // I-07: a world of variables rolls each floor's type from its floor shares.
    type: world.model ? floorTypeAt(world.model, world.seed, depth) : undefined,
    heart: !!world.heart && depth === world.heart,
  };
}

/** Bet 011: the special room each Setting leans to (its weight doubles). */
const SETTING_FAVOURS: Record<string, SpecialKind> = { caves: 'den', crypt: 'treasury', fortress: 'armoury', mines: 'treasury', sewers: 'larder' };

function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/**
 * I-25: a floor log rebuilt from a run saved before the log existed: the floors it kept and the
 * one it is on. Bosses slain then aren't known (they're gone), so only ones still standing show.
 */
export function floorLogFrom(run: RunState): Record<number, FloorNote> {
  const log: Record<number, FloorNote> = {};
  const floors: StoredFloor[] = [...Object.values(run.visited ?? {}), { floor: run.floor, monsters: run.monsters, items: run.items, rules: [] }];
  for (const { floor: f, monsters } of floors) {
    const n: FloorNote = {};
    if (f.type) n.type = f.type;
    const mc = f.merchant;
    if (mc && f.explored[mc.pos.y * f.w + mc.pos.x]) n.shop = true;
    if (f.special?.found) n.room = f.special.kind;
    if (monsters.some((m) => m.boss && m.spotted)) n.boss = 'seen';
    if (f.portalSeen) n.portal = true;
    if (f.relicSeen) n.relic = true;
    if (f.heart) n.bottom = true;
    log[f.depth] = n;
  }
  return log;
}
