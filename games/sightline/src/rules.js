/* Sightline rules: every tunable number lives here. Edit and reload.
 *
 * Hex coordinates are axial (q, r), pointy-top, board radius `radius`. Rows: r = -radius is the top of the
 * screen (enemy side), r = +radius the bottom (hero side).
 * Angles are degrees: 0 = east, 90 = south (screen down), increasing clockwise. The six hex directions
 * (`dir` 0..5) are 0, 60, ... 300 degrees: east, south-east, south-west, west, north-west, north-east.
 * A round is `roundTicks` ticks long for everyone. Every move (below) has a tick cost; a side fills its round with
 * moves from its own set, in order, and whatever is left at the end is Wait. Nothing carries over into the next round.
 * Distances in `range` and `reach` are in hexes.
 */
(function (root) {
  var RULES = {
    radius: 3,                 // 3 => 7 hexes across the middle row
    costScale: 2,              // classic rounds: every move's tick cost (and a beam's wind-up) is this many times its base (the tick clock uses 1)
    roundTicks: 60,            // a round is this many ticks for both sides (60 so thirds, sixths and halves are whole ticks)
    roundMs: 3000,             // the replay of a round lasts this long (3 s => 50 ms a tick)
    // Every kind of move, as data. A unit's move set (`set` on the hero build and the enemy) names which ones it has.
    //   name/short  display names (short fits a timeline block)
    //   base        tick cost before stats; kind: 'physical' (Dexterity shortens it) or 'spell' (Intelligence shortens it).
    //               One formula for both: cost = round(base x (1 - perPoint x (stat - baseStat))), never below floor x base, never below 1 tick.
    //   effect      'move' (reach in hexes; straight = along one of the six directions; exact = must go the full reach;
    //               jump = ignores units in between), 'shot' (instant ray, fires on its first tick), 'beam' (a ray on for its
    //               whole span, damage split over it; `pierce` = it passes through every enemy on the line, out to the room's edge),
    //               'bolt' (thrown at where the target stands, lands in a hex; enemies in the six hexes round it take `splash`).
    //   windup      (beams) ticks at the start of the move spent winding up: the line is shown and the aim locked, nothing is hit;
    //               the damage is spread over the ticks after it
    //   damage, cone (full width in degrees the real angle is drawn from, once per action; smaller = more accurate),
    //   range in hexes (null = unlimited; an action whose target is further away cannot be planned).
    moves: {
      step:      { name: 'Step',        short: 'Step',  base: 12, kind: 'physical', effect: 'move', reach: 1, straight: true, exact: true,  jump: false },
      dash:      { name: 'Dash',        short: 'Dash',  base: 30, kind: 'physical', effect: 'move', reach: 2, straight: true, exact: true,  jump: false },  // dearer than a Step, cheaper than two
      quickShot: { name: 'Quick Shot',  short: 'Quick', base: 10, kind: 'physical', effect: 'shot', damage: 2, cone: 12, range: null },
      aimedShot: { name: 'Aimed Shot',  short: 'Aimed', base: 25, kind: 'physical', effect: 'shot', damage: 6, cone: 2, range: null },
      beam:      { name: 'Beam',        short: 'Beam',  base: 30, kind: 'spell',    effect: 'beam', damage: 6, cone: 3, range: null, pierce: true },
      blink:     { name: 'Blink',       short: 'Blink', base: 30, kind: 'spell',    effect: 'move', reach: 2, straight: false, exact: false, jump: true },
      fireBolt:  { name: 'Fire Bolt',   short: 'Bolt',  base: 30, kind: 'spell',    effect: 'bolt', damage: 6, cone: 4, range: 4, splash: 2 },
      lunge:     { name: 'Lunge',       short: 'Lunge', base: 30, kind: 'physical', effect: 'move', reach: 2, straight: true, exact: true,  jump: false },
      claw:      { name: 'Claw',        short: 'Claw',  base: 10, kind: 'physical', effect: 'shot', damage: 3, cone: 10, range: 1 },   // only hits an adjacent hex
      // The Fighter's close-range set. A 'sweep' hits every unit (allies too) standing in the three hexes in front of the attacker
      // (the one it is aimed at and its two neighbours round the attacker). A 'guard' is not an attack: while it runs the unit takes
      // `reduce` less damage (0.5 = half).
      strike:    { name: 'Strike',      short: 'Strike',base: 14, kind: 'physical', effect: 'shot', damage: 5, cone: 8,  range: 1 },
      cleave:    { name: 'Cleave',      short: 'Cleave',base: 28, kind: 'physical', effect: 'sweep', damage: 5, cone: 0, range: 1 },
      thrust:    { name: 'Thrust',      short: 'Thrust',base: 22, kind: 'physical', effect: 'shot', damage: 4, cone: 5,  range: 2 },
      guard:     { name: 'Guard',       short: 'Guard', base: 20, kind: 'physical', effect: 'guard', reduce: 0.5 },
      foeBeam:   { name: 'Beam',        short: 'Beam',  base: 25, kind: 'spell',    effect: 'beam', damage: 5, cone: 14, range: null, windup: 10 },   // 10 ticks of wind-up (line shown, aim locked), then 15 firing; 5 total, so one beam takes under half the hero's 12 hp
    },
    statOf: { physical: 'dex', spell: 'int' },
    statCost: { baseStat: 10, perPoint: 0.05, floor: 0.5 },
    seed: 1,                   // the UI passes a fresh seed per run

    unitRadius: 0.6,           // how wide a unit is to a shot or beam (a hex is about 1.73 across)

    // A hit on the back (the attack travels within `behindDeg` of the way the target faces) does extra damage.
    behindDeg: 60,
    behindMultiplier: 2,

    hero: {
      name: 'Hero', q: 0, r: 3, hp: 12, dex: 10, int: 10,   // a build (below) overrides the stats and the move set before round 1
      set: ['step', 'dash', 'quickShot', 'aimedShot'],
      startMinR: 1,            // before round 1 the hero may be placed on rows r >= this (the back half of the room)
    },
    // The two hero builds the player picks from before placing: stats (so every cost) and move set.
    defaultBuild: 'ranger',
    maxSquad: 3,               // heroes in a squad (1 to this many; the same build may be picked more than once)
    maxRounds: 15,             // the squad loses if the enemies still stand after this many rounds (null = no limit; 15 now that costs are doubled: a battle takes about 9 rounds)
    builds: {
      // `ai` is only used when the computer plays this build (Random Watch, tools/random.mjs): see the notes on `enemy.ai` below.
      //   stand = hexes it likes to fight from, pref = attacks in order of preference (the first that is in range, fits the time and
      //   has a clear line is used, then the next fills what is left), reserve = ticks kept back for attacking when it moves,
      //   filler = what it does with time too short for an attack.
      ranger: { name: 'Ranger', blurb: 'Quick on her feet, a poor caster.', hp: 16, dex: 16, int: 6,  set: ['step', 'dash', 'quickShot', 'aimedShot'],
                ai: { farFrom: 4, maxMoves: 2, stand: 4, reserve: 8, pref: ['aimedShot', 'quickShot'], spread: 0.15, far: { close: 8, flank: 0, beam: 0 }, near: { close: 1, flank: 1, beam: 8 } } },
      mage:   { name: 'Mage',   blurb: 'Slow on his feet, a quick caster.', hp: 12, dex: 6,  int: 16, set: ['step', 'beam', 'blink', 'fireBolt'],
                ai: { farFrom: 4, maxMoves: 2, stand: 4, reserve: 14, pref: ['fireBolt', 'beam'], spread: 0.15, far: { close: 8, flank: 0, beam: 0 }, near: { close: 1, flank: 1, beam: 8 } } },
      fighter:{ name: 'Fighter', blurb: 'Tough and close in. Cannot jump.', hp: 32, dex: 12, int: 6, set: ['step', 'strike', 'cleave', 'thrust', 'guard'],
                ai: { farFrom: 2, maxMoves: 3, stand: 1, reserve: 10, pref: ['cleave', 'strike', 'thrust'], filler: 'guard', spread: 0.15, far: { close: 8, flank: 2, beam: 0 }, near: { close: 3, flank: 2, beam: 5 } } },
    },
    // Squad fights: these enemies (ids 'enemy', 'enemy2') face the squad; a one-hero game (newGame with a single build name) has only 'enemy'.
    roster: ['enemy', 'enemy2'],
    enemyHpPerHero: 18.1,      // when fighting a squad each enemy has this much hp for every hero in the squad (3 heroes: 54.3 each; tuned with tools/classic.mjs)
    heroStarts: [[0, 3], [-2, 3], [-1, 2]],                     // default start hexes for heroes 1, 2, 3 (all in the back half)
    enemyStarts: { enemy: [0, -3], enemy2: [2, -3] },
    // Random battles (Random Play and Random Watch; newRandomGame): a random squad against a random pack, in a room of random width.
    random: {
      heroes: [1, 3],           // how many heroes (from the `builds` below), and monsters
      monsters: [1, 3],
      widthSpread: 2,           // the room is `radius` +- widthSpread / 2 hexes (so 2 => the middle row is 5, 7 or 9 hexes wide); never under minRadius
      minRadius: 2,
      monsterMoreChance: 0.3,   // chance that the pack may be bigger than the squad; otherwise it is never bigger
      hpSpread: 0.25,           // start hp is the type's default +- this fraction
      statSpread: 3,            // Dexterity and Intelligence are the type's defaults +- this many points
      damageSpread: 0.2,        // every attack of a unit is multiplied by 1 +- this
      monsterHp: 31,            // a monster's default hp (before the scaling below; tuned with tools/classic.mjs)
      monsterTypes: { stalker: { from: 'enemy', name: 'Stalker' }, gunner: { from: 'enemy2', name: 'Gunner' } },
      // Balance by the size of the squad against the size of the pack (key 'heroes v monsters'): the monsters' hp and damage are multiplied
      // by these, so a lone hero faces a weaker pack, and a pack bigger than the squad is made weaker still. Tuned with tools/random.mjs.
      scale: {
        '1v1': { hp: 0.77, damage: 0.88 }, '1v2': { hp: 0.44, damage: 0.67 }, '1v3': { hp: 0.31, damage: 0.55 },
        '2v1': { hp: 1.73, damage: 1.32 }, '2v2': { hp: 0.89, damage: 0.95 }, '2v3': { hp: 0.67, damage: 0.82 },
        '3v1': { hp: 2.74, damage: 1.66 }, '3v2': { hp: 1.42, damage: 1.19 }, '3v3': { hp: 0.96, damage: 0.98 },
      },
    },
    // The tick clock (the alternative turn system, chosen on the menu; src/tick.js). Every unit has its own clock starting at 0; the lowest clock acts next
    // (ties: higher Dex, then heroes before enemies) and its action's tick cost is added to its clock. No rounds: the battle is lost when the next unit to act
    // is already at `cap` ticks. `waitCost`: the cost of a Wait (a unit that has nothing useful to do). A beam with a wind-up (foeBeam) takes its wind-up
    // ticks with the line locked, fires at once when that unit's clock comes up again, and then takes the rest of the beam's cost as recovery.
    // `enemyHpPerHero`, `monsterHp` and `scale` replace the classic values of the same names (the two systems balance differently); tuned with tools/tick.mjs.
    tick: {
      cap: 600, waitCost: 10, enemyHpPerHero: 19, monsterHp: 34,
      scale: {
        '1v1': { hp: 0.7, damage: 0.88 }, '1v2': { hp: 0.36, damage: 0.67 }, '1v3': { hp: 0.23, damage: 0.55 },
        '2v1': { hp: 1.55, damage: 1.32 }, '2v2': { hp: 0.83, damage: 0.95 }, '2v3': { hp: 0.55, damage: 0.82 },
        '3v1': { hp: 2.88, damage: 1.66 }, '3v2': { hp: 1.34, damage: 1.19 }, '3v3': { hp: 0.9, damage: 0.98 },
      },
    },
    enemy: {
      name: 'Enemy', q: 0, r: -3, hp: 38, dex: 10, int: 10,   // tuned with tools/balance.mjs
      set: ['step', 'lunge', 'claw', 'foeBeam'],
      // Each round the enemy picks one plan: close the distance, flank (get round the hero's side or back), or beam
      // from where it stands. Weights are relative; `farFrom` is the distance in hexes beyond which it is "far".
      ai: {
        farFrom: 3,
        maxMoves: 1,           // at most this many movement actions a round, so it leaves time to attack
        melee: 'claw',         // what it attacks with when the hero is adjacent, and from further off
        ranged: 'foeBeam',
        far:  { close: 6, flank: 4, beam: 0 },
        near: { close: 2, flank: 3, beam: 5 },
        spread: 0.3,           // with several heroes alive: chance of picking one at random instead of the nearest
      },
    },
    // The second enemy: a gunner that mostly stands off and beams.
    enemy2: {
      name: 'Gunner', q: 2, r: -3, hp: 38, dex: 10, int: 10,
      set: ['step', 'foeBeam', 'claw'],
      ai: { farFrom: 3, maxMoves: 1, melee: 'claw', ranged: 'foeBeam', far: { close: 3, flank: 1, beam: 6 }, near: { close: 1, flank: 2, beam: 7 }, spread: 0.3 },
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = RULES;
  else { root.Sightline = root.Sightline || {}; root.Sightline.RULES = RULES; }
})(typeof window !== 'undefined' ? window : globalThis);
