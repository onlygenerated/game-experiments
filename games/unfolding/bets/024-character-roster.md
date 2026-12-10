# 024 Character roster
Status: Open · Stream: mechanics (roster, saves), UI (Hero step, Heroes page), copy (words) · Opened 2026-12-10
Grows from [I-27](../IDEAS.md#i-27-quest-givers-and-a-roster-of-heroes) and
[I-29](../IDEAS.md#i-29-ways-to-get-roster-heroes). Phil: "character roster (assign character
to a world instead of build with the world)".

## Hypothesis
Heroes who exist before and outside worlds make them yours: you pick who to send after reading
a world, instead of making up a new hero every time. That sets up hero reuse and world unlocks
(Next up 3, I-20), quest offers (I-27), and gear only some heroes can use (I-31).

## Prior art
- **Darkest Dungeon** — a roster of heroes in town; you pick who goes on each expedition, and
  new recruits arrive on the stagecoach. https://darkestdungeon.wiki.gg/wiki/Expedition
- **Battle Brothers** — a company of mercenaries; you pick which men go into each contract and
  hire more in towns. https://battlebrothersgame.com/?p=7430
- **XCOM: Enemy Unknown / XCOM 2** — a barracks of named soldiers; each mission you pick a squad,
  and soldiers who are wounded sit out while others go.
- **Wildermyth** — heroes join through story events and carry over between chapters.

## Built
- **Slice 1** (this PR).
- **Roster (mechanics, `src/engine/roster.ts`):** each hero has a name and a character, saved
  per browser (`unfolding.roster.v1`). Where a hero is comes from the saved runs: the run's
  hero carries a `heroId`, through portals too, so the roster never needs telling. States:
  Free, Waiting to set off in a world, On floor N of a world, Fell, Won. A fall or a win is
  stamped on the hero the first time it is seen, so forgetting that world doesn't bring them back.
- **Starters:** a first visit gets four heroes, one of each character, with names from the
  classic name list. Heroes built before the roster join it and keep their world.
- **Hero step (UI):** "Who goes?" lists free heroes from your roster (name, character, fit
  badge), then "Or a new hero" with the four characters as before. A new hero joins the roster
  when you approve them. A hero waiting in one world is not offered to another.
- **Heroes page (UI):** a Heroes button on home lists every hero and where they are; tap a hero
  who is in a world to open that world's page.
- **Slice 2** (Phil, 2026-12-10): tap a hero on the Heroes page for their own page: character,
  level, XP, HP, STR/AGI/VIT, progress in their current (or last) world, gear and pack. **Delete
  hero** with a confirm tap (not while they are in a world). **Start over** at the foot of the
  Heroes page forgets every world and hero and hands out four new starters.
- **Words:** `src/copy/roster-text.ts`.
- Tests: `src/__tests__/roster.test.ts`; smoke checks the four starters on the Hero step.

**Defaults picked (Phil's to change):**
- A hero sent to a world starts it as built: level 1, nothing carried. Level and gear carrying
  over is I-28's question and comes with Next up 3 (world unlocks and hero reuse).
- A hero who wins a world shows "Won …" and isn't offered again until Next up 3 brings them back.
  *Done in bet [025](025-world-unlocks-and-hero-reuse.md): winners come back with their level and gear.*
- A hero whose world you forget before they fall or win is free again, as built.
- Heroes come from the four starters and from building new ones (no limit). Rescued and earned
  heroes (I-29) come later.

## Fun test (for Phil)
1. Create a world and read it. Is picking a hero from the roster a better moment than building
   one? Do you look at the fit badges to choose?
2. Does the Heroes page tell you who is where at a glance?
3. Four starters, or start with one (or none) and grow the roster?

## Results
*(Phil's play notes go here first.)*
