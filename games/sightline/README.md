# Sightline

A hex-grid tactics proof of concept for phones (portrait, touch). Plain HTML/CSS/JS, no build step: open
`index.html`, or `npm run site` from the repo root for the published layout. This version is stripped back to
movement and targeting only. It is now a **squad** game: up to 3 heroes against 2 enemies. Earlier versions (three heroes, mirror, elements,
crossings, steam, turn budgets) are in git history.

## Start menu and random battles
The game opens on a menu with three buttons:
- **Default:** the game as it was (pick a squad, place it, fight the Stalker and the Gunner).
- **Random Play:** `newRandomGame` builds a battle from a seed: 1 to 3 heroes (random Ranger, Mage or Fighter) against 1 to 3 monsters (random
  Stalker or Gunner) in a room 5, 7 or 9 hexes across. Each unit's hp, Dexterity and Intelligence start within a range around its type's defaults,
  and has a damage multiplier. Everyone is placed at random on their own half, and you plan the heroes as usual.
- **Random Watch:** the same battle, but the computer plans every hero and monster. Each action is revealed one at a time, 1 second apart,
  with its button lit (and the unit's lane and ring), then the round replays and the next begins. **Pause** and **Speed** (1x, 2x, 4x) are under the timeline.
A **Menu** button is always in the header, and after a game ends.

**Balance:** the pack is never bigger than the squad except now and then (`random.monsterMoreChance`). The monsters' hp and damage are scaled by squad
size against pack size (`random.scale`, tuned so the computer-played heroes win about 55% in every cell). `npm run random` prints win rates over 1000 seeds,
overall and by heroes v monsters. The hero AI is the enemy planner generalised (`ai` on each build in `rules.builds`: preferred attacks, standing distance,
Guard to fill spare time). `npm run classic` prints the same for fixed squads and random battles in classic rounds.

## Tick clock (alternative turn system)
A toggle at the top of the menu picks **Classic rounds** (the default, everything below) or **Tick clock**; it applies to Default, Random Play and Random Watch
(the choice is remembered). Rules live in `src/tick.js`, numbers in `rules.tick`.
- Every unit, hero or enemy, has its own **clock** starting at 0. The **lowest clock acts next**; ties go to higher Dex, then heroes before enemies.
- The acting unit picks **one action** from its normal move set. It happens at once, and its usual tick cost (Dex/Int reductions included) is added to its clock.
  So a quick Step can let a hero act again before an enemy that just used something heavy. One unit moves at a time, so there are no collisions.
  Heroes pick on their turn (tap an enemy first to choose what an attack aims at); the computer picks for enemies. A **turn-order timeline** shows the next 6 units
  (the first is exact, the rest guess each unit's next action costs what its actions have averaged). The header shows the tick, out of the cap.
- **Enemy beam:** the 10-tick wind-up goes on the unit's clock with its line locked and drawn. When its clock comes up again it fires at once (all 5 damage together, no
  more than half a hero's hp before the back-hit bonus) and the other 15 ticks of the beam are recovery. In between, the others act and can step off the line.
- **Guard** lasts until the guarding unit's clock comes up again. **Wait** (10 ticks, `rules.tick.waitCost`) is for a unit with nothing useful to do.
- There is no 60-tick round and no round limit. The squad loses when the next unit to act is at **600 ticks** (`rules.tick.cap`) with an enemy still standing.
- In Random Watch each acting unit's choice is announced with its button lit, one second before it happens.
- Balance: `rules.tick.enemyHpPerHero` (20 a hero for the default fight) and `rules.tick.scale` replace the classic numbers. `npm run tick` prints the computer-played win rates
  (default mixed squad about 61%, random battles about 60%, with every heroes v monsters cell near 60%).

## How a round works (classic)
- **Squad and placement:** before round 1 you pick 1 to 3 heroes from Ranger, Mage and Fighter (the same build may be picked
  more than once), then tap a lit hex in the back half to place the selected hero, then **Start**. The enemies' starts are fixed.
  Each enemy has 18.5 hp per hero in your squad (55.5 each against three).
  - **Fighter:** 32 hp (Ranger 16, Mage 12), physical stats, close range only, no Dash, Blink or other jump: Step, Strike
    (adjacent hex), Cleave (slow; hits every foe in the three hexes in front, never an ally), Thrust (range 2) and Guard
    (takes half damage while it runs).
- **Slow moves:** every move costs twice its base number (`rules.costScale` 2; a beam's wind-up too), so a round holds about half as many actions. The tick clock keeps the base costs. The costs quoted below are the base numbers.
- Before each round you fill a **time budget**: a round is **60 ticks** (3 seconds of replay, 50 ms a tick). Each hero has its
  own **move set** (data in `rules.moves`, the set per build in `rules.builds`), and every move has a tick cost that Dexterity
  (physical) or Intelligence (spell) shortens. You add moves in order; one that would overflow the round, or whose target is out
  of range, can't be added (its button says why), and any time left at the end is **Wait**. Nothing carries over to the next
  round. The enemy plans from its own set under the same rules.
  - **Ranger:** Step (1 hex), Dash (2 hexes in a line, dearer than a Step, cheaper than two), Quick Shot (cheap, light), Aimed Shot (dear, narrow cone, hits hard).
  - **Mage:** Step, Beam, Blink (teleport up to 2 hexes, over the enemy if need be), Fire Bolt (thrown spell, range 4, lands where the
    target stood for 6, and enemies in the six hexes round the impact take 2 splash; allies are never hit). The Mage's **Beam pierces**: its line is locked at the start and runs to the room's edge, and every enemy on it takes the beam's damage (6 each over the span; allies are passed through).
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
- A beam's damage is split across its firing ticks (so hp can be fractional). The hero Beam pierces every enemy on its line; the enemy's wind-up beam still stops at the first unit.
- The computer's Mage picks Fire Bolt unless a Beam would catch more enemies on its line (or a bolt more in its splash).
- Every attack has an accuracy **cone** (`cone`): the real angle is drawn at random inside it, once per action. Lines and cones
  run across the board, and a shot or beam hits the first unit it passes through. `range` (hexes, null = unlimited) limits what can be planned
  and what can land.
- Units face their move direction or their target. A hit that travels the way the target faces (within 60 degrees)
  is a hit on the back and does double.
- The enemy plans its own round (one step to close in or flank round your side, then beams; or beams from where it is).
- **Squads:** every hero has its own plan and its own 60-tick budget on the same clock as the enemies. Planning works on one hero
  at a time: tap its lane (or the hero on the board) to switch. Tap an enemy on the board to choose what the next attack aims at
  (if it is out of range the nearest foe in range is used). Enemy lanes only show who each enemy is aiming at until the replay.
- **No friendly fire:** shots, beams, bolts and Cleave never hurt your own side. Shots and beams pass through allies and stop at the first foe;
  Cleave and Fire Bolt skip allies. Straight moves still cannot pass through anyone.
- **Enemies:** the Stalker (as before: Step, Lunge, Claw, wind-up Beam) and the Gunner (Step, Claw, wind-up Beam; mostly stands off and
  beams). Each picks its own hero each round: the nearest (weakest on a tie), 30% of the time a random one.
- Win when both enemies die; lose when every hero dies or when round 15 ends with an enemy still standing (`maxRounds`).
  Positions carry over between rounds.

**Tweak rules:** everything is in `src/rules.js`. **Tests:** `npm test` covers the engine (`src/engine.js`, pure, no DOM).

## Controls
Place your hero, tap **Start**, then add **Move** (and tap a lit neighbouring hex), **Shot** or **Beam** until the bar is full or you are happy to Wait. **Undo** drops the last action, **Clear** empties the plan. Faint blue cones show where your planned attacks point (at the enemy where it stands now). **Go** plays the round.

## Choices made where the brief was loose
- Aim is locked at the start of each action, before moves, so a dodge can work; an attacker never moves during its own attack.
- Both sides' attacks on a tick land together (both can hit, or both die; both dead counts as a loss).
- The round stops early when someone falls. Two units stepping into one hex, or onto a unit that stays, are both blocked.
- Hits are tested against a unit circle (`unitRadius`) around the hex centre, not the hex outline.
- With one enemy, Shot and Beam target it automatically (plans store a target for later).
- Squad numbers are tuned with `npm run squad` (every combination of plan style per build, 1000 seeds; a second argument is a JSON
  merge over the rules). `npm run balance` is the older one-hero simulation and no longer reflects the current numbers.

## Stats, builds and balance
Each unit has Dexterity and Intelligence: `cost = round(base x (1 - 0.05 x (stat - 10)))`, never below half the base
(`statCost`). Ranger = Dex 16, Int 6 (Step 8, Dash 21, Quick 7, Aimed 18); Mage = Dex 6, Int 16 (Step 14, Beam 21, Blink 21, Bolt 18).
Step is the cheapest way to move per hex (base 12); Dash (30) and Blink (30) cost extra for landing 2 hexes away on the first tick, and Blink for jumping.
Hero hp: Ranger 16, Mage 12, Fighter 32. Win rates over 1000 seeds are printed by `npm run squad`; see the PR for the latest table.
