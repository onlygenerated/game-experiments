# 029 A shared depot
Status: Open · Stream: mechanics (depot, taking and banking), UI (Depot page, take at world start), copy (words) · Opened 2026-12-10
Grows from [I-32](../IDEAS.md#i-32-a-shared-depot-and-mining-worlds-for-items), with
[I-33](../IDEAS.md#i-33-carry-back-one-item-more-as-heroes-grow) (one item home) already built
in bet [025](025-world-unlocks-and-hero-reuse.md). Crafting at the depot
([I-34](../IDEAS.md#i-34-crafting-at-the-depot)) is a later bet. Phil: "one shared depot for all
heroes to share items with each other between runs. One of the core game loops would be using
heroes to 'mine' worlds for items to reuse later."

## Hypothesis
If what a winner brings home goes into one depot that every hero can draw from, a world becomes
a place you send a hero to fetch something, and picking who goes where (and what they take)
becomes a plan: one hero mines a world for a good blade, the next hero carries it somewhere
harder.

## Prior art
- **Diablo II: Resurrected, shared stash.** Tabs of the stash are shared by all of a player's
  characters, so one character drops gear in and another takes it out; it replaced "mule"
  characters. https://www.gamespot.com/articles/diablo-2-resurrected-is-getting-a-bigger-shared-stash-and-visual-tweaks-thanks-to-alpha-feedback/1100-6493887/
- **Moonlighter.** By night the hero delves for loot and carries home what a small backpack
  holds; by day it is sold in the shop or crafted into gear, then the hero delves again.
  https://www.pcgamer.com/moonlighter-review
- **Darkest Dungeon.** Trinkets not worn sit in one pool for the whole roster; any hero can
  equip them before the next expedition. https://darkestdungeon.wiki.gg/wiki/Trinkets
- **Pokémon Mystery Dungeon.** Storage in town holds items between dungeon runs, apart from the
  small bag you take in.

## Built
**Slice 1 (mechanics, `src/engine/depot.ts`):**
- One depot per browser (`unfolding.depot.v1`). Each entry is a thing, who brought it home and
  the world they won (kept for crafting later).
- A winner's one thing (CARRY, bet 025) goes into the depot as they come home. Changing the pick
  on the win screen or hero page swaps it in the depot, until any hero takes it out.
- Before a hero sets off, they can take up to `DEPOT.take(level)` things (1 for now) from the
  depot. A returning hero takes back their own thing by default, if it is still there.
- Taking is a hold until the hero sets off: switching heroes, backing out or forgetting the world
  puts it back. Once they set off it is theirs: lost if they fall (since bet [030](030-fallen-hero-recovery.md): dropped where they fell, for another hero to use in that world), and only a winner's pick comes
  home again. Winners from before the depot bank their pick on the next load.
- Start over empties the depot.
- Tests: `src/__tests__/depot.test.ts`.

**Slice 2 (UI, copy):**
- Home has a **Depot** button beside Heroes. The page lists everything in the depot, newest
  first, with who brought it home and the world they won; a thing a hero has picked but not
  set off with says so.
- The Hero step has **Take from the depot** under the hero's details: tap a thing to take it,
  tap again to put it back; once the hero carries their limit the rest grey out. A returning
  hero starts with their own thing picked.
- The win screen and hero page's "Bring one thing home" now say it goes into the depot, and
  lock once a hero has taken it.
- Words: `src/copy/depot-text.ts`; GLOSSARY.md has "depot".

**Fix (2026-12-11, BACKLOG B-14):** real wins never reached the roster (the won run was cleared on save before any sync), so nothing was banked. `Roster.comeHome` now stamps the win first.

## Fun test (for Phil)
1. Do you start sending heroes to worlds to fetch something for another hero?
2. Is one thing out and one thing in the right size, or does the depot fill up or run dry?
3. Does losing a depot item when a hero falls feel like a fair risk or a punishment?

## Results
*(Phil's play notes go here first.)*
