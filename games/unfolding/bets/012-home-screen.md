# 012 Home screen: what needs me right now?
Status: Keep · Stream: UI · Opened 2026-12-09
Draws on: [phil-taste](../../../docs/reference/phil-taste.md) (Shattered Pixel Dungeon's quick start). Grows from the proposal
"Unfolding: start and home screens from the ground up"
(https://claude.ai/artifact/75YqHMEJ5e6pq3gxMJtWvK), which Phil asked to build on 2026-12-09.

## Hypothesis
If home answers "what needs me right now?" (waiting worlds first, then the live strip, then
one compact row per world) and creating a world is a quick reveal, a phone player can run many
worlds without scrolling past full cards, and gets into a new world in four taps.

## Build (small UI PRs, each playable)
1. **Quick fixes.** Stale words gone (rulebook lede, "Or cast Mend", shrine alert and Options
   shrine warning moved out of sight, "Ready"); a live world shows once, as its card at the
   top; the four setup tabs sit on one line on a phone; **Go live** replaces Pin then Run.
2. **Compact world rows and a world page.** About 72 px per row (name, descriptor line, up to
   two outlier chips, hero in a few words, status pill); tap opens the world page with the
   card, the hero and the actions. Finished worlds fold into "Finished (N)".
3. **Needs you** at the top (one slim row and a Decide button per waiting world) and a badge
   on the map's ‹ Home button.
4. **Create as a reveal**: + New world shows the world with Reroll and Keep; then Hero
   (tiles plus an editable name) and Habits (Behaviour and Alerts on one screen, defaults
   folded), ending in Play or Go live.

## Open questions, answered with the proposal's recommendations (Phil can overrule)
- Reroll only before Keep; a kept world can't be rerolled (Forget it instead).
- Finished worlds stay in the list, folded into a group at the bottom; no History page yet.
- The hero gets a rolled name that the player can edit.
- With three worlds live, Go live is greyed for now; asking which one to stop comes later.

## Fun test
Phil plays on a phone with five or more worlds: can he see at a glance which world needs him,
and does making a new world feel like a reveal rather than a form?

## Prior art
- **Civilization VI.** One big button names the next thing that needs you: the model for
  Needs you.
- **Football Manager.** An inbox of decisions beside the live match; other matches tick along.
- **Darkest Dungeon.** A compact roster of hero rows; a tap opens the full sheet: compact
  rows plus a world page.
- **Shattered Pixel Dungeon.** Pick a hero, then one tap into the dungeon: four-tap Create.
- **Fallout Shelter.** Many small live scenes on one screen, each glanceable.

## Results
- Phil (2026-12-09): "12 is keep."
- Slice 1 (quick fixes): built.
- Slice 2 (compact rows and world page): built. A row is about 80 px on a phone (name, status pill,
  Setting · Ruling family · commonest floor type, flags and the two furthest scales, hero in a
  line); the page holds the full card, the hero and the actions. "Edit setup" keeps its name
  until slice 4 brings the Habits screen.
- Slice 3 (Needs you): built. Waiting worlds sit at the top with Decide and AI picks; the live
  tiles shrank to name, hero, mini view, health and latest line, with a ⋯ button to the world
  page; one Pause all toggle and the speeds; "Wait for my calls" moved to Options › Alerts; the
  map's way back reads "‹ Home" with a count badge.
- Slice 4 (Create as a reveal): built. Create shows the world with ↻ Reroll and Keep this world
  (a world left on show is thrown away); Hero has the four tiles and an editable name, then
  Choose; Habits puts Behaviour (presets, sliders behind Fine-tune) and Alerts (a summary line,
  the editor behind Change) on one screen and ends in Play, Go live or Later. Four taps with
  the defaults: Create, Keep, Choose, Play. Edit setup opens Habits and ends in Done.
