# 005 Two worlds and a portal
Status: Building · Stream: mechanics (portal, two-world state), then UI (switch between characters) · Opened 2026-12-07
Draws on: roguelike-design, "Every run is its own story", "Decisions under uncertainty".
Needs 003 and 004. The first slice of Phil's galaxy idea.

## Hypothesis
Running two characters in two worlds at once, and finding a portal that lets one cross into the
other's world, creates big, memorable choices: stay and struggle, or cross to where you fit.

## Smallest build
- A galaxy of exactly two worlds and two characters. Switch between them freely; each keeps its
  own run.
- A portal appears on one floor between depth 3 and 6 in each world. Stepping through moves that
  character, with its gear, to the matching depth of the other world, where the other rulebook
  applies.
- Each run ends with a short story card (where it went, what it crossed, how it died or won),
  not a pass/fail bar. Answers Phil's note on 001.

## Direction from 004 (Phil, 2026-12-08)
A world's own hero may not fit it well enough to finish a level or a quest. The world stays
open so heroes from other worlds can visit through a portal and contribute a part, or complete
the world or the quest. So the portal is less "move to where you fit" and more "bring help to a
world that needs it". Parties of visitors: [I-02](../IDEAS.md).

## Built
- **Slice 1, engine** (this PR). Every world of variables has one portal, on a floor rolled
  from 3 to 6 (`BALANCE.portals`), always above its last floor, on an open tile well away from
  where you arrive. Arriving on that floor says a portal is there; first sight of it flashes.
  - A hero standing in it can cross (`game.crossPortal(toWorld, toRun)`) into any world that
    has no hero in it now: its hero fell, its hero left, or no hero has set off yet. A won
    world takes no visitors. The hero takes everything (level, gear, gold) and arrives in the
    other world's portal, on its portal floor; that world's quest is theirs now.
  - A fallen world keeps its floors and graves: the visitor carries on where the last hero
    left it (the grave can be looted). A world nobody started opens fresh.
  - The world the hero leaves is over for that run (`run.left = { to, toName, name }`) but
    open to the next visitor. A hero can walk back home the same way (no longer a visitor).
  - Words in `src/copy/portal-text.ts`. Tests: `src/__tests__/portals.test.ts`.
  - **Hooks for the UI:** `portalDepth(world)`, `openToVisitors(world, run)`, `worldWon(world)`
    (`src/engine/portal.ts`); `game.onPortal()`; `Floor.portal`, `Floor.portalSeen`;
    `GameEvent { type: 'portal', step: 'seen' | 'here' | 'arrive', depth, from? }`;
    `RunState.left`, `RunState.visitor`. UI to do (slice 2): draw the portal on the map and mini
    map, offer the open worlds when the hero steps in (only an unstarted world whose hero is not
    yet approved, or a fallen/left one), save both runs after crossing, a "waits for a hero"
    state on home for left and fallen worlds, "visiting from …" on rows, a Portal alert.
- **Slice 2, UI** (this PR). The portal is drawn on the map and mini map (a turning violet
  swirl) and in Look. Stepping into it while you play (not while the AI plays) opens "Step into
  another world?": each world that can take a visitor, with who was there last, its portal
  floor and its quest, and Step through. Crossing saves both worlds and plays the hero in the
  new one (its story card says where they came from). Home keeps a fallen or left world in the
  list (not in Finished) with "Waits for a hero from another world"; won worlds still fold into
  Finished. Code: `src/ui/portal-view.ts`, app.ts (`crossPortal`), many-worlds.ts (`'left'`
  state, runs of fallen heroes kept, `adopt`). Words: `PORTAL_SCREEN` in
  `src/copy/portal-text.ts`.
- **Slice 3, the AI crosses and a Portal alert** (this PR). A new alert, Portal (fires once
  per floor when the portal comes into sight): Pause stops the world so you choose; Flag (the
  default, and Balanced and Hands-off) or Off lets the AI decide. The AI crosses when an open
  world suits its hero's character better by at least 2 fit points (`CROSS_MARGIN`); ties go to
  a world whose hero fell or left, then the deepest. It walks to the portal (fighting first if
  foes are close), steps through, and the live slot follows the hero into the new world (the
  card flags the crossing). "Carry on" on a portal pause lets the AI decide. Code:
  `ManyWorlds.openWorlds / bestCrossing / aiCrossing` in `src/ui/many-worlds.ts`; alert in
  `src/ui/alerts.ts`; words `PORTAL_ALERT` in `src/copy/portal-text.ts`.
- **B-19 (2026-12-11):** a world whose hero left can also take a hero from home: Send a hero on
  its page, as for a fallen world (bet 030), from floor 1 with the floors as left
  (`Game.rejoin` accepts a left run; no `recover`). See DECISIONS.md.

## Fun test
- Did you want to cross? Did crossing feel like a decision or an obvious move?
- Did playing two characters side by side add something, or just split attention?
- After a run, could you tell its story from the card?

## Prior art
- **Noita, parallel worlds.** Past the edges of the map lie near-copies of the world with
  different items, missing landmarks and nastier surfaces. Reaching them is costly; most of
  their portals lead back to the main world, so they double as shortcuts.
  https://noita.wiki.gg/wiki/Parallel_Worlds
- **Magic: The Gathering, Planechase.** Rolling the planar die can planeswalk everyone to the
  next plane, which swaps the rule in force. Rolling again costs more each time, so moving is a
  priced choice. https://en.wikipedia.org/wiki/Planechase
- **Into the Breach, pilots across timelines.** When a timeline is won or lost, one pilot jumps to
  a new timeline and keeps their skills and experience; the rest stay behind.
  https://www.ludo.guide/guide/into-the-breach/pilots
- **Darkest Dungeon, the roster.** You keep a roster of many heroes and send small parties on
  separate expeditions into different regions, between which they recover in town. The closest
  match to raising several characters in parallel.
  https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/DarkestDungeon
- **Factorio: Space Age, planets.** Each planet has its own resources, hazards and production
  rules (Vulcanus is volcanic, Fulgora runs on scrap and lightning), and you ship between them.
  https://wiki.factorio.com/Planets
- **Dark Souls, summoned phantoms.** A player can leave a sign in their world; another player
  whose hero is stuck summons them as a phantom into the host's world to help beat an area's
  boss, and the phantom goes home once the boss falls. The closest match to "bring help to a
  world that needs it". https://darksouls.wiki.fextralife.com/White+Phantom ·
  https://darksouls.fandom.com/wiki/Co-operative_play

## Results

## Verdict
