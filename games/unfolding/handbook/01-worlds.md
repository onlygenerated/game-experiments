# 1. Worlds: descriptors, scales, shares, flags

What a world is made of. Rolled once from the world's seed when it is made.
Code: `src/rules/world-model.ts` (the variables), `src/rules/dials.ts` (how they become engine numbers),
words in `src/copy/world-text.ts`.

Every new world is a **world of variables** (bet 008). It has:

- **Descriptors** you'd guess the moment a run starts: Setting, Ruling family, Goal.
- **13 scales**, 0 to 100. 50 is the game's base numbers exactly.
- **Shares**: how the monster mix, the potion mix and the floor-type mix split.
- **Flags**: rare twists (at most one per world).
- **Difficulty** (from the offer it came from, bet 028).

Write your changes in the last column, or edit any number in place.

---

## 1.1 How a roll works

| Thing | Value now | Phil's changes / notes |
|---|---|---|
| Centre of every roll | 50, plus the Setting's and Ruling family's tilts (tables below) | |
| Centre kept inside | 10 to 90 | |
| Spread | centre ± up to 35 (sum of 3 dice, so most land near the centre) | |
| Final value kept inside | 0 to 100 | |
| Floor-type shares | roll 20 lower than other shares, so most worlds lean on 2 or 3 floor types | |
| "Outlier" (called out on cards) | below 25 or above 75 | |
| A scale's effect | straight line between its numbers at 0, 50 and 100 | |

---

## 1.2 Descriptors

### Settings (5)

| Setting | Tilts (added to the centre of these rolls) | Favoured special room (×2 odds) | Phil's changes / notes |
|---|---|---|---|
| Caves | Light −10, Food +10, Abundance +10; Caverns floors +35, Rooms −15 | Den | |
| Crypt | Light −20, Food −15, Aggression +10; Detection potions +10; Maze +25, Warrens +15 | Treasury | |
| Fortress | Weapons +15, Armour +15, Light +15; Healing potions +15; Pillared hall +30, Rooms +15, Caverns −25 | Armoury | |
| Mines | Light −10, Toughness +10, Abundance +10; Detection potions +15; Caverns +20, Maze +15 | Treasury | |
| Sewers | Density +15, Food −10, Appetite +10; Warrens +25, Maze +10, Pillared hall −20 | Larder | |

Crypt and Fortress start locked (unlock track, file 07).

### Ruling family (4): which monster family runs the world

| Family | Tilts | Boss name | Phil's changes / notes |
|---|---|---|---|
| Rats | Density +25, Toughness −15; rat share +40; Warrens +15 | the Rat King | |
| Bats | Aggression +15, Food +10; Juice potions +10; bat share +40; Caverns +15 | the Bat Matriarch | |
| Goblins | Weapons +10, Toughness +10; goblin share +40; Ruins +20 | the Goblin Warlord | |
| Slimes | Ramp +10, Light −10, Aggression −10; slime share +40; Caverns +10, Maze +10 | the Slime Mother | |

The Ruling family also supplies every boss, the Warden, the relic guards, the hunter (Hunted
flag), the den's sleepers and most foes on the hard step (floors 7–9). Slimes start locked; a
locked family is absent from the world entirely unless it is the Ruling family.

### Goal (bet 014), rolled 1 : 1 : 1

| Goal | Last floor (rolled, inclusive) | How it is won | Phil's changes / notes |
|---|---|---|---|
| Reach the bottom | 10 to 20 (the Heart) | Reach the last floor | |
| Slay the Warden | 8 to 14 | Kill the Warden: a boss by the last stairs with HP ×4, attack +2, XP ×10 | |
| Recover the relic | 6 to 12 | Pick up the relic: lies at least 50% of the floor's longest walk from the stairs, with 2–3 sleeping Ruling-family guards made 1 floor deeper | |

---

## 1.3 The 13 scales

Each scale's effect at 0, 50 and 100 (straight line between). "×" multiplies, "+" adds.
Player words at each end are on the world card (Sparse/Swarming etc.); the bet-026 rule is that
scales are hidden and learned in play (1.6).

| Scale | What it sets | At 0 | At 50 | At 100 | Low word / high word | Phil's changes / notes |
|---|---|---|---|---|---|---|
| Density | Monsters per floor | ×0.5 | ×1 | ×2 | Sparse / Swarming | |
| Toughness | Monster max HP | ×0.6 | ×1 | ×1.6 | Weak / Brutal | |
| Toughness | Monster attack | −2 | +0 | +2 | | |
| Ramp | How fast monsters grow with depth | ×0.5 | ×1 | ×1.8 | Gentle / Steep | |
| Aggression | Tiles away a monster notices you | 2 | 4 | 7 | Docile / Relentless | |
| Aggression | Chance per turn an unsighted monster loses you | 35% | 15% | 3% | | |
| Abundance | Items per floor | ×0.4 | ×1 | ×2 | Scarce / Plentiful | |
| Weapons | Weapons' share of items | ×0.15 | ×1 | ×2.5 | Few / Many | |
| Armour | Armour's share of items | ×0.15 | ×1 | ×2.5 | Few / Many | |
| Potions | Potions' share of items | ×0.15 | ×1 | ×2.5 | Few / Many | |
| Food | Food's share of items | ×0.15 | ×1 | ×2.5 | Little / Lots | |
| Appetite | How fast hunger drains | ×0.5 | ×1 | ×2 | Slow / Fast | |
| Light | Sight radius (tiles) | 2 | 5 | 9 | Dark / Bright | |
| Growth | XP earned | ×0.6 | ×1 | ×1.6 | (see world-text.ts) | |
| Magic | Chance gear is enchanted | ×0 | ×1 | ×2.5 | (see world-text.ts) | |
| Magic | Chance plain-looking gear is cursed | ×0 | ×1 | ×2 | | |

Base item mix the share scales multiply (at 50): weapons 20, armour 15, potions 20, food 25 (weights).

---

## 1.4 Shares (each 0–100, relative to the others)

| Share group | Members | Effect curve (weight at 0 / 50 / 100) | Phil's changes / notes |
|---|---|---|---|
| Monster families | rat, bat, goblin, slime | 0.1 / 1 / 3 | |
| Potion types | healing, speed, detection, juice, experience, might, stoneskin, regeneration | 0 / 1 / 3 (0 = never found) | |
| Floor types | rooms, caverns, maze, hall, warrens, ruins | 0 / 1 / 3 (0 = never appears) | |

Note: the family share only matters once a family can appear at that depth (see file 04,
"which families appear when").

---

## 1.5 Flags (at most one per world)

| Flag | Chance per world | What it does | Numbers | Phil's changes / notes |
|---|---|---|---|---|
| Hunted | 12% | One unique Ruling-family monster follows you down, floor after floor, keeping its wounds | Arrives 25 turns after you reach a floor (floor 2+); made 2 floors deeper; HP ×2; XP ×5 | |
| Locked stairs | 12% | The stairs down open only with the key from that floor | Key lies at least 40% of the floor's longest walk from the stairs | |

Both start locked on the unlock track (file 07).

---

## 1.6 Hidden scales and how they become known (bet 026)

Scales start hidden. A world's story intro hints at them; each scale becomes known once heroes
in that world collect **5 credits** for it. Until then it shows as a range that narrows.
Knowledge belongs to the world, so every hero sent there adds to it.

| Thing the hero runs into | Credits it gives | Phil's changes / notes |
|---|---|---|
| New floor reached (floor 2+) | Ramp 1, Light 1 | |
| A monster seen for the first time | Density 0.25, Aggression 0.1 | |
| A monster's blow lands | Aggression 0.25, Toughness 0.1 | |
| A monster killed | Toughness 0.5, Growth 0.25 | |
| Any item seen for the first time | Abundance 0.25; Weapons, Armour, Potions, Food, Magic 0.1 each | |
| A weapon / armour / potion / food seen | That scale 1 | |
| An enchanted or cursed piece seen | Magic 1 | |
| Every 50 turns hungry | Appetite 0.5 | |
| A level gained | 1 to every scale, Growth 2 | |
| Character's own scales (likes/dislikes) | learned ×2 as fast | |
| Scroll of Insight | names 2 of the least-known scales outright | |
| Scholar arriving in a world | names 1 of the least-known scales (once per world) | |

---

## 1.7 Difficulty (bet 028)

| Thing | Value now | Phil's changes / notes |
|---|---|---|
| What it means | The hero level a world suits | |
| Range | 1 to 12 | |
| Effect | Each step above 1 makes every monster 1 floor deeper (HP, attack, XP) | |
| Not affected | Item quality, number of foes, which families appear (see mismatch M-05) | |

---

## 1.8 The engine rules underneath (all on, all at level 2)

A world of variables switches on all 13 engine rules at level 2 and lets the scales move their
numbers. The old idea of rolling each rule's **level 0–4** per world (bet 003, the 20-rule
"rules with dials" design) is no longer what new worlds do: it lives on only behind
`?rulebook=1` and in the simulator. The table below is what's actually on in every world, so you
can decide whether any should become optional again or be retired.

| Rule | What it does in a world of variables | Numbers at level 2 (what plays now) | Moved by scale | Phil's changes / notes |
|---|---|---|---|---|
| Halls | Floors are full layouts | — | Floor types | |
| Peril | Monsters exist; damage scale | All blows ×1, XP ×1 | Density, Toughness | |
| Things | Potions and gold lie about | Potions 1–2 per floor (−1 with Commerce), gold piles 1–3 | Abundance, Potions | |
| Growth | XP, levels, stat points; foes grow with depth | 1 stat point per level; XP ×1; foe growth ×1 | Growth, Ramp | |
| Arms | Weapons and armour | Weapon 70% per floor, armour 40% | Weapons, Armour | |
| Durability | Gear wears and breaks; worn gear hits harder | Weapon +2 attack, armour +1 defence while held; wear 1 per use; breaking blow ×3 | — | |
| Weight | Gear heavier than STR slows you | Weapon over STR: attacks take 2 turns; armour over STR: moves take 2 turns; stagger 8% per weapon weight (max 60%); armour adds weight ÷ 3 defence | — | |
| Elements | Ember and frost on gear, monsters and floor stones | Weak element ×2, same element ×0.5; burn 2; 30% of weapons and 25% of monsters elemental | — | |
| Darkness | Limited sight, sneak attacks | Sight 5, sneak attack ×2, notice 4, lose 15% | Light, Aggression | |
| Hunger | Satiety drains; regen while fed | See file 06 | Appetite, Food | |
| Arcana | Mana and two abilities | Max HP −4; mana 3 + level; Cleave costs 2, Mend costs 3 (heals 30%); +1 mana per 10 turns | — | |
| Bestiary | More monster kinds deeper; drops | Drops ×1.5 | — | |
| Commerce | A merchant on every floor | Prices ×1, sell for half | — | |

### The 20-rule dial catalogue (parked, for reference)

From the "Rules with dials" design (artifact XxpVEEkmGwTuG7MC4Bx71s). Built = has numbers in
`DIAL` in `src/rules/dials.ts`. None of these levels are rolled in new worlds today.

| Rule | Start class | Built | Level 1 / 2 / 3 / 4 headline | Phil's changes / notes |
|---|---|---|---|---|
| Peril | starter | yes | dmg ×0.8 / 1 / 1.25 / 1.5 (4: first blow ×2) | |
| Hunger | starter | yes | drain ×0.5 / 1 / 1.5 / 2 | |
| Weight | seeded | yes | stagger 4% / 8% / 12% / 12% (4: gear over STR useless) | |
| Durability | seeded | yes | wear ×0.5 / 1 / 1.5 / 1 (4: shatter in 10 uses) | |
| Darkness | starter | yes | sight 7 / 5 / 3 / 1 (4: sneak kills) | |
| Growth | starter | yes | XP ×0.8 / 1 / 1.3 / 1.3 (4: stat point every 3rd kill) | |
| Things | starter | yes | items ×0.75 / 1 / 1.4 / 2 | |
| Elements | starter | yes | weak ×1.5 / 2 / 3 / 3 | |
| Arcana | seeded | yes | mana ×0.75 / 1 / 1.25 / 1.5 | |
| Bestiary | never | yes | drops ×1.25 / 1.5 / 2 / 2.5 | |
| Commerce | seeded | yes | prices ×0.75 / 1 / 1.5 / 1.5 | |
| Momentum | starter | no | | |
| Afflictions | seeded | no | | |
| Morale | starter | no | | |
| Noise | starter | no | | |
| Traps | starter | no | | |
| Chemistry | seeded | no | | |
| Fatigue | starter | no | | |
| Encumbrance | seeded | no | | |
| Tempo | starter | no | | |
