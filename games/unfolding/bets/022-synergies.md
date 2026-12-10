# 022 Synergies
Status: Open · Stream: mechanics (UI hooks for the UI stream) · Opened 2026-12-10
Draws on: roguelike-design, "Decisions under uncertainty" (what to drink, wear and keep). Grows
from [I-17](../IDEAS.md#i-17-synergies-multipliers-and-temporary-buffs). Phil (2026-12-09):
"Create opportunities for synergistic multipliers on damage, temporary stat buffs, etc."

## Hypothesis
When two things the hero already has line up and make each other stronger, finding a Vampiric
sword means more if you carry Might, and a run gets good when the pieces click. Picking gear and
timing potions becomes about pairs, not just bigger numbers.

## The model: named pairs
A **synergy is a named pair of two parts**. When both parts are active at once, one number
changes. A part is something the hero already has: a running buff (bet 020), an enchantment on
the weapon, bow or armour (bet 016), or the character (bet 004). Nothing new to find. Each pair
names both parts and its number, so it reads on its own: "Bloodlust (Might + Vampiric): Vampiric
heals 3 HP a hit, not 1". Where two pairs touch the same thing, they multiply (Herbalist and
Deep Mending: 2 HP every turn).

Chosen over open-ended stacking (every bonus multiplies every other) because a fixed list is
legible, each pair can be shown and tested, and the list can grow one pair at a time.

| Pair | Parts | Effect |
|---|---|---|
| Bloodlust | Might + Vampiric | Vampiric heals 3 HP a hit, not 1 |
| Shatter | Might + Stunning | Stunned monsters take 1.5x damage from you |
| Spiked Shell | Stoneskin + Thorns | Thorns does 2x damage (4) |
| Deep Mending | Regeneration + Mending | Regeneration heals every turn, not every 2 |
| Battle Fury | Fighter + Might | Might is attack 2x, not 1.5x |
| Cutthroat | Rogue + Keen | Keen's critical chance 2x (40%) |
| Herbalist | Forager + Regeneration | Regeneration heals 2 HP each time, not 1 |
| Brewer | Scholar + any buff potion | Might, Stoneskin and Regeneration last 1.5x as long (45 turns) |

**Buffs now stack in length** (changes bet 020's "refreshed, never stacked"): drinking a buff you
already have adds its turns to what is left, up to 2x its length (60 turns, 90 for a Scholar).
The effect itself never doubles.

## Prior art
- **Hades, Duo Boons.** Offered only once you hold the right boons from two particular gods; each
  combines both gods' themes into one effect. https://primagames.com/tips/hades-what-are-duo-boons-how-get-duo-boons
- **Diablo II, set items.** Wearing two or more pieces of one named set adds bonuses that grow
  with the number of pieces worn. https://classic.battle.net/diablo2exp/items/sets/basics.shtml
- **Divinity: Original Sin 2, status combinations.** Statuses combine: a Wet target hit with
  water/cold magic becomes Frozen, and Wet makes lightning more likely to stun.
  https://dos2.wiki/wiki/Wet_(Status)
- **Slay the Spire, Strength and Vulnerable.** Strength adds to every hit, so it multiplies with
  multi-hit cards; Vulnerable makes a foe take 50% more damage (from I-17; Shatter is close to it).
  https://slay-the-spire.fandom.com/wiki/Vulnerable
- **Balatro, chips × mult.** Jokers add to chips, add to mult or multiply mult, so order and mix
  matter (from I-17).

## Built
- **Slice 1** (this PR). `src/engine/synergies.ts`: the eight pairs, `synergyOn`,
  `activeSynergies(p)` (for chips), `synergiesWith(p, item, carried)` (gear that would complete
  a pair), `SYNERGY.on` (off = Kill switch, used by the probe). Hooks in `buffs.ts` (Battle Fury,
  Deep Mending, Herbalist, Brewer, stacking) and `game.ts` `harm`/`monsterAttack`/`tick`
  (Bloodlust, Shatter, Cutthroat, Spiked Shell; a "Synergy!" log line when a pair lines up and
  "… fades" when it falls apart). `Player.synergies` remembers what is on so a pair is announced
  once. Words in `src/copy/synergy-text.ts` (`synergyLine`, `synergyParts`, `SYNERGY_WORDS`).
- **AI:** drinks Might or Stoneskin for two foes (not three) when it completes a pair; drinks
  Regeneration below 70% HP (not 50%) when it completes one; values a weapon, bow or armour that
  completes a pair with its character or a buff potion it carries at +1 attack or defence.
- **UI (PR 119):** a gold "✦ Bloodlust" chip per pair on, under the buff chips in Stats and on
  Home's live cards (`synergyLine(id)` as hover text). Pack and Equipped rows show "✦ Pairs with
  Might: Bloodlust" for an enchanted item or a known buff potion, lit when the other part is
  active now; pairs that need another character stay hidden. Words in `copy/synergy-text.ts`
  (`SYNERGY_UI`), code `pairHintsHTML` / `synergiesHTML` in `src/ui/hud.ts`.

## Probe (explorer AI, 40 worlds, 4000 actions, characters in turn; `tools/synergy-probe.ts`)
- Off: 4/40 deaths, floor 10.3. On: 4/40 deaths, floor 10.3. Synergies don't swing survival
  yet; they are a bonus when they line up.
- 33 of 40 runs line up at least one pair. Per run: Brewer 1.1 times (47 turns on), Battle Fury
  0.9 (25 turns), Shatter 0.7 (21), Spiked Shell 0.4 (14), Bloodlust 0.3 (8), Herbalist 0.3 (7),
  Deep Mending 0.2 (5), Cutthroat 0.1 (103: a Rogue keeps a Keen weapon a long time).

## Fun test
- Do you notice when a pair lines up, and does it feel like a reward?
- Do you pick up, keep or drink something because of a pair it would make?
- Are the pairs too rare to plan around? (Probe: under one a run for most.)

## Next
- More pairs with bows, staffs, throwing and scrolls (Fire flask + Firebolt staff, Light +
  Seeing); pairs from portal gifts only found in other worlds.

## Results

## Verdict
