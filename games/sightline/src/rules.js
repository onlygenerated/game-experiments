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
    roundTicks: 60,            // a round is this many ticks for both sides (60 so thirds, sixths and halves are whole ticks)
    roundMs: 3000,             // the replay of a round lasts this long (3 s => 50 ms a tick)
    // Every kind of move, as data. A unit's move set (`set` on the hero build and the enemy) names which ones it has.
    //   name/short  display names (short fits a timeline block)
    //   base        tick cost before stats; kind: 'physical' (Dexterity shortens it) or 'spell' (Intelligence shortens it).
    //               One formula for both: cost = round(base x (1 - perPoint x (stat - baseStat))), never below floor x base, never below 1 tick.
    //   effect      'move' (reach in hexes; straight = along one of the six directions; exact = must go the full reach;
    //               jump = ignores units in between), 'shot' (instant ray, fires on its first tick), 'beam' (a ray on for its
    //               whole span, damage split over it), 'bolt' (thrown at where the target stands, lands in a hex and also hits the
    //               hex behind it).
    //   windup      (beams) ticks at the start of the move spent winding up: the line is shown and the aim locked, nothing is hit;
    //               the damage is spread over the ticks after it
    //   damage, cone (full width in degrees the real angle is drawn from, once per action; smaller = more accurate),
    //   range in hexes (null = unlimited; an action whose target is further away cannot be planned).
    moves: {
      step:      { name: 'Step',        short: 'Step',  base: 20, kind: 'physical', effect: 'move', reach: 1, straight: true, exact: true,  jump: false },
      dash:      { name: 'Dash',        short: 'Dash',  base: 30, kind: 'physical', effect: 'move', reach: 2, straight: true, exact: true,  jump: false },  // dearer than a Step, cheaper than two
      quickShot: { name: 'Quick Shot',  short: 'Quick', base: 10, kind: 'physical', effect: 'shot', damage: 2, cone: 12, range: null },
      aimedShot: { name: 'Aimed Shot',  short: 'Aimed', base: 25, kind: 'physical', effect: 'shot', damage: 5, cone: 2, range: null },
      beam:      { name: 'Beam',        short: 'Beam',  base: 30, kind: 'spell',    effect: 'beam', damage: 6, cone: 3, range: null },
      blink:     { name: 'Blink',       short: 'Blink', base: 20, kind: 'spell',    effect: 'move', reach: 2, straight: false, exact: false, jump: true },
      fireBolt:  { name: 'Fire Bolt',   short: 'Bolt',  base: 25, kind: 'spell',    effect: 'bolt', damage: 9, cone: 4, range: 4 },
      lunge:     { name: 'Lunge',       short: 'Lunge', base: 30, kind: 'physical', effect: 'move', reach: 2, straight: true, exact: true,  jump: false },
      claw:      { name: 'Claw',        short: 'Claw',  base: 10, kind: 'physical', effect: 'shot', damage: 3, cone: 10, range: 1 },   // only hits an adjacent hex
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
    builds: {
      ranger: { name: 'Ranger', blurb: 'Quick on her feet, a poor caster.', dex: 16, int: 6,  set: ['step', 'dash', 'quickShot', 'aimedShot'] },
      mage:   { name: 'Mage',   blurb: 'Slow on his feet, a quick caster.', dex: 6,  int: 16, set: ['step', 'beam', 'blink', 'fireBolt'] },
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
      },
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = RULES;
  else { root.Sightline = root.Sightline || {}; root.Sightline.RULES = RULES; }
})(typeof window !== 'undefined' ? window : globalThis);
