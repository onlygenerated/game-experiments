# 028 A pool of offered worlds, at difficulties around the party
Status: Open · Stream: mechanics (pool, difficulty, XP curve), UI (offer board on home), copy (words), story (offer prose) · Opened 2026-12-10
Grows from [I-36](../IDEAS.md#i-36-a-pool-of-offered-worlds) and
[I-28](../IDEAS.md#i-28-world-difficulty-tiers-and-a-steeper-xp-curve), and the 2026-12-10
decision "worlds come from a pool" (DECISIONS.md). Phil: "the worlds are randomly presented to
the user as options to explore from a pool. they should be a mix of varied difficulties,
centered around the average experience of the party. completing worlds and quests unlock
opportunities to explore new worlds that get added to the pool."

## Hypothesis
If new worlds arrive as a few offers at different difficulties, centred on how strong your
heroes are, and a hero needs harder worlds to keep levelling, then choosing a world becomes a
real choice (who is ready for what), and winning feels like it opens the map.

## Prior art
- **Path of Exile** — the Atlas: you pick from the maps you have, finishing maps opens new
  ones, and map tiers climb with your character. https://maxroll.gg/poe/getting-started/unlocking-new-maps
- **Darkest Dungeon** — a board of expeditions at set lengths and levels; heroes far above a
  dungeon's level won't go. https://darkestdungeon.wiki.gg/wiki/Expedition
- **Monster Hunter** — a quest board ranked by difficulty; key quests open the next rank.
- **Diablo II** — Normal, Nightmare, Hell; and XP from monsters far below your level drops
  off, so you move on.
- **Hades** — a choice of doors at the end of every room.

## Built
**Slice 1 (mechanics):**
- **Difficulty** is a plain number, the hero level a world suits (1 = today's game). Each step
  above 1 makes every foe one floor deeper (more HP and attack, worth more XP); bosses and the
  hard step stack on top. `WorldModel.difficulty`, `createWorld(seed, { difficulty })`,
  `?almanac=difficulty:4`; `deeperFor()` and `POOL.floorsPerStep` in `src/engine/pool.ts`.
- **Steeper XP curve:** level L → L+1 costs 6 × L^2.3 XP (was L^1.65), and a foe below the
  hero's level gives 20% less XP per level between, down to 20% (`outlevelled()` in
  `src/engine/game.ts`; `BALANCE.growth`). Foes now carry their level (`Monster.lvl`).
- **The pool** (`src/engine/pool.ts`, saved per browser): a board of offers, each a seed and a
  difficulty. A first visit gets 3, spread around the party's level (+0, +1, −1, +2, shuffled;
  never below 1). Taking one removes it. A world taken from the board adds 2 new offers when
  won (its quest done) and 1 when it ends any other way; the board never drops below 1 or
  passes 5. Party level = the rounded average level of every living hero (`partyLevel()`).
- Tests: `src/__tests__/pool.test.ts`. Probe: `tools/pool-probe.ts`.

**Probe** (explorer bot, 16 heroes each; a level-L hero grown in a difficulty-1 world, bringing
their level, stats and best item): won / levels gained.

| Hero | D1 | D3 | D5 | D7 | D9 |
|---|---|---|---|---|---|
| L1 | 13/16, +6.8 | 8/16, +6.0 | | | |
| L3 | 11/16, +4.6 | 10/16, +5.0 | 10/16, +5.2 | | |
| L5 | 6/13, +2.8 | 7/13, +3.7 | 7/13, +3.9 | 5/13, +3.7 | |
| L7 | 8/9, +2.4 | | 7/9, +2.9 | 7/9, +3.7 | 5/9, +2.9 |

A fresh hero now wins a world at about level 8.7 (was 12.5). An easy world still gets won but
pays a seasoned hero fewer levels; a world of their own level pays the most.

**Slice 2 (UI, copy):** home's "Create a new world" is gone. A **Worlds on offer** section
shows each offer as a card: its difficulty number, who offers it (the bet 026 teller), Setting ·
Ruling family and the teller's first line, with "Your heroes: level N" beside the heading. Tap
one to hear the whole offer on the World step, which now shows the difficulty ("Difficulty 3:
suits a level-3 hero. Foes start 2 floors stronger."); **Back to offers** leaves it on the board
(no world made), **Take this world** keeps it and takes it off the board. No Reroll. Testing URLs
(`?seed=`, `?almanac=`, `?rulebook=`) keep the old Create button with Reroll. Words:
`src/copy/pool-text.ts`; UI: `src/ui/dashboard.ts` (`buildOffers`, `dash-offer`),
`src/ui/opening.ts`, `ManyWorlds.offers()/partyLevel()/takeOffer()`; styles in
`src/styles/dashboard.css`. Smoke test checks the board, Back and Take.

## Fun test (for Phil)
1. With three offers on home, do you weigh which hero suits which, or just take the top one?
2. Does a world of your hero's level feel right, too easy or too hard?
3. Does winning feel like it opens more of the map (two new offers)?

## Results
*(Phil's play notes go here first.)*
