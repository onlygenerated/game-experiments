# 004 Characters that fit (or don't fit) worlds
Status: Proposed · Stream: mechanics (characters), then UI (picker) · Opened 2026-12-07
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

## Results

## Verdict
