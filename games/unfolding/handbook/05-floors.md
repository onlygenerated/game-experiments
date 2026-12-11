# 5. Floors, rooms and what sits on them

Code: `src/engine/dungeon.ts` (layouts), `src/engine/game.ts` (placing bosses, rooms, merchant,
portal, key, relic, scrolls), `balance.ts` (special, maze, hall, ruins, space), `portal.ts`.
Words: `src/copy/world-text.ts` (FLOOR_TYPE_WORDS).

Layouts are a pure function of world seed and floor. Floors you leave are remembered. Every
floor below the first has stairs up.

---

## 5.1 Floor types (bet 009)

Each floor rolls its own type from the world's floor-type shares (file 01).

| Floor type | What it looks like | Numbers | Phil's changes / notes |
|---|---|---|---|
| Rooms and corridors | Rooms joined by corridors (the classic) | — | |
| Caverns | Open caves, no doors | 45% wall to start, 5 smoothing passes, at least 420 open tiles; monsters ×0.75 | |
| Maze | Narrow passages | 30% of dead ends knocked through into loops; 4 chambers (3×3) per floor | |
| Pillared hall | One great hall held up by pillars | 25% of pillars missing; 6 alcoves in the outer wall | |
| Warrens | Many small rooms packed close | — | |
| Ruins | Walls fallen in places | 50% of walls between open tiles fallen; 12% rubble on room tiles | |

## 5.2 What every floor can hold, in the order it is placed

| Thing | When | Numbers | Phil's changes / notes |
|---|---|---|---|
| Monsters and loot | Every floor | Files 03 and 04 | |
| Merchant | Every floor (Commerce is always on) | Stock: 2 potions, 1 food, 1 weapon, 1 armour | |
| Key (Locked stairs flag) | Every floor but the last | At least 40% of the longest walk from the stairs | |
| Boss | Every 3rd floor and the last floor | File 04 | |
| Relic (Recover the relic goal) | Last floor | File 01 | |
| Special room | Floor 2+, not the last floor | 40% chance | |
| Portal | One floor per world, rolled 3–6 (always above the last floor) | At least 35% of the longest walk from where you arrive; a Slaying weapon beside it | |
| Scrolls | Floor 2+ | 60% one, 25% a second | |
| Launcher / staff | Floor 1 always (launcher), floor 2 always (staff), then 30% | | |
| Throwing pile | Floor 1 always (darts), then 45% | | |
| Food from Forage | Floor 2+, Forager only | 1 | |

## 5.3 Special rooms (bet 011)

40% of floors from floor 2 have one, picked by weight; the Setting's favourite counts double
(file 01). A room needs at least 9 tiles.

| Room | Weight | What's in it | Phil's changes / notes |
|---|---|---|---|
| Treasury | 2 | 1 Masterwork piece, 3–4 gold piles, 1–2 sleeping guards; plus 1 locked Masterwork for a Rogue | |
| Armoury | 3 | 1 Masterwork piece and 2–3 more weapons/armour; plus 1 locked Masterwork for a Rogue | |
| Larder | 3 | 3–4 things, food and potions in turn | |
| Den | 2 | 4–6 sleeping Ruling-family monsters and 2 gold piles | |

## 5.4 Depth landmarks

| Floor | What happens | Phil's changes / notes |
|---|---|---|
| 1 | Darts and a sling or short bow always lie here | |
| 2 | A staff always lies here; scrolls, special rooms, enchantments, curses, skill-flag gear and goblin archers start; Hunted starts | |
| 3 | First boss; portal can be here (3–6); javelins start | |
| 4 | Goblins join the mix; Plate armour can turn up | |
| 5 | Slimes join the mix; Maul can turn up | |
| 6 | Second boss; earliest relic floor | |
| 7–9 | The hard step; its boss on 9 | |
| 8–14 | Slay the Warden worlds end here | |
| 10–20 | Reach the bottom worlds end here | |

## 5.5 Portals (bet 005)

| Rule | Value now | Phil's changes / notes |
|---|---|---|
| Portals per world | 1 | |
| Floor | rolled 3–6, above the last floor | |
| Where to | Any world with no hero in it now (fell, left, or never started) and not won | A world whose hero has rejoined, even before setting off, takes no visitor (2026-12-11) |
| What crosses | The hero and everything they carry; they arrive on the other world's portal floor and take on its quest | |
| The world left behind | Waits, open, for a visitor, or for any roster hero you send in: from floor 1, floors as the first hero left them, no fallen pile. A world holding a rejoined hero takes no visitor | Phil, 2026-12-11 |
| Uses | Unlimited (I-24 limited uses is open) | |
| AI | Crosses when another open world suits its hero better by what is known, or to fetch the hard-step help, then comes home (Portal alert lets you choose) | |
