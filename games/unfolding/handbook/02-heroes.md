# 2. Heroes: races, characters, skill flags, abilities

A hero is a **race** (the body: 7 stat points and a body trait) plus a **character** (the
training: 3 more points, a trait, likes and dislikes, a skill flag and an ability).
Code: `src/rules/races.ts`, `src/rules/characters.ts`, `src/engine/flags.ts`; words in
`src/copy/race-text.ts`, `src/copy/characters-text.ts`, `src/copy/flag-text.ts`.

Stats: **STR** (damage, carrying heavy gear), **AGI** (hitting, dodging), **VIT** (max HP).

---

## 2.1 Races (bet 027)

| Race | STR | AGI | VIT | Body trait | Phil's changes / notes |
|---|---|---|---|---|---|
| Human | 2 | 2 | 3 | Max HP +3 | |
| Dwarf | 3 | 1 | 3 | Defence +1 | |
| Elf | 1 | 3 | 3 | Sight +1 | |
| Halfling | 2 | 3 | 2 | Hunger ×0.75; monsters' chance to hit you ×0.9 | |

## 2.2 Characters (bet 004, reworked 008, 027)

Points shown are the character's **total with a Human** (Human 2/2/3 + the character's 3).
Another race shifts them by its difference from Human.

| Character (code id) | STR | AGI | VIT | Trait | Likes (scale, end) | Dislikes (scale, end) | Phil's changes / notes |
|---|---|---|---|---|---|---|---|
| Fighter (`fighter`) | 5 | 2 | 3 | Weapon +1 attack; sight −1 and no sneak attacks; hunger ×1.5 | Weapons high, Armour high | Light low, Appetite high | |
| Rogue (`lamplighter`) | 2 | 5 | 3 | Sight +2; sneak attack +0.5 (×2.5) | Light low | Aggression high, Toughness high | |
| Forager (`forager`) | 3 | 3 | 4 | Hunger ×0.5; regenerates twice as often; max HP −2 more from Arcana | Appetite high, Food low | Weapons low | |
| Scholar (`scholar`) | 2 | 4 | 4 | Potions heal ×1.5; mana ×1.5; pays half of Arcana's HP cost; names 1 hidden scale on arriving in a world | Potions high | Toughness high, Density high | |

## 2.3 Skill flags (bet 027 slice 2)

Each character has one flag. 10% of weapons, armour, bows and staffs found from floor 2 need a
flag: they are +2 better (attack or defence), and only a hero with that flag can wield or wear
them. Anyone can carry and sell them. Never on Masterwork pieces.

| Flag | Character | Gear that can need it | Breaks this boss ward (hard-step boss) | Ward's effect on heroes without it | Phil's changes / notes |
|---|---|---|---|---|---|
| Heavy arms | Fighter | Weapons, armour | Thick hide | Your damage ×0.5 | |
| Locks | Rogue | Weapons | Lock-bound armour | Boss defence +4 | |
| Wildcraft | Forager | Armour, bows | Venom | Its hits do +3 | |
| Runes | Scholar | Staffs | Rune ward | Regains 3 HP every turn | |

| Number | Value now | Phil's changes / notes |
|---|---|---|
| Share of gear that needs a flag | 10% | |
| From floor | 2 | |
| Bonus on flagged gear | +2 | |
| Flags per hero | 1 (from the character only) | |

## 2.4 Abilities (bet 027 slice 4)

| Character | Ability | Numbers | Phil's changes / notes |
|---|---|---|---|
| Fighter | Steady: the first blow that lands from each monster does half damage | ×0.5 | |
| Rogue | Locks: every treasury and armoury holds 1 extra locked Masterwork piece only the Rogue can open | 1 piece | |
| Forager | Forage: finds food on arriving at each new floor (floor 2+, worlds with hunger) | 1 food | |
| Scholar | Reads the signs: names the least-known hidden scale on arriving in a world (once per world) | 1 scale | |

## 2.5 Starting numbers for every race × character

Computed from the code in a world with every scale at 50, level 1, nothing equipped.
Attack shown is bare-handed; a weapon adds its attack + 1 (+2 more from Durability, +1 more for
a Fighter). "Monster hit" is monsters' chance to hit you.

| Race | Character | STR/AGI/VIT | Max HP | Attack | Defence | Your hit | Monster hit | Sight | Mana | Phil's changes / notes |
|---|---|---|---|---|---|---|---|---|---|---|
| Human | Fighter | 5/2/3 | 19 | 3 | 0 | 82% | 84% | 4 | 4 | |
| Human | Rogue | 2/5/3 | 19 | 1 | 0 | 91% | 72% | 7 | 4 | |
| Human | Forager | 3/3/4 | 21 | 1 | 0 | 85% | 80% | 5 | 4 | |
| Human | Scholar | 2/4/4 | 25 | 1 | 0 | 88% | 76% | 5 | 6 | |
| Dwarf | Fighter | 6/1/3 | 16 | 4 | 1 | 79% | 88% | 4 | 4 | |
| Dwarf | Rogue | 3/4/3 | 16 | 1 | 1 | 88% | 76% | 7 | 4 | |
| Dwarf | Forager | 4/2/4 | 18 | 2 | 1 | 82% | 84% | 5 | 4 | |
| Dwarf | Scholar | 3/3/4 | 22 | 1 | 1 | 85% | 80% | 5 | 6 | |
| Elf | Fighter | 4/3/3 | 16 | 2 | 0 | 85% | 80% | 5 | 4 | |
| Elf | Rogue | 1/6/3 | 16 | 1 | 0 | 94% | 68% | 8 | 4 | |
| Elf | Forager | 2/4/4 | 18 | 1 | 0 | 88% | 76% | 6 | 4 | |
| Elf | Scholar | 1/5/4 | 22 | 1 | 0 | 91% | 72% | 6 | 6 | |
| Halfling | Fighter | 5/3/2 | 12 | 3 | 0 | 85% | 72% | 4 | 4 | |
| Halfling | Rogue | 2/6/2 | 12 | 1 | 0 | 94% | 61% | 7 | 4 | |
| Halfling | Forager | 3/4/3 | 14 | 1 | 0 | 88% | 68% | 5 | 4 | |
| Halfling | Scholar | 2/5/3 | 18 | 1 | 0 | 91% | 65% | 5 | 6 | |

Things that stand out (for your planning, not changed): the Scholar has the most HP of any
character; the Fighter the least among Humans. A Fighter with a Dagger hits for 8, a Rogue with
the same Dagger for 5.

## 2.6 Levelling up

| Thing | Value now | Phil's changes / notes |
|---|---|---|
| XP to next level | 6 × level^2.3 (table in file 06) | |
| Each level | Max HP +2, current HP +2, 1 stat point to place | |
| A point in VIT | Max HP +4 (and current HP +4) | |
| A point in STR | Attack +1; heavier gear without slowing | |
| A point in AGI | Your hit +3% (50%–98%), monsters' hit −4% (30%–95%) | |
| Mana | +1 per level | |
| Who places the point | The player, or the AI's Orders (random by default) | |
| Level pause | Alert "Level up" pauses live worlds by default | |
