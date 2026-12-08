# 008 World variables
Status: Keep suggested 2026-12-08 (Phil to confirm) · Stream: mechanics (world model, potions), UI (world card), other (this doc) · Opened 2026-12-08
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
- **Slice 1, docs** ([PR 42](https://github.com/onlygenerated/game-experiments/pull/42)): this file, the PLAN.md line, the DECISIONS.md entry.
- **Slice 2, world model** ([PR 43](https://github.com/onlygenerated/game-experiments/pull/43)): built.
  `src/rules/world-model.ts` rolls the descriptors, tilts (centre kept in 10–90, spread ±35 on
  three dice), the 12 scales and the family and potion shares from the seed. `dial()` returns
  level 2's row with the scales' numbers in it; `almanacOf()` gives the item and foe mix; every
  rule is on at level 2 with no hidden variants. What each scale moves at 0 / 50 / 100 is in
  `SCALE_EFFECT` (e.g. Light: sight 2 / 5 / 9; Density: foes ×0.5 / ×1 / ×2). Characters' likes
  and dislikes are scales (Lamplighter: low Light; Scholar: high Potions, potions heal ×1.5).
  Old saves dropped (storage v2). `?rulebook=1` keeps the old 13-rule world; testing overrides
  in `?almanac=light:10,setting:crypt,family:goblin`. The UI reads `worldCard()` in
  `src/theme/world-text.ts`. Not built: Maze layout (Rooms and Caverns only); flags roll at
  odds 0 until slice 5.
- **Slice 3, potions** (PR B, mechanics): built. Each potion is one of five labelled types,
  picked by the world's potion shares (a share of 0 never appears). Healing restores 40% of max
  HP but never less than the old flat 8 (so early on it heals as before); Speed gives two
  actions per turn for 20 turns; Detection shows every monster on the floor for 50 turns; Juice
  fills 30% of the hunger bar; Experience gives the next level (numbers in `BALANCE.potions`).
  The AI drinks Healing as before, Juice when hungry with no food, Speed when two or more foes
  are within 4 tiles (or one is adjacent and it is below 70% HP), Detection once per floor when
  no foe is in sight, and Experience in any quiet moment. Foes only drink Healing.
- **Slice 4, world card** (UI): descriptors up front, only outlier scales (under 25 or over
  75) in the summary, an arrow that expands all of them with big icons; Create goes straight
  to setup. Can run alongside slice 3.
- **Slice 5, flags and Maze** (mechanics): built. Each flag rolls in about one world in eight
  (at most one per world; `BALANCE.flags`). *Locked stairs:* every floor (except the Heart's)
  has a key on an open tile well away from the stairs; the way down won't open until you step
  on it; the AI fetches it before heading down. *Hunted:* from floor 2, 25 turns after you
  arrive, a monster of the ruling family made 2 floors deeper with HP ×2 comes down the stairs
  after you, already aware; it keeps its wounds from floor to floor and stays dead once killed
  (XP ×5). *Maze* (one world in five): a grown maze of one-tile corridors with some dead ends
  knocked into loops and four 3×3 chambers; tilts Light −5, Density −10, Aggression −5. The map
  doesn't draw the key or mark the hunter yet (UI).

## Fun test
- Looking at a world's card, can you guess how the run will feel, and were you right?
- Do two worlds with the same Setting still feel different?
- Which scales did you notice in play, and which made no difference?

## Results
**Phil, 2026-12-08:** "This is the first time I actually felt like playing the game myself, so
that's great. I very much like the maze level type." He wants more varieties of floor type,
varying from floor to floor with odds tilted by the world's descriptors, like potion shares:
"a maze shouldn't be a flag, it should be just one type of floor with varying probability."
Filed as [I-07 Floor types that vary by floor](../IDEAS.md).

## Verdict
**Keep** (suggested from Phil's notes, 2026-12-08; Phil to confirm). World variables replace
the 13 rules. Learned: the first version Phil wanted to play himself; Maze is a favourite, and
floor variety is the next lever (I-07).
