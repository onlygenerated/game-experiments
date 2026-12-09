# 018 Ranged magic
Status: Keep · Stream: mechanics, with UI hooks · Opened 2026-12-09
Draws on: roguelike-design, "Items that change how you play, not just bigger numbers".
Grows from [I-23](../IDEAS.md#i-23-ranged-magic). Built on bet [017](017-ranged-weapons.md)'s
fire path: a staff fires a bolt the same way a bow fires an arrow.

## Hypothesis
A staff that hits hard a few times and then needs time to recharge makes a different choice from
a bow's endless weak shots: save the charges for the goblin, or spend them on the rats now?
Swapping a bow for a staff, or keeping one in the pack, becomes a real decision.

## Prior art
- **Brogue, staffs.** Firebolt, lightning, slowness and more; a staff holds a few charges that
  come back on their own over time. https://brogue.fandom.com/wiki/Category:Staff
- **Shattered Pixel Dungeon, wands.** Wands recharge over time; the Mage's staff takes on a
  wand's bolt. https://pixeldungeon.fandom.com/wiki/Shattered_Pixel_Dungeon/Weapons
- **NetHack, wands.** Zapped in a direction with the same aiming as throwing; ray wands bounce.
  https://nethackwiki.com/wiki/Wand
- **Dungeon Crawl Stone Soup, spells.** Magic Dart and Fireball use the launcher's targeting and
  cost magic points. https://en.wikipedia.org/wiki/Dungeon_Crawl_Stone_Soup

## Built
- **Slice 1** (this PR). Worlds of variables only.
  - **Paid in charges** (Phil's pick, 2026-12-09, over spending mana): a staff holds 3 charges
    and gets one back every 12 or 15 turns, carried or held. It never runs out for good, and it
    doesn't touch the mana Cleave and Mend use.
  - **Same slot and Fire as a bow:** a staff goes in the ranged slot, so you hold a bow or a
    staff. The Fire button shows the staff's charges beside the target.
  - **Three staffs:** Firebolt (bolt 4, range 6, +1 charge every 12 turns), Lightning (3, range
    5, passes through every foe on its line, every 15 turns), Frost (2, range 5, stuns 2 turns,
    every 12 turns). Bolts also get +1 every 2 hero levels, like bows.
  - **Where:** a staff on floor 2 of every world of variables; below that, 30% of floors have a
    launcher, a staff 40% of the time. Testing mode drops one of each.
  - **AI:** zaps a foe in reach while the staff has charges, and fights up close or waits when it
    doesn't. It counts a staff's bolt at 0.6 of its damage next to a bow's endless shots when it
    chooses which to hold.
- Code: `STAFFS`, `MAGIC`, `rechargeStaffs` in `src/engine/ranged.ts`; charges in
  `Game.shoot` and the recharge in `Game.tick`; words in `src/copy/ranged-text.ts`; tests in
  `src/__tests__/ranged.test.ts`.
- Bot numbers (24 worlds, up to 4,000 actions): 1 death, floor 10.8 on average, about 51 bolts
  and 167 arrows a run; 8 of 24 heroes ended holding a staff.

## Fun test (Phil)
1. Does saving charges for a tough foe feel like a choice?
2. Bow or staff: is one always better?
3. Is the recharge too fast (spammy) or too slow (forgotten)?

## Results
**Phil, 2026-12-09:** "bows and staffs are keep."

## Verdict
**Keep** (Phil, 2026-12-09). Next slices are candidates under "Not yet".

## Not yet
- Staffs that grow (+1 charge from Enchant Weapon), more bolt kinds (slow, blink, entrance).
- Mana spells as a second way (a character with a bolt of their own).
- Foes that zap back.
