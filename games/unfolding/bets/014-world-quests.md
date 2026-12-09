# 014 World quests
Status: Keep · Stream: mechanics (UI to show the quest) · Opened 2026-12-09
Draws on: roguelike-design, "Every run is its own story" and "Decisions under uncertainty".
Grows from [I-10](../IDEAS.md#i-10-world-goals-and-side-quests); builds on bet
[010](010-bosses.md) (bosses) and the Goal descriptor from bet [008](008-world-variables.md).
Later gives portals (bet [005](005-two-worlds-and-a-portal.md)) a reason: bring help to a
world whose hero can't finish its quest.

## Hypothesis
A world that wants something specific (slay a named foe, recover a named relic) reads as its
own story, and asks different things of a hero than "go deep": a fighter suits a Slay world,
a careful explorer a Relic world, a runner a Reach-the-bottom world. That makes fitting heroes
to worlds (the north star) matter more, and gives each run a clear finish line.

## Prior art
- **Angband, Sauron and Morgoth.** The game is won by killing Morgoth on dungeon level 100,
  and Sauron on level 99 must die first. A named foe is the whole goal of the run.
  https://en.wikipedia.org/wiki/Angband_(video_game)
- **Rogue, the Amulet of Yendor.** Fetch the Amulet from the deepest level and climb back to
  the surface with it. The first relic quest. https://en.wikipedia.org/wiki/Rogue_(video_game)
- **NetHack and Brogue, the Amulet again.** NetHack: take the Amulet from Gehennom and
  ascend. Brogue: take it from depth 26 and return to the surface, or go on to depth 40 for
  lumenstones. https://nethackwiki.com/wiki/Amulet_of_Yendor ·
  https://en.wikipedia.org/wiki/Brogue_(video_game)
- **Dungeon Crawl Stone Soup, runes and the Orb.** Collect at least 3 runes from side branches
  to open the Realm of Zot, take the Orb of Zot and escape with it.
  https://en.wikipedia.org/wiki/Dungeon_Crawl_Stone_Soup
- **Diablo (1996), random quests.** Each single-player game uses only some of the quests,
  picked from groups, so two games ask different things of you.
  https://diablo2.diablowiki.net/Diablo_Quests
- **Pixel Dungeon / Shattered Pixel Dungeon, quest-givers** and **Caves of Qud, village
  quests** (side quests, for a later slice): see I-10.

## Built
- **Slice 1** (this PR): the Goal descriptor rolls one of three values, by equal odds, on a
  stream of its own (so a world's other variables roll as before). The Goal decides the
  world's last floor (its Heart) and how the world is won:
  - **Reach the bottom** (last floor 10 to 20): as before, take the Heart's stairs.
  - **Slay the Warden** (last floor 8 to 14): a named boss of the Ruling family ("Gnawbone, the
    Rat King") guards the last stairs. HP ×4 and attack +2 instead of a boss's ×3 and +1, XP
    ×10. Killing it wins the world. The last stairs lead nowhere.
  - **Recover the relic** (last floor 6 to 12): a named relic ("the Ember Crown") lies far from
    the stairs (at least half the floor's longest walk away), with 2 to 3 sleeping foes of the
    Ruling family, 1 floor deeper, around it. Stepping on it wins the world. The last stairs
    lead nowhere.
- Messages: the opening story ends with the quest ("Goal: slay Gnawbone, the Rat King on
  floor 12."); arriving on the quest floor says what waits there; first sight of the relic is
  flashed; the win says what was done, and the run's cause reads "slew … on floor 12" or
  "recovered … on floor 9". Words in `src/theme/world-text.ts` (QUEST_WORDS, QUEST_MESSAGES).
  Numbers in `BALANCE.quests`. Testing override: `goal:slay` (or `relic`, `bottom`).
- **Hooks for the UI stream:** `game.quest()` gives `{ goal, target, depth, line, short,
  done }` (`short` is a chip: "Slay Gnawbone, the Rat King · floor 12"); `GameEvent
  { type: 'quest', step: 'near' | 'seen' | 'done', goal, target, depth }`; `Monster.warden`;
  `Floor.relic` (its tile, null once taken) and `Floor.relicSeen`; `GOAL_WORDS` already feeds
  the world card's Goal row. UI to do: the quest on the world card and the world page (use
  `questLine(goal, questTarget(seed, goal, family), world.heart)`), a quest chip on the map,
  draw the relic on the map and mini map, draw the Warden like a boss with its name, a "Quest"
  alert (Pause/Flag) on `quest` near/seen, and the end screen wording for a quest win.
- **Slice 2 (UI):** the quest shows as a gold line on the world card (World setup, world page)
  and on each home row; a top-bar chip ("⚑ Slay … · floor 12"), lit on the quest's floor (on a
  phone only there); the relic drawn as a gold chalice on the map and mini map once seen; the
  Warden wears the boss crown; the win screen says what was done ("♛ Ines slew Gnawbone, the
  Rat King") and a live tile's last line does too; a **Quest** alert (Pause in Hands-on and
  Balanced, Flag in Hands-off) on reaching the quest's floor and on first sight of the relic.
- **AI:** the explorer always fights the Warden (Speed potion as it closes in), walks to the
  relic once the floor is explored, and never runs for a quest floor's stairs.
- Bot probe (`npx vite-node tools/quest-probe.ts 30`, 30 worlds per Goal, full runs):

  | Goal | Won | Died on the quest floor | Last floor (avg) | Turns to win (avg) |
  |---|---|---|---|---|
  | Reach the bottom | 23 / 30 | – | 15.3 | 3810 |
  | Slay the Warden | 24 / 30 | 4 | 11.4 | 2678 |
  | Recover the relic | 29 / 30 | 1 | 9.6 | 2157 |

  Relic worlds look easy for the bot, which knows where the relic is; a person has to find it.

## Fun test
- Did the quest change how you played or watched the world (fight more, explore more, rush)?
- Did winning a Slay or Relic world feel like an ending worth more than reaching a floor?
- Would you pick a different hero for a Slay world than for a Relic world?

## Next slices (proposed)
- Carry the relic back up to floor 1 (Rogue's way), so the win has a tense return trip.
- Side quests from someone met on a floor (I-10), with a choice of reward.
- A quest the home hero can't finish is what portals (bet 005) bring help for.

## Results
- Phil (2026-12-09): "14 is a keep."
- Bot probe numbers: see Built.

## Verdict
**Keep** (Phil, 2026-12-09). Goals stay in the world model; DESIGN.md already describes them.
UI to show the quest is still to build (hooks under Built); next slices above are candidates.
