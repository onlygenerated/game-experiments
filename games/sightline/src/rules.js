/* Sightline rules: every tunable number lives here. Edit and reload.
 *
 * Hex coordinates are axial (q, r), pointy-top, board radius `radius`.
 * Hero aim is a free angle in degrees: 0 = east, 90 = south (screen down), increasing clockwise.
 * The six hex directions are 0, 60, ... 300 degrees. The monster still faces one of 6 directions:
 *   0 east, 1 south-east, 2 south-west, 3 west, 4 north-west, 5 north-east.
 * Rows: r = -radius is the top of the screen (monster side), r = +radius the bottom.
 */
(function (root) {
  var RULES = {
    radius: 3,                 // 3 => 7 hexes across the middle row
    rounds: 3,
    ticksPerRound: 6,          // a round is ticksPerRound * tickMs long (3 s)
    tickMs: 500,
    backRows: [2, 3],          // heroes may be placed on these r values

    // One mirror. A beam entering this hex turns by `turn` * 60 degrees
    // (+1 clockwise, -1 counter-clockwise) at the point of the hex nearest its centre, and carries on.
    mirror: { q: 2, r: 0, turn: -1 },

    seed: 1,                   // seeds the beam spread; the UI passes a fresh one per run
    nudgeDeg: 15,              // the turn buttons nudge the aim by this much
    startAim: 270,             // newly placed heroes face straight up the board

    monster: {
      q: 2, r: -2, facing: 2,
      hp: 40,
      damage: 3,               // hit on the hero standing in the hex it faces
    },

    // `window` is [firstTick, endTick) in which the hero's beam is on.
    // `turnDeg`: degrees the aim may turn per pause. `accuracy`: full width in degrees of the
    // cone the beam's real angle is drawn from (narrow = sharpshooter, wide = brawler).
    // `move`: hexes the hero may step per pause (to a free neighbour), separate from turning.
    heroes: [
      { id: 'ember', name: 'Ember', element: 'fire',    hp: 3, turnDeg: 120, accuracy: 20, move: 1, window: [0, 3] },
      { id: 'rime',  name: 'Rime',  element: 'frost',   hp: 3, turnDeg: 120, accuracy: 10, move: 1, window: [2, 5] },
      { id: 'ash',   name: 'Ash',   element: 'neutral', hp: 3, turnDeg: 120, accuracy: 30, move: 1, window: [1, 4] },
    ],

    // Damage per tick of a beam on the monster, by the element the beam carries at the hit.
    damage: { neutral: 1, fire: 2, frost: 2 },

    // A beam travelling the way the monster faces (within `behindArc` x 60 degrees) hits its back.
    behindMultiplier: 2,
    behindArc: 1,

    // Two beams on one hex in the same tick. The burst hurts the monster if it
    // stands within `radius` hexes of the crossing.
    crossing: { bonus: 2, radius: 1 },

    // A fire beam and a frost beam crossing near the monster makes steam, which
    // stuns it: it skips its next move and attack.
    steam: { radius: 1 },

    // A beam passing through an ally takes that ally's element. Neutral allies
    // leave the element alone unless this is true.
    pickupNeutral: false,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = RULES;
  else { root.Sightline = root.Sightline || {}; root.Sightline.RULES = RULES; }
})(typeof window !== 'undefined' ? window : globalThis);
