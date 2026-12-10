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
2. **Skill flags on gear** (waits for Phil's OK on the design): Fighter Heavy arms, Rogue Locks,
   Forager Wildcraft, Scholar Runes; about 10% of gear needs a flag and is better than plain
   gear; anyone can carry it, only the flag can use it; the AI sells what it can't use.
3. **Boss wards** (waits for Phil): each hard-step boss has a ward a flag breaks (soft gate:
   much harder without, never locked); hinted in the story intro, named in the floor log.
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

## Fun test
Does picking a race change who you send, or is one race always best? Does a Dwarf Fighter feel
different from a Halfling Fighter in a few floors?

## Results
(Phil's play notes.)

## Verdict
(Keep / Reshape / Kill.)
