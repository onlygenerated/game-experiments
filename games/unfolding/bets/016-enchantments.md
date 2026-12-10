# 016 Enchantments on weapons and armour
Status: Keep · Stream: mechanics (one UI line in the pack) · Opened 2026-12-09
Draws on: roguelike-design, "Items that change how you play, not just bigger numbers".
Grows from [I-18](../IDEAS.md#i-18-more-enchantment-types); sits on top of Masterwork gear
(bet [011](011-special-rooms-and-rare-items.md)) and next to the Enchant scrolls (bet
[015](015-scrolls.md)), which raise a piece's +N and keep its enchantment.

## Hypothesis
When a weapon or armour can do something besides add attack or defence (heal you on a hit,
hurt what hits you, let you see further), finding gear becomes a choice between kinds of help,
not a bigger number. A Keen +0 dagger against a plain +2 sword is a real question, and the
AI's pick tells a small story about the character.

## Prior art
- **Brogue, runics.** Weapon runics (slaying, paralysis, quietus, multiplicity, slowing) fire
  on a hit; armour runics (reflection, respiration, absorption, reprisal) work while worn. Some
  are bad (burden, vulnerability). https://brogue.fandom.com/wiki/Weapons?oldid=5281
- **Shattered Pixel Dungeon, enchantments and glyphs.** Weapons carry enchantments (Blazing,
  Grim, Vampiric, Lucky); armour carries glyphs (Thorns, Repulsion, Viscosity). Curses are their
  bad twins. https://pixeldungeon.fandom.com/wiki/Shattered_Pixel_Dungeon/Weapons
- **Diablo II, affixes.** Magic and rare items roll prefixes and suffixes from affix tables
  ("of the Leech", "Vampiric"); the name says what the item does.

## Built
- **Slice 1** (this PR). Worlds of variables only. A weapon or armour found on floor 2 or
  deeper has a 15% chance of an enchantment; Masterwork gear always has one. Rolled on a
  random stream of its own, so every floor's other contents are as before.
  - **Weapons** (name in front: "Keen short sword", "Goblin-slaying mace"):
    - Keen: 20% chance a hit does 2x damage.
    - Vampiric: +1 HP back on every hit.
    - Stunning: 25% chance a hit stuns the foe for 1 turn.
    - Slaying: 2x damage to one kind of foe (rats, bats, goblins or slimes), named on it.
  - **Armour** (name after: "Leather armour of Thorns"):
    - Thorns: a foe that hits you up close takes 2 damage.
    - Vitality: max HP +5.
    - Evasion: foes' chance to hit you -20%.
    - Mending: +1 HP every 8 turns.
    - Seeing: sight +2 tiles.
  - Names stack: "Masterwork keen short sword +1". The pack lists what the enchantment does.
  - Testing mode drops one enchanted weapon and one enchanted armour on every new floor.
- **AI:** counts an enchantment as worth +0.75 attack or defence when it compares gear.
- Code: `src/engine/enchantments.ts` (ids, numbers, roll, stat effects), hooks in
  `Game.harm`, `Game.monsterAttack` and `Game.tick` (`src/engine/game.ts`), `derive` in
  `src/rules/rules.ts`, words in `src/copy/enchant-text.ts`, names in `Lexicon.itemName`,
  the pack line in `itemFacts` (`src/ui/hud.ts`), tests in `src/__tests__/enchantments.test.ts`.
- Bot numbers (8 worlds, 2,500 actions each, floors 6 to 14): 0 to 5 enchanted pieces picked up
  per run, 1 to 2 worn.

- **Slice 2: curses.** A weapon or armour found on floor 2 or deeper that isn't enchanted has
  a 12% chance of a curse instead (never Masterwork). It looks plain until you wield or wear
  it; then its curse shows in its name ("Clumsy short sword", "Leather armour of Gloom") and
  it won't come off. Reading Enchant Weapon or Enchant Armour on it lifts the curse (and
  still gives +1); a piece that breaks is gone with its curse.
  - **Weapons:** Merciful (25% chance a hit heals the foe 2 HP), Clumsy (20% chance a swing
    misses), Thirsting (25% chance a hit costs you 1 HP, never your last).
  - **Armour:** Frailty (max HP -5), Vulnerability (+1 damage from every blow that lands),
    Gloom (sight -2 tiles).
  - Testing mode also drops one cursed weapon per floor.
  - AI: stops reaching for gear for a cursed slot and drops what it carries for it when the
    pack fills (so food still fits); it reads Enchant as soon as it has one, which frees it.
  - Bot numbers (12 worlds, 2,500 actions): 0 to 4 cursed pieces lie around per run; the AI
    put one on in 1 run of 12 (it only takes gear that looks better than its own).
  - Prior art for curses: NetHack (a cursed weapon welds to your hands; remove curse or
    enchanting frees it, https://nethackwiki.com/wiki/Remove_curse), Shattered Pixel Dungeon
    (cursed gear can't be unequipped and carries a curse such as Wayward or Fragile; Upgrade
    and Remove Curse clear it), Brogue (malevolent runics: Mercy heals the foe, Plenty clones
    it; armour of Burden, Vulnerability, Immolation), Shiren the Wanderer (cursed equipment
    can't be removed, https://mysterydungeonwiki.com/wiki/Shiren:Curse).

- **Slice 3: the Magic scale** (2026-12-10, small item). A thirteenth world scale, 0–100 like
  the rest, sets how common enchantments and curses are in that world: at 0 nothing is enchanted
  or cursed (×0), at 50 today's odds (15% enchanted, 12% of the rest cursed), at 100 enchanted
  ×2.5 and cursed ×2. Rolled on a stream of its own, so every world keeps its other rolls; a
  world saved before it existed reads 50. It shows on the world card like every scale ("Magic",
  Plain · Enchanted, with its icon); the UI rows come from `worldCard()`, so no layout change.
  Masterwork gear and the gift beside a portal stay enchanted whatever the scale.
  Prior art: Diablo II's Magic Find raises the chance that dropped items are magic, rare or
  unique (https://classic.battle.net/diablo2exp/items/magic.shtml); Path of Exile's map
  modifiers raise item rarity and quantity for one area
  (https://www.poewiki.net/wiki/Item_rarity).

## Fun test (Phil)
1. When you find an enchanted piece, do you stop and weigh it against what you have?
2. Do any of the nine change how you play (Thorns: let them come; Seeing: scout; Slaying: pick
   fights)?
3. Is 15% about right: rare enough to notice, common enough to see a few per world?
4. Curses: does the risk make you think twice before putting on unknown gear, and does
   lifting one with an Enchant scroll feel like a rescue rather than a chore?

## Results
**Phil, 2026-12-10:** "keep 16, 19, 20."

## Verdict
**Keep** (Phil, 2026-12-10).

## Next (if Keep)
- Some enchantments that appear only in certain worlds (I-21). (The world scale is built: slice 3.)
- Rings or amulets as a third slot, for ability enchantments (I-17 synergies).
- A sparkle or colour on the map for enchanted gear (UI).
