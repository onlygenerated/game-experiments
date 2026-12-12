/* Sightline rules: every tunable number lives here. Edit and reload.
 *
 * Hex coordinates are axial (q, r), pointy-top, board radius `radius`. Rows: r = -radius is the top of the
 * screen (enemy side), r = +radius the bottom (hero side).
 * Angles are degrees: 0 = east, 90 = south (screen down), increasing clockwise. The six hex directions
 * (`dir` 0..5) are 0, 60, ... 300 degrees: east, south-east, south-west, west, north-west, north-east.
 * A round is split into a shared clock of lcm(hero slots, enemy slots) ticks (15 for 5 and 3).
 * Distances in `range` are in hexes (null = unlimited).
 */
(function (root) {
  var RULES = {
    radius: 3,                 // 3 => 7 hexes across the middle row
    roundMs: 3000,             // every round lasts this long for both sides (also the replay length)
    seed: 1,                   // the UI passes a fresh seed per run

    unitRadius: 0.6,           // how wide a unit is to a shot or beam (a hex is about 1.73 across)

    // A hit on the back (the attack travels within `behindDeg` of the way the target faces) does extra damage.
    behindDeg: 60,
    behindMultiplier: 2,

    // Each attack: damage per hit (a beam hits once per slot it is on), `accuracy` = full width in degrees of the
    // cone the real angle is drawn from, once per slot (smaller = more accurate), `range` in hexes (null = unlimited).
    hero: {
      name: 'Hero', q: 0, r: 3, hp: 12,
      slots: 5,                // action slots per round, spread evenly over the round (5 => 0.6 s each)
      startMinR: 1,            // before round 1 the hero may be placed on rows r >= this (the back half of the room)
      attacks: {
        shot: { damage: 2, accuracy: 6,  range: null },
        beam: { damage: 3, accuracy: 30, range: null },
      },
    },
    enemy: {
      name: 'Enemy', q: 0, r: -3, hp: 12,
      slots: 3,                // enemy slots per round (3 => 1.0 s each); independent of the hero's count
      attacks: {
        beam: { damage: 4, accuracy: 20, range: null },
      },
      // Each round the enemy picks one plan: close the distance, flank (get round the hero's side or back), or beam
      // from where it stands. Weights are relative; `farFrom` is the distance in hexes beyond which it is "far".
      ai: {
        farFrom: 3,
        far:  { close: 6, flank: 4, beam: 0 },
        near: { close: 2, flank: 3, beam: 5 },
      },
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = RULES;
  else { root.Sightline = root.Sightline || {}; root.Sightline.RULES = RULES; }
})(typeof window !== 'undefined' ? window : globalThis);
