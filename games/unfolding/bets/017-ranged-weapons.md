# 017 Ranged weapons
Status: Keep · Stream: mechanics, then UI (Fire and aim) · Opened 2026-12-09
Draws on: roguelike-design, "Items that change how you play, not just bigger numbers".
Grows from [I-22](../IDEAS.md#i-22-ranged-weapons). Ranged magic ([I-23](../IDEAS.md)) comes
next on the same fire path.

## Hypothesis
A bow carried beside the sword gives every fight an opening move: a few free shots while a foe
walks up, then the swap to steel. Choosing who to shoot first, and when a slow slime is worth
plinking at, is a small decision in every fight that melee alone doesn't have. Endless ammo keeps
it a choice about targets, not bookkeeping.

## Prior art
- **Shattered Pixel Dungeon, the Spirit Bow.** The Huntress's bow never runs out of arrows and
  its damage grows with her level; it can carry enchantments. The model for this bet.
  https://pixeldungeon.fandom.com/wiki/Shattered_Pixel_Dungeon/Weapons
- **Dungeon Crawl Stone Soup, launchers.** Slings, bows and crossbows are wielded and fire from a
  quiver; one targeting screen serves launchers, throwing and spells.
  https://en.wikipedia.org/wiki/Dungeon_Crawl_Stone_Soup
- **NetHack, launchers.** Wield a launcher and fire matching ammo from a quiver; shots may break,
  the rest can be picked up. https://nethackwiki.com/wiki/Projectile
- **DoomRL.** A roguelike built on ranged weapons, ammo kinds and reloads.
  https://drl.chaosforge.org/wiki/Weapons

## Built
- **Slice 1** (this PR). Worlds of variables only.
  - A **bow slot** beside the melee weapon. Four launchers: Sling (shot 1, range 4), Short bow
    (2, range 5), Longbow (3, range 6, floor 3+), Crossbow (5, range 5, 2 turns a shot, floor 4+).
  - **Ammo is endless** (Phil, 2026-12-09): no counting, no picking up, no "out of ammo".
  - **Damage:** the bow's own number, +1 every 2 hero levels. No STR, no weight, no wear, no
    stagger, so a good melee weapon out-hits it up close.
  - **Fire:** the existing Fire button, F key, Look's Fire and tapping a foe in reach all work
    once a bow is equipped. The shot flies along a line and the first body stops it. Tapping a
    foe right next to you still swings.
  - **Enchantments and curses** roll on bows like weapons (Keen, Vampiric, Stunning, Slaying;
    Merciful, Clumsy, Thirsting). Enchant Weapon goes to the bow when the bow is cursed and the
    weapon isn't, or there is no weapon.
  - **Where:** a Sling or Short bow on floor 1 of every world of variables, then 25% of deeper
    floors, on a random stream of its own (other floor contents unchanged). Merchants price them.
    Testing mode drops one of each.
  - **AI:** takes up a bow (and a better one over a worse one), shoots the nearest foe in reach,
    swings instead when a foe is adjacent and its weapon hits harder per turn, and never shoots a
    boss it is steering clear of.
- Shared fire path for I-23: `Shot` (range, damage, turns, pierce, source item) in
  `src/engine/ranged.ts`; `Game.shot`, `Game.canFire`, `Game.shoot` and `Game.harm(m, shot)` in
  `src/engine/game.ts`. A staff or wand only needs to make its own `Shot`.
- Code: `src/engine/ranged.ts` (numbers), `src/copy/ranged-text.ts` (words), AI in
  `src/__tests__/bot.ts`, pack slot and facts in `src/ui/hud.ts`, bow sprite in
  `src/ui/art/sprites.ts`, tests in `src/__tests__/ranged.test.ts`.
- Bot numbers (24 worlds, up to 4,000 actions, explorer AI): with bows, 2 deaths, floor 10.9 on
  average, about 190 shots a run; without, 6 deaths, floor 9.9.

## Fun test (Phil)
1. Does picking off a foe as it walks up feel good, or like busywork before the real fight?
2. Is a bow worth its slot next to a good sword by floor 5, or does it fade out?
3. Watching the AI: does it shoot when you would?

## Results
**Phil, 2026-12-09:** "bows and staffs are keep."

## Verdict
**Keep** (Phil, 2026-12-09). Next slices are candidates under "Not yet".

## Not yet
- Foes that shoot back (the parked Volley goblins).
- A bow that pierces, or a ranged-only character.
- Ranged magic (I-23) and throwing (I-08) on the same `Shot`.
