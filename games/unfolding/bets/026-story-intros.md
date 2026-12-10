# 026 Story intros
Status: Open · Stream: mechanics (hint picking), UI (World step, Hero step, world page, About this world), copy (story words) · Opened 2026-12-10
Grows from [I-26](../IDEAS.md#i-26-world-variables-start-unknown) and
[I-27](../IDEAS.md#i-27-quest-givers-and-a-roster-of-heroes), Next up 1 in PLAN.md (2026-12-10).
Phil: "the player is being offered quests by NPCs, who share that basic info and maybe some
hints about what will be found, through a story. [...] We would remove fit badges, although the
starting story may make it obvious that one character type is a better fit than others."

## Hypothesis
If a new world arrives as someone's offer, with Setting, Ruling family and Goal told plainly and
the rest only hinted, then picking who to send becomes a judgement you make from the story
instead of reading a badge, and a world feels like a place someone told you about.

## Prior art
- **Battle Brothers**: contracts come from a named employer in a town, as a short written
  briefing: the job, the pay, and hints of what you'll face; you choose which men to send.
  https://battlebrothersgame.com/?p=7430
- **Darkest Dungeon**: each expedition names its region and goal; the region tells you which
  enemies and hazards to expect, and the provisioning screen suggests what to bring. You read
  that and pick four heroes from the roster. https://darkestdungeon.wiki.gg/wiki/Expedition
- **Spelunky**: "level feelings", a line on arrival that hints at a hidden feature of the level
  ("I hear prayers", "The walls are shifting"). https://spelunky.fandom.com/wiki/Level_Feeling/HD
- **Wildermyth**: each chapter opens with a written scene that sets up the threat.
- **Monster Hunter: World** (slice 2): a monster's weaknesses start blank in the Hunter's Notes
  and fill in as you track, fight and capture it.
  https://primagames.com/tips/monster-hunter-world-how-find-monster-weaknesses
- **Darkest Dungeon** (slice 2): scouting reveals rooms ahead; some heroes' skills raise the chance.
- **NetHack** (slice 2): the player's knowledge is the progression; items are learned by use.
- **Path of Exile** (slice 2): unidentified maps hide their modifiers until identified.
- **NetHack** (slice 6): some roles start out knowing hidden things. A Priest sees whether every
  item is blessed or cursed, and Wizards, Archeologists and Samurai know certain items from the
  start. https://nethackwiki.com/wiki/Priest
- **NetHack** (slice 4): enlightenment (a wand, potion or prayer) lays out hidden facts about the
  hero at once; scrolls of identify name unknown things. https://nethackwiki.com/wiki/Enlightenment

## Built
- **Slice 1** (this PR).
- **Hints (mechanics, `src/rules/story.ts`):** `storyOf(model, seed)` picks up to 3 scales past 25
  or 75 (strong hints), furthest from 50 first, with scales a character likes or dislikes ranked
  15 further so the story points at who fits. Fewer than 2 strong ones: mild hints from scales past
  40 or 60 fill in ("Some say ..."). Every twist (Hunted, Locked stairs) is told. Nothing stands out:
  a quiet line. Same world, same story; nothing saved, so old worlds get one too.
- **Words (now Story stream, `src/story/intros.ts`; was `src/copy/story-text.ts`):** two tellers per setting (a shepherd and a hermit
  for Caves, a gravedigger and a priest for the Crypt, ...), a line per setting, family and goal, a
  clause per scale end, twist lines, and "Thrives with / Struggles with" phrases per character (those stay in Copy, `src/copy/leaning-text.ts`).
- **UI:** the World step shows Setting, Ruling family, Goal, the quest and gate lines, then "The
  offer": the teller and the story. No scales, outliers or twist stamps. The Hero step has no fit
  badges; the picked character shows its stats and "Thrives with dark floors. Struggles with
  monsters that hunt hard, tough monsters." Home rows show only Setting · Ruling family. The world
  page and About this world recall the hints ("What Hesk told you:") instead of scales.
- **Testing:** Options › For testing › Show hidden scales puts the real scales and twists under
  the story, closed, to check the hints.
- The AI still knows the real values (it picks a hero for "Let the AI choose" and crosses portals
  by fit). Tests: `src/__tests__/story.test.ts`.

- **Slice 2: scales learned in play** (I-26's other half, Phil said yes 2026-12-10).
  - **Mechanics (`src/rules/lore.ts`, `BALANCE.lore`):** each world keeps credits per scale
    (`World.lore`), shared by every hero sent there. Each new floor a hero reaches from floor 2
    down gives 1 credit to every scale, and 1 more to the scales the hero's character likes or
    dislikes; every level gained gives 1 to every scale. 5 credits and the scale is known.
    The log says so: "This world's Light is known now: 12 (Dark)."
  - **What you see:** "What heroes have learned" in About this world and on the world page (under
    an arrow): each scale is "?", then a range that narrows with each credit ("30–70"), then its
    number. The real value sits at a fixed, random place inside the range, not always the middle.
  - Words: `src/copy/lore-text.ts`. Tests: `src/__tests__/lore.test.ts`.

- **Slice 3: learned from what heroes run into** (Phil 2026-12-10, "both"). Floors reached no
  longer teach every scale. Each scale learns from what shows it (`BALANCE.lore.teach`):
  Density from monsters seen (0.25 each), Aggression from monsters seen and blows taken,
  Toughness from blows taken and kills (0.5 a kill), Growth from kills, Abundance from any item
  seen, Weapons, Armour, Potions and Food from items of that kind seen (1 each, and 0.1 for any
  item, so a world short of them still shows it), Magic from enchanted or cursed gear seen,
  Appetite from hunger (0.5 every 50 turns), Ramp and Light from new floors (1 each). A level
  gained is still 1 for every scale (2 for Growth). The character's own scales still learn 2x.
  Each row says what teaches it ("Learned from monsters seen, blows taken").

- **Slice 4: Scroll of Insight** (Phil 2026-12-10, "both"). A seventh scroll, as common as
  Identify (weight 2), on floors 2 and down: reading it makes the world's 2 least-known scales
  known at once (`reveal` in `src/rules/lore.ts`, `SCROLLS.insight`), and the log names them.
  Once every scale is known it crumbles. Like every scroll it goes by a shuffled label until read.
  The AI reads a known one in a quiet moment while any scale is still hidden.

- **Slice 5: the AI plays on what is known** (Phil 2026-12-10). The AI's choice of character
  for a hero nobody picked, and whether to cross a portal, now use `believedFit` (`src/rules/lore.ts`):
  each scale counts as its value once known, the middle of its range while learning, and before
  that what the story hinted (a strong hint 50 ± 35, a mild one 50 ± 15), else 50. It never reads a
  hidden value. Its play inside a world already went by what it sees (monsters, items, its own
  pack); nothing there read the scales.

- **Slice 6: the Scholar reads the signs** (Phil 2026-12-10). It goes on the existing Scholar
  ("book-learned") rather than a new character. On arriving in a world, by the first move or
  through a portal, a Scholar names that world's least-known hidden scale
  (`TRAIT.scholar.reads` = 1), once per world (`Player.readWorlds`). The log says "You read the
  signs of this world." and then the usual "known now" line. The other characters still learn
  their own scales 2x as fast. This is a per-character skill, close to the skill flags in
  [I-31](../IDEAS.md#i-31-gear-only-some-heroes-can-use-skill-flags).

## Fun test (for Phil)
1. Make a few worlds. From the story alone, can you tell who to send? Does it feel like you
   picked them, not the game?
2. Are the hints too plain, too vague, or about right? (Each says it outright for a scale past
   25 or 75, "Some say" for one past 40 or 60.)
3. Do you miss seeing the numbers? If so, which ones?
4. (Slice 2) Does watching ranges narrow as heroes go deeper make the world feel learned? Is 5
   steps too fast or too slow? Should a character know their own scales at once?

## Open
- Abilities for the other characters, or ones earned by level (I-31 skill flags).
- Layout and Magic are hidden too (Magic can be hinted); gate lines stay shown.

## Results
*(Phil's play notes go here first.)*
