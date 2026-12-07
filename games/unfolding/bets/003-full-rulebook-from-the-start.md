# 003 Full rulebook from the start
Status: Proposed · Stream: mechanics first, then a small UI PR · Opened 2026-12-07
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

## Verdict
