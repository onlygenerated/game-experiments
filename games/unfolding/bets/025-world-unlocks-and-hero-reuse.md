# 025 World unlocks and hero reuse
Status: Open · Stream: mechanics (roster, unlock track, world rolls), UI (Heroes page, win screen, Hero step), copy (words) · Opened 2026-12-10
Grows from [I-20](../IDEAS.md#i-20-finishing-a-world-unlocks-things-for-later-worlds) and the
2026-12-10 decision "Heroes return to the roster" (DECISIONS.md). Builds on bet
[024](024-character-roster.md). Phil: "world unlocks and hero reuse (return to roster)".

## Hypothesis
If winning a world brings the hero home stronger and opens something new for every later world,
finishing a world feels like progress for the whole game, and choosing who to send next becomes
a real choice (a seasoned hero or a fresh one).

## Prior art
- **Darkest Dungeon** — heroes come back to the hamlet after an expedition with their levels and
  trinkets, and go out again; a hero who dies is gone.
  https://darkestdungeon.wiki.gg/wiki/Expedition
- **Slay the Spire** — playing and winning unlock new characters, cards and relics in a fixed
  order. https://slaythespire.info/en/how-to-unlock-characters-cards-and-relics-spoiler-warning/
- **Dead Cells** — blueprints from runs add weapons to later runs' pools.
  https://deadcells.wiki.gg/wiki/Runes
- **Wildermyth** — heroes carry their growth from one chapter to the next.

## Built
- **Slice 1** (this PR).
- **Hero reuse (mechanics, `src/engine/roster.ts`):** a hero who wins a world is free again on the
  roster, with the worlds they won and a kit of what they carry home. Sent to another world, they
  start it with that kit at full health. A hero who falls is still gone for good. Picking a new
  hero instead of a kitted one drops the kit.
- **Unlocks (mechanics, `src/engine/unlocks.ts`):** each world won counts once per browser and
  opens the next step on `UNLOCK_TRACK`: a new hero (recruit), Slimes, the Crypt setting, the
  Hunted twist, another recruit, the Fortress setting, the Locked stairs twist; after that a
  recruit per win. Until opened, new worlds don't roll them (no Slimes at all on their floors).
  Worlds made before keep what they have; the simulator and tests roll everything; `?almanac=`
  and Options › Testing still force anything.
- **UI:** the Heroes page shows each hero's level and wins and an Unlocks list with "Next win
  opens: …"; home's Heroes button says "New" until you look; the win screen says the hero
  returns to your heroes and what the win unlocked; the Hero step shows a returning hero's level.
- **Words:** `src/copy/unlock-text.ts`, `src/copy/roster-text.ts`.
- Tests: `src/__tests__/unlocks.test.ts`.

**Defaults picked (Phil's to change, one line each in `src/engine/unlocks.ts`):**
- `CARRY.level` on: a winner keeps level, XP and stat points. `CARRY.gear` on: weapon, armour,
  ranged weapon, pack and gold. Turn either off and they start the next world as built.
- The track's order and contents (`UNLOCK_TRACK`). Recruits pick the character the roster has
  fewest of.
- Four starters stay (bet 024).

## Fun test (for Phil)
1. Win a world, then send the same hero to a new one. Does it feel like their story goes on, or
   does a levelled hero make the next world too easy?
2. Does seeing "Next win opens: …" make you want to finish a world?
3. Locking Slimes, Crypt, Fortress and twists at first: does the game feel thinner at the start,
   or is opening them a good drip?

## Results
*(Phil's play notes go here first.)*
