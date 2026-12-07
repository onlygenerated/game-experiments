# 001 Expedition as the front door
Status: Closed, Kill (2026-12-07) · Stream: mechanics + UI · Opened 2026-12-03
Draws on: roguelike-design, "Decisions under uncertainty", "Failure is cheap and fast"; tests
"The player's knowledge is the real progression" on purpose (see DECISIONS.md).

## Hypothesis
Watching heirs climb under Orders you tuned, ten at a time against a depth quota, is more fun
than walking one hero yourself: fewer, bigger decisions, and a failed heir costs seconds.

## Built
Run batches page (PR 10), Watch mode (PR 11), expeditions and Boons in the game and the
expedition as the first screen (PR 12). Play it: https://onlygenerated.github.io/game-experiments/unfolding/
(a fresh browser opens straight into an expedition). Design page:
https://claude.ai/artifact/LGRSHUUykLVdGK9kV8oQc4

## Fun test
- When a batch ended, did you want to start the next one right away?
- Did changing an Order change what happened in a way you noticed and cared about?
- When did you get bored or confused, and what were you doing?

## Results
Phil, 2026-12-07: ten runs playing themselves is not fun. There is not enough learning or
choice for the player over time, and Boons are just raw power. The plain progress bar strips out
the richness, exploration and discovery that make a roguelike fun; each run would need to show
what happened along the way and end in varied outcomes, not just pass or fail.

 Bot numbers, 2026-12-03, default Orders: one world passes "5 of 10 past depth 10"
about 93% of batches, ten fresh worlds about 43%.

## Verdict
**Kill.** The expedition stops being the front door (removed in bet 003). What we learned: the
player has to make the choices and do the learning; rewards must add options, not power; every run
needs its own story on screen. Watch mode and the batch page can stay as testing tools.
