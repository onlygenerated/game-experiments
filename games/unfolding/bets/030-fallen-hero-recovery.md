# 030 Recover a fallen hero's things
Status: Open · Stream: mechanics (drop, rejoin, looters, AI), UI (send a hero in, draw the pile and looters), copy (words) · Opened 2026-12-10
Grows from [I-37](../IDEAS.md#i-37-recover-a-fallen-heros-things). Builds on bet
[005](005-two-worlds-and-a-portal.md) (a fallen world waits for a visitor),
[025](025-world-unlocks-and-hero-reuse.md) (a winner brings one thing home) and
[029](029-shared-depot.md) (the depot).

## Hypothesis
If a fallen hero's things stay where they fell, and a looter may get there first, a fall stops
being only a loss: it gives the next hero a reason to go into that world, a prize to reach and a
race to win. A strong hero who falls deep leaves the best pile.

## Prior art
- **Dark Souls, bloodstains.** You drop your souls where you die; reach the spot to get them
  back, die first and they are gone. https://darksouls.fandom.com/wiki/Bloodstain
- **Diablo II, corpse runs.** Your gear stays on your corpse; you walk back to fetch it.
- **NetHack, bones.** A dead character's level, ghost and things can turn up in a later game;
  many monsters pick items up off the floor. https://nethackwiki.com/wiki/Bones
- **Shiren the Wanderer, rescue.** Another player goes to the floor where you fell to revive
  you. https://mysterydungeonwiki.com/wiki/Shiren:Rescue_Mechanics
- **Brogue, monkeys,** and **Shattered Pixel Dungeon, thieves.** They steal an item and run;
  it drops when they die.
- **Darkest Dungeon.** A dead hero's trinkets can turn up in the expedition's loot (from memory).

## Built
**Slice 1 (mechanics, `src/engine/rescue.ts`, `game.ts`):**
- When a hero falls in a world of variables, everything they carried (wielded, worn, slung, the
  pack, and their gold as one pile) drops on the tile where they fell, each thing tagged with
  their name (`Item.fallen`). A thing taken from the depot loses its depot tag: it belongs to
  the world now. The grave keeps only the epitaph.
- `Game.rejoin(world, fallenRun)`: a new hero sets off into a world whose last hero fell. They
  start on floor 1, with every floor as the last hero left it (dead foes stay dead, the pile
  where it fell). `run.recover` says who fell and on which floor; arriving there says so. The
  story card names who fell and where. A portal visitor arriving in such a world before the new
  hero sets off keeps those floors too.
- Picking up a fallen hero's thing says whose it was ("You take up Ines's Short sword") and it
  is the new hero's to use. Only a winner's one pick comes home, as before.
- **Looters** (`RESCUE` in rescue.ts): 25% of rats and goblins (never bosses, archers or the
  hunter), tagged when a floor is made. A looter not fighting the hero walks to the nearest thing
  within 8 tiles by path (a fallen hero's things from 12, and those first), picks it up, and
  carries up to 4. When it dies, everything it carried drops. Its name reads "looting rat".
- The roster keeps the fallen hero fallen once another hero rejoins (`run.recover.heroId`).
- AI: a rescuer on the fall floor goes for the pile, and after a looter seen carrying some of
  it. It explores the floors on the way down as usual (diving straight there got level-1
  rescuers killed).
- Words: `src/copy/rescue-text.ts`. Tests: `src/__tests__/rescue.test.ts`.
- **Hooks for the UI (slice 2):** `Game.rejoin`; `run.recover`; `Item.fallen`;
  `Monster.looter`, `Monster.loot`; `fallenItems(run)`, `lootersWithFallen(run)`,
  `fallenLeft(run)` (things still out there, on any floor).

**Slice 2 (UI, copy):**
- A fallen world's page has **Send a hero** with a line saying who fell on which floor. It syncs
  the roster, rejoins the world (`ManyWorlds.rejoin`) and opens the usual setup (World, Hero,
  Habits), where you pick any free hero. A portal visitor can still step in instead.
- On the map a fallen hero's things sit on a violet ring; a looter carrying something has a
  small sack at its shoulder (violet when some of it was the fallen hero's).
- Words: `RESCUE_SCREEN` in `src/copy/rescue-text.ts`; GLOSSARY.md has "looter" and "Send a hero".
- Not yet: the pile on the mini map, a "things still out there" count on the home row.

## Fun test (for Phil)
1. When a strong hero falls, do you want to send someone in after their things?
2. Does racing a looter to the pile (or hunting the one that got it) feel like a good chase or a
   chore?
3. Is starting the rescuer on floor 1 right, or should they start nearer the fall (the portal
   floor, or the floor above it)?

## Results
*(Phil's play notes go here first.)*
