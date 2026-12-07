# Unfolding — Ideas

Candidate bets, captured as Phil suggests them. Not active: an idea becomes a bet only when Phil
says so (see [bets/README.md](bets/README.md)), and [PLAN.md](PLAN.md) holds at most three
active bets. Newest at the bottom.

Each entry: Phil's words, a short read of the idea, prior art (game, how it works there, link),
the stream(s) it would touch, and how it fits the galaxy/portals north star and existing bets.

<!-- Template
## I-NN Short name
*Added YYYY-MM-DD.* Phil: "…"

- **Idea:** one or two sentences.
- **Prior art:** Game — how it works there ([link](…)).
- **Streams:** UI / mechanics / other.
- **Fits:** relation to the north star and to bets 003–005.
- **Open question:** (only if one matters).
-->

## I-01 Many worlds running at once
*Added 2026-12-07.* Phil: "I'd like to explore the idea of having multiple worlds running at
once. The user could peer in to watch what's happening in any one world at a time. Each world
would notify the player when there is a decision to be made. When not watching a particular
world's run, there would be a sort of dashboard showing real-time progress for each running
world. The player can choose which worlds are running at any given time, stop any world from
running at any time."

- **Idea:** Several worlds play themselves at the same time. A dashboard shows each one's live
  progress; a world raises a notification when it needs a decision; the player can open any
  world to watch it, and start or stop each world at will.
- **Prior art:**
  - Fallout Shelter — dwellers sent into the Wasteland explore on their own in real time, each
    with a running log; the game alerts you to events and you can recall any explorer at any
    time ([exploration guide](https://www.gamepressure.com/falloutshelter/exploration/z47a8d)).
  - Dungeon Crawl Stone Soup WebTiles — the server lobby lists every live game with its
    character, depth and turn count; click any one to spectate it
    ([howto](https://crawl.develz.org/wordpress/howto), [lobby tool](https://github.com/syranez/dcss-lobby)).
  - Football Manager — on match day you watch your own match while other matches run at once,
    shown as a live score ticker; key events in them interrupt with updates
    ([site](https://www.footballmanager.com/)).
  - Cultist Simulator — many "verb" timers run in parallel on one table; each stops and waits
    when it needs your input ([site](https://www.weatherfactory.biz/cultist-simulator)).
  - Parallel Dungeons — runs several dungeon crawls side by side as an idle game
    ([page](https://thinkygames.com/games/parallel-dungeons/)).
- **Streams:** UI (dashboard, notifications, peer-in view, start/stop) and mechanics (stepping
  several engines at once; decision points as pauses). Builds on Watch mode (`src/ui/autoplay.ts`,
  which already pauses for a decision and hands over) and the headless runner the batch page uses.
- **Fits:** A natural shell for the galaxy: 004 raises several characters in parallel and 005
  has two worlds and a portal, so this is how "several characters at once" could feel live
  rather than turn-by-turn. Overlap with killed bet 001 (expeditions): watching bots run and
  a progress bar per run is what 001's verdict criticised ("too little player choice", "a
  progress bar hides the run's story"). To avoid repeating it, the decisions should be the
  play, and the dashboard should show each run's story beats rather than a depth bar.
- **Settled:** when you peer into a world you can still take over the hero (Phil, 2026-12-07),
  like Watch mode's hand-over today.
