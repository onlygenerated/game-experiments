# 4. Monsters and bosses

Code: `src/engine/content.ts` (MONSTERS, monster making, counts), `balance.ts` (bosses, quests,
flags), `gates.ts` (hard step), `archers.ts`, `flags.ts` (wards); names in `src/copy/old-stone.ts`
and `src/copy/world-text.ts` (boss names).

---

## 4.1 The four families

| Family | HP | Attack | Defence | Base XP | Speed | Moves | Phil's changes / notes |
|---|---|---|---|---|---|---|---|
| Rat | 3 | 1 | 0 | 2 | 1 action a turn | Straight | |
| Bat | 4 | 2 | 0 | 3 | 2 actions a turn | Erratic | |
| Goblin | 8 | 3 | 1 | 5 | 1 action a turn | Straight; 20% are archers from floor 2 | |
| Slime | 12 | 2 | 0 | 4 | 1 action every 2 turns | Straight | |

25% of monsters are ember or frost.

## 4.2 How monsters grow with depth

| Number | Formula (Ramp and Toughness at 50) | Phil's changes / notes |
|---|---|---|
| HP | base + 2 per floor below the first (× Ramp), then × Toughness | |
| Attack | base + 1 per 2 floors below the first (× Ramp), then + Toughness | |
| XP | base + floor | |
| "Floor" used | the real floor + world difficulty − 1 (+6 more on the hard step) | |

Example values at scales 50, difficulty 1 (HP / attack / XP):

| Floor | Monsters on the floor | Rat | Bat | Goblin | Slime | Phil's changes / notes |
|---|---|---|---|---|---|---|
| 1 | 3 | 3 / 1 / 3 | 4 / 2 / 4 | 8 / 3 / 6 | 12 / 2 / 5 | |
| 2 | 4 | 5 / 1 / 4 | 6 / 2 / 5 | 10 / 3 / 7 | 14 / 2 / 6 | |
| 3 | 6 | 7 / 2 / 5 | 8 / 3 / 6 | 12 / 4 / 8 | 16 / 3 / 7 | |
| 4 | 7 | 9 / 2 / 6 | 10 / 3 / 7 | 14 / 4 / 9 | 18 / 3 / 8 | |
| 5 | 9 | 11 / 3 / 7 | 12 / 4 / 8 | 16 / 5 / 10 | 20 / 4 / 9 | |
| 6 | 10 | 13 / 3 / 8 | 14 / 4 / 9 | 18 / 5 / 11 | 22 / 4 / 10 | |
| 7 | 12 | 15 / 4 / 9 | 16 / 5 / 10 | 20 / 6 / 12 | 24 / 5 / 11 | |
| 8 | 13 | 17 / 4 / 10 | 18 / 5 / 11 | 22 / 6 / 13 | 26 / 5 / 12 | |
| 9 | 15 | 19 / 5 / 11 | 20 / 6 / 12 | 24 / 7 / 14 | 28 / 6 / 13 | |
| 10 | 16 | 21 / 5 / 12 | 22 / 6 / 13 | 26 / 7 / 15 | 30 / 6 / 14 | |
| 12 | 18 | 25 / 6 / 14 | 26 / 7 / 15 | 30 / 8 / 17 | 34 / 7 / 16 | |
| 15 | 18 | 31 / 8 / 17 | 32 / 9 / 18 | 36 / 10 / 20 | 40 / 9 / 19 | |
| 20 | 18 | 41 / 10 / 22 | 42 / 11 / 23 | 46 / 12 / 25 | 50 / 11 / 24 | |

On the hard step (floors 7–9) monsters are made 6 floors deeper: a floor-7 goblin is a
floor-13 goblin.

## 4.3 How many monsters

| Number | Value now | Phil's changes / notes |
|---|---|---|
| Per floor | 1 + (1.5 × floor, rounded up), at most 18; then × Density | |
| Caverns floors | × 0.75 (open ground, everyone reaches you at once) | |
| A floor that is one room | at most 1 per 14 tiles (at least 2) | |
| Kept away from where you arrive | 2 tiles | |

## 4.4 Which families appear when

| Family | Base odds weight | Appears from floor | Phil's changes / notes |
|---|---|---|---|
| Rat | 3 | 1 | |
| Bat | 2 | 1 | |
| Goblin | 2 | 4 | |
| Slime | 1 | 5 | |

Each weight is × the family's share (file 01: 0.1 at 0, 1 at 50, 3 at 100). A locked family
never appears unless it rules the world. On the hard step, 75% of monsters are the Ruling family
whatever the floor. See mismatches M-04 and M-05 in INDEX.

## 4.5 Goblin archers

| Number | Value now | Phil's changes / notes |
|---|---|---|
| Share of goblins that are archers | 20% | |
| From floor | 2 | |
| Range | 5 tiles (needs a clear line and to see you) | |
| Shot damage | goblin attack × 0.6 | |
| Up close | fights like any goblin; never runs away | |

## 4.6 Bosses (bet 010, 019)

A boss of the Ruling family guards the stairs down. It drops one weapon or armour made 2 floors
deeper. The AI fights a boss only if it expects to kill it in 75% of the time the boss needs to
kill it; otherwise it slips past.

| Boss | Where | Made deeper by | HP | Attack | XP | Phil's changes / notes |
|---|---|---|---|---|---|---|
| Boss | Every 3rd floor (3, 6, 12, 15…) and the last floor | +3 floors | ×3 | +1 | ×6 | |
| Hard-step boss (gatekeeper) | Floor 9 | +3 floors (+6 hard step) | ×8 | +4 | ×6 | |
| Warden (Slay goal) | Last floor | +3 floors | ×4 | +2 | ×10 | |

Example: a floor-3 goblin boss is a floor-6 goblin ×3: HP 54, attack 6, XP 66.

Names: the Rat King, the Bat Matriarch, the Goblin Warlord, the Slime Mother. The Warden has its
own name from the story intro.

### Boss wards (hard-step boss only, bet 027 slice 3)

Rolled per world; the matching skill flag ignores it. Table in file 02 (2.3).

## 4.7 The hard step (bet 019)

| Number | Value now | Phil's changes / notes |
|---|---|---|
| Steps | Floors come in steps of 3, a boss at the bottom of each | |
| Hard step | Step 3: floors 7–9 | |
| Foes there | made 6 floors deeper; 75% are the Ruling family | |
| Its boss | HP ×8, attack +4, a ward | |
| The help | A weapon of Slaying against this world's Ruling family (×2 damage). Never found in this world; one lies beside every other world's portal | |

## 4.8 Other monsters with jobs

| Who | Where | Numbers | Phil's changes / notes |
|---|---|---|---|
| Hunter (Hunted flag) | Follows you down from floor 2, 25 turns after you arrive | Ruling family, +2 floors deeper, HP ×2, XP ×5, keeps its wounds | |
| Relic guards | Around the relic | 2–3 asleep, Ruling family, +1 floor deeper | |
| Treasury guards | In a treasury | 1–2 asleep | |
| Den sleepers | In a den | 4–6 asleep, Ruling family | |

## 4.9 How monsters notice and lose you

| Number | Value at 50 | Moved by | Phil's changes / notes |
|---|---|---|---|
| Notice distance | 4 tiles | Aggression (2 / 4 / 7) | |
| Chance a monster out of sight loses you each turn | 15% | Aggression (35% / 15% / 3%) | |
| Sneak attack on an unaware monster | ×2 damage (Rogue ×2.5; Fighter none) | Light doesn't change it | |
