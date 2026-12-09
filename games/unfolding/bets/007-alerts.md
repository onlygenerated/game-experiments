# 007 Alerts: when a live world calls you
Status: Keep · Stream: UI (mechanics for boss, special room and rare item) · Opened 2026-12-08
Draws on: roguelike-design, "Decisions under uncertainty". Grows from [I-06](../IDEAS.md#i-06-alerts-when-a-live-world-calls-you) and bet [006](006-many-worlds-at-once.md)'s verdict ("when to call the player needs work").

## Hypothesis
If each world says when it needs you (low health, a shop, a level-up), you can leave pinned
worlds running and step in at the moments that matter, so your decisions stay the play without
babysitting every card.

## Terms
- **Alert:** a trigger plus a response. **Pause** stops the world and lights its card until you
  decide (or tap Carry on / Let the AI pick). **Flag** lights the card and the world keeps
  going. **Off** lets the AI handle it.
- **Triggers:** Low health (below a % you set), Level-up, Shrine, Shop (a merchant comes into
  sight, once per floor). Boss in sight, Special room and Rare item are on the screen but greyed
  ("Not in worlds yet"): worlds have no bosses, special rooms or rare items yet (mechanics).
- **Setup:** four screens, World, Character, Behaviour, **Alerts**. Building a hero ends on
  Alerts with Approve. **Edit setup** on a pinned card or list row reopens Behaviour and Alerts.
- **New world defaults** in Options: each approved hero copies them; changing them later leaves
  existing worlds alone.
- **Wait for my calls** on the home screen is the master switch.

## Prior art
- **Dungeon Crawl Stone Soup, `explore_stop`.** A list of what halts auto-explore (items,
  shops, altars, portals…), editable by the player.
  https://github.com/crawl/crawl/blob/master/crawl-ref/docs/options_guide.txt
- **Dwarf Fortress, announcements.** Each announcement type can pause the game, recentre on it,
  pop up, or only be logged. https://www.dwarffortresswiki.org/index.php/Announcements.txt
- **Final Fantasy XII, gambits.** Conditions such as "Ally: HP < 50%" as rules; a health
  threshold as a setting. https://en.wikipedia.org/wiki/Final_Fantasy_XII

## Built
- **Slice 1** (this PR): per-world alerts with Pause / Flag / Off, low-health threshold,
  shop/level-up/shrine detection, the Alerts setup screen, Edit setup, New world defaults in
  Options, flagged and paused cards. Code: `src/ui/alerts.ts` (logic, tested),
  `src/ui/alerts-view.ts`, `src/ui/many-worlds.ts`, `src/ui/dashboard.ts`, `src/ui/opening.ts`.
  Alerts act on pinned worlds; while you look in, Watch still pauses only for level-ups and
  shrines set to Pause.
- **Next:** Behaviour defaults in Options; boss / special room / rare item once the engine has
  them (mechanics stream).

## Fun test
- Do you leave three worlds running longer than before, and step in when called?
- Which alerts did you turn off, and which did you wish existed?
- Is Flag useful, or does everything you care about want Pause?

## Results
- Phil (2026-12-09): "7 is keep."

## Verdict
**Keep** (Phil, 2026-12-09).
