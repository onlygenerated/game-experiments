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
- Setup: tap a hero card, then a highlighted back-row hex. Tap a placed hero again to turn it.
- Aim: tap a hero, then a neighbouring hex (or the hero again, or the turn buttons). The number on each hero is its
  turns left; the budget refreshes every round. Dashed lines preview beams, gold rings mark crossings.

## Choices made where the brief was loose
- The monster turns, moves and attacks at the end of each round, after the beams. Steam makes it skip that next action.
- Crossing bursts and steam only count when the monster is within 1 hex of the crossing.
- The mirror rotates any beam entering it by 60 degrees (counter-clockwise as set up).
- "Behind" means the beam travels the way the monster faces, within 60 degrees.

## Open
Is timing (the beam windows) a real decision or just bookkeeping? Does the monster threaten enough
(it can only strike the one hex it faces)? Greedy-bot sanity check wins about half of random setups.
