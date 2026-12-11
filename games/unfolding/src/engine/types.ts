import type { HarmId } from '../rules/harm.ts';
import type { PremiseId } from '../copy/premise.ts';
import type { Almanac } from './almanac.ts';
import type { FloorTypeId, PotionId, ScaleId, WorldModel } from '../rules/world-model.ts';
import type { BuffId } from './buffs.ts';
import type { SynergyId } from './synergies.ts';
import type { ScrollId } from './scrolls.ts';
import type { CurseId, EnchantId } from './enchantments.ts';
import type { CharacterId, StyleId } from '../rules/characters.ts';
import type { RaceId } from '../rules/races.ts';
import type { SkillFlag } from './flags.ts';
import type { Orders } from '../sim/batch.ts';

export type RuleId =
  | 'halls'
  | 'peril'
  | 'things'
  | 'growth'
  | 'arms'
  | 'weight'
  | 'durability'
  | 'elements'
  | 'darkness'
  | 'hunger'
  | 'arcana'
  | 'bestiary'
  | 'commerce';

export type Element = 'ember' | 'frost';

export interface Pos {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const T_WALL = 0;
export const T_FLOOR = 1;
export const T_STAIRS = 2;
/** Stairs up: where you arrive on every floor below the first. */
export const T_UP = 3;
/** The Heart (M-55): on the deepest floor of an Age, in place of the stairs down. */
export const T_HEART = 4;

/** A tuning card at a shrine (dials worlds): raise or lower an active rule by one level. */
export interface Tune {
  rule: RuleId;
  dir: 1 | -1;
}

export interface Shrine {
  pos: Pos;
  /** Filled in the first time the player steps on it, from the frontier at that moment. */
  offers: RuleId[] | null;
  /** Dials worlds: raise and lower cards offered alongside the frontier. */
  tunes?: Tune[];
  used: boolean;
  /** Left unanswered when its floor was left behind; it offers nothing now. */
  dark?: boolean;
  /** Commerce: it has been paid once to show other offers. */
  rerolled?: boolean;
}

/**
 * A schism shrine: it settles an axiom family the world left open, once and
 * for all. One stands on every floor until it has been answered.
 */
export interface Schism {
  pos: Pos;
  /** Which open question it settles. Absent: Means of Harm (saves from before Phase 3). */
  family?: 'harm' | 'space' | 'time';
  /** The options it offers: HarmIds, SpaceIds or TimeIds, by family. */
  offers: string[];
  used: boolean;
}

export interface Floor {
  depth: number;
  w: number;
  h: number;
  tiles: number[];
  /** Tile index → element. Dormant until Elements is adopted. */
  glimmer: Record<number, Element>;
  rooms: Rect[];
  start: Pos;
  stairs: Pos;
  shrine: Shrine | null;
  /** 1 = the player has seen this tile. Only meaningful under Darkness. */
  explored: number[];
  /** A single-room floor (no Halls yet): its one room is the largest room of the full layout. */
  solo?: boolean;
  schism?: Schism | null;
  /** Commerce: who sells on this floor, and what is left. */
  merchant?: Merchant | null;
  /** The deepest floor of this Age: its way down is the Heart. */
  heart?: boolean;
  /** Generated as a cave (Caverns), whatever the world has settled since. */
  caverns?: boolean;
  /** Generated as a maze (bet 008 Layout). */
  maze?: boolean;
  /** Generated as a pillared hall, or as ruins (I-07). */
  hall?: boolean;
  ruins?: boolean;
  /** A world of variables: this floor's type (I-07). */
  type?: FloorTypeId;
  /** Bet 011: this floor's special room, if it has one. */
  special?: SpecialRoom | null;
  /** Locked stairs (bet 008 flag): where this floor's key lies; null once found. Absent: the stairs aren't locked. */
  key?: Pos | null;
  /** World quests (bet 014): where a Relic world's relic lies on its last floor; null once taken. */
  relic?: Pos | null;
  /** The relic has been in sight (its "seen" line and event fired). */
  relicSeen?: boolean;
  /** Portals (bet 005): where this floor's portal stands, on the world's portal floor only. */
  portal?: Pos | null;
  /** The portal has been in sight (its "seen" line and event fired). */
  portalSeen?: boolean;
  /** Drift: turns since this floor last rearranged itself, and how many times it has. */
  driftClock?: number;
  shifts?: number;
  /** Tide Clock: turns spent on this floor since the clock started, and the stage it has reached. */
  clock?: number;
  tide?: number;
}

export type SpecialKind = 'treasury' | 'armoury' | 'larder' | 'den';

/** Bet 011: a room with something special in it. `found` once the hero first steps inside. */
export interface SpecialRoom {
  kind: SpecialKind;
  room: Rect;
  found: boolean;
}

export interface Merchant {
  pos: Pos;
  stock: Item[];
}

export type ItemKind = 'potion' | 'gold' | 'weapon' | 'armor' | 'food' | 'ammo' | 'scroll' | 'bow' | 'staff' | 'thrown';

/**
 * Items carry every property for every rule, active or not. Weight, element and
 * durability exist from the moment the item is generated; rules decide whether
 * anything reads them.
 */
export interface Item {
  id: number;
  kind: ItemKind;
  /** Genotype key ('potion', 'gold', 'food:1', 'weapon:4', 'armor:0'): names resolve from it per lexicon. */
  key?: string;
  /** The name it was generated with; used when there is no key (older saves). */
  name: string;
  atk?: number;
  def?: number;
  heal?: number;
  /** Bet 011: a rare piece of gear (better numbers, its own name). */
  rare?: boolean;
  /** Gated floors (bet 019): the weapon left beside a world's portal, carrying its gift enchantment. */
  gift?: boolean;
  /** Bet 011: a rare item already announced on sight. */
  spotted?: boolean;
  /** Bet 026: already counted toward the world's lore (seen once). */
  noted?: boolean;
  /** Bet 008: which potion this is (rules/world-model.ts). Absent: the plain healing potion. */
  potion?: PotionId;
  /** Bet 015: which scroll this is (engine/scrolls.ts). */
  scroll?: ScrollId;
  /** Bet 015: how many times Enchant Weapon or Enchant Armour raised this piece (shown as +N). */
  plus?: number;
  /** Bet 027: the skill flag a hero needs to wield or wear this (engine/flags.ts). */
  needs?: SkillFlag;
  /** Bet 016: the enchantment this weapon or armour carries (engine/enchantments.ts). */
  enchant?: EnchantId;
  /** Bet 016: the kind of foe a Slaying weapon is made for. */
  slays?: MonsterKind;
  /** Bet 016 slice 2: a curse on this piece. Hidden until wielded or worn (`curseKnown`). */
  curse?: CurseId;
  curseKnown?: boolean;
  /** Bet 017: how far a bow's shot flies (engine/ranged.ts). */
  range?: number;
  /** Bet 018: a staff's charges now and at most. */
  charges?: number;
  maxCharges?: number;
  amount?: number;
  nourish?: number;
  /** Bet 029: taken from the shared depot; the entry it came from (engine/depot.ts). */
  depot?: string;
  /** Bet 030 (I-37): dropped where this hero fell; another hero can pick it up (engine/rescue.ts). */
  fallen?: string;
  weight: number;
  element: Element | null;
  dur: number;
  maxDur: number;
}

export interface FloorItem {
  item: Item;
  x: number;
  y: number;
  /** Bet 027 slice 4: locked away in a vault; only a hero with Locks can take it. */
  locked?: true;
}

export type MonsterKind = 'rat' | 'bat' | 'goblin' | 'slime';

export interface Monster {
  id: number;
  kind: MonsterKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  xp: number;
  /** I-28: the floor it was made for (deeper on hard floors and in harder worlds); its level for XP. Absent in old saves. */
  lvl?: number;
  aware: boolean;
  stun: number;
  /** Latent: only matters once Elements is adopted. */
  element: Element | null;
  /** The turn you last harmed it (Discourse: composure returns to the unaddressed). */
  heard?: number;
  /** Things at level 3+: an item it carries (and uses: a potion when hurt). Drops when it dies. */
  carry?: Item | null;
  /** Hunted (bet 008 flag): the unique monster that follows you down. */
  hunter?: boolean;
  /** A boss (BALANCE.bosses): guards the stairs down; stays put until it notices you. */
  boss?: boolean;
  /** A boss you have seen: the "boss in sight" event fired for it. */
  spotted?: boolean;
  /** Bet 026: already counted toward the world's lore (seen once). */
  noted?: boolean;
  /** World quests (bet 014): the Warden a Slay world is after (also a boss). Killing it wins the world. */
  warden?: boolean;
  /** Gated floors (bet 019): the hard step's boss, tougher than the others. */
  gatekeeper?: boolean;
  /** Bet 027 slice 3: the hard-step boss's ward, which only the matching skill flag ignores (engine/flags.ts). */
  ward?: SkillFlag;
  /** Shoots the hero from a few tiles off (engine/archers.ts). */
  archer?: boolean;
  /** Bet 027 slice 4: a Fighter already took this foe's first blow (Steady). */
  braced?: boolean;
  /** Bet 030 (I-37): picks up things lying near it (engine/rescue.ts). Drops them when it dies. */
  looter?: boolean;
  /** Bet 030: what a looter has picked up, oldest first. */
  loot?: Item[];
}

export interface Player {
  name: string;
  /** Bet 004: who this hero is (rules/characters.ts). Absent: the plain hero, all stats 3. */
  character?: CharacterId;
  /** Bet 027: the hero's race (rules/races.ts): the body under the character. Absent: none (today's numbers, no body trait). */
  race?: RaceId;
  /** Bet 024: this hero's roster id (engine/roster.ts). Travels with them through portals. Absent: not on the roster. */
  heroId?: string;
  /** Bet 026: worlds this Scholar has already read the signs of (TRAIT.scholar.reads, once per world). */
  readWorlds?: string[];
  x: number;
  y: number;
  hp: number;
  /** Latent stats: they exist at 3 from the start, Growth makes them matter. */
  str: number;
  agi: number;
  vit: number;
  level: number;
  xp: number;
  inventory: Item[];
  weapon: Item | null;
  armor: Item | null;
  /** Bet 017: the ranged slot beside the melee weapon: a bow, or (bet 018) a staff. Absent in older saves. */
  bow?: Item | null;
  /**
   * Bet 019 slice 2: an errand for help. The hero crossed from `home` to fetch a weapon that slays
   * `family` (the home world's hard step); cleared when they walk back into `home`.
   */
  errand?: { home: string; family: MonsterKind };
  /** Temporary buffs (I-17): turns left on each running buff (engine/buffs.ts). */
  buffs?: Partial<Record<BuffId, number>>;
  /** Bet 022: the synergies on last turn (engine/synergies.ts), so each is announced once. */
  synergies?: SynergyId[];
  /** Bet 019 slice 2: worlds this hero has already been to for help (not tried again). */
  helpTried?: string[];
  gold: number;
  satiety: number;
  mana: number;
  kills: number;
  regenClock: number;
  manaClock: number;
  starveClock: number;
  /** Shots carried (Volley). Absent until a world's means needs them. */
  ammo?: number;
  /** Bet 008 potions: turns of Speed left, and whether this turn's free action is spent. */
  haste?: number;
  hasteSpent?: boolean;
  /** Turns of Detection left: every monster on the floor shows. */
  detect?: number;
  /** Bet 015: turns of Light left (sight + SCROLLS.lightSight). */
  light?: number;
}

export interface Grave {
  gen: number;
  depth: number;
  x: number;
  y: number;
  name: string;
  epitaph: string;
  item: Item | null;
  looted: boolean;
}

export interface Chronicle {
  gen: number;
  name: string;
  depth: number;
  level: number;
  turns: number;
  cause: string;
  rules: RuleId[];
  /** Reached the Heart: this heir ended an Age. */
  won?: boolean;
  /** The Age this heir lived in (absent: the first). */
  age?: number;
}

/** An Age that ended: someone reached the Heart. */
export interface AgeRecord {
  age: number;
  gen: number;
  name: string;
  depth: number;
  turns: number;
  level: number;
  rules: RuleId[];
}

/** Shape of Space (M-20): rooms and corridors, or open caves. */
export type SpaceId = 'rooms' | 'caverns' | 'drift';
/** Flow of Time (M-24): plain turns, or a clock on every floor. */
export type TimeId = 'turns' | 'tide';

/** The questions axioms answer; each world settles one option per family (ROADMAP.md §1.4). */
export type AxiomFamily = 'harm' | 'space' | 'time' | 'self' | 'knowledge';

/** A world's identity, rolled once from its seed (ROADMAP.md §1.5). */
export interface Genome {
  premise: PremiseId;
  /** Bundles of roles borrowed from another premise. */
  intrusions: { bundle: 'restorative' | 'foes' | 'arms' | 'currency' | 'sustenance'; from: PremiseId }[];
  /**
   * Axiom options settled so far. A family left out is open: a schism shrine
   * will settle it. Means of Harm is rolled or open; the rest are fixed for now.
   */
  axioms: Partial<Record<AxiomFamily, string>> & { harm?: HarmId; space?: SpaceId; time?: TimeId };
  /** The rules this world can ever discover; null means every rule. */
  pool: RuleId[] | null;
}

export interface World {
  /** Save format. 1 = before Halls/Peril existed; 2 = before genomes. */
  version?: number;
  id: string;
  name: string;
  seed: number;
  created: number;
  /** Adopted rules, in the order they entered the world. */
  rules: RuleId[];
  /** Rolled once at world creation; applies whenever the rule is active. */
  variants: Partial<Record<RuleId, 'base' | 'alt'>>;
  /**
   * The depth at which each rule first shows itself in this world (at shrines,
   * or by imposing itself). Rolled once; mostly early, occasionally very late.
   * Missing entries mean depth 1.
   */
  emergence: Partial<Record<RuleId, number>>;
  genome: Genome;
  /** Bet 015 (I-09): scroll kinds the hero has read in this world; the rest go by their label. */
  scrollsKnown?: ScrollId[];
  /** Bet 015 slice 3 (I-09): potion types the hero has drunk in this world; the rest go by their look. */
  potionsKnown?: PotionId[];
  /** Bet 026 slice 2 (I-26): credits toward knowing each hidden scale (rules/lore.ts). Missing: nothing learned. */
  lore?: Partial<Record<ScaleId, number>>;
  generation: number;
  history: Chronicle[];
  graves: Grave[];
  deepest: number;
  /** The Age this world is in: 1 until someone reaches the Heart. */
  age?: number;
  /** The depth of this Age's Heart (M-55). */
  heart?: number;
  /** Ages that have ended, oldest first. */
  ages?: AgeRecord[];
  /**
   * Rules with dials: each active rule's level, 1–4 (missing = 2, today's game).
   * See rules/dials.ts.
   */
  levels?: Partial<Record<RuleId, number>>;
  /**
   * A dials world: rules arrive at level 1 (or at the starting rulebook's
   * level), shrines also offer raise/lower cards, and Peril and Bestiary
   * creep up with depth. Off: every rule sits at level 2, as before dials.
   */
  dials?: boolean;
  /**
   * A full-rulebook world (bet 003): born with every rule on, each at its own
   * level from `almanac.start`. No shrines for now; a new Age restores the book.
   */
  rulebook?: boolean;
  /** What the world is made of (engine/almanac.ts). Missing: today's odds. */
  almanac?: Almanac;
  /**
   * World variables (bet 008, rules/world-model.ts): descriptors, 0–100 scales,
   * shares and flags. When present they set the numbers and `almanac` is made
   * from them. Missing: an older kind of world (levels and almanac as rolled).
   */
  model?: WorldModel;
  /** The depth each rule last changed level on (one move per floor). */
  tunedAt?: Partial<Record<RuleId, number>>;
  /**
   * I-25 floor log: what any hero has seen on each floor of this world, by depth. A floor is
   * here once reached; a feature only once it has been in sight (or stepped into, for rooms).
   */
  floorLog?: Record<number, FloorNote>;
  /** B-27 breadcrumb: the landmarks any hero has walked up to, oldest first (the last TRAIL_MAX). */
  trail?: Crumb[];
}

/** B-27: one landmark visited: on which floor, and what it was. */
export interface Crumb {
  depth: number;
  kind: 'shop' | 'stairs' | 'portal' | 'relic' | SpecialKind;
}
export const TRAIL_MAX = 40;

/** I-25: what has been seen on one floor. Only what a hero saw: a boss never sighted isn't here. */
export interface FloorNote {
  /** The floor's type (I-07), known on arrival. */
  type?: FloorTypeId;
  /** A shop was in sight. */
  shop?: true;
  /** The special room, once stepped into (bet 011). */
  room?: SpecialKind;
  /** The floor's boss: sighted, then slain. */
  boss?: 'seen' | 'slain';
  /** Bet 027 slice 3: the boss's ward, once sighted. */
  ward?: SkillFlag;
  /** The portal was in sight (bet 005). */
  portal?: true;
  /** The relic was in sight (bet 014). */
  relic?: true;
  /** One of the hard floors (bet 019). */
  hard?: true;
  /** The world's last floor. */
  bottom?: true;
}

export type Tone = 'info' | 'good' | 'bad' | 'rule' | 'dim';

export interface LogLine {
  text: string;
  tone: Tone;
  turn: number;
}

/** A floor you've left, kept as it was so you can come back to it. */
export interface StoredFloor {
  floor: Floor;
  monsters: Monster[];
  items: FloorItem[];
  /** The world's rules when you left, so rules adopted since can catch the floor up. */
  rules: RuleId[];
}

export type Pending =
  | { kind: 'shrine' }
  | { kind: 'levelup' }
  | { kind: 'schism' }
  | { kind: 'shop' }
  | null;

export interface RunState {
  worldId: string;
  gen: number;
  turn: number;
  depth: number;
  floor: Floor;
  monsters: Monster[];
  items: FloorItem[];
  player: Player;
  rng: number;
  nextId: number;
  log: LogLine[];
  pending: Pending;
  pendingLevelUps: number;
  over: boolean;
  cause: string | null;
  /** The run ended at the Heart, not in a grave. */
  won?: boolean;
  /** Bet 004: how the AI plays this hero when you watch (set on the opening card). */
  style?: StyleId;
  /** Bet 004: every AI setting for this run, from the behaviour screen (starts as the style's preset). */
  orders?: Orders;
  /** Floors you've left this run, by depth. Absent in runs saved before stairs up existed. */
  visited?: Record<number, StoredFloor>;
  /** Hunted (bet 008 flag): the hunter's state between floors, and turns until it arrives on this one. */
  hunter?: { hp: number; maxHp: number; dead?: boolean };
  hunterClock?: number;
  /**
   * Portals (bet 005): the hero walked out of this world through its portal, to world `to`.
   * The run is over for this world (`over` is set) but the world waits, open, for a visitor.
   */
  left?: { to: string; toName: string; name: string };
  /** Portals (bet 005): this run's hero came from another world, `from`, through its portal. */
  visitor?: { from: string; fromName: string };
  /**
   * Bet 030 (I-37): this run's hero rejoined a world whose last hero fell. `name` fell on floor
   * `depth`, and what they carried lies there (items tagged `fallen`) unless a looter got to it.
   */
  recover?: { name: string; depth: number; heroId?: string };
  /** This run's hero was sent into a world whose last hero fell or left through its portal (bet 030, B-19). Such a world takes no portal visitor while this run lives, even before it sets off. */
  rejoined?: boolean;
}
