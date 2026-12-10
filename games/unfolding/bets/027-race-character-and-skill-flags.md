# 027 Race, character and skill flags
Status: Open · Stream: mechanics (races, flags, boss wards), UI (Hero step, Heroes page), copy (words) · Opened 2026-12-10
Grows from [I-16](../IDEAS.md#i-16-race-stats-and-class-stats) (race and class stats) and
[I-31](../IDEAS.md#i-31-gear-only-some-heroes-can-use-skill-flags) (gear only some heroes can use).
Phil: "work on class and race related features." Design doc:
https://claude.ai/artifact/LPJMC7J4YK2ptirktXCzA5

## Hypothesis
If a hero is a race (the body) plus a character (the training), and each character carries a
skill flag that a few strong items and each world's hard-step boss want, then raising more than
one hero pays off: your strongest hero can still try, but the hero with the right flag, levelled
up in an easier world, gets through more easily.

## Prior art
See I-16 and I-31 in IDEAS.md (Angband, Dungeon Crawl Stone Soup, Caves of Qud, D&D 2024,
Darkest Dungeon, Diablo II, Wizardry, Pokémon HMs, The Lost Vikings). Lessons taken: keep
flagged gear a small share of finds (Diablo II, Darkest Dungeon), keep a flagged gate beatable
without the flag (Pokémon's HMs were felt as a chore), make sending the right hero a choice.

## Plan (slices)
1. **Races** (built, below).
2. **Skill flags on gear** (built, below). Phil approved the design 2026-12-10, with flags
   from the character only and soft gates.
3. **Boss wards** (built, below).
4. **Character abilities** (built, below), from the doc's suggestions. The Rogue's "spots a
   ward from further away" became the locked vault, since the world card now names the ward.
5. Later: a hero learns a second flag from a win.
4. Later: a hero learns a second flag from a win. Character abilities: the Scholar already
   reads a world's least-known scale on arrival (bet 026, PR 129).

## Built
- **Slice 1, races (mechanics, `src/rules/races.ts`):** Human, Dwarf, Elf, Halfling. A race
  gives 7 stat points and a body trait; the character adds its 3 on top (stats are the
  character's own numbers shifted by the race's difference from Human), so every hero still has
  10. Human plus a character is that character's old numbers. Body traits: Human max HP +3,
  Dwarf defense +1, Elf sight +1, Halfling hunger ×0.75 and foes hit 10% less often. A hero
  with no race (the simulator, old saves, the plain hero) plays exactly as before.
- **Roster:** heroes carry a race; the four starters and each recruit get one at random; heroes
  from before races are Human.
- **UI:** the Hero step has a Race row for a new hero and shows "Dwarf Fighter · STR 6 · AGI 1 ·
  VIT 3" with both traits; roster chips, the Heroes page, the hero page, home's hero line and the
  play screen title say race and character.
- **Words:** `src/copy/race-text.ts`.
- Tests: `src/__tests__/races.test.ts`. Not yet probed with the bot for balance.

- **Slice 2, skill flags (mechanics, `src/engine/flags.ts`):** each character has one flag:
  Fighter Heavy arms, Rogue Locks, Forager Wildcraft, Scholar Runes. In worlds of variables,
  from floor 2, 10% of weapons, armour, bows and staffs need a flag (never a Masterwork or a
  portal gift) and get +2 attack or defense. Weapons need Heavy arms ("Great …") or Locks
  ("Fine …"); armour Heavy arms ("Plated …") or Wildcraft ("Woodland …"); bows Wildcraft
  ("Hunting …"); staffs Runes ("Rune …"). Anyone can carry one; equipping it without the flag
  fails with a log line. Its own RNG draw, so worlds roll everything else as before.
- **UI:** the pack says "Needs Runes" (Equip greyed out) or "Runes (yours)"; the Hero step and
  hero page say "Skill: Heavy arms (great weapons and plated armour)".
- **AI:** never picks up or equips gear it can't use, and drops it first when the pack fills.
- Words: `src/copy/flag-text.ts`. Tests: `src/__tests__/flags.skill.test.ts`.

- **Slice 3, boss wards (mechanics, `src/engine/flags.ts` WARD):** the hard step's boss
  (bet 019) has one ward, picked from the world's seed. A hero with the matching flag ignores
  it; anyone else: Thick hide (Heavy arms) blows do ×0.5, Lock-bound armour (Locks) defense +4,
  Venom (Wildcraft) its hits +3, Rune ward (Runes) it heals 3 HP a turn. Soft gate: all can
  still be beaten.
- **Told plainly:** the world card's hard-step line names the ward and the flag; on sight the
  log says what it does (or that your skill gets past it); the floor log adds it to the boss
  floor. The AI weighs the ward when deciding to fight a boss.
- Tests: `src/__tests__/flags.skill.test.ts` (boss wards).

- **Slice 4, abilities (`ABILITY` in `src/engine/flags.ts`):** Fighter, Steady: each foe's
  first blow that lands does ×0.5 damage. Forager, Forage: 1 food on arriving at each new floor
  from floor 2, in worlds with Hunger. Rogue, Locks: every treasury and armoury also keeps one
  locked Masterwork piece that only Locks can take (own draws, so the room rolls as before).
  The Scholar keeps reading a hidden scale on arrival. Shown on the Hero step and hero page;
  the AI leaves locked pieces it can't open.

## Fun test
Does picking a race change who you send, or is one race always best? Does a Dwarf Fighter feel
different from a Halfling Fighter in a few floors?

## Results
(Phil's play notes.)

## Verdict
(Keep / Reshape / Kill.)
