# Sightline

A hex-grid tactics proof of concept for phones (portrait, touch). Plain HTML/CSS/JS, no build step: open
`index.html`, or `npm run site` from the repo root for the published layout. This version is stripped back to
movement and targeting only: one hero against one enemy. Earlier versions (three heroes, mirror, elements,
crossings, steam, turn budgets) are in git history.

## How a round works
- **Placement:** before round 1 you tap a lit hex in the back half of the room to place your hero, then **Start**. The
  enemy's start is fixed.
- Before each round you fill a **time budget**: a round is **60 ticks** (3 seconds of replay, 50 ms a tick). Each hero has its
  own **move set** (data in `rules.moves`, the set per build in `rules.builds`), and every move has a tick cost that Dexterity
  (physical) or Intelligence (spell) shortens. You add moves in order; one that would overflow the round, or whose target is out
  of range, can't be added (its button says why), and any time left at the end is **Wait**. Nothing carries over to the next
  round. The enemy plans from its own set under the same rules.
  - **Ranger:** Step (1 hex), Dash (2 hexes in a line, dearer than a Step, cheaper than two), Quick Shot (cheap, light), Aimed Shot (dear, narrow cone, hits hard).
  - **Mage:** Step, Beam, Blink (teleport up to 2 hexes, over the enemy if need be), Fire Bolt (thrown spell, range 4, lands where the
    target stood and also hits the hex behind it).
  - **Enemy:** Step, Lunge (2 hexes), Claw (adjacent hex only) and a **Beam with a wind-up**: 10 ticks with its line drawn and
    its aim locked (no damage), then 15 firing ticks along that line, 5 damage in all. Step off the line before it fires and it
    does nothing. Lane blocks before the round show only who it is aiming at.
- **One shared clock:** both lanes of the timeline show each action as a block sized by its cost. An action takes effect at
  its **start tick**: a move lands, a shot fires, a beam covers its span. Within a tick **moves resolve first, then
  attacks**. Before the round the enemy's lane only shows who it is aiming at; the replay reveals its blocks under a
  moving playhead.
- An attack is aimed where its target stands when its **action starts** (the next action re-aims) and then hits whatever is on
  the line. A beam keeps its line for its whole span, so stepping out of it mid-beam dodges the rest. A shot fires on its
  first tick, so only a step on that same tick beats it.
- A beam's damage is split across its firing ticks (so hp can be fractional).
- Every attack has an accuracy **cone** (`cone`): the real angle is drawn at random inside it, once per action. Lines and cones
  run across the board, and a shot or beam hits the first unit it passes through. `range` (hexes, null = unlimited) limits what can be planned
  and what can land.
- Units face their move direction or their target. A hit that travels the way the target faces (within 60 degrees)
  is a hit on the back and does double.
- The enemy plans its own round (one step to close in or flank round your side, then beams; or beams from where it is).
- Win when the enemy dies, lose when you die. No round limit. Your position carries over between rounds.

**Tweak rules:** everything is in `src/rules.js`. **Tests:** `npm test` covers the engine (`src/engine.js`, pure, no DOM).

## Controls
Place your hero, tap **Start**, then add **Move** (and tap a lit neighbouring hex), **Shot** or **Beam** until the bar is full or you are happy to Wait. **Undo** drops the last action, **Clear** empties the plan. Faint blue cones show where your planned attacks point (at the enemy where it stands now). **Go** plays the round.

## Choices made where the brief was loose
- Aim is locked at the start of each action, before moves, so a dodge can work; an attacker never moves during its own attack.
- Both sides' attacks on a tick land together (both can hit, or both die; both dead counts as a loss).
- The round stops early when someone falls. Two units stepping into one hex, or onto a unit that stays, are both blocked.
- Hits are tested against a unit circle (`unitRadius`) around the hex centre, not the hex outline.
- With one enemy, Shot and Beam target it automatically (plans store a target for later).
- Numbers are tuned with `npm run balance` (1000 seeds, from the default start; a second argument is a JSON merge over the rules to try values).

## Stats, builds and balance
Each unit has Dexterity and Intelligence: `cost = round(base x (1 - 0.05 x (stat - 10)))`, never below half the base
(`statCost`). Ranger = Dex 16, Int 6 (Step 8, Dash 21, Quick 7, Aimed 18); Mage = Dex 6, Int 16 (Step 14, Beam 21, Blink 21, Bolt 18).
Step is the cheapest way to move per hex (base 12); Dash (30) and Blink (30) cost extra for landing 2 hexes away on the first tick, and Blink for jumping.
Enemy hp 38. Win rates over 1000 seeds are printed by `npm run balance`; see the PR for the latest table.
