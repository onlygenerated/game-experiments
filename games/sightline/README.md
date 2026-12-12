# Sightline

A hex-grid tactics proof of concept for phones (portrait, touch). Plain HTML/CSS/JS, no build step: open
`index.html`, or `npm run site` from the repo root for the published layout. This version is stripped back to
movement and targeting only: one hero against one enemy. Earlier versions (three heroes, mirror, elements,
crossings, steam, turn budgets) are in git history.

## How a round works
- **Placement:** before round 1 you tap a lit hex in the back half of the room to place your hero, then **Start**. The
  enemy's start is fixed.
- Before each round you fill a **time budget**: a round is **60 ticks** (3 seconds of replay, 50 ms a tick). Each action
  costs ticks: **Move** one hex = 20 (a third of a round), **Shot** = 10 (a sixth), **Beam** = 30 (a half, on for its whole
  span and tracking the target). You add actions in order; one that would overflow the round can't be added, and any time
  left at the end is **Wait** (the hero stands still). Nothing carries over to the next round. The enemy plans with the
  same budget and costs (a step, then beams).
- **One shared clock:** both lanes of the timeline show each action as a block sized by its cost. An action takes effect at
  its **start tick**: a move lands, a shot fires, a beam covers its span. Within a tick **moves resolve first, then
  attacks**. Before the round the enemy's lane only shows who it is aiming at; the replay reveals its blocks under a
  moving playhead.
- An attack is aimed where its target stands when its **action starts** (the next action re-aims) and then hits whatever is on
  the line. A beam keeps its line for its whole span, so stepping out of it mid-beam dodges the rest. A shot fires on its
  first tick, so only a step on that same tick beats it.
- A beam's damage is split across its 30 ticks (so hp can be fractional).
- Every attack has an accuracy **cone**: the real angle is drawn at random inside it, once per action. Lines and cones
  run across the whole board, and a shot or beam hits the first unit it passes through. A `range` per attack
  (in hexes, unlimited for now) is in the rules for later thrown items.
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
- Numbers are a first pass. Enemy hp 14 and beam damage 12 (one landed beam kills the hero) were tuned so an all-shots plan wins
  about 60% (`npm run balance`, 1000 seeds from the default start): all shots 60%, move + 4 shots 59%, all beam 1%. A beam
  is all-or-nothing on its 30 degree cone for 30 ticks and does less per tick than shots, so it is weak for now.

## Stats and builds
Each unit has Dexterity and Intelligence. Move and Shot are physical (Dexterity shortens them), Beam is a spell
(Intelligence shortens it): `cost = round(base x (1 - 0.05 x (stat - 10)))`, never below half the base (`statCost` in rules).
Before placing you pick a **Ranger** (Dex 16, Int 6: move 14, shot 7, beam 36) or a **Mage** (Dex 6, Int 16: move 24,
shot 12, beam 21); the enemy is Dex 10, Int 10. The beam is a 3 degree cone (shots 6) dealing 8 over its span, so on the
Mage's 21 ticks it out-damages shots per tick. Enemy hp is now 24. 1000-seed win rates (`npm run balance`): Ranger all shots 59.8%,
mixed 58.6%, all beam 12.1%; Mage all beam 58.8%, mixed 58.6%, all shots 31.0%.
