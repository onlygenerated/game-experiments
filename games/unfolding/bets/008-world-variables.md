# 008 World variables
Status: Open · Stream: mechanics (world model, potions), UI (world card), other (this doc) · Opened 2026-12-08
Draws on: roguelike-design (worlds that read as different at a glance). Replaces the 13 rules
that came from the "rules arrive one by one" premise (see [DECISIONS.md](../DECISIONS.md),
2026-12-08).

## Hypothesis
Worlds described the way a generic roguelike would describe them (how crowded, how tough, how
dark, what you find) read more clearly and feel more different than worlds described by
rules that switch on and off. A few descriptors you can see before the run (Setting, Ruling
family, Layout) set the world's tilt, and its numbers roll around that tilt, so a world's name
predicts its numbers without fixing them.

Full spec and the longer list this was cut from: https://claude.ai/artifact/NccFcvUrupELDiamws622m

## The first cut
- **Three kinds of variable.** *Descriptors* (categories you'd guess the moment the run starts;
  shown before the run; they tilt the scales), *scales* (0–100, rolled around 50 plus the
  tilts, kept between 10 and 90 before the roll), *flags* (rare twists no scale can express).
- **Descriptors:** Setting (Caves, Crypt, Fortress, Mines, Sewers), Ruling family (the four
  monsters we have: rats, bats, goblins, slimes), Layout (Rooms and corridors, Caverns, Maze).
  Each value tilts 2 to 4 scales by 10 to 25. Goal is fixed at "Reach the bottom" for now.
- **12 scales:** Density, Toughness, Ramp, Aggression (monsters); Abundance, Weapons, Armour,
  Potions, Food (items: total, then the mix); Appetite (hunger clock), Light, Growth. 50 is
  today's game, so the golden tests hold.
- **Potions, a new system:** five types from NetHack's list, each with its own share scale,
  labelled and drink-only: Healing (40% of max HP), Speed (two actions a turn for 20 turns),
  Detection (every monster on the floor shown for 50 turns), Juice (30% of the hunger bar),
  Experience (enough XP for the next level).
- **Flags (later slice):** Hunted (one unique monster follows you down), Locked stairs (a key on
  the floor opens the way down).
- **Shown:** every scale, for this first test. Hiding and discovering them comes later.
- **Characters** are re-pointed at the new scales (for example, the Lamplighter likes low
  Light), or replaced with new ones if that reads better.
- **Old worlds** are dropped: saved worlds from before this bet are discarded, no migration.

Not now: potion identification, throwing (wanted later; Sleeping comes back with it), optional
systems (stealth, morale, elements and so on), hiding scales.

## Prior art
- **Cataclysm: Dark Days Ahead, world options.** Monster, item and NPC spawn density (each
  ×1.00 by default) and a monster evolution factor, set per world.
  https://srgnis.github.io/cdda-wiki/cdda_wiki/Options.html
- **Dwarf Fortress, advanced world generation.** Savagery, mineral scarcity, numbers of
  megabeasts and titans, cavern openness and passage density.
  https://dwarffortresswiki.org/index.php/DF2014:Advanced_world_generation
- **Dungeon Crawl Stone Soup, branches.** Themed parts of the dungeon (Orcish Mines, Lair,
  Spider Nest, Slime Pits, Swamp), each with its own monsters and layout.
  https://en.wikipedia.org/wiki/Dungeon_Crawl
- **Spelunky HD, level feelings.** A line on entry announces a special level type ("I can't
  see a thing!" for a dark level). https://spelunky.fandom.com/wiki/Level_Feeling/HD
- **Path of Exile, map modifiers.** Each modifier changes one thing ("Area has patches of
  Burning Ground") and adds item rarity and pack size. https://poedb.tw/us/Burning_Ground
- **NetHack, potions.** 26 types, each with its own generation chance (healing 11.5%; speed,
  monster detection, fruit juice and sleeping 4% each); appearances shuffled every game.
  https://nethackwiki.com/wiki/Potion

## Built
- **Slice 1, docs** (this PR): this file, the PLAN.md line, the DECISIONS.md entry.
- **Slice 2, world model** (mechanics): descriptors, tilts, 12 scales from the seed, driving
  today's dial and almanac call sites; characters re-pointed; old worlds dropped.
- **Slice 3, potions** (mechanics): five types, share scales, the AI learns when to drink.
- **Slice 4, world card** (UI): descriptors up front, only outlier scales (under 25 or over
  75) in the summary, an arrow that expands all of them with big icons; Create goes straight
  to setup. Can run alongside slice 3.
- **Later:** flags Hunted and Locked stairs.

## Fun test
- Looking at a world's card, can you guess how the run will feel, and were you right?
- Do two worlds with the same Setting still feel different?
- Which scales did you notice in play, and which made no difference?

## Results

## Verdict
