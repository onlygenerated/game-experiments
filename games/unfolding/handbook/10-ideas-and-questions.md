# 10. Open ideas, open questions, waiting verdicts

Where things stand on 2026-12-10. Full entries (Phil's words, prior art) stay in
[../IDEAS.md](../IDEAS.md); bets in [../bets/](../bets/); bugs in [../BACKLOG.md](../BACKLOG.md).
Write a verdict, a priority or a change in the last column.

---

## 10.1 Ideas not built yet (or only partly)

| Id | Idea | Where it stands | Phil's changes / notes |
|---|---|---|---|
| I-02 | Parties across worlds: visitors through portals fight alongside as AI allies | Open; waits on portals feeling right | |
| I-10 | World goals and side quests | Goals built (bet 014); side quests from characters met on a floor still open | |
| I-12 | Worlds that run while you're away, with a "while you were gone" summary | Open | |
| I-13 | A story card when a world ends | Open | |
| I-14 | Daily world: one shared seed a day, one try | Open | |
| I-15 | Start and home screens from the ground up | Partly overtaken by bets 012, 026, 028 (home, offers, Hero step); no fresh review since | |
| I-18 | More enchantment types (stat bonuses, resistances, abilities) | Open; 9 enchantments and 6 curses exist (file 03) | |
| I-24 | Limited portal uses per hero | Open; next in PLAN's Next up | |
| I-29 | Ways to get roster heroes: rescue, reward | Starters and building done; rescue and reward open | |
| I-33 | Carry back more as heroes grow; coming home by retreat | 1 thing for winners built; `CARRY.items(level)` is the hook; retreat open | |
| I-34 | Crafting at the depot from things of different worlds | Open; depot entries already remember their world | |
| I-35 | Drafting and hiring heroes as their own ways | Building unlocked by wins; drafting and hiring open | |

## 10.2 Bets built and waiting for your play notes and verdict (Keep / Reshape / Kill)

| Bet | What it is | Phil's verdict / notes |
|---|---|---|
| 005 Portals | One portal per world (floor 3–6), cross into an empty world, carry on its quest | |
| 013 Highlights speed | 2×–16×, Highlights drops to 2× for what matters | |
| 021 Throwing | Darts, javelins, fire flasks | |
| 022 Synergies | Eight named pairs (file 08) | |
| 024 Roster | Heroes live outside worlds | |
| 025 Unlocks and hero reuse | Unlock track, winners come home | |
| 026 Story intros | NPC offers, hidden scales learned in play | |
| 027 Race, character, skill flags | Races, flags, wards, abilities | |
| 028 World pool | Offers around party level, difficulty number, steeper XP | |
| 029 Shared depot | Bank one thing, take one out | |

## 10.3 Questions left open in the bets and docs

| Question | Where it came from | Phil's answer / notes |
|---|---|---|
| Should Arcana (−4 max HP for a mana pool, Cleave and Mend) and Commerce (a merchant every floor, one fewer potion lying about) stay on in every world, become optional, or go? | Found writing this handbook (M-03) | |
| Should a world's Ruling family show up from floor 1, whatever its depth gate? | M-04 | |
| Should difficulty also change items, foe count or which families appear? | M-05 | |
| Pool counts (3 to start, +2 a win, +1 otherwise, 1–5 on the board), no expiry, no refresh: these were Claude's picks | Bet 028 | |
| Depot limit 1 and carry limit 1: grow with level, skills or modifiers? | Bets 025, 029 | |
| Does gold need a use beyond merchants? | DESIGN.md open question | |
| Do world scales change how a world plays, or only how it reads? | DESIGN.md open question (was about rule levels) | |
| With three worlds live, do you watch home or one world? | Bet 006 | |
| Retire the parked old-rules code (expeditions, premises, Means of Harm, `?rulebook=1`)? It also fixes the slow test (B-01) | BACKLOG B-06, needs your OK | |

## 10.4 Open bugs (BACKLOG)

| # | What | Phil's notes |
|---|---|---|
| B-01 | `parity.test.ts` makes `npm test` exit red even when every test passes (fixed by B-06) | |
| B-02 | Smoke test's press-and-hold checks fail on a busy machine (low) | |
| B-06 | Retire parked old-rules code and its tests (needs your OK) | |
