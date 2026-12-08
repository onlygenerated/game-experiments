# Unfolding — Backlog

Bugs and minor fixes: things that are wrong or rough in the game as it is, as opposed to new
directions (those go in [IDEAS.md](IDEAS.md) and [bets/](bets/README.md)). Small enough that
they don't need a bet; pick one up in its stream's files and note the PR here when it merges.

**Status:** Open · In progress · Fixed · Won't fix. Newest at the bottom; fixed items stay for
the record. **Stream:** UI (`src/ui`, `src/styles`) · mechanics (`src/engine`, `src/rules`,
`src/theme`) · other (build, tests, tools, docs).

| # | What | Stream | Status | Fixed in |
|---|---|---|---|---|
| B-01 | `src/__tests__/parity.test.ts` takes over 120 s and blocks the vitest worker ("Timeout calling onTaskUpdate"), so `npm test` exits non-zero even when every test passes. Fails on main too. Rechecked 2026-12-08: passes alone in 78 s but vitest still reports 1 error, so `npm test` is still red. **Priority 2:** it gets in the way of the re-run-tests-before-merge step on every PR. | other (tests) | Open | |
| B-02 | Smoke test press-and-hold checks (`tools/smoke.mjs`, phone auto-travel and describe-a-tile) fail when the machine is busy, e.g. a vite build running alongside. Timing-based. Not rechecked 2026-12-08 (needs a busy machine). Low priority. | other (tests) | Open (low) | |
| B-03 | Watch mode kept walking back to a Rule Shrine it had refused. Gone in full-rulebook worlds (no shrines since 2026-12-07); may still happen with the old start (`?rulebook=0`). Groomed 2026-12-08: only the parked old start can hit it. | UI (`src/ui/autoplay.ts`) | Won't fix | |
| B-04 | DESIGN.md and README.md still describe the old roadmap game; trim them to the game as built (follow-up promised in PR 17). **Priority 1** (2026-12-08): DESIGN.md's pillars and §4.2 "Continue World (new heir)" still promise heirs and graves, which contradicts one hero per world with no heirs or graveyards (DECISIONS.md, 2026-12-08). | other (docs) | Fixed: DESIGN.md rewritten to the current game (home of worlds, 3 live, one hero, three start screens, levels 0–4), README intro, layout and status updated, old heirs/graves/expedition wording removed or marked parked. | [PR 37](https://github.com/onlygenerated/game-experiments/pull/37) |
| B-05 | Watch at 10x is laggy on mobile. Phil (2026-12-07): fine to cut lighting or other effects at high speed for now. Suspects (read from the code, not profiled): every Watch tick (40 ms at 10x) runs `app.act()`, which saves the world to localStorage, rebuilds the topbar and sidebar HTML, calls `getComputedStyle` twice and redraws the whole lit map; and each act calls `animate()`, which starts a new requestAnimationFrame loop, so loops may pile up (likely main cause). Likely fix: one animation loop; skip saves and DOM rebuilds while watching fast; drop the light, glow and vignette passes above 4x. Profile on a phone first. | UI (`src/ui/autoplay.ts`, renderer, `src/ui/fx.ts`) | Fixed: one animation loop, no double draw, saves about once a second, sidebar rebuilt only when changed; at 10× the map draws lite (no glows or vignette, at most 2× pixel density, fewer replay captures). Throttled-CPU phone profile: 28 → 106 turns in 10 s, frames 430 → 50 ms. | [PR 28](https://github.com/onlygenerated/game-experiments/pull/28) |
