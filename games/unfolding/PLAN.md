# Unfolding — Plan

What we are trying now, and what comes next. One screen, kept current. How this works:
[bets/README.md](bets/README.md). Settled questions and pivots: [DECISIONS.md](DECISIONS.md).
The game as it plays today: [DESIGN.md](DESIGN.md).

**Mode: exploring.** The game isn't fun yet, so we try small playable bets on the core loop and
keep what plays well. Big pivots are welcome.

## North star

*Our current guess, to be rewritten as we learn.* A **galaxy** of worlds, each born with its
own full rulebook. You raise several characters in parallel, each born into a world that may not
suit them. The fun is fitting characters to worlds: growing them to cope, or finding a portal to
a world that suits them better. What unfolds is the character, not the rulebook.

Unfolding follows these references: [roguelike-design](../../docs/reference/roguelike-design.md)
and [phil-taste](../../docs/reference/phil-taste.md). Mobile first. Last scored in
[CHECKUP.md](CHECKUP.md).

## Active bets (at most three)

| # | Bet | Stream | Status |
|---|---|---|---|
| 004 | [Characters that fit worlds](bets/004-characters-that-fit-worlds.md) | mechanics, then UI | Built: four characters with fit badges and three AI play styles on every opening card; awaiting play |
| 006 | [Many worlds at once](bets/006-many-worlds-at-once.md) | UI | Slice 1 built: a dashboard of up to four worlds playing at once, start/stop each; awaiting play |

## Next up (ranked; Phil reorders)

Unranked candidates live in [IDEAS.md](IDEAS.md); bugs and minor fixes in [BACKLOG.md](BACKLOG.md).

1. 006 slice 2, look in on one world: tap a card to watch it full screen; the AI plays, you can take control.
2. 006 slice 3, decisions that wait for you: a world pauses and flags its card when it needs a choice.
3. [005 Two worlds and a portal](bets/005-two-worlds-and-a-portal.md): crossing between worlds that already run side by side.
4. Later: parties across worlds ([I-02](IDEAS.md)) and map shape as a world variable ([I-03](IDEAS.md)).
5. Run stories: every run shows what happened along the way and ends in a varied outcome, not pass/fail.
6. Goals that need portals (a key, an ally or a relic found in another world).

## Parked

- Rules that arrive one by one (the original "unfolding" rulebook), expeditions, Orders and Boons. Code stays; not the direction (Orders may return as a character's play style, see 004).
- New rules as dials (Momentum, Afflictions, Morale, Noise, Traps, Chemistry, Fatigue, Encumbrance, Tempo) — after 003 shows which rules carry a world.
- Themed premises and axioms — switched off 2026-12-01; ideas in [archive/ROADMAP-2026-12.md](archive/ROADMAP-2026-12.md).

## Done

| # | Bet | Verdict |
|---|---|---|
| 001 | [Expedition as the front door](bets/001-expedition-front-door.md) | Kill: too little player choice and learning, Boons are raw power, a progress bar hides the run's story |
| 002 | [Rule dials in the game](bets/002-rule-dials-in-game.md) | Reshape into 003: starting with nothing isn't fun |
| 003 | [Full rulebook from the start](bets/003-full-rulebook-from-the-start.md) | Keep: worlds read as different on the opening card; whether levels change play needs longer play |

Before bets: Phases 0–3 of the [old roadmap](archive/ROADMAP-2026-12.md), the branch
simulator, run batches and expeditions, phone UI, illustrated map, Watch mode.
Also done: Watch's live stats card ([I-04](IDEAS.md#i-04-live-stats-while-the-ai-plays)).
