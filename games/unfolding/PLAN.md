# Unfolding — Plan

What we are trying now, and what comes next. One screen, kept current. How this works:
[bets/README.md](bets/README.md). Settled questions and pivots: [DECISIONS.md](DECISIONS.md).
The game as it plays today: [DESIGN.md](DESIGN.md). Every system and number, as editable
tables for offline planning: [handbook/INDEX.md](handbook/INDEX.md).

**Mode: exploring.** The game isn't fun yet, so we try small playable bets on the core loop and
keep what plays well. Big pivots are welcome.

## North star

*Our current guess, to be rewritten as we learn.* A **galaxy** of worlds, each born with its
own full rulebook. You raise several characters in parallel, each born into a world that may not
suit them. The fun is fitting characters to worlds: growing them to cope, or finding a portal to
a world that suits them better. What unfolds is the character, not the rulebook.

Unfolding follows these references: [roguelike-design](../../docs/reference/roguelike-design.md)
and [phil-taste](../../docs/reference/phil-taste.md). Mobile first. Last scored in
[CHECKUP.md](CHECKUP.md).

## Active bets (at most three)

| # | Bet | Stream | Status |
|---|---|---|---|
| 005 | [Two worlds and a portal](bets/005-two-worlds-and-a-portal.md) | Mechanics, then UI | Playable: a portal on floor 3–6 of every world; step in to cross into a world with no hero (fallen, left or new) and carry on its quest; the world you leave waits for a visitor or a hero sent from home (B-19); live worlds' AI crosses when another world suits its hero better (Portal alert: Pause to choose yourself). Awaiting Phil's play notes |
| 013 | [Highlights speed](bets/013-highlights-speed.md) | UI | Reshape (2026-12-09): home and Watch both pick a speed (2×, 4×, 8×, 16×) and share one Highlights switch; above 2× it drops a world to 2× for fights, bosses, finds and new floors |
| 021 | [Throwing](bets/021-throwing.md) | Mechanics, with UI hooks | Playable: darts (2, land to pick up), javelins (5, floor 3+) and fire flasks (4 to every monster around where it bursts, used up, floor 2+) in stacks in the pack; Throw from the pack (or t) at a monster you pick, the nearest in reach first; darts on floor 1 of every world; the AI throws flasks at bosses and bunches. Awaiting Phil's play notes |
| 023 | [Floor log](bets/023-floor-log.md) | Mechanics, UI, copy | Playable: "Floors seen" on the world page and in About this world, one line per floor reached: its type, then what a hero saw there (shop, special room, boss or boss slain, portal, the relic, hard floor, the bottom). Awaiting Phil's play notes |
| 024 | [Character roster](bets/024-character-roster.md) | Mechanics, UI, copy | Playable: heroes live in a roster (four starters, one of each character, plus every hero you build); a new world's Hero step offers your free heroes first, or a new one; a Heroes page on home shows where each hero is. A hero sent to a world starts at level 1 for now. Awaiting Phil's play notes |
| 025 | [World unlocks and hero reuse](bets/025-world-unlocks-and-hero-reuse.md) | Mechanics, UI, copy | Playable: four random starters (race and character); a hero who wins comes home to the roster at their level, bringing one thing they pick; each world won opens the next unlock (a new hero, building your own heroes, Slimes, Crypt, Hunted, a new hero, Fortress, Locked stairs); the Heroes page lists unlocks and the next one. Awaiting Phil's play notes |
| 026 | [Story intros](bets/026-story-intros.md) | Mechanics, UI, copy | Playable: a new world arrives as an offer from someone who knows it (two tellers per setting); Setting, Ruling family and Goal are told plainly, the scales and twists only as hints drawn from the real values; no fit badges; the Hero step says what each character thrives and struggles with; home and the world page hide the scales. Slices 2–3: scales become known in play, each a range that narrows as heroes run into what shows it (monsters seen and fought, items seen, hunger, new floors; 2x for the character's own scales) and with each level gained; a Scroll of Insight names 2 of the least-known outright; the AI picks heroes and portals by what is known, never the hidden values; a Scholar names one hidden scale of each world on arrival. Awaiting Phil's play notes |
| 027 | [Race, character and skill flags](bets/027-race-character-and-skill-flags.md) | Mechanics, UI, copy | Slice 1 playable: a hero is a race (Human, Dwarf, Elf, Halfling: 7 points and a body trait) plus a character (3 points and its trait); the Hero step picks both for a new hero; starters and recruits get a random race; Human gives today's numbers. Slice 2: each character has a skill flag (Heavy arms, Locks, Wildcraft, Runes); 10% of gear from floor 2 needs one and is +2 better; others can carry it but not use it. Slice 3: the hard-step boss has a ward (Thick hide, Lock-bound armour, Venom, Rune ward) that only the matching flag gets past; named on the world card, on sight and in the floor log. Slice 4: abilities: Fighter takes each foe's first blow at ×0.5, Forager forages 1 food a floor, Rogue opens a locked Masterwork piece in treasuries and armouries |
| 028 | [A pool of offered worlds](bets/028-world-pool.md) | Mechanics, UI, copy, story | Slice 1 (mechanics): each world has a difficulty, the hero level it suits (each step makes its foes a floor deeper); levels cost 6 × L^2.3 XP and foes below your level give less; a pool of offers (3 to start, spread around the party's average level; a win adds 2, another ending 1). Slice 2: home shows Worlds on offer instead of Create: each card has its difficulty number and who offers it; Back leaves an offer on the board, Take keeps it; no Reroll. Awaiting Phil's play notes |
| 029 | [A shared depot](bets/029-shared-depot.md) | Mechanics, UI, copy | Slice 1 (mechanics): a winner's one thing goes into a depot all heroes share; before setting off a hero takes up to 1 thing from it (their own back by default); taken things are lost if the hero falls; switching heroes or forgetting the world puts it back. Slice 2: a Depot page on home (what's there, who brought it, from which world) and Take from the depot on the Hero step. Awaiting Phil's play notes |
| 030 | [Recover a fallen hero's things](bets/030-fallen-hero-recovery.md) | Mechanics, UI, copy | Slice 1 (mechanics): a fallen hero's things (gear, pack, gold) drop where they fell; a new hero can rejoin that world from floor 1, floors as left, and use them there (still only one thing comes home); 25% of rats and goblins are looters that pick up things nearby (a fallen hero's first) and drop them all when killed; the AI goes for the pile and the looter carrying it. Slice 2 (UI): Send a hero on a fallen world, the pile and looters drawn |
| 022 | [Synergies](bets/022-synergies.md) | Mechanics, with UI hooks | Playable: eight named pairs (a buff, an enchantment or the character) that each change one number when both are active, e.g. Bloodlust (Might + Vampiric): Vampiric heals 3 HP a hit, not 1; buffs now stack in length up to 2x; the AI drinks and picks gear to line pairs up; gold chips show pairs on, and the pack says "Pairs with Might: Bloodlust". Awaiting Phil's play notes |

## Next up (ranked; Phil reorders)

Unranked candidates live in [IDEAS.md](IDEAS.md); bugs and minor fixes in [BACKLOG.md](BACKLOG.md).

1. Later: limited portal uses ([I-24](IDEAS.md)); parties across
   worlds ([I-02](IDEAS.md)); run stories; goals that need portals.

## Parked

- Rules that arrive one by one (the original "unfolding" rulebook), expeditions, Orders and Boons. Code stays; not the direction (Orders may return as a character's play style, see 004).
- New rules as dials (Momentum, Afflictions, Morale, Noise, Traps, Chemistry, Fatigue, Encumbrance, Tempo). Overtaken by 008: the dials themselves are being replaced.
- Themed premises and axioms — switched off 2026-12-01; ideas in [archive/ROADMAP-2026-12.md](archive/ROADMAP-2026-12.md).

## Done

| # | Bet | Verdict |
|---|---|---|
| 001 | [Expedition as the front door](bets/001-expedition-front-door.md) | Kill: too little player choice and learning, Boons are raw power, a progress bar hides the run's story |
| 002 | [Rule dials in the game](bets/002-rule-dials-in-game.md) | Reshape into 003: starting with nothing isn't fun |
| 003 | [Full rulebook from the start](bets/003-full-rulebook-from-the-start.md) | Keep: worlds read as different on the opening card; whether levels change play needs longer play |
| 004 | [Characters that fit worlds](bets/004-characters-that-fit-worlds.md) | Reshape into 005: characters, fit badges and Behaviour stay; replaying a world with other characters dropped; visitors through portals instead |
| 006 | [Many worlds at once](bets/006-many-worlds-at-once.md) | Keep: satisfying to watch; when to call the player needs work (I-06 Alerts). Built: home of worlds, approve a hero, pin up to 3, look-in, take control, decisions that wait |
| 008 | [World variables](bets/008-world-variables.md) | Keep: the first version Phil wanted to play himself; Maze a favourite, floor variety next (009) |
| 009 | [Floor types that vary by floor](bets/009-floor-types.md) | Keep: each floor rolls its own type from the world's odds |
| 007 | [Alerts: when a live world calls you](bets/007-alerts.md) | Keep: live worlds pause or flag you (low health, boss, special room, shop, rare item, level-up, shrine), per world, with defaults in Options |
| 010 | [Bosses](bets/010-bosses.md) | Keep: a Ruling-family boss guards the stairs on every 5th floor (every 3rd since bet 019); fight it or slip past (the AI wins most fights it picks) |
| 011 | [Special rooms and rare items](bets/011-special-rooms-and-rare-items.md) | Keep: treasury, armoury, larder and den rooms; Masterwork gear |
| 012 | [Home screen: what needs me right now?](bets/012-home-screen.md) | Keep: Needs you at the top, compact rows and a world page, Create as a reveal (Reroll, Keep), Hero with a name, Habits |
| 014 | [World quests](bets/014-world-quests.md) | Keep: each world's Goal is Reach the bottom, Slay the Warden or Recover the relic; UI built (quest on the card, rows and top bar, relic drawn, win screen, Quest alert) |
| 015 | [Scrolls, five to start](bets/015-scrolls.md) | Keep: Enchant Weapon, Enchant Armour, Teleportation, Magic Mapping and Light on floors 2+; the AI reads them. Slice 2: unread scrolls go by a label shuffled per world until read; slice 3: untried potions go by their look until drunk (I-09); slice 4: Scroll of Identify names every unknown thing in the pack |
| 017 | [Ranged weapons](bets/017-ranged-weapons.md) | Keep: slings, bows and crossbows in a ranged slot; Fire in a line; ammo never runs out; enchantments ride along; slice 2: goblin archers (20% of goblins, floor 2+) shoot back |
| 018 | [Ranged magic](bets/018-ranged-magic.md) | Keep: Firebolt, Lightning and Frost staffs fire like bows; 3 charges that refill, never mana |
| 023 | [Floor log](bets/023-floor-log.md) | Keep: "Floors seen" on the world page and in About this world, one line per floor reached with its type and what a hero saw there |
| 016 | [Enchantments on weapons and armour](bets/016-enchantments.md) | Keep: 4 weapon and 5 armour enchantments on 15% of gear (floors 2+); curses that won't come off until an Enchant scroll lifts them; a Magic scale per world sets how common both are |
| 019 | [Gated floors (soft gates)](bets/019-gated-floors.md) | Keep: bosses every 3rd floor; floors 7–9 are the Ruling family's stronghold; a weapon slaying that family is found only in other worlds (one beside every portal), and the AI crosses to fetch it |
| 020 | [Temporary buffs](bets/020-temporary-buffs.md) | Keep: Might, Stoneskin and Regeneration potions, 30 turns each; the AI drinks them for bosses, crowds and bad wounds; chips show turns left |

Before bets: Phases 0–3 of the [old roadmap](archive/ROADMAP-2026-12.md), the branch
simulator, run batches and expeditions, phone UI, illustrated map, Watch mode.
Also done: Watch's live stats card ([I-04](IDEAS.md#i-04-live-stats-while-the-ai-plays)); Watch keys on desktop (w, [ ], Shift+H).
