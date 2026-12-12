# Sightline

A hex-grid squad tactics proof of concept for phones (portrait, touch). Plain HTML/CSS/JS, no build step:
open `index.html`, or `npm run site` from the repo root for the published layout.

Three heroes (fire, frost, neutral) face the monster across a 7-hex room with one mirror. You aim, then a
3-second round plays out in 6 ticks. Each hero's beam is on for part of the round (the timeline under the
board). Beams reflect off the mirror, pick up an ally's element when they pass through it, and two beams on one
hex in the same tick make a crossing burst; fire crossing frost near the monster makes steam and stuns it.
The monster turns to face its last hitter, steps toward the nearest hero and strikes the hex in front. Hits
from behind do double. 3 rounds: kill it, or lose.

**Tweak rules:** everything is in `src/rules.js` (hex count, windows, damage, turn budgets, mirror, HP).
**Tests:** `npm test` covers the engine (`src/engine.js`, pure, no DOM).

## Controls
- Setup: tap a hero card, then a highlighted back-row hex. Drag anywhere on the board to aim the selected hero.
- Aim: tap a hero to select it, then tap or drag on the board to point it at any angle (or use the nudge buttons).
  The number on each hero is the degrees of turn left this pause (120 each, refreshes every round). The faint cone
  is the accuracy spread; dashed lines preview the dead-centre beam, gold rings mark crossings.
- Step: **Step** then a highlighted neighbouring hex moves the hero one hex, once per pause, separate from turning.
  **Undo step** takes it back.

## Choices made where the brief was loose
- Free aim: heroes face any angle; the monster still faces one of 6 directions. Beams are straight rays that hit every
  hex they pass through. Each beam's real angle is drawn once per round from its hero's cone (seeded, so runs replay),
  so it is steady across ticks and crossings still line up. Previews and rings show the dead-centre aim only.
- The mirror turns a beam 60 degrees at the point of the mirror hex nearest its centre, from the beam's true angle.
- The monster turns, moves and attacks at the end of each round, after the beams. Steam makes it skip that next action.
- Crossing bursts and steam only count when the monster is within 1 hex of the crossing.
- The mirror rotates any beam entering it by 60 degrees (counter-clockwise as set up).
- "Behind" means the beam travels the way the monster faces, within 60 degrees.

## Open
Is timing (the beam windows) a real decision or just bookkeeping? Does the monster threaten enough
(it can only strike the one hex it faces)? Greedy-bot sanity check wins about half of random setups.
