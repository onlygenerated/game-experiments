/**
 * Every tuning number in one place. Measure changes with the balance probe:
 *
 *   npx vite-node tools/probe.ts
 *
 * Rule texts in rules.ts quote some of these; keep them in step.
 */
export const BALANCE = {
  world: {
    /**
     * New worlds are the classic dungeon: The Old Stone, Strike, rooms, turns.
     * The alternate premises and axioms stay in the code (and in old saves)
     * but aren't rolled. Phil, 2026-12-02.
     */
    classic: true,
    /** New worlds are dials worlds (rule levels, almanac, tuning shrines). The simulator can turn it on for itself. */
    dials: false,
    /**
     * New worlds are born with their full rulebook (bet 003): every rule on from
     * floor 1, each at a level rolled from the seed. `?rulebook=0` (or false
     * here) gives the old start, where rules arrive one by one.
     */
    rulebook: true,
    /**
     * New worlds are made of variables (bet 008): descriptors, 0–100 scales,
     * shares and flags, every rule on at level 2. `?rulebook=1` gives the old
     * rolled rulebook instead.
     */
    model: true,
  },
  player: {
    hp: 20,
    /** The Frail variant of Peril. */
    frailHp: 16,
  },
  /** Bet 008 Layout Maze: chance a dead end is knocked through into a loop; 3×3 chambers per floor. */
  maze: { braid: 0.3, chambers: 4 },
  /** Bet 011: special rooms and rare items. */
  special: {
    /** Chance a floor (from depth 2) has a special room. */
    chance: 0.4,
    /** Kinds by weight; a Setting doubles the one it favours. */
    kinds: { treasury: 2, armoury: 3, larder: 3, den: 2 },
    /** Items laid out in a treasury, armoury and larder. */
    hoard: [3, 4] as [number, number],
    /** Extra sleeping foes in a den, and in a treasury (its guards). */
    denFoes: [4, 6] as [number, number],
    guards: [1, 2] as [number, number],
  },
  rare: {
    /** Chance any weapon or armour found is rare (treasuries and armouries hold one for sure). */
    chance: 0.03,
    /** A rare weapon's attack +, a rare armour's defence +, and durability ×. */
    atk: 2,
    def: 2,
    dur: 2,
  },
  /** I-07 Pillared hall: chance a pillar is missing; alcoves in the outer wall. */
  hall: { gap: 0.25, alcoves: 6 },
  /** I-07 Ruins: chance each wall between open tiles has fallen; chance of rubble on a room tile. */
  ruins: { fall: 0.5, rubble: 0.12 },
  /**
   * Bosses: one monster of the world's Ruling family guards the stairs down on every
   * `every`th floor and on the Heart's floor. Made `depth` floors deeper (so Toughness and
   * Ramp shape it like any foe), then HP ×hp, attack +atk, XP ×xp; it drops one piece of
   * arms made `dropDepth` floors deeper. Only worlds of variables (bet 008) have bosses.
   */
  bosses: { every: 3, depth: 3, hp: 3, atk: 1, xp: 6, dropDepth: 2 },
  /**
   * World quests (bet 014): each world of variables rolls a Goal. `goals`: odds by weight.
   * `depth`: the quest floor (the world's last floor, its Heart), inclusive, by goal;
   * 'bottom' keeps `heart.depth`. Slay: the Warden is a boss with HP ×`warden.hp`,
   * attack +`warden.atk`, XP ×`warden.xp` (instead of the boss numbers). Relic: it lies far
   * from the stairs (at least `relic.far` of the floor's longest walk away), with
   * `relic.guards` sleeping foes of the Ruling family made `relic.guardDepth` floors deeper.
   */
  quests: {
    goals: { bottom: 1, slay: 1, relic: 1 },
    depth: { slay: [8, 14] as [number, number], relic: [6, 12] as [number, number] },
    warden: { hp: 4, atk: 2, xp: 10 },
    relic: { far: 0.5, guards: [2, 3] as [number, number], guardDepth: 1 },
  },
  /**
   * Portals (bet 005): every world of variables has one portal, on a floor rolled from
   * `depth` (inclusive), always above its last floor. It stands at least `far` of the
   * floor's longest walk from where you arrive. Stepping through takes the hero, with
   * everything they carry, to another world's portal floor.
   */
  portals: { depth: [3, 6] as [number, number], far: 0.35 },
  /**
   * Bet 026 (I-26): a world's hidden scales become known as heroes run into things. Each scale
   * needs `need` credits; `teach` says what each thing a hero meets is worth to which scales.
   * The hero's character learns the scales they like or dislike `own` times as fast. Until
   * known, a scale shows as a range that narrows (rules/lore.ts).
   */
  lore: {
    need: 5,
    own: 2,
    /** Every this many turns in a world with hunger, one 'hungry' lesson. */
    hungerEvery: 50,
    teach: {
      /** A new floor reached, from floor 2 down. */
      floor: { ramp: 1, light: 1 },
      /** A monster seen for the first time. */
      monster: { density: 0.25, aggression: 0.1 },
      /** A monster's blow lands on the hero. */
      hurt: { aggression: 0.25, toughness: 0.1 },
      /** A monster killed (and the XP it gives). */
      kill: { toughness: 0.5, growth: 0.25 },
      /** Any item seen for the first time (absence teaches too). */
      item: { abundance: 0.25, weapons: 0.1, armour: 0.1, potions: 0.1, food: 0.1, magic: 0.1 },
      weapon: { weapons: 1 },
      armour: { armour: 1 },
      potion: { potions: 1 },
      food: { food: 1 },
      /** An enchanted or cursed piece of gear seen. */
      enchanted: { magic: 1 },
      hungry: { appetite: 0.5 },
      /** A level gained: a step for every scale, and more for Growth. */
      level: { density: 1, toughness: 1, ramp: 1, aggression: 1, abundance: 1, weapons: 1, armour: 1, potions: 1, food: 1, appetite: 1, light: 1, growth: 2, magic: 1 },
    },
  },
  /** Bet 008 flags. */
  flags: {
    /** Chance a new world has each flag (at most one per world). */
    odds: 0.12,
    /** Hunted: turns after you arrive on a floor before the hunter follows you down. */
    hunterDelay: 25,
    /** Hunted: the hunter is a monster of the ruling family made this many floors deeper, with HP ×. */
    hunterDepth: 2,
    hunterHp: 2,
    /** Hunted: XP for killing it, × a normal kill. */
    hunterXp: 5,
    /** Locked stairs: the key lies at least this share of the floor's longest walk from the stairs. */
    keyFar: 0.4,
  },
  /**
   * Bet 008: the five potion types of a world of variables (fixed numbers for the first cut).
   * Each world splits its potions by its potion shares (rules/world-model.ts).
   */
  potions: {
    /** Healing: this share of max HP at once, never less than today's flat `potion.heal`. */
    healing: 0.4,
    /** Speed: you act twice per turn for this many turns. */
    speedTurns: 20,
    /** Detection: every monster on the floor shows for this many turns. */
    detectTurns: 50,
    /** Juice: this share of a full hunger bar. */
    juice: 0.3,
  },
  potion: {
    heal: 8,
    /** The Generous Springs variant of Things. */
    generousMult: 1.5,
  },
  hunger: {
    maxSatiety: 500,
    drainPerTurn: 1,
    /** The Lean Years variant of Hunger. */
    leanMult: 1.5,
    /** While starving, lose 1 HP every this many turns. */
    starveEvery: 5,
    /** Regenerate while satiety is at least this fraction of max… */
    regenAbove: 0.5,
    /** …at 1 HP every this many turns. */
    regenEvery: 10,
  },
  food: {
    /** [satiety, weight] — which food a drop or floor spawn is. Names come from the premise. */
    kinds: [
      [250, 0.55],
      [120, 0.45],
    ] as [number, number][],
    /** Floor spawns: always this many… */
    perFloor: 1,
    /** …plus one more with this chance. */
    extraChance: 0.2,
  },
  loot: {
    potionsPerFloor: [1, 2] as [number, number],
    goldPilesPerFloor: [1, 3] as [number, number],
    /** Gold pile size: [min, max] + depth × perDepth. */
    goldPile: [3, 8] as [number, number],
    goldPerDepth: 2,
    /** Arms per floor: a weapon and an armour, each with its chance. Smithworld rolls twice. */
    weaponChance: 0.7,
    armorChance: 0.4,
    /** The Smithworld variant of Arms: arms are rolled this many times per floor. */
    smithRolls: 2,
    elementalWeaponChance: 0.3,
  },
  drops: {
    gold: 0.25,
    potion: 0.06,
    food: 0.04,
    arms: 0.03,
    /** Bestiary's "more drops". */
    bestiaryMult: 1.5,
  },
  monsters: {
    /** Foes per floor: min(cap, base + ceil(depth × perDepth)). */
    countBase: 1,
    countPerDepth: 1.5,
    countCap: 18,
    /** Swarming Deep variant of Bestiary. */
    swarmExtra: 2,
    /** A single room holds at most one foe per this many tiles. */
    soloTilesPerFoe: 14,
    /** HP gained per depth below the first (with Growth / without; rounded down). */
    hpPerDepth: [2, 0.6] as [number, number],
    /** +1 attack every this many depths (with Growth / without). */
    atkEveryDepths: [2, 4] as [number, number],
    elementalChance: 0.25,
  },
  growth: {
    /**
     * XP for level L → L+1 is round(xpBase × L^xpExp). I-28 (Phil, 2026-12-10): steeper than
     * before (1.65), so a hero must move on to harder worlds to keep growing.
     */
    xpBase: 6,
    xpExp: 2.3,
    /** I-28: a foe below the hero's level gives this much less XP per level between, down to `outlevelledMin` of it. */
    outlevelledPer: 0.2,
    outlevelledMin: 0.2,
    /** Quick Study variant of Growth. */
    quickMult: 0.7,
  },
  arcana: {
    cleaveCost: 2,
    mendCost: 3,
    mendFraction: 0.3,
    /** +1 mana every this many turns (Ley Lines halves it). */
    manaEvery: 10,
    leyManaEvery: 5,
  },
  durability: {
    /** Multiplies every weapon's and armour's base durability (from the tables in content.ts). */
    scale: 2,
    /** The Brittle Steel variant: wear per use. */
    brittleWear: 2,
  },
  elements: {
    emberBurn: 2,
    wildfireBurn: 4,
    /** Damage multiplier when an elemental weapon hits a foe of its own element. */
    resist: 0.5,
  },
  /** Commerce: what things cost. Selling fetches half. */
  commerce: {
    potion: [10, 2] as [number, number],
    food: [6, 2] as [number, number],
    /** Arms: base + value × perPoint + depth × perDepth. */
    weapon: [8, 5, 2] as [number, number, number],
    armor: [8, 6, 2] as [number, number, number],
    ammoEach: 2,
    /** Paying a shrine to show other offers: base + depth × perDepth. */
    reroll: [15, 5] as [number, number],
    /** The Fair Prices variant. */
    discount: 0.75,
  },
  /** Means of Harm (Phase 2). Strike has no numbers of its own: it is everything above. */
  harm: {
    /** Volley: how far a shot flies; Weight takes 1 off per 3 weight of a launcher within STR. */
    volleyRange: 6,
    minRange: 2,
    /** Shots you start with when Volley is revealed, and in every new heir's quiver. */
    startAmmo: 8,
    /** Chance a spent shot breaks where it lands (Durability raises it). */
    ammoBreak: 0.15,
    ammoBreakDurability: 0.3,
    /** Bundles of shots lying on each floor under Volley: count and size. */
    ammoPiles: [1, 2] as [number, number],
    ammoPile: [2, 5] as [number, number],
    /** Chance a felled foe leaves a shot or two. */
    ammoDrop: 0.3,
    /** Volley: skirmishers shoot from this far, and keep at least this far back. */
    skirmishRange: 5,
    skirmishKeep: 2,
    /** Arcanum: a bolt's reach, its price, the pool and its refill. */
    arcanumRange: 4,
    boltCost: 1,
    arcanumMana: 3,
    /** +1 mana every this many turns under Arcanum. */
    arcanumManaEvery: 3,
    /** Discourse: how far a barb carries, by path, around corners. */
    earshot: 3,
    /** Discourse: a foe left unaddressed this many turns regains 1 composure (HP) per this many turns. */
    composureEvery: 2,
    /** Harm at a distance lands softer: attack × this, rounded up (so the first floors play alike). */
    power: { strike: 1, volley: 0.65, arcanum: 0.6, discourse: 0.65 },
    /** Strike: you guard as you close in. Blows from foes beside you land this much lighter. */
    strikeGuard: 1,
    /** How many Means of Harm a schism shrine offers. */
    schismOffers: 3,
    /** New worlds: chance the means is left open for a schism shrine, else rolled by weight. */
    openChance: 0.4,
    rollWeights: { strike: 30, volley: 25, arcanum: 25, discourse: 20 },
  },
  /** The Heart (M-55): the deepest floor of an Age. */
  heart: {
    /** Rolled per world and per Age, inclusive. */
    depth: [10, 20] as [number, number],
    /**
     * What a new Age keeps once someone reaches the Heart (Phil chose 'rules', 2026-11-21):
     * 'rules' = the rulebook starts over, axioms stay; 'none' = nothing resets;
     * 'all' = the rulebook starts over and the axioms reopen.
     */
    newAge: 'rules' as 'rules' | 'none' | 'all',
  },
  /** Testing mode: how close things are put (path steps from where you arrive). */
  testing: {
    near: 3,
    items: 10,
    /** Foes go no nearer than this, so the floor doesn't open in a brawl. */
    foesFrom: 5,
    far: 30,
  },
  /** Shape of Space (Phase 3). */
  space: {
    /** New worlds: chance space is left open for a schism shrine (once Halls arrives)… */
    openChance: 0.3,
    /** …otherwise rolled by weight. */
    rollWeights: { rooms: 60, caverns: 25, drift: 15 },
    /** Drift: a floor rearranges itself every this many turns (once Halls is in), with a warning this many turns before. */
    driftEvery: 40,
    driftWarn: 5,
    /** Cellular-automaton caves: starting wall fraction and smoothing passes. */
    caveFill: 0.45,
    caveSteps: 5,
    /** Fewest open tiles a cave floor must have, else it is rolled again. */
    caveMinOpen: 420,
    /** Caves are open ground where every foe reaches you at once, so they hold fewer (×, rounded up). */
    caveFoes: 0.75,
  },
  /** Flow of Time (Phase 3). */
  time: {
    /** New worlds: chance time is left open for a schism shrine (once foes exist)… */
    openChance: 0.25,
    /** …otherwise the chance of a Tide Clock. */
    tideChance: 0.2,
    /** Turns on a floor (once foes exist) at which the clock reaches each stage. */
    tideStages: [150, 250, 350] as [number, number, number],
    /** Stage 1 and 2: this fraction of a floor's foes arrives, at least this far from you. */
    tideFoes: 0.35,
    tideFoesDistance: 6,
    /** Stage 3: lose 1 vitality every this many turns until you leave the floor. */
    tideHurtEvery: 4,
  },
} as const;
