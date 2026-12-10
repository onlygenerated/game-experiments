# 020 Temporary buffs
Status: Keep · Stream: mechanics (UI for buff icons later) · Opened 2026-12-09
Draws on: roguelike-design, "Decisions under uncertainty". Grows from
[I-17](../IDEAS.md#i-17-synergies-multipliers-and-temporary-buffs). Phil (2026-12-09): "temporary
buffs should be its own feature, not just through portal travel. Buffs are just an example of
something they could find from another world."

## Hypothesis
A few short, strong buffs that you choose when to use (save the Might for the floor 9 boss, or
spend it on this crowd?) add timing decisions to fights, and give a hard step (bet
[019](019-gated-floors.md)) another way in besides better gear.

## Prior art
- **Dungeon Crawl Stone Soup, potions of Might, Haste, Berserk Rage.** Drink for a short burst:
  Might adds melee damage for a while, Haste doubles speed.
  https://sources.debian.org/src/crawl/2%3A0.34.1-1/source/potion.cc
- **Diablo II, shrines.** Step on one for a timed bonus: the Armor Shrine raises defence, the
  Combat Shrine raises damage and hit chance, for a few minutes.
  https://classic.battle.net/diablo2exp/shrines.shtml
- **Slay the Spire, Flex Potion and Strength.** Temporary Strength for one fight; Strength adds
  to every hit, so it multiplies with multi-hit cards (from I-17).
  https://slay-the-spire.fandom.com/wiki/Vulnerable

## Built
- **Slice 1** (this PR). A buff model of its own (`src/engine/buffs.ts`): `Player.buffs` holds
  the turns left on each running buff; derive applies them last; each turn counts them down and
  logs when one runs out. Drinking a buff you already have restarts it; buffs never stack. (Bet [022](022-synergies.md), 2026-12-10: drinking again now adds its turns, up to 2x its length; the effect never doubles.)
- **First source: three new potion types** (Phil's pick on a card, 2026-12-09, over buff altars) in every world of variables' potion mix (each
  world rolls its own share of each, so some worlds are the place to find a given buff):
  - **Might:** attack 1.5x for 30 turns.
  - **Stoneskin:** defence +3 for 30 turns.
  - **Regeneration:** +1 HP every 2 turns for 30 turns.
  The 30 turns count the turn you drink. They are unknown potions until drunk, like the rest
  (I-09). Their shares roll on a stream of their own, so existing worlds keep every other roll;
  but with 8 potion types instead of 5, each older type is found less often.
- **AI:** drinks Might, then Stoneskin, when a boss or 3+ foes are within 4 tiles; Regeneration
  when below half HP with no healing potion.
- Words in `src/copy/buff-text.ts` and `POTION_WORDS`. **UI (built, UI stream):** a chip per running buff (its icon and
  turns left) under the hero's bars in the stats panel and the phone's Stats sheet, and in the
  top bar (icons only on phones up to 600px wide, so ⚙ stays on screen; tap opens Stats). A chip
  pulses in its last 5 turns. `buffsHTML` in `src/ui/hud.ts`; the World button shows as a book
  icon on phones to make room. Home's live world cards show the same chips under the health bar.

## Fun test
- Do you hold a Might potion back for a boss or the hard step?
- Do the three feel different enough to choose between?
- Would you want buffs from other places too (shrines, rooms, foes, other worlds)?

## Next
- Other sources: a shrine or room that grants a buff, foes that drop one, a buff only found in
  some worlds.
- Synergies (I-17): a buff that multiplies another bonus.

## Results
**Phil, 2026-12-10:** "keep 16, 19, 20."

## Verdict
**Keep** (Phil, 2026-12-10).
