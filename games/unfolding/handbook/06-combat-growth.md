# 6. Combat, growth and survival

The numbers every fight, level and meal runs on. Code: `src/rules/modules.ts` (hero numbers),
`src/engine/game.ts` (`harm`, `monsterAttack`, `kill`, `levelUps`, `xpNeeded`),
`src/engine/balance.ts`.

---

## 6.1 The hero's numbers

| Number | Formula now | Phil's changes / notes |
|---|---|---|
| Max HP | 20 + 4 × (VIT − 3) + 2 × (level − 1) − 4 (Arcana) + race/character/gear | |
| Attack | 2 + (STR − 3) − 1 + weapon attack + 2 (Durability, while holding a weapon) + traits | |
| Defence | armour + 1 (Durability, while wearing armour) + armour weight ÷ 3 (rounded down) + traits | |
| Your chance to hit | 85% + 3% per AGI above 3 (50%–98%) | |
| Monsters' chance to hit you | 80% − 4% per AGI above 3 (30%–95%) | |
| Sight | Light scale (2 / 5 / 9) + traits | |
| Mana | 3 + level (Scholar ×1.5) | |
| Weapon heavier than STR | Attacks take 2 turns | |
| Armour heavier than STR | Moves take 2 turns | |
| Stagger (stun for 1 turn on a hit) | 8% per weapon weight, at most 60% | |

## 6.2 Your blow, in order

| Step | Effect | Phil's changes / notes |
|---|---|---|
| 1 | Roll to hit (Clumsy curse: another 20% miss) | |
| 2 | Start from attack (shots and throws: their own damage) | |
| 3 | Elements: weapon vs a monster of the other element ×2, same element ×0.5 | |
| 4 | Sneak attack on an unaware monster ×2 (Rogue ×2.5) | |
| 5 | Slaying ×2; Shatter pair ×1.5 on a stunned monster | |
| 6 | Ward: Thick hide ×0.5 | |
| 7 | Minus the monster's defence (and Lock-bound +4); at least 1 | |
| 8 | Weapon wears 1; if it breaks, this blow ×3 | |
| 9 | Keen: 20% chance ×2 (Rogue's Cutthroat pair: 40%) | |
| 10 | Afterwards: Vampiric +1 HP, stun (Stunning 25%, Frost staff 2 turns, stagger) | |

## 6.3 A monster's blow, in order

| Step | Effect | Phil's changes / notes |
|---|---|---|
| 1 | Roll to hit (your Evasion ×0.8; Halfling ×0.9) | |
| 2 | Attack − your defence − 1 (you guard as they close in); at least 1 | |
| 3 | + Vulnerability curse 1, + Venom ward 3 | |
| 4 | Fighter: the first blow from each monster ×0.5 | |
| 5 | Archer's shot: goblin attack × 0.6 | |
| 6 | Your armour wears 1 | |
| 7 | Thorns: it takes 2 back (×2 with the Spiked Shell pair) | |

## 6.4 XP and levels (I-28, bet 028)

| Number | Value now | Phil's changes / notes |
|---|---|---|
| XP for level L → L+1 | 6 × L^2.3, rounded (÷ Growth scale) | |
| XP from a monster | its base XP + its floor | |
| Monster below your level | −20% XP per level between, never under 20% | |
| Each level | 1 stat point, max HP +2 | |
| Where a fresh hero wins (probe) | about level 8.7 | |

| Level | XP to next | Total XP to reach next | Phil's changes / notes |
|---|---|---|---|
| 1 | 6 | 6 | |
| 2 | 30 | 36 | |
| 3 | 75 | 111 | |
| 4 | 146 | 257 | |
| 5 | 243 | 500 | |
| 6 | 370 | 870 | |
| 7 | 527 | 1,397 | |
| 8 | 717 | 2,114 | |
| 9 | 940 | 3,054 | |
| 10 | 1,197 | 4,251 | |
| 11 | 1,491 | 5,742 | |
| 12 | 1,821 | 7,563 | |
| 13 | 2,189 | 9,752 | |
| 14 | 2,596 | 12,348 | |
| 15 | 3,042 | 15,390 | |

## 6.5 Hunger and healing

| Number | Value now | Phil's changes / notes |
|---|---|---|
| Full bar | 500 | |
| Drain | 1 a turn × Appetite (0.5 / 1 / 2) × traits | |
| Regenerate | 1 HP every 10 turns while the bar is at least half full (Forager every 5) | |
| Starving | lose 1 HP every 5 turns | |
| Food | Ration 250, Dried Meat 120 | |
| Healing potion | 40% of max HP, at least 8 | |
| Arcana: Mend | 3 mana, heals 30% | |
| Arcana: Cleave | 2 mana | |
| Mana back | 1 every 10 turns | |

## 6.6 Durability

| Number | Value now | Phil's changes / notes |
|---|---|---|
| Gear durability | table value × 2 (file 03) | |
| Wear | 1 per blow given (weapon) or taken (armour) | |
| Weapon breaks | that blow ×3; the weapon is gone | |
| Armour breaks | gone | |
| Repairs | none | |

## 6.7 Elements

| Number | Value now | Phil's changes / notes |
|---|---|---|
| Elements | Ember, Frost | |
| Elemental weapons | 30% | |
| Elemental monsters | 25% | |
| Against the other element | ×2 | |
| Against its own element | ×0.5 | |
| Ember stones on floors | burn 2 | |
