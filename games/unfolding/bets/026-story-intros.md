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

## Built
- **Slice 1** (this PR).
- **Hints (mechanics, `src/rules/story.ts`):** `storyOf(model, seed)` picks up to 3 scales past 25
  or 75 (strong hints), furthest from 50 first, with scales a character likes or dislikes ranked
  15 further so the story points at who fits. Fewer than 2 strong ones: mild hints from scales past
  40 or 60 fill in ("Some say ..."). Every twist (Hunted, Locked stairs) is told. Nothing stands out:
  a quiet line. Same world, same story; nothing saved, so old worlds get one too.
- **Words (copy, `src/copy/story-text.ts`):** two tellers per setting (a shepherd and a hermit
  for Caves, a gravedigger and a priest for the Crypt, ...), a line per setting, family and goal, a
  clause per scale end, twist lines, and "Thrives with / Struggles with" phrases per character.
- **UI:** the World step shows Setting, Ruling family, Goal, the quest and gate lines, then "The
  offer": the teller and the story. No scales, outliers or twist stamps. The Hero step has no fit
  badges; the picked character shows its stats and "Thrives with dark floors. Struggles with
  monsters that hunt hard, tough monsters." Home rows show only Setting · Ruling family. The world
  page and About this world recall the hints ("What Hesk told you:") instead of scales.
- **Testing:** Options › For testing › Show hidden scales puts the real scales and twists under
  the story, closed, to check the hints.
- The AI still knows the real values (it picks a hero for "Let the AI choose" and crosses portals
  by fit). Tests: `src/__tests__/story.test.ts`.

## Fun test (for Phil)
1. Make a few worlds. From the story alone, can you tell who to send? Does it feel like you
   picked them, not the game?
2. Are the hints too plain, too vague, or about right? (Each says it outright for a scale past
   25 or 75, "Some say" for one past 40 or 60.)
3. Do you miss seeing the numbers? If so, which ones?

## Open
- I-26's other half: scales that become known as you play (ranges that narrow, characters who
  read some at once). Not in this slice.
- Layout and Magic are hidden too (Magic can be hinted); gate lines stay shown.

## Results
*(Phil's play notes go here first.)*
