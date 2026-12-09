# 010 Bosses
Status: Keep · Stream: mechanics (UI for alerts and drawing) · Opened 2026-12-08
Draws on: roguelike-design, "Decisions under uncertainty". Fills the *Boss in sight* trigger
that bet [007](007-alerts.md) left greyed.

## Hypothesis
A big foe of the world's Ruling family guarding the way down every few floors gives a run
landmarks and a real choice (fight it for its prize and XP, or slip past it), and gives Alerts a
moment worth calling you for.

## Prior art
- **Pixel Dungeon / Shattered Pixel Dungeon, boss floors.** A boss on every 5th floor (5, 10,
  15, 20, 25), each the last floor of its region; the fight is required to go on.
  https://shatteredpixel.com/blog/coming-soon-to-shattered-better-bosses.html
- **Dungeon Crawl Stone Soup, uniques.** Named, stronger monsters that turn up within set depth
  ranges, at most once a game; they are optional, and the game calls them out when they come
  into view. http://crawl.chaosforge.org/Unique
- **NetHack, Medusa.** Waits on her island on a fixed level, between you and the way down; you
  can fight her or find a way past. https://nethackwiki.com/wiki/Medusa
- **Brogue, horde leaders.** Monsters come in hordes led by a stronger captain; no fixed boss
  floors. https://brogue.fandom.com/wiki/Level_Generation

## Built
- **Slice 1** (this PR): on every 5th floor and the Heart's floor of a world of variables, one
  boss of the Ruling family (the Rat King, the Bat Matriarch, the Goblin Warlord, the Slime
  Mother) stands on the tile nearest the stairs down. It is that family made 3 floors deeper
  (so Toughness and Ramp shape it as they do any foe), with HP ×3, attack +1 and XP ×6, and it
  keeps its post until it notices you. Killing it drops one weapon or armour made 2 floors
  deeper. The stairs are not locked: you can slip past. Numbers: `BALANCE.bosses`.
- Arriving on a boss floor logs "Something big guards the stairs down"; the first sight of the
  boss flashes "{Boss} guards the stairs down" and fires a `boss` game event (id, name, depth)
  for Alerts and the map; `Monster.boss` marks it for drawing; `game.bossInSight()` answers
  whether one is visible.
- **AI:** the bot compares the turns it needs to kill the boss (counting a Speed potion) with
  the turns the boss needs to kill it (counting healing potions). Beatable: fight, drinking
  Speed as it closes in. Not: explore the rest of the floor at a distance (6 tiles), then sneak
  to the stairs; if the boss notices, drink Speed and run for the stairs. `src/__tests__/bot.ts`.
- Bot probe (`npx vite-node tools/boss-probe.ts 40`, 40 worlds to depth 10): 73 bosses met, 67
  killed, 11 runs past one, 1 hero killed by a boss.
- **UI to do (UI stream):** turn on *Boss in sight* in Alerts from the `boss` event; draw a boss
  bigger or with a crown.

## Fun test
- When you see a boss, do you stop and think about whether to fight it?
- Do bosses make floors 5 and 10 feel like landmarks in a run?
- Fights: too easy, about right, or too hard? (The bot wins most fights it picks.)

## Later
- Bet [019](019-gated-floors.md) (2026-12-09): bosses now come every 3rd floor, and floor 9's
  boss is much tougher (the hard step).

## Results
- Phil (2026-12-09): "10 is keep."

## Verdict
**Keep** (Phil, 2026-12-09).
