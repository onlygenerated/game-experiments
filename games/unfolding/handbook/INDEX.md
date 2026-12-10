# Unfolding handbook: every system and number, for offline planning

Everything the game is made of today, as plain tables you can edit in place. Written
2026-12-10 from the **code on main** (after PR 139), not from older docs: where they disagree,
the code is what's here and the disagreement is listed under "Mismatches" below.

Named "handbook" so it isn't confused with `docs/reference/` (your genre and taste guides).

## How to use it

1. Play. Then open these files and change what you want: edit a number where it stands, or
   write in the **Phil's changes / notes** column (every table has one). Add rows for new
   things, strike out rows you want gone, write questions anywhere.
2. Commit your edits (on GitHub: the pencil icon on any file, then "Commit changes", on a new
   branch or straight to main), or send the edited files.
3. Tell the coordinator "handbook edits are in". A thread reads the diff, groups the changes
   into small PRs by stream (mechanics, UI, copy, story), checks how other games solved
   anything tricky, and plans the order with you before building.

Conventions: plain numbers (×1.5, +2, 30%), classic dungeon words, "floor" for dungeon level,
"level" for hero level only. Where a value is a formula, the formula is given.

## Files

| File | What's in it |
|---|---|
| [01-worlds.md](01-worlds.md) | Settings, Ruling families, Goals, the 13 scales (0/50/100 numbers), shares, flags, hidden scales and how they're learned, difficulty, the engine rules underneath and the parked 20-rule dial catalogue |
| [02-heroes.md](02-heroes.md) | Races, characters (traits, likes, dislikes), skill flags and boss wards, abilities, starting numbers for all 16 race × character pairs, levelling up |
| [03-items.md](03-items.md) | Weapons, armour, Masterwork, enchantments, curses, launchers, staffs, throwing, scrolls, potions and buffs, food, gold, loot per floor, drops, merchant prices |
| [04-monsters.md](04-monsters.md) | The four families, growth with depth (table by floor), counts, which families appear when, archers, bosses, the Warden, the hard step, hunter and guards, noticing and losing you |
| [05-floors.md](05-floors.md) | Floor types, what each floor holds and in what order, special rooms, depth landmarks, portals |
| [06-combat-growth.md](06-combat-growth.md) | Hero number formulas, your blow and a monster's blow step by step, XP table to level 16, hunger and healing, durability, elements |
| [07-meta.md](07-meta.md) | World pool and offers, unlock track, roster and what winners bring home, depot, live worlds and speeds, alerts and presets |
| [08-synergies.md](08-synergies.md) | The eight named pairs and their numbers |
| [09-ai.md](09-ai.md) | Behaviour styles and Orders, and every decision the AI makes on its own |
| [10-ideas-and-questions.md](10-ideas-and-questions.md) | Ideas not built yet (I-ids), bets waiting for your verdict, open questions, open bugs |

## Mismatches found (code wins; nothing was changed)

| # | What the docs say | What the code does | Phil's call |
|---|---|---|---|
| M-01 | DESIGN.md §2–4: worlds roll rule levels 0–4 with 2–3 optional rules absent; Create button; fit badges; speeds 1×–10×; "Lamplighter"; Scholar thrives under Arcana and dislikes Weight and Peril | Every new world is a world of variables with all 13 rules at level 2, moved by 13 scales; worlds come from the offer pool; no fit badges; speeds 2×–16×; the Rogue (code id still `lamplighter`); Scholar likes Potions, dislikes Toughness and Density. DESIGN.md needs a refresh | |
| M-02 | DESIGN.md §6: the AI is in `src/sim/batch.ts` | Orders and styles are there; the AI's decisions are in `src/__tests__/bot.ts` | |
| M-03 | Arcana and Commerce were "optional rules" | Both are always on: every hero has −4 max HP and a mana pool (Cleave, Mend); every floor has a merchant, which also removes 1 potion per floor | |
| M-04 | A world's Ruling family has +40 share, so "most monsters are that family" reads naturally | Goblins only appear from floor 4 and slimes from floor 5, whatever the share. A Goblin- or Slime-ruled world shows few of its family before then (bosses, dens, the hunter and the hard step excepted) | |
| M-05 | Difficulty "makes foes a floor deeper" | True for HP, attack and XP, but which families appear, how many there are and item quality still follow the real floor | |
| M-06 | Goblin archers from floor 2 | Goblins don't normally appear before floor 4, so archers rarely show before then | |
| M-07 | `BALANCE` reads as "every tuning number" | Many of its numbers drive only parked systems (Means of Harm, Shape of Space, Flow of Time, Ages, shrines). Newer bets keep their numbers in their own files (enchantments.ts, ranged.ts, throwing.ts, scrolls.ts, buffs.ts, synergies.ts, gates.ts, flags.ts, pool.ts, unlocks.ts, depot.ts) | |

## Where the numbers live in code

Each handbook file names its source files at the top. The main ones:
`src/engine/balance.ts`, `src/rules/world-model.ts`, `src/rules/dials.ts`,
`src/rules/characters.ts`, `src/rules/races.ts`, `src/engine/content.ts`, and one file per
recent bet in `src/engine/`. Player-facing words are in `src/copy/`, story prose in `src/story/`.

Keep this handbook current: a PR that changes a number here should change it here too.
