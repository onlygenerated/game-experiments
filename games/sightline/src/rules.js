/* Sightline rules: every tunable number lives here. Edit and reload.
 *
 * Hex coordinates are axial (q, r), pointy-top, board radius `radius`. Rows: r = -radius is the top of the
 * screen (enemy side), r = +radius the bottom (hero side).
 * Angles are degrees: 0 = east, 90 = south (screen down), increasing clockwise. The six hex directions
 * (`dir` 0..5) are 0, 60, ... 300 degrees: east, south-east, south-west, west, north-west, north-east.
 * A round is `roundTicks` ticks long for everyone. Every action has a tick cost (`costs`); a side fills its round with
 * actions in order and whatever is left at the end is Wait. Nothing carries over into the next round.
 * Distances in `range` are in hexes (null = unlimited).
 */
(function (root) {
  var RULES = {
    radius: 3,                 // 3 => 7 hexes across the middle row
    roundTicks: 60,            // a round is this many ticks for both sides (60 so thirds, sixths and halves are whole ticks)
    roundMs: 3000,             // the replay of a round lasts this long (3 s => 50 ms a tick)
    // Tick cost of each action (20 = a third of a round, 10 = a sixth, 30 = a half). A unit can override with its own
    // `costs` later (stats will shorten them).
    costs: { move: 20, shot: 10, beam: 30 },
    // Every action is physical (Dexterity shortens it) or a spell (Intelligence shortens it). One formula for both:
    //   cost = round(base x (1 - perPoint x (stat - baseStat))), never below floor x base, never below 1 tick.
    kinds: { move: 'physical', shot: 'physical', beam: 'spell' },
    statOf: { physical: 'dex', spell: 'int' },
    statCost: { baseStat: 10, perPoint: 0.05, floor: 0.5 },
    seed: 1,                   // the UI passes a fresh seed per run

    unitRadius: 0.6,           // how wide a unit is to a shot or beam (a hex is about 1.73 across)

    // A hit on the back (the attack travels within `behindDeg` of the way the target faces) does extra damage.
    behindDeg: 60,
    behindMultiplier: 2,

    // Each attack: damage per hit (a beam deals its damage over its whole span, split across its ticks), `accuracy` = full width in degrees of the
    // cone the real angle is drawn from, once per action (smaller = more accurate), `range` in hexes (null = unlimited).
    hero: {
      name: 'Hero', q: 0, r: 3, hp: 12, dex: 10, int: 10,   // a build (below) overrides the stats before round 1
      startMinR: 1,            // before round 1 the hero may be placed on rows r >= this (the back half of the room)
      attacks: {
        shot: { damage: 2, accuracy: 6,  range: null },
        beam: { damage: 8, accuracy: 3,  range: null },   // narrower than a shot, and 8 over the span beats a shot's 2 per tick
      },
    },
    // The two hero builds the player picks from before placing. Stats are what changes (and so every action's cost).
    defaultBuild: 'ranger',
    builds: {
      ranger: { name: 'Ranger', blurb: 'Quick on her feet, a poor caster.', dex: 16, int: 6 },
      mage:   { name: 'Mage',   blurb: 'Slow on his feet, a quick caster.', dex: 6, int: 16 },
    },
    enemy: {
      name: 'Enemy', q: 0, r: -3, hp: 24, dex: 10, int: 10,   // tuned with tools/balance.mjs
      attacks: {
        beam: { damage: 12, accuracy: 20, range: null },
      },
      // Each round the enemy picks one plan: close the distance, flank (get round the hero's side or back), or beam
      // from where it stands. Weights are relative; `farFrom` is the distance in hexes beyond which it is "far".
      ai: {
        farFrom: 3,
        maxSteps: 1,           // at most this many steps a round, so it leaves time to attack
        far:  { close: 6, flank: 4, beam: 0 },
        near: { close: 2, flank: 3, beam: 5 },
      },
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = RULES;
  else { root.Sightline = root.Sightline || {}; root.Sightline.RULES = RULES; }
})(typeof window !== 'undefined' ? window : globalThis);
