# 004 Characters that fit (or don't fit) worlds
Status: Closed 2026-12-08, Reshape into 005 · Stream: mechanics (characters), then UI (picker) · Opened 2026-12-07
Draws on: roguelike-design, "Builds and synergies", "Variety from combinations, not volume".
Needs 003.

## Hypothesis
Characters with different base abilities make each world's rules a puzzle: the same world is
easy for one and brutal for another, and spotting a good match feels clever.

## Smallest build
- Mechanics: four starting characters, each a stat spread plus one or two traits that read
  rules differently. Examples to start from: a heavy fighter (strong, slow, thrives when Weight is
  low), a lamplighter (sees far, thrives under Darkness), a forager (thrives under Hunger), a
  scholar (mana, thrives under Arcana). The player's stats (STR, AGI, VIT) already exist.
- UI: pick a character at the start, with a one-line "good here / bad here" against this world's
  rules.

## Refinement from 003 (Phil, 2026-12-07)
"Maybe it would help to have the player tune the play style of the AI for this character after
the world is generated, so they can make a decision based on the world." So the player's
choice after reading the opening card is twofold: which character, and how that character
plays here. The parked Orders (`ExplorerOpts` on the explorer bot, editor in
`src/sim/orders-ui.ts`) are the existing code for play style; this would bring them back per
character, set after seeing the world. Smallest form: two or three plain style choices
(e.g. cautious / balanced / greedy) on the opening card, not the full Orders list.

## Fun test
- Same seed, two characters: did they feel like different games?
- Did the fit hint change which character you picked?
- Was there a moment where the character and the world clicked?

## Prior art
- **Darkest Dungeon, regional quirks.** Heroes carry quirks that only matter in one region: Ruins
  Tactician (+15% damage in the Ruins), Weald Explorer (+20% scouting in the Weald), and negative
  ones too. Picking who goes where is a fit puzzle.
  https://www.gamepressure.com/darkestdungeon/positive/z4842f
- **Dungeon Crawl Stone Soup, species and backgrounds.** Each species has aptitudes that make some
  backgrounds and play styles easy and others hard; players treat the pairing as the first big
  choice. https://en.wikipedia.org/wiki/Dungeon_Crawl_Stone_Soup
- **Rogue Legacy, heirs with traits.** After each death you pick one of three heirs, each with a
  class and random traits (some odd, some helpful) that change how the castle plays.
  https://en.wikipedia.org/wiki/Rogue_Legacy
- **Dicey Dungeons, characters.** Six characters each bend the same dice rules differently (the
  Witch casts from a spellbook, the Robot rolls for a jackpot).
  https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/DiceyDungeons

- **Final Fantasy XII, gambits.** Each party member runs on if/then rules you write and can
  rewrite between fights. https://en.wikipedia.org/wiki/Final_Fantasy_XII
- **Dragon Age: Origins, tactics.** Each companion has a list of condition/action tactic slots
  and preset behaviours (e.g. defender, healer), set per character.
  https://dragonage.fandom.com/wiki/Tactics
- **Football Manager, tactics per opponent.** You pick a formation and team instructions after
  seeing the next opponent, then watch the match play out.
  https://www.footballmanager.com/

## Built (2026-12-07)
- **Four characters** (`src/rules/characters.ts`, words in `src/theme/characters-text.ts`), 10 stat
  points each (the old hero had 9):
  - Fighter, STR 5 / AGI 2 / VIT 3: heavy gear fits; +1 damage with a weapon under Durability.
    Under Darkness: no sneaking, sight -1. Under Hunger: hungry half again as fast.
  - Lamplighter, STR 2 / AGI 5 / VIT 3: under Darkness, sight +2 and better sneaking. Weak STR
    for Weight.
  - Forager, STR 3 / AGI 3 / VIT 4: under Hunger, hungers half as fast and regenerates twice as
    often. Under Arcana, 2 less max HP.
  - Scholar, STR 2 / AGI 4 / VIT 4: under Arcana, half again the mana and half the HP cost.
    Dislikes Weight and Peril at 3+.
- **Fit badge** per character (Good fit / Mixed / Hard here) from this world's levels: a liked
  rule helps more at 3 or more and is a loss when absent; a disliked rule hurts at 3 or more. The
  picked character lists its reasons.
- **Play style** for Watch: Cautious (heals below 60%, runs for the stairs below 35% with
  nothing to drink), Balanced (the explorer bot as before), Bold (heals below 25%, dives from
  depth 3). Presets of the parked Orders (`STYLE_ORDERS` in `src/sim/batch.ts`).
- **Opening card, three screens** (Phil, 2026-12-08): World (the rulebook), then Character,
  then Behaviour, with Back / Next and step tabs to jump between them. Every heir opens on it.
  Behaviour starts from a preset and shows every Order as a notched slider (same look as the
  rule sliders; the tick is Balanced's value) or a row of choices; settings that can't matter
  in this world (Hunger, Commerce, shrines) are hidden. Watch plays by these Orders.

## Results
**Bot probe (2026-12-07)**, not play: 24 new worlds, each character played 3 times by the
explorer bot (Balanced), mean depth reached (Heart ends a run). Averages: plain hero 13.1,
Fighter 12.6, Forager 12.4, Scholar 12.1, Lamplighter 11.9, so no character dominates. In many
worlds all four reach the Heart and tie; where they differ the spread is large (one world:
Fighter 17, the other three about 9; another: Forager and plain 13, Lamplighter 2). The
best-fit character landed in the top half in 16 of 24 worlds (about 12 by chance), so the
badge points the right way but is a hint, not a guarantee. Raising each character's best stat
at every level-up did much worse than random spreading, so the AI keeps spreading.

Fun test still to run by hand: same seed, two characters; did the badge change the pick?

**Phil, 2026-12-08:** "I didn't like the idea of re-playing the same world with different
characters, so I dropped that heir functionality already. In the future I do think it will be
interesting to allow portals for one character to visit and play in another world. I imagine
the character in one world may not be a good enough fit to finish the level, or accomplish a
quest, so they need to keep the world open for other characters to come and visit to
contribute a part or complete the world or the quest."

## Verdict
**Reshape into [005](005-two-worlds-and-a-portal.md)** (from Phil's notes, 2026-12-08). Kept in
the game: the four characters, fit badges and play styles (Behaviour screen). Dropped: replaying
one world with different characters (heirs are gone; one hero per world). Learned: fit matters
less as "pick the right character for this world" than as "this world needs help from someone
who fits it better", which is a portal question. See also [I-02](../IDEAS.md).
