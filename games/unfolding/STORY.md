# Story bible

What the people and places of Unfolding sound like. The Story stream owns this file and
`src/story/`. Interface wording (labels, buttons, log lines, screen text) belongs to the Copy
stream (`src/copy/`, `GLOSSARY.md`); this file covers what characters in the world say and the
world's lore. Written 2026-12-10 from the text already in the game; nothing here is new.

## Terms

Classic dungeon words, as in `GLOSSARY.md`: dungeon, floor, stairs, monster, hero, character,
Warden, relic, shopkeeper. No alternate premises or settings outside the five below
(DECISIONS 2026-12-01).

## Voice

- **Plain, spoken, short.** Tellers talk like ordinary folk who live near the place: a shepherd,
  a gravedigger, a miner. One idea per sentence. No purple prose, no archaic "thee/thou".
- **Hints, never numbers.** A teller never quotes a value or a scale name. A strong hint is said
  outright ("The things down there are brutes, hard to kill and harder to stop."); a mild one is
  hearsay ("Some say ...", "I've heard ...", "They tell me ..."). Twists (hunted, locked stairs)
  are told outright.
- **Honest.** Every hint comes from the world's real values (`src/rules/story.ts` picks them).
  A teller may be vague but is never wrong.
- **Dry, a little grim, never jokey.** "Beyond that, it's an ordinary hole in the ground, as far
  as I know."
- **A clause per hint:** no capital, no full stop in the data; the code adds them.
- **Ends on a question to the player:** "Who will you send?"

## The offer (a new world's story)

In order: where it is (one line per setting), who rules it ("Rats rule it now."), what they want
(one line per goal), each hint (or the quiet line), then the ask. On the world page, a world
under way recalls only the hints: "What Maud told you:".

## Tellers per setting

Two per setting, picked by the world's seed. Named with their role: "Maud, the gravedigger".

| Setting | Tellers | Where it is |
|---|---|---|
| Caves | Hesk, a shepherd; Old Wynn, a hermit | A cave mouth past the ridge that goes down a long way |
| Crypt | Maud, the gravedigger; Brother Alder, a priest | Under the old chapel, deeper than any crypt should be |
| Fortress | Rhosk, a deserter; Ilse, the quartermaster | The old fortress on the hill goes down further than its walls go up |
| Mines | Dorran, the foreman; Pell, a miner | The deep mine, shut when the miners stopped coming up |
| Sewers | Nib, the ratcatcher; Sal, a dredger | Under the market, and below them, older tunnels |

Naming: short, plain, a little old-fashioned (one or two syllables, an "Old" or "Brother" now and
then). A role with "the" means the only one of them ("the foreman"); "a" means one of several.

## Goals and their names

- **Reach the bottom:** "Nobody has reached the bottom." The bottom floor holds the Heart of the
  Deep.
- **Slay the Warden:** each Ruling family's Warden has a personal name, then its boss title
  ("Gnawbone, the Rat King"). Rats: Gnawbone, Old Notch, Skrell, Matted Tom. Bats: Shrike,
  Velvet, Nightwing, Old Hush. Goblins: Grukk, Snagtooth, Brannoc, Iron Mag. Slimes: Gloam,
  the Grey Tide, Ooze-of-Ages, Mirewell. Rats get scrappy nicknames, bats soft night words,
  goblins hard consonants, slimes slow wet names.
- **Recover the relic:** "the" plus a material or object plus a noun: the Ember Crown, the
  Moonstone Chalice, the Iron Codex, the Sunken Bell, the Glass Heart, the Lantern of Hours.
  The teller lost it, or knows who did: "Bring it back to me."

## Where it lives

| File | What |
|---|---|
| `src/story/intros.ts` | Tellers, place/family/goal lines, scale hints, twist lines, `storyText()` |
| `src/story/names.ts` | Warden and relic names, `questTarget()` |
| `src/rules/story.ts` | Which hints a world gets (mechanics, not words) |

Still in Copy for now, as interface text: quest log lines and goal lines
(`copy/world-text.ts` QUEST_MESSAGES, QUEST_WORDS), the win and death screens
(`copy/screens.ts`), what heroes have learned (`copy/lore-text.ts`), and the Hero step's
"Thrives with / Struggles with" (`copy/leaning-text.ts`). If any of these grow into narrative
(a teller's farewell, an epilogue per world), that part moves here.
