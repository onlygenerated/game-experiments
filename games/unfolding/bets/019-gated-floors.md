# 019 Gated floors (soft gates)
Status: Keep · Stream: mechanics, with UI hooks · Opened 2026-12-09
Draws on: roguelike-design, "Decisions under uncertainty". Grows from
[I-21](../IDEAS.md#i-21-stepped-floors-gated-by-other-worlds). Built on bosses
([010](010-bosses.md)), portals ([005](005-two-worlds-and-a-portal.md)) and enchantments
([016](016-enchantments.md)).

## Hypothesis
A dungeon in steps, where the third step is much harder than the first two, and where help from
another world makes it easier, gives portals and other worlds a purpose: "my hero keeps dying
on floors 7 to 9 of this world; that other world has the weapon I need beside its portal."

## Phil's idea, as he put it
"These are not literal gates like portals, just designated sections of the floors that become
more difficult to pass into or through, due to hard bosses or harder monsters. A hero from
another world could provide an object or skill that would make it easier to pass through that
soft gate, like monster-specific weapons or a temporary buff." (2026-12-09)

## Prior art
- **Pixel Dungeon / Shattered Pixel Dungeon, regions.** Five regions of five floors, a boss at
  the bottom of each; each region's foes step up in difficulty.
  https://pixeldungeon.fandom.com/wiki/Dungeon_stage
- **Dark Souls, the Catacombs.** Skeletons there get back up after you kill them unless you use
  a Divine weapon, which you bring from elsewhere: a soft gate eased by a foe-specific weapon.
  https://darksouls.wiki.fextralife.com/The+Catacombs
- **Monster Hunter, elemental weaknesses.** Each monster takes extra damage from certain
  elements; hunters craft weapons from other monsters to bring that element to a hard fight.
  https://monsterhunter.fandom.com/wiki/Element
- **Dead Cells runes, Rogue Legacy 2 heirlooms, Super Metroid ability gates** (from I-21): hard
  gates opened by something found elsewhere. We chose soft gates instead (Phil, 2026-12-09).

## Built
- **Slice 1** (this PR). Worlds of variables only.
  - **Steps of 3 floors:** bosses now guard the stairs on every 3rd floor (was every 5th), so a
    run comes in steps: floors 1–3, 4–6, 7–9 (`BALANCE.bosses.every`).
  - **The hard step, floors 7–9:** the Ruling family's stronghold. 75% of foes there are the
    Ruling family, every foe is made 6 floors deeper, and the boss on floor 9 has HP ×8 and
    attack +4 (other bosses: ×3, +1). Nothing is locked; you can still slip past the boss.
    Worlds whose last floor is above 7 have no hard step; one that ends on 7 or 8 has a short one.
    Numbers: `GATES` in `src/engine/gates.ts`.
  - **Help from another world:** a weapon of Slaying against the world's Ruling family (2x
    damage to most foes on the step and to its boss). That Slaying is never found in its own
    world. To make sure one exists somewhere, a Slaying weapon lies beside every world's
    portal, against some other family (seeded).
  - **Words and UI hooks:** stepping onto floor 7 logs that the next floors are much harder and
    which Slaying would help; the floor-9 boss's first sighting says the same (or that you carry
    it). World rows and About this world show "Floors 7–9: much harder. A Goblin-slaying weapon
    helps" and "Beside the portal: a Rat-slaying weapon", so you can see which world holds what
    another needs. The pack marks a weapon that helps here, and the gift from a portal.
  - **AI:** counts Slaying against a boss's kind when deciding to fight, wields such a weapon
    from the pack when a boss is in sight, and values one that slays its world's Ruling family
    well above other enchantments. It does not yet go fetch one through a portal (slice 2).
- **Slice 2: the AI fetches help.** On its portal floor, a live world's AI whose world has a
  hard step ahead, and who carries nothing that slays its family, crosses to an open world whose
  portal gift does (one it hasn't tried; fallen or left worlds first). That makes the trip an
  errand (`Player.errand`): it picks up the gift beside the portal, waits in the portal, and
  crosses home, where it wields the weapon when the boss is in sight. If the gift is gone, it
  goes home without it and won't try that world again (`Player.helpTried`). A person crossing the
  same way gets the same errand marker, which nothing but the AI reads. Rules in
  `src/engine/gates.ts` (needsHelp, holdsHelp, carriesSlayer) and `Game.errandDone`; the lane's
  choice in `ManyWorlds.helpCrossing` (`src/ui/many-worlds.ts`). Watch mode's AI doesn't cross,
  as before.
- **Bot probe** (`npx vite-node tools/gate-probe.ts 40`, START=41 for the next 40; 54 worlds
  with a full hard step): no bot hero died on floors 1–6; 12 of 54 (22%) died on floors 7–9
  without help, 8 of 54 (15%) with their weapon slaying the Ruling family from floor 7. The bot
  is a cautious player and slips past bosses, so people should find the step harder than this.

## Fun test
- Does floor 7 feel like a wall you need to prepare for?
- Do you look at the other worlds' cards to find the Slaying weapon you need, and go get it?
- Is the gap between steps 1–2 and step 3 about right (Phil: "the first two bosses on a first
  run, the third very hard")?

## Next
- Temporary buffs are their own feature (Phil, 2026-12-09), not only through portals; a buff from
  another world is just one example of help a hero could find elsewhere.
- Limited portal uses per hero (Phil, 2026-12-09, logged in IDEAS.md) would make the choice of
  where to take the weapon matter.

## Results
**Phil, 2026-12-10:** "keep 16, 19, 20."

## Verdict
**Keep** (Phil, 2026-12-10).
