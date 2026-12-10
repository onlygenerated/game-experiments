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
- **Slice 1** (PR 122). **Slice 2:** Phil's answers below.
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

**Phil's answers (2026-12-10), built in slice 2:**
- A winner keeps their level (XP and stat points) and brings back **one thing** they carried,
  their pick: chips on the win screen and on their hero page while they are free. Until you
  pick, the AI's pick stands (the best gear by `keepScore`); AI heroes get it too. Gold stays
  behind. `CARRY.items(level)` in `src/engine/unlocks.ts` is the hook for bringing back more
  later (by level, skills or modifiers).
- A first visit starts with **four random heroes**: random race plus random character, no two
  the same pair.
- **Building your own heroes is earned:** the track is now a new hero, then "You can build
  your own heroes", then Slimes, Crypt, Hunted, a new hero, Fortress, Locked stairs. Until
  then the Hero step offers only your roster. If every hero has fallen you can always build
  one, so the game can't lock.
- Not built (logged as ideas): a shared depot between heroes and crafting there.

## Fun test (for Phil)
1. Win a world, then send the same hero to a new one. Does it feel like their story goes on, or
   does a levelled hero make the next world too easy?
2. Does seeing "Next win opens: …" make you want to finish a world?
3. Locking Slimes, Crypt, Fortress and twists at first: does the game feel thinner at the start,
   or is opening them a good drip?

## Results
*(Phil's play notes go here first.)*
