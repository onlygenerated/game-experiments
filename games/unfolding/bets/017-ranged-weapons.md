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

- **Slice 2: monsters that shoot back** (2026-12-10, small item). In a world of variables, 20% of
  goblins on floor 2 and down are **goblin archers** (tagged on a random stream of their own, never
  a boss or the Hunter). An archer that sees the hero along a clear line 2–5 tiles off shoots
  instead of walking: attack ×0.6, minus your defence and Strike's guard; another body in the
  way blocks it. Up close it fights like any goblin; it doesn't run. Names read "goblin archer";
  shot lines reuse "hits you from afar". Numbers in `src/engine/archers.ts`, words in
  `src/copy/archer-text.ts`, tests in `src/__tests__/archers.test.ts`, probe `tools/archer-probe.ts`.
  **UI:** archers carry a small bow mark at the shoulder on the map and Home's mini map (`drawArcherMark`, PR TBD); the shot already draws as a missile.
  Probe (24 worlds, 4,000 actions, explorer AI): with archers 3 deaths (none to an archer),
  floor 9.7, about 8 shots at the hero a run; without, 2 deaths, floor 9.9.
  Prior art: Shattered Pixel Dungeon's gnoll tricksters throw darts from range
  (https://tvtropes.org/pmwiki/pmwiki.php/Characters/ShatteredPixelDungeon); Brogue's centaurs
  shoot arrows and keep their distance (https://www.roguebasin.com/index.php/Brogue); NetHack's
  monsters fire arrows and throw daggers when lined up with you
  (https://nethackwiki.com/wiki/Arrow).

## Fun test (Phil)
1. Does picking off a foe as it walks up feel good, or like busywork before the real fight?
2. Is a bow worth its slot next to a good sword by floor 5, or does it fade out?
3. Watching the AI: does it shoot when you would?

## Results
**Phil, 2026-12-09:** "bows and staffs are keep."

## Verdict
**Keep** (Phil, 2026-12-09). Next slices are candidates under "Not yet".

## Not yet
- Foes that keep their distance (archers that step back, like the parked Volley skirmishers).
- A bow that pierces, or a ranged-only character.
- Ranged magic (I-23) and throwing (I-08) on the same `Shot`.
