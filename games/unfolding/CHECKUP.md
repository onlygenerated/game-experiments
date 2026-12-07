# Unfolding — Checkup

Unfolding scored against the checklist in
[docs/reference/roguelike-design.md](../../docs/reference/roguelike-design.md). Re-score when
starting a new round of bets and when switching to polish mode. Every **No** or **?** is a
candidate bet for PLAN.md's *Next up*.

**Last scored: 2026-12-07, from the code and notes, before any play session.** Many items can
only be answered by playing on a real phone; those are marked **?** until then.

| Checklist item | Score | Note |
|---|---|---|
| Frequent choices among a few options, made before the outcome is known | Partly | A rule shrine on every floor offers a pick with a personal preview. Between shrines the choices are mostly where to walk and whom to fight. |
| Randomness lands before decisions, not after | Partly | Floors, items and offers are rolled up front, but attacks roll a hit chance and Peril 3+ adds criticals after you commit. |
| A playtester can explain why they died, every time | ? | Watch mode's death screen replays the last seconds. Untested with a human. |
| Levels always completable, no stacked unfair hazards | ? | Floors are connected by construction; hazard spacing not checked. |
| At least one synergy can break the game on a good run | ? | Bet 002 (dials) aims at this. |
| First minutes are fast and vary between runs | No | Confirmed by Phil's play session (2026-12-07): starting with nothing isn't fun. Bet 003. |
| Restarting after a death takes seconds | ? | New heir is one screen away; not timed. |
| A full run fits in 5 to 20 minutes | ? | Unmeasured for a human player. |
| Saves mid-run and resumes after the OS kills the app | Partly | The run is saved to localStorage as you play; resume after a killed tab not tested. |
| Everything inspectable without hover | Partly | Long press and Look mode describe tiles; pack items and shrine cards not checked. |
| Core actions reachable with one thumb | Partly | One action row at the bottom on phones; not tested one-handed. |
| Effect text short enough for a phone | ? | |
| Frame rate holds, phone stays cool in busy fights | ? | Spell effects and particles added in PR 13. |
| Tested on a real phone | ? | Smoke tests emulate a phone in headless Chromium. |
| Meta-progression adds options more than raw power | Partly | Three Boons unlock Orders (options); five add power (potions, +2 VIT, fewer foes, an extra heir). Phil agrees (2026-12-07); expeditions killed in bet 001. |
| A post-win difficulty ladder exists or is planned | Partly | Expedition rungs raise the quota; reaching the Heart starts a new Age, with no harder setting after it. |
| Runs can be seeded and replayed | Yes | Seeded worlds; `?seed=` in the game and simulator. |
| Pick rates and win rates are logged | Partly | Probes compare depth per rule and per dial; no pick-rate logging from real play. |
