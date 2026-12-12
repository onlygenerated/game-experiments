# Sightline

A hex-grid tactics proof of concept for phones (portrait, touch). Plain HTML/CSS/JS, no build step: open
`index.html`, or `npm run site` from the repo root for the published layout. This version is stripped back to
movement and targeting only: one hero against one enemy. Earlier versions (three heroes, mirror, elements,
crossings, steam, turn budgets) are in git history.

## How a round works
- Before each round you plan **3 action slots**: **Move** (step to a neighbouring hex, 1 slot), **Shot** (fire at the
  enemy, 1 slot) or **Beam** (a beam at the enemy; beams in consecutive slots form one longer beam). Empty slots idle.
- The round is 3 seconds, one slot per second, you and the enemy acting at the same time.
- Within each second **moves resolve first, then attacks**. Each attack is aimed where its target stood at the *start*
  of the second (so it tracks the target from slot to slot) and then hits whatever is on the line, so stepping out of
  the line dodges.
- Every attack has an accuracy **cone**: the real angle is drawn at random inside it, once per slot. Lines and cones
  run across the whole board, and a shot or beam hits the first unit it passes through. A `range` per attack
  (in hexes, unlimited for now) is in the rules for later thrown items.
- Units face their move direction or their target. A hit that travels the way the target faces (within 60 degrees)
  is a hit on the back and does double.
- The enemy plans its own 3 slots (close in, flank round your side, or beam from where it is). Before you plan you
  see only who it is aiming at (the red ring), not its moves.
- Win when the enemy dies, lose when you die. No round limit. Your position carries over between rounds.

**Tweak rules:** everything is in `src/rules.js`. **Tests:** `npm test` covers the engine (`src/engine.js`, pure, no DOM).

## Controls
Tap a slot, then **Move** (and tap a lit neighbouring hex, or just tap one), **Shot** or **Beam**. **Clear** empties
the slot. Faint blue cones show where your planned attacks point (at the enemy where it stands now). **Go** plays the round.

## Choices made where the brief was loose
- Aim is taken at the start of each slot, before moves, so a dodge can work; an attacker never moves in its own attack slot.
- Both sides' attacks in a slot land together (both can hit, or both die; both dead counts as a loss).
- The round stops early when someone falls. Two units stepping into one hex, or onto a unit that stays, are both blocked.
- Hits are tested against a unit circle (`unitRadius`) around the hex centre, not the hex outline.
- With one enemy, Shot and Beam target it automatically (plans store a target for later).
- Numbers are a first pass: a shot-only plan beats the AI about 85% of the time in a quick simulation.
