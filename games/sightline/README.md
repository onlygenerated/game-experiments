# Sightline

A hex-grid tactics proof of concept for phones (portrait, touch). Plain HTML/CSS/JS, no build step: open
`index.html`, or `npm run site` from the repo root for the published layout. This version is stripped back to
movement and targeting only: one hero against one enemy. Earlier versions (three heroes, mirror, elements,
crossings, steam, turn budgets) are in git history.

## How a round works
- **Placement:** before round 1 you tap a lit hex in the back half of the room to place your hero, then **Start**. The
  enemy's start is fixed.
- Before each round you plan **5 action slots** (the enemy has **3**): **Move** (step to a neighbouring hex), **Shot**
  (fire at the enemy) or **Beam** (a beam at the enemy; beams in consecutive slots form one longer beam). Empty slots idle.
- **One shared clock:** a round is always 3 seconds. Each side's slots divide it evenly, so your slots are 0.6 s and the
  enemy's are 1.0 s. The round is resolved on a fine tick (the least common multiple of the slot counts, 15 here); a move or
  shot happens on its slot's first tick, and a beam is on for every tick of its slot. Within a tick **moves resolve
  first, then attacks**. Both sides' slots are shown on one timeline; before the round the enemy's slots only show who
  it is aiming at, and the replay reveals them under a moving playhead.
- An attack is aimed where its target stands when its **slot starts** (the next slot re-aims) and then hits whatever is on
  the line. A beam keeps its line for its whole slot, so stepping out of it mid-beam dodges the rest. A shot fires on its
  first tick, so only a step on that same tick beats it.
- A beam's damage is split across the ticks it is on (so hp can be fractional).
- Every attack has an accuracy **cone**: the real angle is drawn at random inside it, once per slot. Lines and cones
  run across the whole board, and a shot or beam hits the first unit it passes through. A `range` per attack
  (in hexes, unlimited for now) is in the rules for later thrown items.
- Units face their move direction or their target. A hit that travels the way the target faces (within 60 degrees)
  is a hit on the back and does double.
- The enemy plans its own slots (close in, flank round your side, or beam from where it is).
- Win when the enemy dies, lose when you die. No round limit. Your position carries over between rounds.

**Tweak rules:** everything is in `src/rules.js`. **Tests:** `npm test` covers the engine (`src/engine.js`, pure, no DOM).

## Controls
Place your hero, tap **Start**, then tap a slot on the timeline, then **Move** (and tap a lit neighbouring hex, or just tap one), **Shot** or **Beam**. **Clear** empties
the slot. Faint blue cones show where your planned attacks point (at the enemy where it stands now). **Go** plays the round.

## Choices made where the brief was loose
- Aim is locked at the start of each slot, before moves, so a dodge can work; an attacker never moves in its own attack slot.
- Both sides' attacks in a slot land together (both can hit, or both die; both dead counts as a loss).
- The round stops early when someone falls. Two units stepping into one hex, or onto a unit that stays, are both blocked.
- Hits are tested against a unit circle (`unitRadius`) around the hex centre, not the hex outline.
- With one enemy, Shot and Beam target it automatically (plans store a target for later).
- Numbers are a first pass: an all-shots plan from the default start beats the AI about 100% of the time (500 seeds, about 2 rounds, ~12 hp left). The enemy is now too weak against 5 slots.
