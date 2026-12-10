# 023 Floor log
Status: Keep (2026-12-10) · Stream: mechanics (record), UI (show), copy (words) · Opened 2026-12-10
Grows from [I-25](../IDEAS.md#i-25-floor-log-study-what-a-world-has-shown). Phil: "When
inspecting worlds in the overview list, provide a way to study all the discovered features of
that world. For example: 1: cavern. store / 2: cavern. lair, boss / 3: maze. store, larder, boss
/ 4: cavern. lair, portal."

## Hypothesis
With several worlds going at once, a one-line-per-floor record of what each world has shown
lets you tell worlds apart and remember where things are (the shop on 2, the portal on 4)
without looking in. It is also the home for facts the hero learns later (I-26).

## Prior art
- **NetHack, dungeon overview** (Ctrl-O, `#overview`): each visited level with what you saw
  there: shops, altars, fountains, thrones, portals. https://nethackwiki.com/wiki/Dungeon_overview
- **Dungeon Crawl Stone Soup, overview** (Ctrl-O): branches and levels with the shops, altars and
  portals found on each.

## Built
- **Slice 1** (this PR).
- **Record (mechanics):** `World.floorLog`, by floor, kept with the world (so it outlasts a hero
  and carries on with a visitor). Only what a hero saw:
  - a floor is listed once reached, with its type;
  - **shop** once the shopkeeper is in sight;
  - the special room (**treasury, armoury, larder, den**) once stepped into;
  - **boss** once sighted, **boss slain** once killed;
  - **portal** and **the relic** once in sight;
  - **hard floor** (floors 7–9's stronghold) and **the bottom** on arrival.
  Worlds saved before the log rebuild it from the floors their run kept (bosses killed before
  then aren't known).
- **Show (UI):** "Floors seen" on the world page (from Home) and in About this world (in game,
  `c`): one line per floor, "3 Maze. shop, larder, boss", the hero's floor marked. Bosses,
  portals, the relic and the bottom in gold.
- **Words:** `src/copy/floor-log-text.ts`.
- Tests: `src/__tests__/floor-log.test.ts`.

## Fun test (for Phil)
1. Open a world's page after a few floors. Does the list tell you what you'd want to know about
   that world at a glance?
2. Is anything missing you'd want on a line (shrine, key, rare item, where the hero died)?
3. Should the list also show on the home rows or live tiles (e.g. just the deepest floor's line)?

## Results
- **Phil, 2026-12-10:** "good. keep it." Verdict: **Keep**.
