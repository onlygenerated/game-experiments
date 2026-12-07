# 003 Full rulebook from the start
Status: Kept 2026-12-07 · Stream: mechanics first, then a small UI PR · Opened 2026-12-07
Draws on: roguelike-design, "Make the first 5 minutes fast and varied", "Input randomness over
output randomness". Reshapes [002](002-rule-dials-in-game.md).

## Hypothesis
A world that starts with every rule already on, each at its own level (Darkness 3, Hunger 1,
Weight 0…), is fun from the first room, and three different seeds feel like three different
games by floor 2. This is the foundation for the galaxy: each world is one rulebook.

## Smallest build
- Mechanics: a new world turns on every existing rule at a level rolled from its seed (the
  dials and almanac already do the rolling). No emergence, no drafting. Shrines stay but only
  raise or lower a level. Behind a flag so the old start still exists.
- UI: an opening card that lists the world's rules and levels in one glance, and the game opens
  on it instead of the expedition.

## What was built (mechanics, 2026-12-07)
- `BALANCE.world.rulebook` (on): every new world in the game and the simulator is born with
  its full rulebook. `?rulebook=0` gives the old bare start.
- `rollRulebook(seed)` (engine/almanac.ts): two or three optional rules absent (0) in every
  world (2 in 65%, 3 in 35%), drawn from Hunger, Durability, Weight, Elements, Arcana and
  Commerce; two of the rest Strong (3); the others Faint or Firm, half and half. Peril,
  Things, Growth, Darkness and Bestiary are always in; Bestiary never starts Strong.
  Halls and Arms are always on. The book lives in `almanac.start`, per world, so a galaxy of
  worlds is just many of these.
- Floor 1 is a full floor with foes. A new Age reopens the same book.
- No shrines (Phil, 2026-12-07, first play: redundant with a full book). Levels move only
  with depth pressure. The old start keeps its shrines.
- For the UI card: `RULEBOOK_ORDER` (one fixed order, roughly by importance and old arrival:
  Peril, Things, Growth, Darkness, Bestiary, Hunger, Durability, Weight, Elements, Arcana,
  Commerce) and `rulebookRows(ctx)` (each rule's level, the normal level 2, absent, and
  off-normal low/high) in `src/rules/dials.ts`. Stand-in until then: the opening story shows
  one short line per rule in that order with a four-notch gauge (`Peril  ■■■□  Strong`).
- Explorer bot (also drives Watch): mean depth 10.7 over 30 seeds (9.4 with the old start);
  1 of 30 died on floors 1–2.

## What was built (UI, 2026-12-07)
- "Begin a new world" is the front door; the expedition no longer opens first (a live one
  is linked from the title).
- Opening card (`src/ui/opening.ts`): every rule in `RULEBOOK_ORDER`, a notched slider per
  level (tick at the usual level 2), coloured blue when weaker, orange when stronger, grey and
  struck through when absent. Tap a rule for what its level does.

## Fun test (three seeds, about ten minutes)
- Did something interesting happen on floor 1?
- Did the three worlds feel different, and could you say how?
- Did you play differently because of a rule's level?

## Prior art
- **Slay the Spire, Daily Climb and Custom Mode.** A run starts with a few modifiers already on
  (for example every card upgraded, or more elites), so the whole run plays under rules you see
  before the first fight. https://slaythespire.wiki.gg/wiki/Custom_Mode
- **Dicey Dungeons, episodes.** Each character's episodes change the rules from the first fight:
  the Thief's dice all roll the same value each turn; a bonus rule swaps every fire item for ice.
  https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/DiceyDungeons
- **Magic: The Gathering, Planechase.** Each plane card has one rule that is always on while you
  are there, plus a chaos effect. Close to "a world is its rulebook".
  https://en.wikipedia.org/wiki/Planechase

## Results
- 2026-12-07, Phil, first try: with every rule on from the start, shrines feel unnecessary; removed for now.
- 2026-12-07, Phil, three worlds: "a step in the right direction." Too wordy: wants a visual
  rulebook at the outset (notched sliders), every world listing rules in the same order, and
  colour on rules that are absent or off their normal level. Every world should miss some
  rules. Mechanics done (optional rules, fixed order, rows for the card); the card is the UI
  stream's next PR.
- 2026-12-07, Phil, with the opening card: (1) could tell the worlds apart from the card: yes.
  (2) Did a rule's level change how you played? "A little; would have to play longer to see.
  Mostly I was watching the computer play." Two ideas came out of it, filed elsewhere: tune
  the AI's play style for this character after seeing the world (bet
  [004](004-characters-that-fit-worlds.md)) and a live status display while the AI plays
  ([IDEAS.md](../IDEAS.md) I-04).

## Verdict
**Keep** (Phil, 2026-12-07). Every world is born with its full rulebook, missing a few rules,
shown on the opening card. Learned: worlds read as different at a glance; whether levels change
play is still open, partly because Phil mostly watched the bot, so the player needs a way to act
on what the card shows (see 004).
