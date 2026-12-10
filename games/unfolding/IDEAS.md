# Unfolding — Ideas

Candidate bets, captured as Phil suggests them. Not active: an idea becomes a bet only when Phil
says so (see [bets/README.md](bets/README.md)), and [PLAN.md](PLAN.md) holds at most three
active bets. Newest at the bottom. A status line in italics under an idea's title says if it was promoted,
built or overtaken.

Each entry: Phil's words, a short read of the idea, prior art (game, how it works there, link;
every game also gets an entry in [docs/game-library.md](../../docs/game-library.md)),
the stream(s) it would touch, and how it fits the galaxy/portals north star and existing bets.

<!-- Template
## I-NN Short name
*Added YYYY-MM-DD.* Phil: "…"

- **Idea:** one or two sentences.
- **Prior art:** Game — how it works there ([link](…)).
- **Streams:** UI / mechanics / other.
- **Fits:** relation to the north star and to bets 003–005.
- **Open question:** (only if one matters).
-->

## I-01 Many worlds running at once
*Promoted 2026-12-08 to bet [006](bets/006-many-worlds-at-once.md).*
*Added 2026-12-07.* Phil: "I'd like to explore the idea of having multiple worlds running at
once. The user could peer in to watch what's happening in any one world at a time. Each world
would notify the player when there is a decision to be made. When not watching a particular
world's run, there would be a sort of dashboard showing real-time progress for each running
world. The player can choose which worlds are running at any given time, stop any world from
running at any time."

- **Idea:** Several worlds play themselves at the same time. A dashboard shows each one's live
  progress; a world raises a notification when it needs a decision; the player can open any
  world to watch it, and start or stop each world at will.
- **Prior art:**
  - Fallout Shelter — dwellers sent into the Wasteland explore on their own in real time, each
    with a running log; the game alerts you to events and you can recall any explorer at any
    time ([exploration guide](https://www.gamepressure.com/falloutshelter/exploration/z47a8d)).
  - Dungeon Crawl Stone Soup WebTiles — the server lobby lists every live game with its
    character, depth and turn count; click any one to spectate it
    ([howto](https://crawl.develz.org/wordpress/howto), [lobby tool](https://github.com/syranez/dcss-lobby)).
  - Football Manager — on match day you watch your own match while other matches run at once,
    shown as a live score ticker; key events in them interrupt with updates
    ([site](https://www.footballmanager.com/)).
  - Cultist Simulator — many "verb" timers run in parallel on one table; each stops and waits
    when it needs your input ([site](https://www.weatherfactory.biz/cultist-simulator)).
- **Streams:** UI (dashboard, notifications, peer-in view, start/stop) and mechanics (stepping
  several engines at once; decision points as pauses). Builds on Watch mode (`src/ui/autoplay.ts`,
  which already pauses for a decision and hands over) and the headless runner the batch page uses.
- **Fits:** A natural shell for the galaxy: 004 raises several characters in parallel and 005
  has two worlds and a portal, so this is how "several characters at once" could feel live
  rather than turn-by-turn. Overlap with killed bet 001 (expeditions): watching bots run and
  a progress bar per run is what 001's verdict criticised ("too little player choice", "a
  progress bar hides the run's story"). To avoid repeating it, the decisions should be the
  play, and the dashboard should show each run's story beats rather than a depth bar.
- **Settled:** when you peer into a world you can still take over the hero (Phil, 2026-12-07),
  like Watch mode's hand-over today.

## I-02 Parties across worlds
*Added 2026-12-07.* Phil: "If a character is able to move from one world to another, we may want
to allow more than one character to play together as a party. If this is the case I'm less sure
of whether the player would be allowed to take control. Maybe they can only play as the original
character from that world, and any other characters are controlled by the AI."

- **Idea:** Characters who travel through portals can join up as a party in one world. In each
  world you control only that world's own character; visitors fight alongside as AI allies.
- **Prior art:**
  - Pokémon Mystery Dungeon — a roguelike where you control the leader and partners follow on
    AI, steered by simple tactics settings ([wiki](https://en.wikipedia.org/wiki/Pok%C3%A9mon_Mystery_Dungeon)).
  - Persona 3 — you control only the protagonist in battle; other party members act on AI with
    a chosen tactic ([wiki](https://en.wikipedia.org/wiki/Persona_3)).
  - Final Fantasy XII — party members run on "gambits", player-written if/then rules, and you
    can switch which one you lead ([wiki](https://en.wikipedia.org/wiki/Final_Fantasy_XII)).
  - Dungeon Crawl Stone Soup — followers of the god Beogh (orc allies) travel with you and act
    on their own ([wiki](http://crawl.chaosforge.org/Beogh)).
- **Streams:** mechanics (allies in the engine, ally AI, moving a character between worlds) and
  UI (party on screen, ally status).
- **Fits:** Builds on 005 (portals) and 004 (characters that fit worlds): a visitor could cover
  what a world's own character can't cope with. Ally AI could reuse the parked Orders /
  explorer bot as "how this ally behaves". Interacts with I-01: when you peer into a world you
  can take over, but under this idea only that world's own character, not visitors.
- **Settled (Phil, 2026-12-07):** a world whose home character is away can't be played; it
  waits until that character returns. Later, maybe some way to engineer a world swap.
- **Direction (Phil, 2026-12-08, from bet 004):** visitors come to *help* a world whose own hero
  can't finish a level or quest alone: the world stays open so others can contribute a part or
  complete it. See bet 005.
- **Open question (groomed 2026-12-08):** each world now has one hero and no heirs, so a world
  ends when its hero falls. What happens to a hero's home world if the hero dies while visiting
  another world: does the home world end too?

## I-03 Map shape as a world variable
*Overtaken 2026-12-08: Layout became a world descriptor in bet 008, and I-07 takes it further
(floor types per floor).*
*Added 2026-12-07.* Phil: "There could be more initial world variables that relate to the
morphology of the map — rooms/corridors/mazes/caverns, etc."

- **Idea:** Each world rolls its map shape at birth (rooms and corridors, mazes, caverns, and
  more), so worlds feel different to walk through and suit different characters.
- **Already in the code:** rooms-and-corridors and cellular-automaton caverns
  (`src/engine/dungeon.ts`, `LayoutOpts.caverns`), plus a "sprawl" variant and "drift" (floors
  that rearrange). They were rolled per world under the old Shape of Space premise
  (`BALANCE.space.rollWeights`), which is off since classic worlds (2026-12-01). Mazes are new.
- **Prior art:**
  - Dungeon Crawl Stone Soup — each branch has its own layout style: open caves in the Lair and
    Orcish Mines, a maze in the Labyrinth ([Labyrinth](http://crawl.chaosforge.org/Labyrinth)).
  - Shattered Pixel Dungeon — each five-floor region (Sewers, Prison, Caves, City, Halls) has
    its own room shapes and terrain ([Caves](https://shatteredpixeldungeon.fandom.com/wiki/Caves)).
  - NetHack — the deepest region, Gehennom, is mostly mazes ([wiki](https://nethackwiki.com/wiki/Gehennom)).
  - Brogue — mixes rooms, caves, cross rooms and lakes within one floor ([RogueBasin](https://www.roguebasin.com/index.php/Brogue)).
- **Streams:** mechanics (generation, a world variable); a little UI for maze/cavern art.
- **Fits:** A world "rule" that isn't a dial, which suits 003 (each world born whole) and 004
  (map shape is something a character can fit or not: caverns punish a weak fighter, mazes
  reward a ranged one). Cheap to try: switching caverns back on per world is mostly a flag.

## I-04 Live stats while the AI plays
*Built 2026-12-07 (Watch's live stats card).*
*Added 2026-12-07, from bet 003's play test.* Phil: "It might also help to have some kind of
dashboard or status display while the AI is playing for you to surface something about how
successful the AI is, like current average damage, or average health level over a running
window of time, or percent of pack weight filled."

- **Idea:** While Watch is on, a small panel of rolling numbers shows how the run is going:
  average damage dealt (and taken), health averaged over the last N turns, pack weight as a
  percent. They tell you whether the play style is working in this world, so you know when to
  retune it or take over.
- **Prior art:**
  - World of Warcraft damage meters (Details!, Recount) — add-ons that show live damage per
    second, healing and damage taken over the current fight
    ([Details!](https://www.curseforge.com/wow/addons/details)).
  - Football Manager — live match stats (possession, shots, player ratings) update while the
    match plays, and you change tactics from them ([site](https://www.footballmanager.com/)).
  - Vampire Survivors — the end-of-run screen lists each weapon's total damage and damage per
    second ([wiki](https://vampire-survivors.fandom.com/wiki/Vampire_Survivors_Wiki)).
- **Streams:** UI (the panel, in Watch); a little mechanics only if the engine needs to emit
  numbers it doesn't yet (damage events already exist for the floating numbers).
- **Fits:** The per-world card of I-01's dashboard, available now for a single world. Pairs with
  004's play-style tuning: the stats are how you judge a style. Answers part of killed bet 001's
  verdict ("a progress bar hides the run's story") by showing how the run is going, not just
  how deep it is. Small enough to build alongside 004.
- **Built (2026-12-07, UI):** a small card at the map's top-left while Watch is on
  (`src/ui/watch-stats.ts`): a health sparkline over the last 40 turns with its average, damage
  dealt vs taken per turn as two bars, and pack slots filled (the pack counts slots, not weight:
  12 slots). Computed in the UI from state before and after each action; no engine hook.
  2026-12-08: bigger and brighter by default; tap the card for a large version with a word
  under each row (remembered per browser), as Phil asked.

## I-05 Live mini view on each world card
*Built 2026-12-08 (PR 34).*
*Added 2026-12-08.* Phil: "Would it be possible to show a cropped view of each character playing
in a small box for each world card on the simultaneous dashboard? I'd like to give an idea of
what's happening to make it interesting to watch, but not sure if that would be too processor
intensive."

- **Idea:** Each card on the many-worlds dashboard ([bet 006](bets/006-many-worlds-at-once.md))
  gets a small live window: the hero and the few tiles around it, so you can see fights and
  finds without looking in.
- **Feasibility (read from the code, not measured):** Looks cheap enough. The map art is plain
  canvas drawing functions that take a context, a position and a tile size (`drawFloor`,
  `drawWall` in `src/ui/art/tiles.ts`; `drawPlayer`, `drawFoe`, `drawItem` in
  `src/ui/art/sprites.ts`), so a card can draw its own small canvas without the full renderer.
  About 9×7 tiles at ~16 px is roughly a third of the tiles of the phone's main view, with no
  lighting, glow, fog animation or effects, redrawn only when that world moves (the dashboard
  already steps each world on a timer) and capped at a few frames a second. Four cards at 5 fps
  is about 20 small draws a second, well under one full-screen Watch at 60 fps. Cheaper still:
  draw each floor's explored tiles once to a hidden canvas, then each frame copy the crop and
  draw only the hero and foes. Measure on a phone with four worlds at 10× before calling it done.
  The B-05 fix (Watch lag: one animation loop, a "lite" map at 10× without glows or vignette)
  already removed the main risk, and its lite drawing is the model for the mini view.
- **Prior art:**
  - Fallout Shelter — the whole vault is a cutaway of rooms, each a small live scene of its
    dwellers working; you watch them all at once and zoom into one
    ([Wikipedia](https://en.wikipedia.org/wiki/Fallout_Shelter)).
  - YouTube TV multiview — up to four live games in one screen, one larger, the others small;
    pick one to watch full screen ([help](https://support.google.com/youtube/answer/13780547)).
  - Dungeon Crawl Stone Soup WebTiles lobby — for contrast: it lists live games as text (depth,
    turns) with no picture; you click in to see the board
    ([howto](https://crawl.develz.org/wordpress/howto)).
- **Streams:** UI only (`src/ui/dashboard.ts`, a small mini-view module, `src/styles/dashboard.css`).
- **Fits:** A slice for bet 006, between slice 1 (dashboard) and slice 2 (look in): it answers the
  fun-test question "did a card ever make you want to look in?" with something to see. Could
  replace some of the card's text stats if space is tight on a phone.
- **Built (2026-12-08, UI):** `src/ui/mini-view.ts` draws a 9×7-tile crop around the hero on
  each dashboard card (floors, walls, stairs, items, foes with health bars, the hero; darkness
  dims what the hero can't see now; no lighting, glow, props, animation or effects), at most
  2× pixel density, redrawn only when that world has moved, about 6 times a second. Measured
  on a 390×844 phone viewport, four worlds at 10×: about 24 mini draws a second at 0.3 ms
  each (1.3 ms with the CPU throttled 4×), page still at 57–60 fps, and the worlds' pace
  within 2% of the same run with the mini views hidden. Drawing the minis before the card text
  changes avoids a forced layout that otherwise tripled their cost.
- **Note (2026-12-08):** the home screen now runs at most 3 worlds live (PR 35), so the
  four-world measurement above leaves headroom.

## I-06 Alerts: when a live world calls you
*Promoted 2026-12-08 to bet [007](bets/007-alerts.md).*
*Added 2026-12-08, from bet 006's play test.* Phil: "We will need to do more investigations to
find the best places to bring in the player for decisions. I think we should have some settings
per world that determine when the player is notified to make a decision, or when the game should
be paused for other reasons. For instance, the user could set a threshold for what health level
would cause the game to pause and evaluate the situation. If the character comes across a boss
monster, or a special room, or a store, or a rare item, the game could pause and notify the
player. I imagine we have one place in options to set the default settings for character
behavior and player intervention events. Worlds and characters would default to these in
settings when creating the world, but the user could come back to update them at any time. This
means we also need a setup screen for each world for the user to verify the intervention
criteria, a 4th setup page."

- **Proposed terms:**
  - **Alerts**: the events that make a live world call you. Each alert has a trigger and a
    response: **Pause** (the world stops and its card lights up, as level-ups do now) or
    **Flag** (the card lights up but the world keeps going).
  - **Triggers:** *Low health* (below a % you set), *Boss in sight*, *Special room*, *Shop*,
    *Rare item*, plus today's *Level-up* and *Shrine*.
  - **Behaviour** stays the name for how the hero plays (screen 3).
  - **Setup**: the four opening screens, World, Character, Behaviour, **Alerts**; reachable
    later from the world's card or list row as **Edit setup**.
  - **Defaults** in Options: "New world defaults" for Behaviour and Alerts; each world copies
    them when created and can change them any time.
  - Today's "Wait for my calls" button becomes the master switch for Alerts.
- **Prior art:**
  - Dungeon Crawl Stone Soup — `explore_stop` option: a list of what halts auto-explore (new
    items, shops, altars, portals, branch entrances, artefacts, runes…); players add or remove
    entries ([options guide](https://github.com/crawl/crawl/blob/master/crawl-ref/docs/options_guide.txt)).
  - Dwarf Fortress — every announcement type can be set to pause the game, recentre the view on
    it, show a pop-up or just log it; edited on the announcements tab of the settings
    ([wiki](https://www.dwarffortresswiki.org/index.php/Announcements.txt)).
  - Final Fantasy XII — gambit conditions such as "Ally: HP < 50%" trigger an action; a health
    threshold as a rule ([wiki](https://en.wikipedia.org/wiki/Final_Fantasy_XII)).
- **Streams:** UI (Alerts screen, Options defaults, card states) and a little mechanics (the
  engine or Watch must report boss seen, special room, shop, rare item, health crossing a line).
- **Fits:** The follow-up bet 006 asked for ("when to bring the player in"). Could be 006's
  fourth slice or its own bet. Keeps decisions as the play (killed 001's lesson) while letting
  quiet worlds run.

## I-07 Floor types that vary by floor
*Being built 2026-12-08 (floor types and bosses threads).*
*Added 2026-12-08, from bet 008's play test.* Phil: "I very much like the maze level type. I
would suggest adding to our to-do to create more varieties of level types, and they should
sometimes vary from level to level. Maybe these level types have probabilities like the
potions, that align with the starting categories. In other words a maze shouldn't be a flag,
it should be just one type of floor with varying probability."

- **Idea:** Layout stops being one world-level choice. Each world gets odds for every floor
  type (Rooms and corridors, Caverns, Maze, and new ones), tilted by its descriptors the way
  potion shares are (a Mines world leans Caverns, a Crypt leans Maze), and each floor rolls its
  type from those odds, so a run changes shape as you descend. Plus more floor types.
- **Prior art:**
  - Dungeon Crawl Stone Soup — the level builder picks from many layout recipes, each with a
    weight and a depth range (e.g. `layout_caves`, `layout_cross`, `layout_roguey`; [layout.des](https://github.com/crawl/crawl/blob/master/crawl-ref/source/dat/des/builder/layout.des)).
  - Pixel Dungeon — each floor has a chance of a special terrain type (Chasm, Flooded,
    Vegetation), rolled per floor ([wiki](https://pixeldungeon.fandom.com/wiki/Depth_types)).
  - DoomRL — Cave levels appear from level 3 at about 1 in 12, rising to about 2 in 11 deeper;
    some are swapped for arenas ([wiki](https://drl.chaosforge.org/wiki/Cave)).
  - Spelunky HD — special level types (dark level, worm, haunted castle) roll per level and
    announce themselves with a "level feeling" line ([wiki](https://spelunky.fandom.com/wiki/Level_Feeling/HD)).
- **Streams:** mechanics (floor-type odds in the world model, per-floor roll, new generators);
  a little UI (floor-type line on arrival, odds on the world card).
- **Fits:** Grows straight out of 008 (descriptors tilt shares). Suggested as the next bet: the
  Maze is the part Phil liked most, and this multiplies it.
- **Status:** became [bet 009](bets/009-floor-types.md) (2026-12-08).

## Priorities (groomed 2026-12-08)
*Superseded 2026-12-09: Phil's current order is PLAN.md's Next up (ranged weapons, ranged magic,
gated floors first).*
After the current builds (bet 007 Alerts, bet 008 world variables with floor types and bosses):
1. **I-15 Start and home screens from the ground up** (Phil, 2026-12-08: next highest priority).
2. **I-10 World goals and side quests**: gives portals (bet 005) a reason.
3. **I-11 Highlights speed** (Phil's idea): small UI job, makes live worlds watchable.
4. **I-08 Throwing**, then **I-09 Identification** (both parked by bet 008).
Then I-12, I-13, I-14, I-02 (after portals). I-01, I-04, I-05 built; I-03 overtaken; I-06, I-07
promoted.

## I-08 Throwing
*Added 2026-12-08 (grooming); parked by bet 008 ("wanted later; Sleeping comes back with it").*
- **Idea:** throw items at foes: darts and stones for ranged chip damage, harmful potions
  (Sleeping, later fire or poison) that burst on impact. Gives potions a second use and the
  AI's Behaviour a new choice.
- **Prior art:**
  - Brogue — "malevolent" potions (incineration, darkness, creeping death) are meant to be
    thrown, and darts and javelins are ordinary thrown weapons ([RogueBasin](https://www.roguebasin.com/index.php/Brogue)).
  - Dungeon Crawl Stone Soup — a Throwing skill for darts, boomerangs and javelins, with
    special darts (curare, poison) ([wiki](https://en.wikipedia.org/wiki/Dungeon_Crawl_Stone_Soup)).
- **Streams:** mechanics (throw action, hit and splash), UI (aim on the map, a throw button).
- **Status:** now bet [021](bets/021-throwing.md) (2026-12-09): darts, javelins and fire flasks in stacks; harmful potions thrown are a later slice.

## I-09 Identification
*Added 2026-12-08 (grooming); parked by bet 008 (potions labelled for now).*
- **Idea:** potions start unlabelled, with appearances shuffled per world; drinking (or a
  scroll, or a character's skill) names them for that world. Fits "hidden until discovered".
- **Prior art:**
  - NetHack — potion appearances are shuffled every game; you learn them by use, price or
    identify scrolls ([wiki](https://nethackwiki.com/wiki/Potion)).
  - Brogue — unknown potions and scrolls; the game shows how many of each kind remain, so you
    can reason about what's left ([RogueBasin](https://www.roguebasin.com/index.php/Brogue)).
- **Streams:** mechanics (per-world appearances, known set), UI (unknown names, notes).
- **Status:** done in bet [015](bets/015-scrolls.md): scrolls (slice 2) and potions (slice 3), 2026-12-09.

## I-10 World goals and side quests
*Added 2026-12-08 (grooming).*
- **Idea:** the world's Goal (fixed at "Reach the bottom" in bet 008) gets other values: slay
  the boss, fetch a relic, rescue someone. Side quests from a character met on a floor add
  optional detours. A quest the home hero can't finish is what portals (bet 005) bring help for.
- **Prior art:**
  - Shattered Pixel Dungeon / Pixel Dungeon — one quest-giver per region (Ghost, Wandmaker,
    Blacksmith, Imp), each with a small task and a choice of reward
    ([NPCs](https://pixeldungeon.fandom.com/wiki/NPC)).
  - Caves of Qud — named quests from villages and factions on top of the open run
    ([wiki](https://en.wikipedia.org/wiki/Caves_of_Qud)).
- **Streams:** mechanics (goal descriptor, quest state), UI (goal on the world card, progress).
- **Status:** world goals became [bet 014](bets/014-world-quests.md) (2026-12-09); side quests still an idea.

## I-11 Highlights speed
*Added 2026-12-08 (grooming). Promoted to bet [013](bets/013-highlights-speed.md) 2026-12-09.*
*Phil: "I like the highlight speed idea... I already had that idea
previously."*
- **Idea:** live worlds race through quiet stretches (walking, empty rooms) and drop to a
  watchable speed for fights, finds, new floors and alerts, so the mini views show the moments
  that matter.
- **Prior art:** Football Manager — match highlight levels (key, extended, comprehensive, full
  match) choose which moments you watch; the rest is simulated
  ([guide](https://ggrecon.com/guides/football-manager-2024-change-highlights)).
- **Streams:** UI (Watch/dashboard speed), small mechanics (an "interesting now" signal).

## I-12 Worlds that run while you're away
*Added 2026-12-08 (grooming).*
- **Idea:** worlds stop when you leave today. Instead, on return, live worlds catch up
  headlessly for the time away (capped), then show a "while you were gone" summary; alerts
  that would have paused a world stop it at that moment.
- **Prior art:** Melvor Idle — skills keep training while the game is closed, with a summary on
  return ([Steam](https://store.steampowered.com/app/1267910/melvor_idle)); Cookie Clicker —
  offline baking once unlocked.
- **Streams:** mechanics (headless catch-up), UI (summary).

## I-13 A story card when a world ends
*Added 2026-12-08 (grooming); was "Run stories" in PLAN.md's Next up.*
- **Idea:** when a world's hero falls or wins, a short illustrated story of its key moments
  (first kill, near-death, the boss, the rare find) instead of a stat line.
- **Prior art:** Wildermyth — each hero's run is told as comic panels with procedurally
  written scenes ([site](https://wildermyth.com/)).
- **Streams:** mechanics (an event journal), UI (the card).

## I-14 Daily world
*Added 2026-12-08 (grooming).*
- **Idea:** one shared world seed each day: same descriptors and scales for everyone, one hero,
  one try.
- **Prior art:** Slay the Spire Daily Climb (one seeded run a day with modifiers); Spelunky's
  daily challenge (one attempt per day).
- **Streams:** mechanics (date seed), UI (home entry). Note: no backend, so no shared
  leaderboard.

## I-15 Start and home screens from the ground up
*Added 2026-12-08. Top priority.* Phil: "Another item is updating the overview page UI. I have
some ideas, but let's make the next highest priority idea that you carefully evaluate the
current starting and overview UI and suggest how this should work, from the ground up given our
current game features."
- **Idea:** review the title, home (Your worlds, pinned live cards), Create and the four setup
  screens against what the game is now (world variables, one hero per world, three live,
  alerts), then propose a clean flow. Proposal in progress in this thread.
- **Streams:** UI.

## I-16 Race stats and class stats
*Added 2026-12-09.* Phil: "let's keep "characters" for now, but let's add an idea for the
future: separate out race-oriented stats and class-oriented stats."

- **Idea:** split today's four characters (each a fixed STR/AGI/VIT spread plus one trait) into
  two picks: a race that sets the body (base stats, sight, appetite, HP growth) and a class that
  sets what the character knows (skills, starting gear, the trait). Fit to a world would come from
  both: a race suited to dark worlds, a class suited to crowded ones.
- **Prior art:**
  - Angband — race and class each add to the same numbers: race gives stat adjustments (Dwarf
    +2 STR, −3 INT), hit dice, infravision and base skills; class adds its own; "add the race
    value to the class value" ([FAangband birth help](https://faangband.readthedocs.io/en/stable/birth.html)).
  - Dungeon Crawl Stone Soup — species sets the body (HP and MP per level, skill aptitudes,
    special abilities); background sets starting skills and gear; starting stats come from both.
    Any species can take most backgrounds, with recommended pairings shown on the pick screen
    ([DCSS manual](https://mitjafelicijan.com/assets/notes/dcss_manual.pdf)).
  - Caves of Qud — a genotype (True Kin or Mutant) and then a caste or calling, which adds stat
    bonuses such as +3 Strength for Child of the Hearth
    ([wiki: Caste](https://wiki.cavesofqud.com/wiki/Caste)).
  - Dungeons & Dragons (2024 rules) — moved ability score increases off species and onto
    background: a background "lists three of your character's ability scores. Increase one by 2
    and another one by 1, or increase all three by 1"; species keeps size, speed and special
    traits ([Character Origins](https://www.dndbeyond.com/sources/dnd/free-rules/character-origins)).
- **Streams:** mechanics (rules/characters.ts, fit), UI (the Hero setup step), copy (names).
- **Fits:** bet 004's characters and fit badges; more combinations means more ways to fit a
  world, which is the north star's core. Related: Phil (2026-12-09) wants a more hero-like name
  than Lamplighter, closer to a class like a rogue; a race/class split would make "Rogue" the
  class and the lamp a class skill.
- **Open question:** does race shape stats only (DCSS-style aptitudes), or also give a trait?

*Building as bet [027](bets/027-race-character-and-skill-flags.md) (2026-12-10): slice 1 races, each with stats and a body trait.*

## I-17 Synergies: multipliers and temporary buffs
*Added 2026-12-09.* Phil: "Create opportunities for synergistic multipliers on damage, temporary
stat buffs, etc."
- **Idea:** effects that stack into each other rather than add up: a buff that multiplies another
  bonus, a foe state that raises all damage taken, short stat buffs from potions, scrolls or
  rooms. A run gets good when the pieces line up.
- **Prior art:**
  - Slay the Spire — Strength adds to every hit, so it multiplies with multi-hit cards; Vulnerable
    makes a foe take 50% more damage ([wiki](https://slay-the-spire.fandom.com/wiki/Vulnerable)).
  - Hades — Duo boons appear only once you hold boons from two particular gods and combine their
    effects ([wiki](https://hades.fandom.com/wiki/Boons)).
  - Balatro — chips × mult scoring; jokers add to chips, add to mult or multiply mult, so their
    order and mix matter.
- **Streams:** mechanics (a buff/status model and damage pipeline), UI (buff icons, the number
  on a hit).
- **Fits:** builds on the Speed potion (already a timed buff) and Masterwork gear (bet 011). Pairs
  with I-18 and I-19, which would be the sources of most buffs.
- **Phil (2026-12-09):** temporary buffs are their own feature, found in any world, not only
  through portals. **Status:** buffs promoted to bet [020](bets/020-temporary-buffs.md); synergies
  promoted to bet [022](bets/022-synergies.md) (2026-12-10).

## I-18 More enchantment types
*Added 2026-12-09.* Phil: "Create a wider variety of enchantment types. Items that can enhance
stats or abilities when equipped."
- **Idea:** weapons and armour roll an enchantment from a list (stat bonus, on-hit effect, a
  resistance, an ability), so finding gear is about what it does, not just a bigger number.
- **Prior art:**
  - Brogue — weapon and armour "runics" (slaying, paralysis, quietus; reflection, respiration)
    that trigger on hit or when hit ([wiki](https://brogue.fandom.com/wiki/Weapons?oldid=5281)).
  - Shattered Pixel Dungeon — weapon enchantments (Blazing, Grim, Vampiric) and armour glyphs,
    plus curses that are their bad twins ([wiki](https://pixeldungeon.fandom.com/wiki/Shattered_Pixel_Dungeon/Weapons)).
  - Diablo II — rare and magic items roll prefixes and suffixes from affix tables.
- **Streams:** mechanics (enchantment table, item rolls, effects), UI (item names and tooltips).
- **Fits:** extends Masterwork gear (bet 011). A world scale could set how often enchantments
  appear; I-21 needs some enchantments to exist only in certain worlds.
- **Status:** promoted to bet [016](bets/016-enchantments.md) (2026-12-09).

## I-19 Scrolls (NetHack-style), five to start
*Added 2026-12-09.* Phil: "Introduce scrolls with effects similar to NetHack. Start with 5 common
ones."
- **Idea:** a new read-once item kind with its own abundance scale and type shares, like potions.
- **Prior art:**
  - NetHack — the commonest scrolls are identify (18%), light, enchant weapon, enchant armour,
    remove curse and teleportation; scroll appearances are shuffled per game
    ([wiki](https://nethackwiki.com/wiki/Scroll)).
  - Shattered Pixel Dungeon — scrolls of upgrade, magic mapping, teleportation, remove curse and
    others, also unidentified at first.
- **A starting five that need no new systems:** Enchant weapon, Enchant armour, Teleportation,
  Magic mapping, Light. Identify waits for identification (I-09) and Remove curse for curses.
  Magic mapping shows the floor's layout, so it should differ from the Detection potion (foes and
  items).
- **Streams:** mechanics (item kind, effects, world shares), UI (inventory, read action), AI
  (when the bot reads one).
- **Fits:** mirrors bet 008's potion types. Enchant scrolls feed I-17 and I-18.
- **Status:** promoted to bet [015](bets/015-scrolls.md) (2026-12-09). Identify added as slice 4 (2026-12-10).

## I-20 Finishing a world unlocks things for later worlds
*Built as bet [025](bets/025-world-unlocks-and-hero-reuse.md) (2026-12-10): heroes, a monster family, settings and twists; skills and classes wait for I-31 and I-16.*
*Added 2026-12-09.* Phil: "Completing a world unlocks benefits and challenges for future worlds.
Additional characters for a bench roster, new skills and skill types, new monster types, new
classes, etc."
- **Idea:** a finished world adds to a shared pool that later worlds roll from: new characters
  (a bench to pick heroes from), skills, classes, monster families, and harder twists.
- **Prior art:**
  - Slay the Spire — playing and winning unlock new characters, cards and relics; beating a
    character unlocks Ascension levels that each add one challenge
    ([guide](https://slaythespire.info/en/how-to-unlock-characters-cards-and-relics-spoiler-warning/)).
  - Dead Cells — blueprints found in runs add weapons to future runs' pools; Boss Cells raise the
    difficulty after a win ([wiki](https://deadcells.wiki.gg/wiki/Runes)).
  - Darkest Dungeon — a roster of heroes on a bench between expeditions; town upgrades carry over.
  - Hades — the Pact of Punishment lets you add chosen challenges after a first escape.
- **Streams:** mechanics (unlock pool that world rolls draw from), UI (what you unlocked, the
  bench), other (a storage key for the pool).
- **Fits:** the first thing that carries over between worlds. Related decision: totals across
  worlds were dropped on 2026-12-08 (DECISIONS); unlocks are a different thing from totals, but
  it's worth deciding where they show. Feeds I-21.

## I-21 Stepped floors gated by other worlds
*Added 2026-12-09.* Phil: "Within a dungeon, have more stepped groups of levels, and make it
difficult to pass more than a couple steps without unlocking something in another world first.
For example, there is a boss every 3 floors at the stairs down. The player can probably get past
the first two bosses on their first run, but the third boss is very difficult unless they have
a particular enchantment on a weapon that doesn't exist in that world and needs to be found in
another world. Or they need to unlock a particular skill type by finishing another world."
- **Idea:** a dungeon comes in steps with a boss at each; by the third step, a boss needs a key
  from elsewhere: an enchantment only another world has, or a skill unlocked by finishing a world.
- **Prior art:**
  - Dead Cells — runes (Vine, Teleportation, Ram) taken from elites are kept forever and open
    paths and biomes that earlier runs couldn't reach ([wiki](https://deadcells.wiki.gg/wiki/Rune)).
  - Rogue Legacy 2 — heirlooms, permanent abilities found in one biome, are needed to get through
    others ([guide](https://primagames.com/gaming/rogue-legacy-2-every-heirloom-locations-guide)).
  - Metroidvanias generally (Super Metroid's ability gates): a locked route is a promise you come
    back to.
- **Streams:** mechanics (boss steps, boss weaknesses, world-to-world requirements), UI (what a
  boss needs, where to find it).
- **Fits:** joins bosses (bet 010, every 5th floor today), portals (bet 005), world quests
  (bet 014), enchantments (I-18) and unlocks (I-20). It would give portals and finishing worlds a
  purpose, much like "Goals that need portals" in PLAN.md's Next up.
- **Phil (2026-12-09):** soft gates, not locks: sections of floors that are harder to get into
  or through (hard bosses, harder monsters); a hero from another world can bring what makes it
  easier, like a monster-specific weapon or a temporary buff.
- **Status:** promoted to bet [019](bets/019-gated-floors.md) (2026-12-09).

## I-22 Ranged weapons
*Added 2026-12-09.* Phil: "Ranged weapons system. This should come before throwing." Priority 1.
**Now bet [017](bets/017-ranged-weapons.md)** (2026-12-09), with endless ammo like the Spirit Bow.
- **Idea:** bows, crossbows and slings as a kind of weapon you hold: fire along a line at a foe a
  few tiles away, using ammunition you find, pick back up and sometimes lose. Some foes shoot back.
- **What exists today:** parked code from the old Means of Harm (off since 2026-12-01). In a
  *Volley* world every hero fired instead of striking: a **Fire** button (tap a target), range
  from `BALANCE.harm.volleyRange`, the first body on the line stops the shot, shots land and can
  be collected or break, piles of ammo on floors, "out of ammo", and goblins that keep their
  distance and shoot back (skirmishers). Worlds of variables always use Strike, so none of this
  shows in play now. The idea turns it from a world-level rule into gear a hero can carry.
- **Prior art:**
  - Dungeon Crawl Stone Soup — launchers (slings, bows, crossbows) are wielded and fire from a
    quiver; a shared targeting screen picks the foe; a skill per launcher type
    ([wiki](https://en.wikipedia.org/wiki/Dungeon_Crawl_Stone_Soup)).
  - NetHack — wield a launcher (bow, crossbow, sling) and fire matching ammo from a quiver;
    shots may break, and the rest can be picked back up ([wiki](https://nethackwiki.com/wiki/Projectile)).
  - DoomRL — a whole roguelike built on ranged weapons, with ammo kinds, reloads and
    weapon mods ([wiki](https://drl.chaosforge.org/wiki/Weapons)).
  - Shattered Pixel Dungeon — the Huntress's Spirit Bow never runs out and grows with her
    level; other heroes use thrown weapons ([wiki](https://pixeldungeon.fandom.com/wiki/Shattered_Pixel_Dungeon/Weapons)).
- **Streams:** mechanics (weapon kind, ammo, line of fire, foes that shoot), UI (Fire and aim,
  ammo count), AI (when to shoot or close in).
- **Fits:** reuses the Volley code. A world scale for ammo could join the abundance scales.
  Throwing (I-08) comes after it and can share the aim.

## I-23 Ranged magic
*Added 2026-12-09.* Phil: "Ranged magic attacks. Should work the same as ranged weapons."
**Now bet [018](bets/018-ranged-magic.md)** (2026-12-09): staffs with charges that refill.
- **Idea:** a staff or wand (or a skill) that fires a bolt the same way a bow fires an arrow: same
  aim, same range rules. It pays in charges or mana instead of ammo.
- **What exists today:** parked *Arcanum* (a bolt that pierces everything on its line, range
  `arcanumRange` 4, paid from a mana pool that refills over time) and the old Arcana rule's
  Cleave and Mend, both off in worlds of variables.
- **Prior art:**
  - Brogue — staffs fire bolts (firebolt, lightning, slow, entrancement) and recharge on their own
    over time; wands have a few charges that don't come back
    ([wiki](https://brogue.fandom.com/wiki/Category:Staff)).
  - NetHack — wands are zapped in a direction with the same aiming as throwing; ray wands bounce
    off walls ([wiki](https://nethackwiki.com/wiki/Wand)).
  - Dungeon Crawl Stone Soup — spells like Magic Dart and Fireball use the same targeting as
    firing a launcher and cost magic points.
  - Shattered Pixel Dungeon — wands recharge over time, and the Mage's staff takes on a wand's
    bolt.
- **Streams:** as I-22, plus a charge or mana pool.
- **Fits:** build right after I-22 on the same firing code. A wand or staff could be one of the
  things a world doesn't have (I-21 gated floors).

## I-24 Limited portal uses
*Added 2026-12-09.* Phil: "Thinking ahead to future gameplay, we may want a mechanic where
characters have a limited number of portal uses, so they may have to decide which world would
be best suited to make use of their sought-after object or skill."
- **Idea:** each hero can cross through portals only a few times. A hero carrying something rare
  (an enchantment, a skill) that several worlds need has to pick the world where it helps most,
  instead of touring them all.
- **Prior art:**
  - Into the Breach — when a timeline ends, you send exactly one pilot on to the next one, so you
    choose which pilot's skills matter most there ([wiki](https://intothebreach.fandom.com/wiki/Pilots?oldid=3884)).
  - FTL: Faster Than Light — every jump costs fuel, which is scarce, so you choose which beacons
    are worth visiting on the way ([wiki](https://ftl.fandom.com/wiki/Ship)).
  - Wildermyth — heroes from a finished campaign can be kept as legacy heroes and brought into a
    later one, a few at a time.
- **Streams:** mechanics (a per-hero portal count, maybe a scale or trait that changes it), UI
  (uses left on the hero, a confirm before crossing).
- **Fits:** a cost for portals (bet 005), and the choice that makes gated floors (I-21) a
  decision rather than a chore: soft gates where the right key could open several worlds but
  only reaches a few. Could vary by character (I-16) or be raised by unlocks (I-20).

## I-25 Floor log: study what a world has shown
*Added 2026-12-10; built as bet [023](bets/023-floor-log.md) the same day.* Phil: "When inspecting worlds in the overview list, provide a way to study all
the discovered features of that world. For example: 1: cavern. store / 2: cavern. lair, boss /
3: maze. store, larder, boss / 4: cavern. lair, portal."
- **Idea:** the world page (and About this world) lists every floor reached so far, one line each:
  its floor type, then what was found there (shop, special rooms, boss, portal, gate). Floors not
  yet reached don't appear.
- **Prior art:**
  - NetHack — the dungeon overview (Ctrl-O, `#overview`) lists each visited level with what you
    saw there: shops, altars, fountains, thrones, portals ([wiki](https://nethackwiki.com/wiki/Dungeon_overview)).
  - Dungeon Crawl Stone Soup — its overview (Ctrl-O) lists branches and levels with shops,
    altars and portals found on each.
- **Streams:** UI (world page section), small mechanics (record features per floor as they're
  seen; `run.visited` already keeps each floor).
- **Fits:** small, and a natural home for the facts I-26 reveals. Should respect what's been
  seen, not what exists: a boss you never saw doesn't show.

## I-26 World variables start unknown
*Built as bet [026](bets/026-story-intros.md) (2026-12-10): scales hidden, hinted in the story
(slice 1), and learned in play as ranges that narrow (slice 2).*
*Added 2026-12-10.* Phil: "Most of the world variables should be unknown but as the user or AI
explores the dungeon, the variables become closer to known. Maybe certain character types can
identify world variables immediately or more quickly, or it is earned as an ability."
- **Idea:** a new world shows its descriptors (Setting, Ruling family, Layout, Goal) but most
  scales as "?". Play narrows each one (a range that tightens as you see more foes, items, food),
  some characters read certain scales at once, and an ability or item can name them outright.
- **Earlier work:** Phil's 2026-12-08 idea of hidden rules learned in play, proposal page
  "discoverable world rules" (https://claude.ai/artifact/QvXNhLeCJcoNh4jFp9Nddr): states Unknown →
  Present → Observed range → Identified; each character senses its own likes and dislikes; the AI
  plays on what the hero knows. Written for the old 13 rules, so it needs redoing for the 13 scales.
  Bet 008 showed every scale "for this first test. Hiding and discovering them comes later."
- **What's on the cards today:** About this world and the world page show descriptors, outlier
  scales (including Magic, for enchantments and curses), the quest line and gate lines ("Floors
  7–9: much harder. A ... weapon helps (not found here)"). 
- **Phil's answers (2026-12-10):** "Setting, family and goal can stay as known." Fit badges go:
  "we would remove fit badges, although the starting story may make it obvious that one
  character type is a better fit than others" (see I-27). Still open: Layout, gate lines and
  whether Magic is hidden.
- **Prior art:**
  - Path of Exile — unidentified maps hide their modifiers until identified (or the player runs
    them blind for a bonus) ([wiki](https://www.poewiki.net/wiki/Map)).
  - Spelunky — "level feelings": a line on arrival hints at a hidden feature of the level.
  - Darkest Dungeon — scouting reveals rooms and corridors ahead; some heroes' camping skills and
    trinkets raise the chance ([wiki](https://darkestdungeon.wiki.gg/wiki/Camping_skills)).
  - NetHack — potions and scrolls are learned by use or identify (already behind I-09 and the
    Scroll of Identify).
- **Streams:** mechanics (per-world knowledge state, how play narrows it, character senses, AI on
  known values), UI (?, ranges and reveals on cards and pages).
- **Fits:** extends identification (I-09, built for potions and scrolls) from items to the world.
  Feeds I-25. Interacts with race and class (I-16) and world unlocks (I-20) as sources of "senses".

## I-27 Quest-givers and a roster of heroes
*Roster built as bet [024](bets/024-character-roster.md) (2026-12-10); quest offers built as bet
[026](bets/026-story-intros.md).*
*Added 2026-12-10.* Phil: "Maybe the setup is that the player is being offered quests by NPCs,
who share that basic info and maybe some hints about what will be found, through a story. The
player has a roster of heroes they can choose to play that world. We would remove fit badges,
although the starting story may make it obvious that one character type is a better fit than
others."
- **Idea:** a new world arrives as an offer: someone tells you, in a short story, where it is
  (Setting), who rules it (Ruling family), what they want (Goal), and a hint or two of what's down
  there. You pick which hero from your roster to send. The story replaces fit badges: you read the
  hints and judge the fit yourself.
- **Prior art:**
  - Battle Brothers — towns offer contracts; the employer's text gives the job, the pay and hints
    of what you'll face, and you choose which mercenaries from your company go
    ([dev blog](https://battlebrothersgame.com/?p=7430)).
  - Darkest Dungeon — a roster of heroes in town; each expedition shows its region, goal and
    length, and you pick four heroes to send.
  - Shattered Pixel Dungeon — quest-givers on the way (already cited in I-10).
  - Wildermyth — each chapter opens with a written scene that sets up the threat.
  - Spelunky — level feelings hint at a hidden feature of a level (bet 026).
- **Tensions to settle:**
  - DECISIONS 2026-12-08 "One hero per world; home is your worlds": a world gets one hero, and
    that stays true, but heroes would no longer be born with a world. A roster means heroes exist
    before and outside worlds, which the decision doesn't cover. Does a hero who finishes a world
    return to the roster for the next one (that's close to I-20 unlocks and bets 005/I-24 portals)?
  - Bets 004 and 006 / DECISIONS "Approve a hero first": today Create builds a new hero for each
    world (character, then style) and you approve it. A roster turns that into choosing an existing
    hero, with building a new one as one option.
  - Fit badges (bet 004) are removed; the story carries the hint instead. Characters' likes and
    dislikes still work in play.
  - Words: the offer and its hints are player-facing text, so they sit in the Copy stream
    (`src/copy/`) unless a Story stream is set up for them.
- **Phil's answers (2026-12-10):** a hero keeps their level across worlds; the roster starts with
  4 random pre-built heroes (race plus class); building, drafting or hiring more has to be earned
  by completing worlds (I-35); worlds are offered from a pool (I-36); and there is to be a Story
  stream for the offers and other story text (DECISIONS 2026-12-10).
- **Streams:** Copy (offers and hints), mechanics (roster, hints drawn from the world's scales),
  UI (an offer screen in place of the World reveal; a roster picker in place of Hero).
- **Fits:** goes with I-26 (hidden variables: the story is what you know at the start), the home
  screen's Create flow (bet 012), and I-10 / bet 014 quests.

## I-28 World difficulty tiers and a steeper XP curve
*Added 2026-12-10.* **Building in bet [028](bets/028-world-pool.md)** (difficulty as a number, no tier names). Phil: "We could have a variety of world difficulties, so a hero starts on an
easy world, and looks for a harder world next. Leveling up would require a steeper curve of XP so
they would need to challenge harder monsters to improve."
- **Idea:** every world has a difficulty tier (say Easy, Normal, Hard, Brutal). A new hero is sent
  to an easy world. Levels cost more XP the higher you are, so staying in an easy world stops
  paying off, and a hero must move to a harder world, where foes give more XP, to keep growing.
- **What exists today:** the `Toughness` and `Ramp` scales already set how strong foes are and how
  fast they scale by depth; `Growth` sets how fast XP comes. `xpNeeded(level)` is a power curve
  (`BALANCE.growth.xpBase × level^xpExp`). A tier would be a label that nudges those scales, not a
  new system, and a steeper `xpExp` is a number change.
- **Prior art:**
  - Diablo II — Normal, Nightmare and Hell replay the same game with stronger monsters and
    better drops; you move up when the last one gets easy
    ([difficulty guide](https://classic.battle.net/diablo2exp/basics/difficulty.shtml)).
  - Hades — the Pact of Punishment: optional "Heat" raises foe strength and rewards, so you ramp
    difficulty yourself after the first escape
    ([wiki](https://hades.fandom.com/wiki/Heat)).
  - Darkest Dungeon — each expedition has a difficulty level, and heroes below a level can't take
    on the harder dungeons ([wiki](https://darkestdungeon.wiki.gg/wiki/Expedition)).
  - Slay the Spire — Ascension levels (cited in I-20) stack one extra challenge at a time.
  - Pokémon Mystery Dungeon — later dungeons are for higher-level teams (already in the library).
- **Streams:** mechanics (a tier, how it nudges scales and XP, the level curve), UI (tier on the
  card and the offer), copy (names).
- **Fits:** gives portals (005) and I-24 a reason: you cross to a harder world to keep levelling.
  Pairs with I-27 offers ("an easy world needs a hero") and I-20 unlocks (harder tiers unlock as
  you finish worlds). **Answered (Phil, 2026-12-10):** the tier is not chosen. Worlds are
  offered from a pool at mixed difficulties, centred on the party's average experience
  (I-36), and a hero keeps their level between worlds, so the steeper XP curve is what makes a
  harder world worth choosing. Today a hero carries all gear into the next world (bets 005,
  025); I-33 cuts that to one item.

## I-29 Ways to get roster heroes
*Building heroes and four starters built in bet [024](bets/024-character-roster.md); rescue and reward still open.*
*Added 2026-12-10.* Phil: "The player might build some of their roster, or they could find other
heroes in the dungeon to add, or earn them by finishing quests."
- **Idea:** the roster (I-27) fills three ways: build a hero yourself (today's Create), rescue one
  you meet in a dungeon (a prisoner, a lost adventurer who joins), or earn one as a quest reward.
- **Prior art:**
  - Darkest Dungeon — new recruits arrive on the stagecoach and you hire them for gold
    ([wiki](https://darkestdungeon.wiki.gg/wiki/Expedition)).
  - Pokémon Mystery Dungeon — Pokémon you meet in dungeons can be recruited onto your team
    (already in the library).
  - Wildermyth — heroes join the party through story events in a chapter.
  - Battle Brothers — you hire mercenaries at towns to fill your company (see I-27).
  - Shattered Pixel Dungeon — quest-givers' rewards (already in I-10 and I-27).
- **Phil's answers (2026-12-10):** "Let's start with 4 randomly pre-built heroes (race plus
  class). Players will need to earn the ability to build / draft / hire new heroes by completing
  worlds." So the start is four random heroes, not one of each character, and building a hero is
  no longer free (I-35).
- **Streams:** mechanics (a hero as a reward or a dungeon encounter, the roster's size limit),
  UI (a roster page, "a hero joins" moment), copy (rescue text).
- **Fits:** needs I-27 (the roster). Dungeon heroes link to bet 014's quests (a quest can pay
  with a hero) and to I-02 parties. A roster also sets where I-20 unlocks (extra characters for
  the bench) go. Tension, as in I-27: DECISIONS "One hero per world" assumes heroes are born
  with a world.

## I-30 Clear hunger status
*Added 2026-12-10; built (UI) the same day.* Phil: "we need to make hunger status more clear.
should be some indicator while playing what your satiety is, and need a warning when it gets low
and then near starving."
- **Idea:** satiety always on screen as a number, plus a warning when it drops low and again
  near starving.
- **Built:** a bowl chip in the top bar with the satiety number and a fill line (phones under
  400px wide: icon and line while fed, number once hungry). Below 250 (healing stops) the chip
  turns amber and the log and a toast warn once; below 100 it turns red and pulses, with a
  stronger warning. The Stats bar shows the number instead of words. `src/ui/hunger.ts`, words
  in `src/copy/hunger-text.ts`.
- **Prior art:**
  - NetHack — the status line shows a word only once you are hungry: Hungry (nutrition below
    150), Weak (below 50), Fainting (below 0); the number itself is never shown
    ([wiki](https://nethack.fandom.com/wiki/Nutrition)).
  - Shattered Pixel Dungeon — a Hungry status icon appears as a warning with no effect, then
    Starving, which stops regeneration and costs HP over time
    ([wiki](https://pixeldungeon.fandom.com/wiki/Status_effects)).
  - Brogue — a nutrition bar in the sidebar, labelled Hungry, then Weak, then Faint as it empties,
    with a message at each step (from memory, not re-checked).
  - Dungeon Crawl Stone Soup — removed food and hunger in 0.26 and replaced them with a Zot clock
    that pushes you on if you linger ([release notes](https://crawl.develz.org/wordpress/0-26-roll-around-the-clock)).
  - RuggRogue (a tutorial roguelike) — a sidebar label with six hunger states, coloured by
    urgency, rather than the raw number
    ([guide](https://tung.github.io/ruggrogue/source-code-guide/hunger-and-regeneration.html)).
- **Streams:** UI (chip, warnings), Copy (wording). The lines come from the engine: 250 is
  `BALANCE.hunger.regenAbove`; 100 is a UI line (a fifth of max).

## I-31 Gear only some heroes can use (skill flags)
*Added 2026-12-10.* Phil: "some items can only be used by certain character types. or maybe each
character has one or more special skill flags that allow them to equip certain items. the idea
being you can develop one very powerful character but to get past a particular boss you might need
that special skill from another hero, who then needs to be leveled up to help on the higher
difficulty world."
- **Idea:** some items need a skill flag to equip or use (say a holy blade, a lockpick set, a
  rune staff). Each character type, or each hero, has one or more flags. One strong hero can't
  carry everything: a particular boss may need a flag only another hero has, and that hero must
  first be levelled up enough to survive the harder world.
- **Prior art:**
  - Darkest Dungeon — some trinkets are class trinkets that only one hero class can equip, next
    to many any class can wear; you pick the party with the region's threats in mind
    ([wiki](https://darkestdungeon.wiki.gg/wiki/Trinkets_(Darkest_Dungeon))).
  - Diablo II — class-specific items (Amazon spears and bows, Sorceress orbs, Paladin shields,
    and so on) only that class can use; other gear is open to all.
  - Wizardry — each class can equip only some weapons and armour; the elite classes (Samurai,
    Lord, Ninja) open up special gear such as the Muramasa blade
    ([wiki](https://wizardry.wiki.gg/wiki/Class)).
  - Pokémon (main series) — HM field moves (Cut, Surf, Strength) clear obstacles on the map, and
    only some species can learn each one, so the team must include one that can; later games
    dropped this because it tied up team slots ([Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/HM)).
  - The Lost Vikings — three heroes, each with one ability (run and jump, sword and arrows,
    shield); every level needs all three to get through ([Wikipedia](https://en.wikipedia.org/wiki/The_Lost_Vikings)).
  - Dungeon Crawl Stone Soup — some species can't wear some gear (no body armour for some, no
    helmets or boots for others), so a find may be useless to this hero (from memory, not
    re-checked).
- **How they handle the trouble spots:** Diablo II and Darkest Dungeon keep most gear open to
  all and restrict only a small share, so a drop is rarely wasted. Pokémon's HM gate was widely
  felt as a chore (a slot spent on a "HM slave") and was replaced by ride Pokémon that don't take
  a team slot. The Lost Vikings works because you control all three at once, so swapping in the
  right hero is instant.
- **Streams:** mechanics (flags on characters, a flag on some items, bosses or gates that want
  one, AI), UI (why an item can't be equipped, what a boss needs), Copy (flag names, hints).
- **Related:** bet 026 slice 6 gave the Scholar a character-only skill: on arrival it names a
  hidden scale of each world.
- **Fits:** gives the character roster (I-27, I-29) and hero reuse (I-20) a reason to raise
  more than one hero, and a new kind of soft gate next to bet 019's slaying weapon. Close to race
  and class stats (I-16), where a flag could come from class. Limited portal uses (I-24) would
  make sending the flagged hero a choice.
- **Open questions:**
  - Hard lock or soft gate? Bet 019 chose soft gates (harder, never locked); a boss that can't be
    beaten without a flag would break that.
  - Where flags come from: fixed by character type, or earned and levelled per hero (an ability
    unlocked by finishing a world)?
  - How the player learns a boss needs a flag before sending a hero: the story intro's hints
    (I-27), the floor log (I-25), or meeting the boss once.
  - One hero per world (DECISIONS 2026-12-08): the second hero gets there through a portal, or
    by being sent to that world after the first returns to the roster?
  - How many flags and how many flagged items, so a find for the wrong hero isn't a common let-down.
  - The AI: carry flagged items for another hero, or leave them?

*Designed in bet [027](bets/027-race-character-and-skill-flags.md) (2026-12-10): one flag per character, about 10% of gear flagged, hard-step boss wards as soft gates. Waits for Phil's OK.*

## I-32 A shared depot, and mining worlds for items
*Being built as bet [029](bets/029-shared-depot.md) (2026-12-10).*
*Added 2026-12-10.* Phil: "I'm imagining we have one shared depot for all heroes to share items
with each other between runs. One of the core game loops would be using heroes to 'mine' worlds
for items to reuse later."
- **Idea:** one store, outside any world, that every hero can put items into and take from
  between runs. A world is a place you send a hero to bring something back. The loop: pick a
  world from the pool (I-36), send a hero, bring one item home (I-33), spend it at the depot or
  craft with it (I-34), send the next hero better prepared.
- **What exists today:** a hero who wins keeps all their gear on the roster as a "kit" (bet 025).
  The depot replaces the per-hero kit as the place things live between runs.
- **Prior art:**
  - Diablo II: Resurrected — a stash shared by all of a player's characters, so one character
    can pass gear to another ([forum thread](https://us.forums.blizzard.com/en/d2r/t/classic-the-shared-stash/334)).
  - Pokémon Mystery Dungeon — storage in town (Kangaskhan Storage) that holds items between
    dungeon runs, separate from the small bag you carry in.
  - Darkest Dungeon — unequipped trinkets sit in a pool shared by the whole roster, for any hero
    to pick up before the next expedition.
  - Moonlighter — the whole game is the loop: delve a dungeon for loot, bring it home to sell or
    to craft better gear, delve again ([review](https://www.pcgamer.com/moonlighter-review)).
- **Streams:** mechanics (the depot, what a win or a retreat brings home), UI (a depot page,
  put and take), Story (what the depot is called and who keeps it).
- **Fits:** the shared resource that makes heroes feel like one team across worlds. Needs the
  roster (bet 024) and replaces the kit of bet 025. Limits (I-33) stop it being a free ride.
  Pairs with gear only some heroes can use (I-31): the depot is where one hero's find waits for
  the hero who can use it.

## I-33 Carry back one item, more as heroes grow
*Built for winners in bet [025](bets/025-world-unlocks-and-hero-reuse.md) slice 2 (2026-12-10): level kept, one item picked; `CARRY.items(level)` is the hook for more. Coming home by retreat is still open.*
*Added 2026-12-10.* Phil: "Let them keep their level. Allow them to bring back only one item. As
they level up or build skills or modifiers, they may be able to bring back more."
- **Idea:** a hero keeps their level between worlds, but when they come home (win, or retreat)
  they bring back at most one item, chosen by the player, into the depot (I-32). The limit
  rises with level, skills or modifiers (say a pack skill, an enchantment or a race trait).
- **What exists today:** a hero who wins keeps all their gear and starts the next world with it
  (bet 025's "kit"). This replaces that with the depot plus a limit; levels are already kept.
- **Prior art:**
  - Hades — one Keepsake can be taken into each run, chosen before you go, which gives a small
    standing choice about what to bring.
  - Moonlighter — a backpack with a fixed number of slots limits what the hero can bring home,
    so deciding what is worth the space is part of the game.
  - Darkest Dungeon — each hero has two trinket slots; gear that matters is a choice of what to
    equip.
  - Pokémon Mystery Dungeon — a small bag in the dungeon with town storage behind it.
- **Streams:** mechanics (the carry limit, what raises it), UI (choose what comes home),
  Story (why only one thing: a hero can only hold on to so much through the portal).
- **Fits:** it is what makes I-32's "mining" a choice: you won't haul everything, so you pick
  what is worth carrying. Also the natural place for I-24's idea of cost on portals. Tension:
  today's win screen and the Hero step both mention a returning kit; those words change.
- **Open questions:** does an item found in a world and worn there still go home (counts as the
  one), and does a fallen hero bring anything home (a lost hero is gone, so probably not)?

## I-34 Crafting at the depot
*Added 2026-12-10.* Phil: "There could be a sort of light crafting mechanic that occurs at the
main depot to combine elements from worlds to build new, more powerful or strategic items."
- **Idea:** at the depot, combine two or three things from different worlds into one new item:
  a world's rare drop plus an enchantment from another, say. The result is stronger or does
  something neither part does. Light: a few recipes, no crafting skill tree.
- **Prior art:**
  - Monster Hunter — weapons and armour are crafted from parts of the monsters you hunt, so what
    you hunt decides what you can make ([PC Gamer guide](https://www.pcgamer.com/how-crafting-and-armor-skills-work-in-monster-hunter-world)).
  - Diablo II — the Horadric Cube combines items by fixed recipes (gems upgrade, runes make
    runewords), so the player has to learn the combinations.
  - Moonlighter — loot from the dungeon is turned into better gear and enchantments in town.
- **Streams:** mechanics (recipes, what items carry as ingredients, the "element from a world"
  tag), UI (a crafting table at the depot), Story (who works the bench).
- **Fits:** gives a use to the "elements from worlds" (a world's Setting, Ruling family or
  scale could tag its drops). It would also sit with enchantments (bet 016) and synergies (bet
  022): crafting is where a player builds toward a pair. Later than the depot itself.

## I-35 Earning the right to build, draft or hire heroes
*Built in bet [025](bets/025-world-unlocks-and-hero-reuse.md) slice 2 (2026-12-10): four random starters; the second world won unlocks building, and recruits join on the track. Drafting and hiring as their own ways are still open.*
*Added 2026-12-10.* Phil: "Yes, let's start with 4 randomly pre-built heroes (race plus class).
Players will need to earn the ability to build / draft / hire new heroes by completing worlds."
- **Idea:** the roster starts as four random heroes, each a race plus a class (bet 027). Making a
  new hero is not free. Finishing a world earns a way to add one: build one from scratch, draft
  one from a few random offers, or hire one from a pool. A first win might give a draft, a
  later one a build.
- **What exists today:** bet 024 starts the roster with four heroes (one of each character) and
  lets you build more freely; bet 025 adds recruits to the world-win unlock track. This idea
  changes the starters to four random race and class heroes, and takes away free building.
- **Prior art:**
  - Darkest Dungeon — recruits arrive on the stagecoach each week, and stagecoach upgrades widen
    the choice; you pay in gold ([wiki](https://darkestdungeon.wiki.gg/wiki/Expedition)).
  - Rogue Legacy — after each death you pick one of a few randomly generated heirs, each with
    a class and traits (already in the library).
  - Slay the Spire — extra characters are unlocked by playing, rather than all being open from
    the start (already in the library).
- **Streams:** mechanics (random starters, the build/draft/hire rights and how a win earns one),
  UI (the way to spend a right), Story (who offers the recruits).
- **Fits:** builds on I-29 (where heroes come from) and bet 025 (unlock track). It is the
  reason to finish worlds besides the world itself. Risk to watch: a player with four weak
  random heroes and no way to build; the early worlds should be survivable by anyone (I-28).

## I-36 A pool of offered worlds
*Added 2026-12-10.* **Building in bet [028](bets/028-world-pool.md).** Phil: "The worlds are randomly presented to the user as options to explore
from a pool. They should be a mix of varied difficulties, centered around the average experience
of the party. Completing worlds and quests unlock opportunities to explore new worlds that get
added to the pool."
- **Idea:** instead of "New world" making one on demand, home shows a handful of offered worlds
  (each a story offer, I-27) drawn from a pool. The mix spans difficulties and centres on the
  party's average level. Finishing worlds and quests adds new kinds of worlds to the pool.
- **What exists today:** a player can make any number of worlds, unlimited, rolled from the
  seed; the unlock track (bet 025) already gates some settings, families and twists from rolling.
  A pool replaces unlimited free creation with a limited set of offers.
- **Prior art:**
  - Path of Exile — the Atlas: you choose from the maps available, completing a map unlocks new
    ones, and map tiers climb with how strong your character is
    ([guide](https://maxroll.gg/poe/getting-started/unlocking-new-maps)).
  - Darkest Dungeon — a quest board offering expeditions of different lengths and difficulties,
    of which you pick one for your party.
  - Monster Hunter — a quest board of hunts ranked by difficulty, with higher ranks opening as
    you finish key quests.
  - Hades — a choice of doors (rewards and rooms differ) at the end of every room.
- **Streams:** mechanics (the pool, how it is drawn around party level, what adds to it), UI
  (the offer board on home), Story (each offer is a short story).
- **Fits:** answers I-28 (the tier isn't chosen; the pool offers a spread). Gives home a reason
  to come back (new offers) and makes the world list a choice, not a pile. Questions: how many
  offers at once, how often they refresh, and whether an unchosen offer expires; and whether the
  old "make as many worlds as you like" home list stays for the worlds in progress.

## I-37 Recover a fallen hero's things
*Added 2026-12-10.* **Building in bet [030](bets/030-fallen-hero-recovery.md).** Phil: "if a hero falls, I think we should allow another hero to rejoin the world and collect their items. if there are monsters that pick up items they could pick up the fallen hero's items if they are nearby." And: "by collect I mean they can use their items in the world. they can still only bring back one item."
- **Idea:** a fallen hero's things stay in the world where they fell. Another hero can go into
  that world and pick them up to use there; only a winner's one pick ever comes home (bet 025,
  bet 029). Monsters that pick things up race the rescuer to the pile.
- **What exists today:** a fallen world already waits for a visitor through a portal (bet 005),
  but its grave held only one thing (weapon, else armour, else a potion) and the rest was lost.
  No monster picked things up; a few carried a potion from birth.
- **Prior art:**
  - Dark Souls: on death you drop your souls as a bloodstain where you fell; reach it to get
    them back, die on the way and they are gone for good
    ([wiki](https://darksouls.fandom.com/wiki/Bloodstain)).
  - Diablo II: dying leaves your gear on your corpse; you walk back (often in worse gear) to
    pick it up.
  - NetHack: bones files: a dead character's level, ghost and (mostly cursed) things can turn
    up in a later game; many monsters also pick up items from the floor
    ([wiki](https://nethackwiki.com/wiki/Bones)).
  - Shiren the Wanderer: rescue: another player goes into the dungeon to the floor where you
    fell and revives you ([wiki](https://mysterydungeonwiki.com/wiki/Shiren:Rescue_Mechanics)).
  - Brogue: monkeys steal an item from your pack and run; kill one to get it back.
  - Shattered Pixel Dungeon: thieves steal an item and flee; it drops when they die.
  - Darkest Dungeon: when a hero dies in an expedition, their trinkets can turn up in the loot
    (from memory, not checked).
- **Streams:** mechanics (the drop, rejoining, looters, AI), UI (send a hero to a fallen world,
  the pile and looters on the map), copy (log lines).
- **Fits:** turns a fall from a loss into a reason to send the next hero, and gives fallen
  worlds a pull beyond their quest. Changes bet 029's "taken things are lost if the hero falls"
  to "dropped where they fell".
