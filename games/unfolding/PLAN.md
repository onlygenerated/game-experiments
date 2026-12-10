# Unfolding — Plan

What we are trying now, and what comes next. One screen, kept current. How this works:
[bets/README.md](bets/README.md). Settled questions and pivots: [DECISIONS.md](DECISIONS.md).
The game as it plays today: [DESIGN.md](DESIGN.md).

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
| 005 | [Two worlds and a portal](bets/005-two-worlds-and-a-portal.md) | Mechanics, then UI | Playable: a portal on floor 3–6 of every world; step in to cross into a world with no hero (fallen, left or new) and carry on its quest; the world you leave waits for a visitor; live worlds' AI crosses when another world suits its hero better (Portal alert: Pause to choose yourself). Awaiting Phil's play notes |
| 013 | [Highlights speed](bets/013-highlights-speed.md) | UI | Reshape (2026-12-09): home and Watch both pick a speed (2×, 4×, 8×, 16×) and share one Highlights switch; above 2× it drops a world to 2× for fights, bosses, finds and new floors |
| 016 | [Enchantments on weapons and armour](bets/016-enchantments.md) | Mechanics | Building: 15% of gear on floors 2+ (and all Masterwork) carries one of 4 weapon or 5 armour enchantments (Keen, Vampiric, Stunning, Slaying; Thorns, Vitality, Evasion, Mending, Seeing), working while held or worn. Slice 2: 12% of plain-looking gear is cursed (Merciful, Clumsy, Thirsting; Frailty, Vulnerability, Gloom), shows itself when worn and won't come off until an Enchant scroll lifts it. Slice 3: a Magic scale (0–100, on the world card) sets how common both are in each world |
| 019 | [Gated floors (soft gates)](bets/019-gated-floors.md) | Mechanics, with UI hooks | Playable: bosses every 3rd floor; floors 7–9 are the Ruling family's stronghold (mostly that family, foes 6 floors deeper, a boss with HP ×8); a weapon slaying that family helps and is only found in other worlds (one lies beside every portal). Slice 2: live worlds' AI crosses to a world whose portal gift slays its family, picks it up and comes home. Awaiting Phil's play notes |
| 020 | [Temporary buffs](bets/020-temporary-buffs.md) | Mechanics, UI | Playable: Might (attack 1.5x), Stoneskin (defence +3) and Regeneration (+1 HP every 2 turns) potions, 30 turns each, in every world's potion mix; the AI drinks them for bosses, crowds and bad wounds; running buffs show as chips with turns left (stats panel, top bar). Awaiting Phil's play notes |
| 021 | [Throwing](bets/021-throwing.md) | Mechanics, with UI hooks | Playable: darts (2, land to pick up), javelins (5, floor 3+) and fire flasks (4 to every monster around where it bursts, used up, floor 2+) in stacks in the pack; Throw from the pack (or t) at a monster you pick, the nearest in reach first; darts on floor 1 of every world; the AI throws flasks at bosses and bunches. Awaiting Phil's play notes |
| 022 | [Synergies](bets/022-synergies.md) | Mechanics, with UI hooks | Playable: eight named pairs (a buff, an enchantment or the character) that each change one number when both are active, e.g. Bloodlust (Might + Vampiric): Vampiric heals 3 HP a hit, not 1; buffs now stack in length up to 2x; the AI drinks and picks gear to line pairs up. Awaiting Phil's play notes |

## Next up (ranked; Phil reorders)

Unranked candidates live in [IDEAS.md](IDEAS.md); bugs and minor fixes in [BACKLOG.md](BACKLOG.md).

1. World unlocks ([I-20](IDEAS.md)): decide first where unlocks show, since totals across worlds were dropped.
2. Limited portal uses ([I-24](IDEAS.md)): each hero crosses only a few times, so they choose where their key item or skill goes.
3. Race and class stats ([I-16](IDEAS.md)).
4. Later: parties across worlds ([I-02](IDEAS.md)); run stories; goals that need portals.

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

Before bets: Phases 0–3 of the [old roadmap](archive/ROADMAP-2026-12.md), the branch
simulator, run batches and expeditions, phone UI, illustrated map, Watch mode.
Also done: Watch's live stats card ([I-04](IDEAS.md#i-04-live-stats-while-the-ai-plays)); Watch keys on desktop (w, [ ], Shift+H).
