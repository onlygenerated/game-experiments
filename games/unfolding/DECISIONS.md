# Unfolding — Decisions

Settled questions and pivots, newest first. Append only: to reverse a decision, add a new entry
that says what it overrides. One short entry each: date, decision, why, what it overrides.

When the game breaks a principle from [docs/reference/](../../docs/reference/) on purpose, the
entry names the principle.

---

**2026-12-11 — Bet 027 kept.** Races under characters, skill flags on gear, boss wards and the characters' abilities stay as built. *Why:* Phil: "keep".

**2026-12-11 — A world whose hero left through its portal takes a new hero from home (B-19).**
Send a hero works on a left world as on a fallen one: a free roster hero starts on floor 1, the
floors as the last hero left them; nothing lies there to recover (they took it all). The hero who
left stays in the world they crossed into; once a new hero is sent into their old world (even
before setting off), they can't walk back into it, nor can any other visitor (Phil, 2026-12-11,
from PR 147). *Why:* Phil's playtest, 2026-12-11: such a world could only ever be
entered by a visitor through another world's portal, so it stalled. A default, picked as the
safest fix; Phil may change it (see the portal-loop question in the fix plan). *Overrides:* a
left world taking a new hero only through a portal (bet 005).

**2026-12-10 — A fallen hero's things stay in their world (bet 030).** When a hero falls,
everything they carried drops where they fell. Another hero can rejoin that world (from floor 1,
floors as left) and use those things there; only a winner's one pick ever comes home. Some
monsters (looters) pick up things near them, a fallen hero's first, and drop them when killed.
*Why:* Phil, 2026-12-10: "allow another hero to rejoin the world and collect their items", "they
can still only bring back one item". *Overrides:* a grave keeping one thing and the rest lost
(bet 005); a depot thing "lost if the hero falls" (bet 029); a fallen world taking a new hero only
through a portal (bet 005).

**2026-12-10 — Heroes keep their level and bring home one item; the roster starts with four random
heroes; worlds come from a pool.** (1) A hero keeps their level between worlds, and brings home
only one item (more as they level, learn skills or gain modifiers later, I-33). (2) The roster
starts with 4 random pre-built heroes, each a race plus a class. Building, drafting or hiring
more is earned by completing worlds (I-35). (3) Worlds are offered from a pool, randomly, at mixed
difficulties centred on the party's average experience; finishing worlds and quests adds new
worlds to the pool (I-36). The world's tier is not chosen by the player (I-28). A shared depot
for items and light crafting (I-32, I-34) are ideas, not yet decisions. *Why:* Phil, 2026-12-10.
*Overrides:* a returning hero keeping all their gear as a kit (bet 025); the roster starting with
one hero of each character, and free hero building (bet 024); making any number of worlds on
demand from Home (bet 012), once the pool exists.

**2026-12-10 — A Story stream.** Story text gets its own stream: the offers and hints a new world
arrives with, opening stories, NPC lines, quest and hero text. *Why:* Phil asked for it ("create a
story stream"). It takes the story words out of the Copy stream so Copy keeps the interface
words (labels, numbers, mechanic log lines). Its files are `src/story` (set up by the coordinator,
now in the project's stream list). *Overrides:* the Copy stream owning story text
(`src/copy/`, the story intros of bet 026).

**2026-12-10 — Bets 016, 019 and 020 kept.** Enchantments and curses, gated floors (soft gates)
and buff potions stay in the game as built. *Why:* Phil: "keep 16, 19, 20."

**2026-12-10 — Next up reordered: floor log, character roster, story intro, world unlocks.**
(1) Floor log (I-25). (2) A roster of characters: you assign a character to a world instead of
building one with the world (I-27, I-29). (3) Most world variables start unknown; an NPC's story
intro offers the world and gives hints. Setting, Ruling family and Goal stay known; fit badges
go (I-26, I-27). (4) World unlocks and hero reuse (I-20). Limited portal uses (I-24) and race and
class stats (I-16) move to Later. *Why:* Phil's order. *Overrides:* the 2026-12-10 order (world
unlocks, limited portal uses, race and class stats); showing every scale on a new world's card;
fit badges (bet 004).

**2026-12-10 — Heroes return to the roster.** A hero who finishes a world goes back to the
roster and can be sent to a later world. Still one hero per world at a time. *Why:* Phil:
"world unlocks and hero reuse (return to roster)"; it lets one hero grow across worlds.
*Overrides:* a hero born with, and belonging to, one world (bet 006's Create flow).

**2026-12-10 — Synergies are named pairs; buffs stack in length (bet 022).** A synergy is two
parts the hero already has (a running buff, a held or worn enchantment, the character) that,
when both are active, change one plain number. Drinking a buff you already have adds its turns,
up to 2x its length. *Why:* Phil put synergies first in Next up (2026-12-10); a fixed list of
pairs is legible and testable. *Overrides:* bet 020's "drinking again refreshes, never stacks";
Next up reordered by Phil: synergies, world unlocks, limited portal uses, race and class stats.

**2026-12-09 — Temporary buffs are a feature of their own; the first ones are potions (bet
020).** Might, Stoneskin and Regeneration potions join every world's potion mix. *Why:* Phil:
buffs are "its own feature, not just through portal travel"; he picked potions over buff altars
(card, 2026-12-09) since they plug into world odds, unknown looks and the AI right away.

**2026-12-09 — Gates are soft: a hard step of floors, eased by help from another world (bet
019).** Floors 7–9 are much harder (the Ruling family's stronghold); nothing is locked. A weapon
slaying that family helps and is never found in its own world. Bosses now come every 3rd floor
so a run reads as steps. *Why:* Phil: "not literal gates like portals, just designated sections
of the floors that become more difficult to pass." *Overrides:* bosses every 5th floor (bet 010).

**2026-12-09 — Highlights is a switch, not a speed (bet 013 reshape).** Home's live strip
and Watch both always have a speed picked (2×, 4×, 8×, 16×), and one Highlights switch, shared
by both, slows a world to 2× for the moments that matter. *Why:* Phil, 2026-12-09: "make speed
work like the full size game." *Overrides:* bet 013 slice 1's fifth "Highlights" speed on home.

**2026-12-09 — Ranged gear is carried, not a world rule (bets 017, 018 kept).** Bows and staffs
sit in a ranged slot beside the melee weapon and share one Fire; a bow's ammo never runs out
(staff charges: see the entry below). *Why:* Phil kept
both bets. *Overrides:* the parked Volley and Arcanum Means of Harm as the way to get ranged
attacks.

**2026-12-09 — Ranged magic is paid in charges that refill, not mana (bet 018).** A staff holds
a few charges that come back on their own over time, and goes in the same ranged slot as a bow.
*Why:* Phil's pick, 2026-12-09: it stays close to endless ammo and doesn't compete with Mend for
mana. *Overrides:* I-23's open question "charges or mana".

**2026-12-09 — Ranged weapons never run out of ammo (bet 017).** A bow, sling or crossbow
sits in its own slot beside the melee weapon and its shots are endless: no counting, no picking
up, no "out of ammo". Shots hit weaker than a good melee weapon and grow +1 every 2 hero levels.
*Why:* Phil, 2026-12-09, like Shattered Pixel Dungeon's Spirit Bow: simpler to play and for the
AI. *Overrides:* I-22's "ammunition you find, pick back up and sometimes lose" (the parked Volley
ammo stays only in old-rules worlds).

**2026-12-09 — A world without a hero stays open for visitors (bet 005).** When a world's
hero falls, or walks out through the portal, the world is not over: a hero from another world
can step through a portal into it and carry on its quest from the portal floor, with the floors
and graves as the last hero left them. A won world is finished. Every world of variables has one
portal, on a floor from 3 to 6 (above its last floor). *Why:* Phil's direction from bet 004
(2026-12-08): a world's own hero may not be able to finish its quest, so heroes from other
worlds come to help. *Overrides:* "when the hero falls, that world's story is over" (2026-12-08,
One hero per world). Still one hero in a world at a time; parties are [I-02](IDEAS.md).
Crossing: the hero moves over with everything they carry and can come back the same way; the
world they leave waits for a visitor (Phil's pick, 2026-12-09, over "visit, then return home"
and "only fallen worlds take visitors").

**2026-12-09 — Go live replaces Pin then Run (bet 012).** One tap takes a live slot and
starts the AI; a live world shows once, as its card at the top, not again in the list.
Answers taken from the home screen proposal: a world can be rerolled only before Keep,
finished worlds fold into the list, the hero's rolled name is editable. *Why:* Phil asked to
build the proposal (2026-12-09); Pin and Run were two steps for one intent. Overrides PR 38's
"Pin does not run, Run is a separate button". Setup becomes three screens, World (a reveal
with Reroll and Keep), Hero and Habits (Behaviour and Alerts together), ending in Play, Go live
or Later instead of Approve; overrides bet 007's fourth Alerts screen.

**2026-12-08 — World variables replace the rules (bet 008).** A world is described by
descriptors you'd guess at once (Setting, Ruling family, Layout), which combine to tilt the
generator, and 0–100 scales that roll around that tilt (50 = today's game); a few rare flags add
twists. Show up front whatever a player would guess on starting a run. A flag that overlaps a
scale is a scale instead. No optional systems for now, only optional categories or flags. Item
kinds get their own abundance scales. Ruling families are the four monsters we have. Every scale
is shown for now (hiding comes later). Five drink-only, labelled potion types are added (no
identification or throwing yet). Characters are re-pointed at the new scales or replaced. Old
saved worlds are dropped. *Why:* Phil, 2026-12-08: the 13 rules came from the premise that
whole rulesets don't exist and then do; "Peril" names an outcome, not a world variable.
*Overrides:* the 13 rules and their levels 0–4, OPTIONAL_RULES (absent rules), the rulebook
card, and keeping saved worlds.

**2026-12-08 — Modifiers are written as numbers.** Player-facing text states every modifier as
a plain number: ×1.5, ×0.5, +2, −1, 25%. Never words like "half again", "twice as often" or "a
quarter less". Where possible the number is quoted from `BALANCE`, `DIAL` or the character
`TRAIT` table (helpers in `src/theme/numbers.ts`, rule text vars in `RULE_TEXT_VARS`), so the
words can't drift from the behaviour. *Why:* Phil found "half again the mana" awkward; numbers read
at a glance on a phone.

**2026-12-08 — Alerts decide when a world calls you.** Each world has its own alerts (Pause,
Flag or Off per trigger, a low-health line), copied from New world defaults in Options when its
hero is approved; Alerts is the fourth setup screen and Edit setup reopens it. "Wait for my
calls" is the master switch. *Why:* Phil, 2026-12-08 (I-06, bet 007). *Overrides:* the single
on/off for level-up and shrine pauses.

**2026-12-08 — Approve a hero first; pinning is separate from running.** A new world has no
hero until you build one (character, then style) and approve it; only then can you play it or
let the AI run it. The live view is "pinned" worlds at the top of home (up to three): pinning
adds the world's live card, and Run starts it. Leaving a world you're playing asks whether the
AI keeps playing it (pinned, if there's room) or it stops. Each world in the list shows two
parts, World and Hero with stats, to compare at a glance. *Why:* Phil, 2026-12-08.
*Overrides:* the automatic best-fit hero, "Run live" (which pinned and started at once), and
the topbar's Quit.

**2026-12-08 — Portals bring help, not a better fit.** A world's own hero may not be enough to
finish it; the world stays open for heroes from other worlds to visit and contribute. Not:
replaying one world with different characters. *Why:* Phil's notes on bet 004. *Overrides:*
004's "same seed, two characters" test and 005's "cross to where you fit".

**2026-12-08 — One hero per world; home is your worlds, with up to three live.** A world gets
one hero and no heirs or graves: when the hero falls (or wins), that world's story is over.
The game opens on a home screen with no worlds: you create worlds (as many as you like), and
each is listed in a sortable list where you can play it yourself or put it live. At most three
worlds are live at once, playing themselves on the live view while you do anything else.
Totals across all worlds are dropped. *Why:* Phil, 2026-12-08. *Overrides:* the title screen
and "Your worlds" with New heir, the line of heirs per world (and its graves, repeals and
Ages), and the dashboard's totals bar.

**2026-12-08 — Many worlds come before portals; the AI plays, you can take over.** Next work
is bet 006: several worlds playing at once on a dashboard, then looking in on one, then
decisions that pause a world; bet 005 (portals) follows. When you look in on a world the AI
plays the hero by default, and you can take control at any time. *Why:* Phil wants to watch
the AI's progress across worlds, one at a time or as a live dashboard. *Overrides:* 005 as the
next bet in PLAN.md.

**2026-12-08 — Rule levels are numbers, 0–4.** The card, log, fit reasons and simulator show
the number (0 shows as "off"). Where a word helps, it's Off, Low, Mid, High, Max. *Why:* Phil
dislikes the Dormant/Faint/Firm/Strong/Absolute words. *Overrides:* those level names.

**2026-12-08 — A run starts in three screens: world, character, behaviour.** Back and forth
between them; the behaviour screen exposes every Order as a slider, with Cautious, Balanced and
Bold as starting points. *Why:* Phil asked why the AI was cut to three choices when the full
Orders already existed. *Overrides:* the single opening card with three style chips.

**2026-12-07 — Every heir opens on the rulebook card and picks a character (bet 004).** Four
characters with 10 stat points and a rule-reading trait; Descend waits for a pick; a play style
(Cautious, Balanced, Bold) replaces the Orders for Watch when one is set. *Why:* the choice
after reading a world is who goes and how they play (Phil, 2026-12-07). *Overrides:* only
the first heir seeing the card.

**2026-12-07 — Keep the full rulebook from the start (bet 003).** Every new world is born with
all its rules at seeded levels, missing a few, and opens on the rulebook card. *Why:* Phil could
tell worlds apart from the card. *Overrides:* rules arriving one by one (already parked).

**2026-12-07 — Every world misses some rules; one reading order.** Each full-rulebook world
leaves out 2–3 of the optional rules (Hunger, Durability, Weight, Elements, Arcana,
Commerce); Peril, Things, Growth, Darkness and Bestiary are always in. Rules are always
listed in one fixed order. *Why:* Phil, after three worlds: a world should be missing
something, and worlds should compare at a glance.

**2026-12-07 — No shrines in full-rulebook worlds, for now.** Floors place no Rule Shrine;
levels change only with depth (Peril and Bestiary pressure). *Why:* Phil: with every rule
on from the start, shrines seem unnecessary (and Watch kept walking back to a refused one).
*Overrides:* "shrines only tune" in the entry below. The old start (`?rulebook=0`) keeps them.

**2026-12-07 — New worlds are born with their full rulebook (bet 003).** Two rules Strong,
the rest Faint or Firm, at most one seeded rule absent; shrines only tune. `?rulebook=0`
keeps the old start. *Why:* starting with nothing isn't fun; jump into the fun fast
(roguelike-design). *Overrides:* new worlds starting with an empty rulebook.

**2026-12-07 — Every idea gets a prior-art check.** Each bet lists games that already have the
mechanic, how it works there, and a link. Neutral on originality: it is a record, and a place to
look when a bet runs into a problem.

**2026-12-07 — Pivot: a galaxy of worlds, each with its full rulebook; the character changes,
not the rules.** Every world starts with all its rules on, at its own levels. Players raise
several characters in parallel, each born into its own world, and portals link worlds. *Why:*
Phil's first play session: starting with nothing isn't fun, the auto-played expedition gives
the player too little choice and learning, and Boons are raw power. *Overrides:* rules arriving
one by one at shrines (DESIGN.md §2), one world with a line of heirs as the main mode, and the
expedition as the front door. Explored in bets 003–005.

**2026-12-07 — Plan in bets, not phases.** The phased roadmap is archived; [PLAN.md](PLAN.md)
lists at most three active bets, each with a fun test and a verdict. *Why:* the game isn't fun
yet and we want room for pivots; the roadmap planned a direction we had left. *Overrides:*
ROADMAP.md as the plan.

**2026-12-07 — Two work streams with file boundaries.** UI threads stay in `src/ui` and
`src/styles`; mechanics threads in `src/engine`, `src/rules`, `src/theme` (see README, Layout).
*Why:* parallel threads kept colliding in the same files.

**2026-12-06 — Two-finger tap (or M) toggles whole floor vs close-up.** Chosen over a one-finger
double tap. *Why:* a double tap would delay tap-to-walk.

**2026-12-03 — The expedition is the front door.** A first visit opens straight into an
expedition; the title screen offers "Or play a hero yourself". *Why:* testing whether tuning
Orders and watching is more fun than walking (see bet [001](bets/001-expedition-front-door.md)).
*Breaks on purpose:* "the player's knowledge is the real progression" (roguelike-design) is
tested here, not assumed.

**2026-12-03 — Expeditions: one new dungeon per batch, ten heirs in turn, Boons last the whole
expedition.** *Why:* Phil found the first batch page unclear (same level? per run or per
series?) and wanted to use what was earned.

**2026-12-03 — Graphical look, original procedural art.** Abstract monsters whose shape shows
their stats; no image files, nothing borrowed. *Why:* it should look like a graphical adventure,
not text-mode.

**2026-12-01 — Themed premises and axioms off; classic dungeon terms everywhere.** New worlds
are the classic dungeon while `BALANCE.world.classic` is on. *Overrides:* the premise atlas and
Phases 5–7 of the old roadmap.

**2026-12-01 — Rules have dials.** Every rule has levels 0–4 (level 2 is the game as it was),
monsters obey the same dials, worlds start with a few rules at random levels. Use plain mechanic
names; don't map dials onto premises. Design: https://claude.ai/artifact/XxpVEEkmGwTuG7MC4Bx71s

**2026-11-25 — Two lines of work.** (1) UI and basic playability, inspired by Shattered Pixel
Dungeon's phone scale and quick start; (2) mechanics and branching, explored in a separate
simulator (`sim.html`) that runs the real engine.

**2026-11-21 — A new Age resets the rulebook.** Axioms, graves and the chronicle stay.
Other options are in `BALANCE.heart.newAge`.
