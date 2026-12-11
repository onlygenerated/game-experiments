# 7. Between worlds: pool, unlocks, roster, depot, live worlds, alerts

The loop outside a single dungeon. Code: `src/engine/pool.ts`, `unlocks.ts`, `roster.ts`,
`depot.ts`; `src/ui/many-worlds.ts`, `src/ui/dashboard.ts`, `src/ui/alerts.ts`.
Offer prose: `src/story/intros.ts`.

---

## 7.1 The pool of offered worlds (bet 028)

| Rule | Value now | Phil's changes / notes |
|---|---|---|
| Offers on a first visit | 3 | |
| Fewest on the board | 1 (taking the last brings a new one) | |
| Most on the board | 5 | |
| A world from the board is won | +2 offers | |
| It ends any other way (fell or left) | +1 offer | |
| Party level | average level of living heroes, rounded | |
| A batch of offers | spread at party level +0, +1, −1, +2 (shuffled) | |
| A single new offer | step −1 (weight 1), 0 (2), +1 (2), +2 (1) | |
| Difficulty range | 1 to 12 | |
| Expiry, refresh, reroll | none | |
| How an offer reads | An NPC who knows the world (2 tellers per setting) tells Setting, Ruling family and Goal plainly, the scales only as hints | |

## 7.2 Unlock track (bet 025)

Each world won opens the next step for every later world. Past the end, every win brings a recruit.

| Win # | Opens | Phil's changes / notes |
|---|---|---|
| 1 | A new hero joins the roster | |
| 2 | Building your own heroes | |
| 3 | Slimes (monster family) | |
| 4 | Crypt (setting) | |
| 5 | Hunted (flag) | |
| 6 | A new hero | |
| 7 | Fortress (setting) | |
| 8 | Locked stairs (flag) | |
| 9+ | A new hero each | |

## 7.3 Roster (bet 024, 025)

| Rule | Value now | Phil's changes / notes |
|---|---|---|
| Starting heroes | 4, each a random race and character | |
| Heroes per world | 1 at a time | |
| Rejoining a world | Any free roster hero, from floor 1, floors as left, when its hero fell (their things lie there) or left through a portal (no pile) | Left worlds: Phil, 2026-12-11 |
| Building a hero | Locked until the 2nd win | |
| A hero who falls | Gone for good | |
| A hero who wins | Returns at their level and stats, bringing 1 thing they pick (the AI picks for AI heroes) | |
| Gold | Stays behind | |
| A hero whose world you forget before it ends | Returns as they set off | |
| Coming home by retreat | Not possible yet (I-33) | |

AI's pick of what to bring home (score): gear 10 + 6 × (attack + defence); +8 per enchant level
(+N); +15 enchanted; +10 Masterwork; −30 cursed; throwing stack 6 + count; potion or scroll 8;
anything else 2.

## 7.4 Depot (bet 029)

| Rule | Value now | Phil's changes / notes |
|---|---|---|
| What goes in | A winner's one brought-home thing | |
| Shared by | All heroes | |
| Taken into a world | Up to 1 thing per hero (their own back by default) | |
| Taken thing if the hero falls | Lost | |
| Switching heroes or forgetting the world | It goes back | |
| Each entry remembers | Who brought it and from which world (for crafting later, I-34) | |

## 7.5 Live worlds (bet 006, 013)

| Rule | Value now | Phil's changes / notes |
|---|---|---|
| Worlds you can keep | Any number | |
| Pinned live at once | 3 | |
| Speeds | 2×, 4×, 8×, 16× (8× by default) | |
| Highlights | Above 2×, drops a world to 2× for fights, bosses, finds, new floors; shop trades and new gear linger 0.9 s | |
| Take control | Any move of yours; Watch hands it back to the AI | |

## 7.6 Alerts (bet 007)

Each alert can pause the world, flag it, or be off. Three presets; every alert can then be changed.

| Alert | Hands-on | Balanced (default) | Hands-off | Phil's changes / notes |
|---|---|---|---|---|
| Low health (below) | pause (35%) | pause (25%) | pause (15%) | |
| Level up | pause | pause | off | |
| Shop | pause | flag | off | |
| Boss in sight | pause | pause | flag | |
| Quest | pause | pause | flag | |
| Special room | flag | flag | flag | |
| Rare item | flag | flag | flag | |
| Portal | pause | flag | flag | |
| Shrine (old worlds only) | pause | pause | off | |
