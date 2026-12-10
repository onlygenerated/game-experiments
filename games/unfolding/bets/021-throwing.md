# 021 Throwing
Status: Open · Stream: mechanics (small UI hooks: Throw button, sprites) · Opened 2026-12-09
Draws on: roguelike-design, "Items that change how you play, not just bigger numbers".
Grows from [I-08](../IDEAS.md#i-08-throwing). Uses the shared `Shot` from bet
[017](017-ranged-weapons.md) and [018](018-ranged-magic.md).

## Hypothesis
A stack of darts or a fire flask in the pack gives a hero without a good bow a ranged opening,
and a flask gives crowds and bosses a one-off answer you choose when to spend. Picking darts
back up after a fight is a small, readable cost, unlike the bow's endless arrows.

## Prior art
- **Shattered Pixel Dungeon, thrown weapons.** Darts, javelins, tomahawks and more come in sets;
  a thrown one drops where it lands (or under the foe it hit) to be picked up, and wears out over
  uses. Bombs are thrown and burst around where they land.
  https://shattered-pixel.itch.io/shattered-pixel-dungeon/devlog/994457/coming-soon-to-shattered-thrown-weapon-sets
- **Brogue, darts, javelins and malevolent potions.** Darts and javelins are thrown and picked up
  again; harmful potions such as incineration are meant to be thrown and burst into fire.
  https://www.roguebasin.com/index.php/Brogue
- **Dungeon Crawl Stone Soup, throwing.** A Throwing skill for darts, javelins and boomerangs; the
  same targeting screen as launchers and spells.
  https://sources.debian.org/src/crawl/2%3A0.34.1-1/source/throw.cc
- **NetHack, throwing.** Anything can be thrown; daggers in a stack are thrown one or more at a
  time and land to be picked up; thrown potions shatter and give off vapours.
  https://nethackwiki.com/wiki/Throw

## Built
- **Slice 1** (this PR). Worlds of variables only.
- **Item model (chosen here):** a throwing weapon is a **stack** in the pack, one slot per kind,
  with a count ("Darts ×6"). No slot to equip; throw from the pack (Throw, or Use) at the nearest
  monster in reach. Each throw takes one from the stack.
  - **Darts:** 2 damage, range 5, piles of 5–8, floor 1+. Land where they stop.
  - **Javelins:** 5 damage, range 4, piles of 2–3, floor 3+. Land where they stop.
  - **Fire flask:** 4 damage to every monster within 1 tile of where it bursts, range 4, piles of
    1–2, floor 2+. Used up. Never burns the hero.
  - Damage +1 every 2 hero levels, like bows. No enchantments, no breakage, no weight.
  - **Landing:** a dart or javelin lies under the monster it hit, or where it fell; walking over it
    puts it back on the stack, free and without a new pack slot (picked up like gold).
- **Where:** a pile of 8 darts on floor 1 of every world of variables; a pile on 45% of deeper
  floors (darts, javelins or flasks by depth), on a random stream of its own. Shops price them;
  testing mode drops one stack of each.
- **AI:** throws a flask at a boss, or where it would burn 2 or more monsters; throws a dart or
  javelin at a monster walking up when it hits harder than its bow (or it has none), or up close
  when it hits harder than its weapon; walks over its landed darts to pick them up.
- Code: `src/engine/throwing.ts` (numbers), `Game.throwItem`/`shoot` in `src/engine/game.ts`,
  words in `src/copy/throw-text.ts`, AI `throwAction` in `src/__tests__/bot.ts`, Throw button and
  facts in `src/ui/hud.ts`, sprites in `src/ui/art/sprites.ts`, tests in
  `src/__tests__/throwing.test.ts`, probe `tools/throw-probe.ts`.
- **Probe** (24 worlds, up to 4,000 actions, explorer AI): with throwing, 2 deaths, floor 9.9,
  about 51 throws and 136 shots a run, 18 thrown weapons still carried at the end; without, 4
  deaths, floor 9.8, 154 shots.

## Fun test (Phil)
1. Do you reach for darts before the bow turns up, and still after?
2. Does saving a fire flask for a crowd or a boss feel like a choice?
3. Is walking over your darts after a fight fine, or a chore?

## Next
- Aim a throw at a chosen monster: the engine side is built (slice 2: `Game.throwTargets(id)` lists who one throw can reach; `{ type: 'throw', id, x, y }` hits the one picked). **UI to do (UI stream):** pick a target on the map after tapping Throw.
- Harmful potions thrown to burst (I-08's Sleeping, poison), and other flasks (frost, smoke).
- Piles add up (18 carried at the end of a probe run): fewer piles deeper, or a stack cap.

## Results

## Verdict
