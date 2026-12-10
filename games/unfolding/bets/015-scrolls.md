# 015 Scrolls, five to start
Status: Keep · Stream: mechanics (small UI hooks) · Opened 2026-12-09
Draws on: roguelike-design, "Decisions under uncertainty" (when to spend a one-shot item).
Grows from [I-19](../IDEAS.md#i-19-scrolls-nethack-style-five-to-start); feeds I-17 and I-18
(enchant scrolls are the first way to raise gear you already have).

## Hypothesis
A second kind of one-shot item that does things potions can't (change your gear for good, move
you, show the floor) gives more small choices per floor: read Enchant now or save it for better
gear, map the floor or explore it, keep Teleportation as a way out. Watching the AI use them
adds small stories to a run.

## Prior art
- **NetHack and Rogue, scroll labels.** Each game gives every scroll kind a random nonsense
  title ("ZELGO MER", "ELBIB YLOH"); reading one, or buying one at a known price, names that
  kind for the rest of the game. https://nethackwiki.com/wiki/Scroll
- **Brogue, unknown scrolls.** Scrolls are "entitled" with random words until read, and the
  item list shows which kinds you have yet to find, so you can reason about what's left.
  https://www.roguebasin.com/index.php/Brogue
- **NetHack, potion appearances.** Potion looks ("bubbly", "murky", "ruby") are shuffled every
  game and learned by drinking, price or identify. https://nethackwiki.com/wiki/Potion
- **Shattered Pixel Dungeon, rune names.** Unknown scrolls carry a rune name (KAUNAN, SOWILO)
  shuffled every run.
- **NetHack, scrolls.** Read-once items with shuffled appearances. The commonest are identify,
  light, enchant weapon, enchant armour, remove curse and teleportation; magic mapping shows
  the level's layout. https://nethackwiki.com/wiki/Scroll ·
  https://nethackwiki.com/wiki/Scroll_of_magic_mapping
- **Rogue (1980), scrolls.** Where NetHack's come from: enchant armour, enchant weapon, magic
  mapping, teleportation and others, unidentified until read.
  https://strategywiki.org/wiki/Rogue/Items
- **Brogue, Scroll of Enchanting.** One enchant scroll that works on any item you choose: the
  game's main way to grow, so every read is a build decision. Also magic mapping and
  teleportation scrolls. https://brogue.fandom.com/wiki/Scroll_of_Magic_Mapping
- **Shattered Pixel Dungeon, scrolls.** Upgrade, magic mapping, teleportation, remove curse and
  more, unidentified at first.

## Built
- **Slice 1** (this PR): a new item kind, the scroll (`?` on the map, a parchment sprite, a
  **Read** button in the pack). Worlds of variables only, floors 2 and down: a 60% chance of
  one scroll and 25% of a second, on a random stream of their own, so every floor's other
  contents are as before. Odds by kind 3 : 3 : 2 : 2 : 2.
  - **Enchant Weapon:** the weapon you hold, attack +1 for good ("Short sword +1"). Nothing
    held: the scroll is wasted.
  - **Enchant Armour:** the armour you wear, defence +1 for good. Nothing worn: wasted.
  - **Teleportation:** a random open spot on this floor, at least 8 tiles away.
  - **Magic Mapping:** the floor's whole layout and its stairs show on your map (not its
    monsters or items, which Detection shows).
  - **Light:** sight +3 tiles for 100 turns.
  - Testing mode drops one of each by you on every new floor. Shops don't sell them yet.
- **AI:** reads Enchant as soon as it has something to enchant, Magic Mapping on a floor under
  a quarter explored, Light on a floor under 60% explored, all only with no foe within 4
  tiles; keeps Teleportation for when it is hurt, out of healing and a foe is next to it.
- Code: `src/engine/scrolls.ts` (ids, numbers, mapping), `Game.read` and `placeScrolls` in
  `src/engine/game.ts`, words in `src/copy/scrolls-text.ts`, AI in `src/__tests__/bot.ts`,
  tests in `src/__tests__/scrolls.test.ts`.
- **Slice 2, unknown scrolls** (I-09): an unread kind goes by a label, `Scroll labelled
  "VAREK OSS"`, shuffled per world from 12 made-up titles (`SCROLL_LABELS`). Reading one names
  that kind for the whole world (`world.scrollsKnown`), and the pack then shows its real name
  and what it does. Unread ones show "Unknown: read it to find out" and no gloss. The AI tries
  an unread scroll in any quiet moment, and gambles on one when hurt, out of healing and
  cornered.
- **Slice 3, unknown potions** (finishes I-09): in a world of variables, an untried potion
  type goes by its look, `Fizzing amber potion`, shuffled per world from 12 looks
  (`POTION_LOOKS`). Drinking one names the type for the whole world (`world.potionsKnown`);
  Speed, Detection and Experience say "That was a Potion of Speed." after their effect. The
  plain potion of older worlds is always known. The pack shows what a known type does, and
  "Unknown: drink it to find out" before. The AI only counts potions it knows (healing for
  bosses and fleeing), tries an untried one in a quiet moment once hurt, and gambles on one
  when low with no known healing. Bot cost: 20 worlds, 3,000 actions each, average depth 9.5
  with every type known against 9.3 unknown, deaths 0 against 1.
- **Slice 4, Scroll of Identify** (2026-12-10, small item): a sixth scroll, as common as
  Teleportation (weight 2 of 14). Reading it names every potion and scroll kind in the pack that
  the world hasn't taught yet (for the whole world, like drinking or reading one) and shows any
  hidden curse on carried gear. With nothing unknown it crumbles. It is itself unknown until
  read. The AI reads a known one once two things in its pack are unknown.
  Prior art: NetHack's scroll of identify (the commonest scroll, names one item or several,
  https://nethackwiki.com/wiki/Scroll_of_identify); Shattered Pixel Dungeon's Scroll of Identify
  (names one item fully, including curses); Brogue's scroll of identify (names one item).
- Bot numbers (6 worlds, 2,500 actions each, about 9 floors): 4 to 9 scrolls found per run,
  3 to 4 read.
- **Scroll of Insight** (bet [026](026-story-intros.md) slice 4, 2026-12-10): a seventh scroll that
  names 2 of the world's least-known scales outright.

## Fun test (Phil)
1. When you find a scroll, do you know what to do with it, and is there ever a choice about
   when to read it?
2. Does Teleportation ever save a run (yours or the AI's)?
3. Do Magic Mapping and Light feel different from each other and from Detection?

## Results
**Phil, 2026-12-09:** "keep all of those" (with bosses, special rooms, alerts and quests).

## Verdict
**Keep** (Phil, 2026-12-09). Next slices are candidates under "Next (if Keep)".

## Next (if Keep)
- A world scale for scrolls (Few … Many) and per-world shares, like potions.
- Shops sell scrolls; Remove curse once curses exist; Brogue-style "enchant any item".
