# 009 Floor types that vary by floor
Status: Keep (2026-12-09) · Stream: mechanics (floor types, generators), UI (floor mix on the card) · Opened 2026-12-08
Draws on: roguelike-design (variety you can read at a glance). Grows out of
[008](008-world-variables.md); idea [I-07](../IDEAS.md).

## Hypothesis
Phil liked the Maze most in 008's play test. If each floor rolls its own shape from odds the
world's descriptors tilt (a Caves world leans Caverns, a Crypt leans Maze), a run changes shape
as you descend and a world's name still predicts what you'll walk through.

## Prior art
- **Dungeon Crawl Stone Soup, level layouts.** The builder picks from many layout recipes, each
  with a weight and a depth range. https://github.com/crawl/crawl/blob/master/crawl-ref/source/dat/des/builder/layout.des
- **Pixel Dungeon, depth types.** Each floor has a chance of a special terrain type (Chasm,
  Flooded, Vegetation). https://pixeldungeon.fandom.com/wiki/Depth_types
- **DoomRL, cave levels.** Cave levels appear from level 3 at about 1 in 12, rising deeper.
  https://drl.chaosforge.org/wiki/Cave
- **Spelunky HD, level feelings.** Special level types roll per level and announce themselves.
  https://spelunky.fandom.com/wiki/Level_Feeling/HD

## Built
- **Slice 1** (mechanics): Layout is no longer one world-level descriptor. Each world rolls a
  share for six floor types (Rooms and corridors, Caverns, Maze, Pillared hall, Warrens, Ruins),
  tilted by Setting and Ruling family like the potion shares, and rolled 20 below centre so most
  worlds lean on two or three types. Each floor rolls its type from those shares on a stream of
  its own (`floorTypeAt`). New generators: *Pillared hall* (one great hall with rows of pillars
  and alcoves), *Warrens* (15–20 small rooms, more loops), *Ruins* (rooms and corridors with
  half the thin walls fallen and rubble in the rooms). The log names a floor's shape on arrival
  when a world's floors vary. The world card's third descriptor is now "Floors" ("Mostly
  Caverns, some Maze"); `worldCard().floors` has each type's share for the UI. Worlds saved
  with one Layout keep it as their only floor type. Tilts: Caves Caverns +35; Crypt Maze +25,
  Warrens +15; Fortress Hall +30, Rooms +15; Mines Caverns +20, Maze +15; Sewers Warrens +25;
  Rats Warrens +15; Bats Caverns +15; Goblins Ruins +20; Slimes Caverns and Maze +10.
  Testing: `?almanac=layout:hall` (every floor that type) or `floor:maze:80`.

## Fun test
- Does a run feel different when the floor shape changes on the way down?
- Can you guess a world's floors from its Setting?
- Which new floor type is worth keeping, and which plays like the old Rooms?

## Results
**Phil, 2026-12-09:** "9 is keep."

## Verdict
**Keep** (Phil, 2026-12-09). Each floor rolls its own type from the world's odds.
