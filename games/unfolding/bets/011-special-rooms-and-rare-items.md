# 011 Special rooms and rare items
Status: Keep · Stream: mechanics (rooms, rare gear, alert hooks), UI (the Special room and Rare
item alerts) · Opened 2026-12-08
Draws on: roguelike-design (finds worth a detour). Grows out of [007](007-alerts.md)'s greyed-out
alert triggers and [008](008-world-variables.md)'s Settings; idea [I-06](../IDEAS.md).

## Hypothesis
A floor is more than "clear it and descend" if now and then it hides a room worth finding (a
treasury, an armoury, a larder, a den), and a piece of gear that is plainly better than the
rest. Those are also the moments a world running on its own should call you back for.

## Prior art
- **NetHack, special rooms.** A level may hold a treasure zoo (sleeping monsters on gold),
  barracks, a throne room, a beehive and more. https://nethackwiki.com/wiki/Special_room ·
  https://nethackwiki.com/wiki/Treasure_Zoo
- **Shattered Pixel Dungeon, special rooms.** Most floors carry one or two: armoury, treasury,
  library, laboratory, vaults behind keys, guarded caches.
  https://github.com/00-Evan/shattered-pixel-dungeon (levels/rooms/special)
- **Diablo II, item quality.** Normal, Superior (better numbers, longer life), Magic, Rare,
  Unique and Set; the name and its colour tell you at a glance.
  https://diablo2.diablowiki.net/Item_quality

## Built
- **Slice 1** (mechanics): from floor 2, in a world of variables, a floor has a special room
  4 times in 10 (`BALANCE.special`). It takes a room away from the arrival, stairs, shop,
  schism and key, and is filled on a stream of its own. Kinds: *Treasury* (a rare piece, gold,
  1–2 sleeping guards), *Armoury* (3–4 weapons and armour, one rare), *Larder* (food and
  potions), *Den* (4–6 sleeping foes of the Ruling family on gold). Each Setting doubles one
  kind: Caves Den, Crypt and Mines Treasury, Fortress Armoury, Sewers Larder. Stepping in logs
  the room once. *Rare items* (`BALANCE.rare`): any weapon or armour found has a 3 in 100
  chance, and treasuries and armouries hold one for sure; a rare piece has +2 attack or
  defence and twice the durability, and is called "Masterwork …". The first sight of one logs.
- Hooks for the alerts: GameEvents `{type:'room', kind, depth}` and
  `{type:'rare', id, name, depth}`; `game.specialRoomHere()` and `game.rareInSight()`.

## Fun test
- Do you go out of your way for a special room once you know they exist?
- Does a Den feel like a choice (gold vs a fight) or a trap?
- Is a Masterwork piece exciting, or just a bigger number?

## Results
- Phil (2026-12-09): "11 is keep."

## Verdict
**Keep** (Phil, 2026-12-09).
