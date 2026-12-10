# 013 Highlights speed
Status: Open (Reshape 2026-12-09) · Stream: UI · Opened 2026-12-09
Grows from [I-11](../IDEAS.md#i-11-highlights-speed) (Phil: "I like the highlight speed idea... I
already had that idea previously"); Phil picked it next on 2026-12-09.

## Hypothesis
If live worlds race through quiet stretches and drop to a watchable pace for the moments that
matter, the live tiles show fights, bosses and finds instead of walking, and three worlds at
once become worth watching.

## Build
- **Slice 1 (home's live strip):** a fifth speed, **Highlights**, after 1× 2× 4× 10×, and the
  default. Each live world takes one move a tick (the 2× pace) while something is worth
  watching, and 8 moves a tick through a quiet stretch, stopping the moment something comes up.
  It stays slow for 4 ticks after, so it doesn't flicker. The tile says why ("● fight") or
  "⏩ fast-forward". Worth watching: a decision, a boss, a foe in sight, a hit of 15% of max HP
  or more, a rare item in sight, a special room (once per floor), a merchant (once per floor),
  the first 3 turns of a new floor. Numbers in `HIGHLIGHTS` (src/ui/highlights.ts).
  Reads only the game (no engine changes).
- **Slice 2 (watching one world, Phil 2026-12-09):** a **Highlights** switch beside Watch's
  speed on the pad, on by default and saved per browser. At 4× or faster with it on, Watch drops to
  2× for the same moments as the live strip, and the speed button reads "2× · fight" (or boss,
  find…) while it does. Looking in from home's Highlights opens at 8× with the switch on.

- **Reshape (Phil 2026-12-09):** home works like Watch. A speed is always picked (2×, 4×,
  8×, 16×; 8× to start) and **Highlights** is a separate on/off switch beside it, the same
  switch as Watch's. With it on above 2×, a quiet world plays at the chosen speed and stops the
  moment something comes up; a world with something worth watching drops to 2× (one move per
  2×-length of ticks), held for 4 of its moves. Looking in keeps home's speed.

## Fun test
Phil watches three live worlds on Highlights: does the strip show the moments that matter,
and does it feel faster than 4× without missing anything?

## Prior art
- **Football Manager.** Match highlight levels (key, extended, comprehensive, full match)
  choose which moments you watch; the rest is simulated.
  https://ggrecon.com/guides/football-manager-2024-change-highlights
- **Dungeon Crawl Stone Soup, auto-explore.** Explores at full speed and stops when a monster
  comes into view or something interesting is found (`explore_stop`).
  https://github.com/crawl/crawl/blob/master/crawl-ref/docs/options_guide.txt

## Results
- Slice 1: built.
- Slice 2: built.
- Phil, 2026-12-09: "my ideal speed is somewhere between 4 and 10", so the speeds are now
  2×, 4×, 8×, 16× (each twice the last), on home's live strip and in Watch. Highlights slows
  anything above 2× to 2×; looking in from home's Highlights opens at 8×.
- Verdict 2026-12-09: **Reshape.** Phil: "make speed work like the full size game. you always
  have a speed selected, and the highlights button is an additional flag that turns on or off
  the slowing down for important events." Highlights stops being a fifth speed on home and
  becomes one switch for home and Watch.
- B-12, B-13 (Phil, 2026-12-09): the AI trading with a merchant or putting on new gear is a
  Highlight too, and slower than 2×: with Highlights on, that move lingers 0.9 s at any speed
  (`HIGHLIGHTS.lingerMs`), the line flashes over the map, and the hero sparkles.
