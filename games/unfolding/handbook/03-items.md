# 3. Items

Everything a hero can find, carry, wield, wear, read, drink, throw or eat.
Code: `src/engine/content.ts` (weapons, armour, item making), `enchantments.ts`, `ranged.ts`,
`throwing.ts`, `scrolls.ts`, `buffs.ts`, `balance.ts` (potions, food, gold, prices).
Names: `src/copy/old-stone.ts`, `ranged-text.ts`, `throw-text.ts`, `enchant-text.ts`, `scrolls-text.ts`.

Pack holds **12** things (worn and wielded gear doesn't count).

---

## 3.1 Melee weapons

"Found from floor" = can turn up one floor above this; newer kinds are favoured deeper.
Durability shown is the table value ×2 (the code doubles every piece).

| Weapon | Attack | Weight | Durability | Found from floor | Phil's changes / notes |
|---|---|---|---|---|---|
| Dagger | 2 | 1 | 60 | 1 | |
| Short Sword | 3 | 2 | 80 | 1 | |
| Spear | 4 | 3 | 70 | 2 | |
| War Axe | 6 | 5 | 60 | 3 | |
| Greatsword | 8 | 6 | 90 | 3 | |
| Maul | 10 | 8 | 100 | 5 | |

30% of weapons are ember or frost (Elements).

## 3.2 Armour

| Armour | Defence | Weight | Durability | Found from floor | Phil's changes / notes |
|---|---|---|---|---|---|
| Leather | 1 | 1 | 80 | 1 | |
| Chain Mail | 2 | 3 | 100 | 2 | |
| Plate | 4 | 5 | 120 | 4 | |

## 3.3 Masterwork (rare) gear (bet 011)

| Thing | Value now | Phil's changes / notes |
|---|---|---|
| Chance any weapon or armour found is Masterwork | 3% | |
| Treasury and armoury | always hold 1 (plus the Rogue's locked one) | |
| Bonus | Attack or defence +2, durability ×2 | |
| Enchantment | Always one; never cursed | |

## 3.4 Enchantments (bet 016)

Chance a weapon or armour from floor 2 is enchanted: **15%** × the world's Magic scale.
Bows take weapon enchantments.

| Enchantment | On | Effect | Numbers | Phil's changes / notes |
|---|---|---|---|---|
| Keen | Weapon | Chance of a critical hit | 20% chance, ×2 damage | |
| Vampiric | Weapon | HP back on every hit | +1 | |
| Stunning | Weapon | Chance to stun for 1 turn | 25% | |
| Slaying | Weapon | Extra damage to one family (never the world's own Ruling family) | ×2 | |
| Thorns | Armour | A monster that hits you up close takes damage | 2 | |
| Vitality | Armour | Max HP + | +5 | |
| Evasion | Armour | Monsters' chance to hit you × | ×0.8 | |
| Mending | Armour | HP back over time | 1 HP every 8 turns | |
| Seeing | Armour | Sight + | +2 tiles | |

What the AI thinks an enchantment is worth: like +0.75 attack or defence.

## 3.5 Curses (bet 016)

Chance a plain-looking piece from floor 2 is cursed instead: **12%** × the Magic scale's curse
number. Hidden until worn; won't come off until an Enchant scroll lifts it (or it breaks).

| Curse | On | Effect | Numbers | Phil's changes / notes |
|---|---|---|---|---|
| Merciful | Weapon | Chance a hit heals the monster | 25%, 2 HP | |
| Clumsy | Weapon | Chance a swing misses outright | 20% | |
| Thirsting | Weapon | Chance a hit costs you HP (never your last) | 25%, 1 HP | |
| Frailty | Armour | Max HP − | −5 | |
| Vulnerability | Armour | Every blow that lands does more | +1 | |
| Gloom | Armour | Sight − | −2 tiles | |

## 3.6 Ranged weapons: launchers (bet 017)

Go in a ranged slot of their own. Ammunition never runs out. Shot damage +1 for every 2 hero
levels past the first. Floor 1 always has a sling or short bow; deeper floors have a launcher
or staff 30% of the time.

| Launcher | Damage | Range | Turns per shot | Found from floor | Phil's changes / notes |
|---|---|---|---|---|---|
| Sling | 1 | 4 | 1 | 1 | |
| Short bow | 2 | 5 | 1 | 1 | |
| Longbow | 3 | 6 | 1 | 3 | |
| Crossbow | 5 | 5 | 2 | 4 | |

## 3.7 Staffs: ranged magic (bet 018)

Same slot and line as a bow; charges refill by themselves, whether held or carried. Floor 2
always has a staff; deeper, a launcher lying there is a staff 40% of the time.

| Staff | Damage | Range | Charges | Turns per charge | Special | Phil's changes / notes |
|---|---|---|---|---|---|---|
| Firebolt | 4 | 6 | 3 | 12 | — | |
| Lightning | 3 | 5 | 3 | 15 | Passes through every monster in its line | |
| Frost | 2 | 5 | 3 | 12 | Stuns for 2 turns | |

## 3.8 Throwing (bet 021)

Stacks in the pack, one slot per kind. +1 damage per 2 hero levels past the first. Floor 1
always has darts; deeper floors have a pile 45% of the time.

| Thrown | Damage | Range | Pile size | After the throw | Found from floor | Odds weight | Phil's changes / notes |
|---|---|---|---|---|---|---|---|
| Darts | 2 | 5 | 5–8 | Lands; walk over to pick up | 1 | 3 | |
| Javelins | 5 | 4 | 2–3 | Lands; walk over to pick up | 3 | 2 | |
| Fire flasks | 4 | 4 | 1–2 | Used up; bursts, hitting every monster within 1 tile; never you | 2 | 2 | |

## 3.9 Scrolls (bet 015)

Read once. Floors 2+: 60% chance of one scroll, 25% chance of a second. Unread scrolls go by a
label shuffled per world until read.

| Scroll | Odds weight | Effect | Numbers | Phil's changes / notes |
|---|---|---|---|---|
| Enchant Weapon | 3 | Wielded weapon +1 attack; lifts its curse | +1 | |
| Enchant Armour | 3 | Worn armour +1 defence; lifts its curse | +1 | |
| Teleportation | 2 | Puts you somewhere else on the floor | at least 8 tiles away | |
| Magic Mapping | 2 | Shows the whole floor | — | |
| Light | 2 | Sight + for a while | +3 tiles, 100 turns | |
| Identify | 2 | Names every unknown potion and scroll in the pack; shows curses | — | |
| Insight | 2 | Names 2 of the world's least-known hidden scales | 2 | |

## 3.10 Potions (bet 008, 020)

Each world splits its potions among the eight types by its potion shares (file 01). Untried
potions go by a look shuffled per world until drunk (or identified).

| Potion | Effect | Numbers | Phil's changes / notes |
|---|---|---|---|
| Healing | Heals a share of max HP | 40% of max HP, never less than 8 (Scholar ×1.5) | |
| Speed | You act twice per turn | 20 turns | |
| Detection | Every monster on the floor shows | 50 turns | |
| Juice | Fills hunger | 30% of a full bar (150) | |
| Experience | Straight to the next level | — | |
| Might (buff) | Attack × | ×1.5 for 30 turns | |
| Stoneskin (buff) | Defence + | +3 for 30 turns | |
| Regeneration (buff) | Heals over time | 1 HP every 2 turns for 30 turns | |

Buffs: drinking one you already have adds its turns, up to 2× its length. A Scholar's buffs last
×1.5 (the Brewer pair, file 08).

## 3.11 Food

| Food | Fills | Odds | Phil's changes / notes |
|---|---|---|---|
| Ration | 250 | 55% | |
| Dried Meat | 120 | 45% | |

Per floor: 1, plus a second 20% of the time (then × Abundance and the Food scale).

## 3.12 Gold

| Thing | Value now | Phil's changes / notes |
|---|---|---|
| Piles per floor | 1–3 | |
| Pile size | 3–8 + 2 × floor | |
| Use | Buying from merchants only | |

## 3.13 Loot per floor (before scales)

| Kind | Per floor | Phil's changes / notes |
|---|---|---|
| Potions | 1–2, minus 1 because every world has a merchant (so 0–1) | |
| Gold piles | 1–3 | |
| Weapon | 70% chance of 1 | |
| Armour | 40% chance of 1 | |
| Food | 1, +1 at 20% | |
| Scrolls | floor 2+: 60% one, 25% another | |
| Launcher or staff | floor 1 always (launcher), floor 2 always (staff), then 30% | |
| Throwing pile | floor 1 always (darts), then 45% | |

Then each kind is multiplied by Abundance × its share scale (rounded by chance).

## 3.14 What monsters drop

| Drop | Chance per kill (×1.5 Bestiary) | Phil's changes / notes |
|---|---|---|
| Gold | 25% (→ 37.5%) | |
| Potion | 6% (→ 9%) | |
| Food | 4% (→ 6%) | |
| Weapon or armour (60/40) | 3% (→ 4.5%) | |
| Boss prize | 1 weapon (60%) or armour (40%) made 2 floors deeper | |

## 3.15 Prices at the merchant

Selling fetches half.

| Item | Price | Phil's changes / notes |
|---|---|---|
| Potion | 10 + 2 × floor | |
| Scroll | 12 + 3 × floor | |
| Food | 6 + 2 × floor | |
| Weapon | 8 + 5 × attack + 2 × floor | |
| Armour | 8 + 6 × defence + 2 × floor | |
| Launcher | 10 + 4 × damage | |
| Staff | 16 + 4 × damage | |
| Thrown (each in the stack) | 2 + 1 × damage | |

Merchant stock: 2 potions, 1 food, 1 weapon and 1 armour made 1 floor deeper.
