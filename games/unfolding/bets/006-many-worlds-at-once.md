# 006 Many worlds at once
Status: Kept 2026-12-08; decision points need more work · Stream: UI (dashboard, look-in view), small mechanics if needed · Opened 2026-12-08
Draws on: roguelike-design, "Decisions under uncertainty". Grows from [I-01](../IDEAS.md#i-01-many-worlds-running-at-once).
Needs 003 (worlds born whole) and 004 (characters, play styles). Comes before 005: portals are
much easier once worlds already run side by side.

## Hypothesis
Watching several worlds play themselves at once, and stepping into the one that needs you, is
more fun than watching one run: you compare characters and worlds live, and your attention (and
your decisions) become the play.

## Slices (in order)
1. **Several worlds at once.** Two to four worlds play in the background. A dashboard shows one
   card per world: depth, health and the live stats from Watch. Start and stop each world.
2. **Look in on one world.** Tap a card to watch that world full screen, then go back to the
   dashboard. The AI plays by default; you can take control of the hero at any time and hand
   it back (DECISIONS.md, 2026-12-08).
3. **Decisions that wait for you.** A world pauses and flags its card when it needs a choice
   (a level-up, a fork), so your choices stay the main play rather than a flat bot run.

## Prior art
- **Fallout Shelter, Wasteland explorers.** Dwellers explore on their own in real time, each
  with a running log; alerts flag events and you can recall anyone at any time.
  https://www.gamepressure.com/falloutshelter/exploration/z47a8d
- **Dungeon Crawl Stone Soup, WebTiles lobby.** A list of every live game with its character,
  depth and turn count; click one to spectate. https://crawl.develz.org/wordpress/howto
- **Football Manager, match day.** Watch your own match while other results tick in live; key
  events interrupt. https://www.footballmanager.com/
- **Cultist Simulator, verbs.** Many timers run in parallel; each stops and waits when it needs
  input. https://www.weatherfactory.biz/cultist-simulator
- **Final Fantasy XII, gambits.** Allies follow player-written rules; you can take direct
  control of any character at any time, and the rest keep following their gambits. The
  closest match to "AI plays by default, take over when you want".
  https://finalfantasy.fandom.com/wiki/Gambit
- **Running totals.** Cookie Clicker's Stats menu keeps all-time totals (cookies baked
  across every ascension) next to this run's (https://cookieclicker.wiki.gg/wiki/Cookie_Clicker);
  Football Manager keeps season totals for every player and club beside each match's stats.
- **Build and approve a hero first.** Dungeon Crawl Stone Soup and most classic roguelikes
  open each game on character creation (species, then background) before the dungeon exists for
  you; Darkest Dungeon's embark screen has you pick and confirm a party before an expedition
  starts. https://crawl.develz.org/wordpress/howto ,
  https://www.gamepressure.com/darkestdungeon/slection-of-party-members/z9b12d
- **Pinning, separate from running.** Browsers' pinned tabs keep a page at the front of the tab
  bar without changing what it does; YouTube TV's Build a multiview has you choose up to four
  live streams to put on one screen, then watch them.
  https://support.google.com/youtubetv/answer/13418774
- **Scannable parameter rows.** Football Manager's player lists show each attribute as a
  coloured number in a column, so a squad can be compared at a glance; DCSS's WebTiles lobby
  puts species, background and depth in fixed columns.

## Built
- **Slice 1** ([PR 31](https://github.com/onlygenerated/game-experiments/pull/31)): "Watch several
  worlds at once" on the title screen opens a dashboard. A first visit starts three new worlds;
  add more (up to four), new or from Your worlds. Each card shows the world's rules with levels,
  the hero (best-fit character, Balanced style), depth, health bar, level, kills, turn, Watch's
  live stats card and the latest log line. Start, Stop, Start all, Stop all, speeds 1× to 10×;
  when a hero falls, "Send the next heir" (same character and Orders). The bot makes every
  decision for now (slice 3 will pause for them). Worlds stop when you leave and are saved.
  Code: `src/ui/many-worlds.ts` (logic, tested), `src/ui/dashboard.ts`, `src/styles/dashboard.css`.
- **Slice 2**: tap a card (or Look in) to watch that world full screen. The AI plays under
  Watch at the dashboard's speed; any move of yours takes control, the Watch button hands it
  back. "‹ All worlds" on the map returns to the dashboard; the other worlds keep playing while
  you look in, and this one keeps running if the AI had it when you left. A fall in a world
  you're looking in on returns to the dashboard, where its card offers the next heir.
- **Slice 3**: a world that reaches a level-up (or a rule or schism shrine) stops and its card
  lights up: "Your call: a level-up", with **Decide** (look in; the level-up card is waiting),
  **Let the AI pick** (just this once) and Stop. "Wait for my calls" in the dashboard's header
  turns the pauses off and on (saved per browser); Watch's "let the hero decide from now on"
  while looking in carries over. While you look in on one world, "‹ All worlds · 2 waiting"
  shows how many others are waiting.
- **Mini view** ([I-05](../IDEAS.md#i-05-live-mini-view-on-each-world-card)): each card shows a
  live 9×7-tile crop of the map around its hero, so you can see fights and finds without
  looking in.
- **Running totals** (Phil, 2026-12-08: "add some accumulating stats, like total monsters
  killed, or xp earned"): a totals bar over the dashboard (monsters slain, XP earned, heirs
  fallen, deepest, turns played, across every world on it) and a Σ line on each card with the
  same totals for that world across all its heirs since it joined the dashboard. XP earned
  counts what level-ups spent, not just the XP held now. Saved per browser
  (`unfolding.dashboard.tally.v1`).
- **Home with all worlds, three live, one hero each** (Phil, 2026-12-08; DECISIONS.md): the
  game opens on a home screen with no worlds. **Create a new world** adds one to **Your
  worlds**, a list sortable by newest, name, deepest or status, where each world can be
  played yourself (**Play** / **Play on**), put live (**Run live**, at most 3) or forgotten.
  The **Live** section above it holds the live worlds' cards; they keep playing while you play
  another world yourself. A world has one hero: a fallen or winning hero ends it (the list
  shows how), so "Send the next heir" and the totals bar are gone; the per-world totals went
  with the heirs.
- **Approve a hero, pin to the top, rows you can scan** (Phil, 2026-12-08; DECISIONS.md): a new
  world starts **without a hero**: its row says "Build your hero", which opens the World and
  Character screens and ends with **Approve this hero** (no Descend). Only then can you Play it
  or Pin it. **📌 Pin** puts a world's live card at the top (up to three) but does not start it;
  **▶ Run** on the card does. While playing, the topbar and a floating button say **‹ All
  worlds**; leaving asks "Keep the AI playing (pins it to the top)" (off when three are pinned),
  "Stop: the hero waits", or "Stay here". Each row has two parts: **World** (a strip of all 13
  rules, shaded by level 0–4, with the level printed) and **Hero** (name, character, fit, style,
  level, STR/AGI/VIT bars), so "heavy world, weak hero" reads at a glance.
- Preview: https://claude.ai/artifact/VytmNv4SbNdLkabv4PKzut

## Fun test
- With three worlds running, did you keep glancing at the dashboard, or only at one world?
- Did a card ever make you want to look in? What made you?
- Did taking control feel like a choice you wanted, or a chore the AI left you?

## Results
**Phil, 2026-12-08:** "This was satisfying, but we will need to do more investigations to find
the best places to bring in the player for decisions." He proposed per-world settings for when
a world pauses and calls you (a health threshold, a boss, a special room, a store, a rare item),
with defaults in Options, a setup screen per world, and edits at any time: filed as
[I-06 Alerts](../IDEAS.md).

## Verdict
**Keep** (Phil, 2026-12-08). Several live worlds with a dashboard, look-in and take control stay.
Learned: watching several worlds is satisfying; the open problem is *when* to bring the player
in. Next step: [I-06 Alerts](../IDEAS.md), which Phil can open as a bet or a fourth slice.
