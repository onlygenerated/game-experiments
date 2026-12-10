# Unfolding — Design Doc

The game as it plays today. What we are trying next is in [PLAN.md](PLAN.md); settled
questions and pivots are in [DECISIONS.md](DECISIONS.md). The original design (rules drafted
one by one at shrines, heirs and graves) is in [archive/ROADMAP-2026-12.md](archive/ROADMAP-2026-12.md)
and in this file's git history.

A roguelike dungeon crawler about many worlds. Each world is born with its own full rulebook,
gets one hero, and is played by the AI unless you take over. The fun we are looking for is
fitting characters to worlds: reading a world's rules, choosing who goes and how they play,
and watching (or steering) how it turns out.

---

## 1. Pillars

1. **Every world has its own rulebook.** All of a world's rules are on from floor 1, each at
   its own level, and a few are missing. Two worlds should read as different at a glance.
2. **The character fits the world, or doesn't.** The same world is easy for one character and
   brutal for another. Spotting a good match should feel clever.
3. **Many worlds at once.** You keep as many worlds as you like, and up to three play
   themselves live while you watch one, play another, or do anything else.
4. **The AI plays, you can take over.** Every world is played by the AI under the behaviour you
   set; any move of yours takes control, and Watch hands it back.
5. **One hero in a world at a time.** When the hero wins the world's quest, its story is over.
   When the hero falls, or walks out through the world's portal (floor 3 to 6), the world waits
   for a hero from another world to step in through a portal and carry on its quest (bet 005).

---

## 2. Home: your worlds

- The game opens on a **home screen with no worlds**. **Create a new world** adds one to
  **Your worlds**, a list sortable by newest, name, deepest or status.
- Each world in the list can be **played yourself** (Play / Play on), **run live**, or
  **forgotten**. A finished world shows how it ended.
- **Live** holds the worlds that are playing themselves, **at most three**. Each card shows the
  world's rules, its hero, depth, health, level, kills, the latest log line and a live mini map
  around the hero. Speeds run from 1× to 10×.
- **Look in** on a live card to watch that world full screen; any move of yours takes control.
  "‹ All worlds" goes back home, and the other live worlds keep playing meanwhile.
- **Decisions that wait.** When a live world reaches a level-up, it stops and its card asks for
  your call: **Decide** (look in), **Let the AI pick** (once), or Stop. "Wait for my calls"
  turns these pauses off.
- There are no totals across worlds.

## 3. Starting a world: three screens

Every new world opens on three screens, with Back / Next and step tabs between them:

1. **World**: the rulebook. Every rule in one fixed reading order with its level as a number,
   0 to 4 (0 shows as "off").
2. **Hero**: send a free hero from your roster (bet 024: four starters, plus every hero you
   build; a Heroes page on home shows where each is), or build a new one from a race and one of four characters (bet 027: the race gives 7 stat points and a body trait, the character 3 more and its trait; the numbers below are a Human's), each with 10 stat points and traits that read rules
   differently, and a fit badge for this world (Good fit / Mixed / Hard here) with reasons.
   - Fighter (STR 5 / AGI 2 / VIT 3): heavy gear fits; poor under Darkness and Hunger.
   - Lamplighter (STR 2 / AGI 5 / VIT 3): sees further and sneaks better under Darkness.
   - Forager (STR 3 / AGI 3 / VIT 4): thrives under Hunger; fewer HP under Arcana.
   - Scholar (STR 2 / AGI 4 / VIT 4): thrives under Arcana; dislikes high Weight and Peril.
3. **Behaviour**: how the AI plays this hero. Cautious, Balanced and Bold are starting points;
   every Order (heal below, flee, eat, arms, level-ups, dive from depth…) is a slider. Settings
   that can't matter in this world are hidden.

Details and probe numbers: [bets/004](bets/004-characters-that-fit-worlds.md).

## 4. The rulebook

Each rule has a level from 0 to 4; **level 2 is the game as it was** before rules had dials.
A new world rolls its levels from its seed: two or three optional rules absent, two rules at 3,
the rest at 1 or 2. Peril and Bestiary creep up with depth. There are no shrines for now.

| Rule | Always in? | What it does |
|---|---|---|
| Peril | yes | Foes and HP; the level sets how hard everyone hits |
| Things | yes | Items on the floor, for you and for foes |
| Growth | yes | XP, levels and stat choices; foes scale with depth |
| Darkness | yes | Limited sight; unaware foes take sneak-attack damage |
| Bestiary | yes | Tougher foe kinds in the deep |
| Hunger | optional | Satiety drains; regenerate while fed, starve when not |
| Durability | optional | Arms wear out and shatter; fresh arms hit harder |
| Weight | optional | Gear heavier than STR slows you; heavy weapons can stagger |
| Elements | optional | Ember and frost arms, weaknesses and floor hazards |
| Arcana | optional | Mana and abilities (Cleave, Mend) at the cost of max HP |
| Commerce | optional | A merchant on every floor |

Halls and Arms are structure, not dials: always on at level 2. Every rule cuts both ways, so
whether it helps depends on the character and the gear. Numbers per level are in
`src/rules/dials.ts`; the words are in `src/copy/dials-text.ts`. Monsters obey the same dials.

**Latent properties.** Every item, foe and the hero carry their full property set (weight,
durability, element, STR/AGI/VIT…); only rules that are on read them.

**Floors.** Layouts are a pure function of world seed and depth. Every floor below the first
has stairs up; floors you leave are remembered for the rest of the run. Each world's **Goal**
(bet 014) sets its last floor and how it is won: *Reach the bottom* (the Heart, on a floor
rolled between 10 and 20), *Slay the Warden* (a named boss by the last stairs, floor 8 to 14)
or *Recover the relic* (a named relic, guarded, far from the stairs, floor 6 to 12).
Floors come in steps of 3 with a boss by the stairs at the bottom of each; floors 7–9 are the
hard step (bet 019), eased by a weapon that slays the Ruling family, found only in other worlds.

## 5. Core loop

```
create a world → read its rulebook → pick a character and behaviour
      → the AI explores, fights, loots and descends (you can take over any time)
      → it pauses for your calls → the hero falls or wins the quest: the world is over
```

---

## 6. Architecture

- **Pure TypeScript, no framework.** Canvas renders the map; DOM renders panels. Mechanics
  (`src/engine/`, `src/rules/`, `src/copy/`) never import from `src/ui/`; the README's Layout
  section lists which files are UI and which are mechanics.
- **Rules as modules** (`src/rules/modules.ts`): each rule's behaviour plus hooks the engine
  calls (`derive` for derived stats, `loot` for floor items, `reinterpretFloor`, `onAdopt`).
- **Derived stats are a pure function** of character + rules and their levels.
- **Words live in `src/copy/`.** The engine writes messages as `lex.t('foe.hit', { foe, n })`;
  a test fails if prose appears in engine or rule source.
- **The AI** is the explorer bot in `src/sim/batch.ts`, driven by the Orders; Watch mode
  (`src/ui/autoplay.ts`) and the live worlds (`src/ui/many-worlds.ts`) run it.
- **Golden test** (`src/__tests__/golden.test.ts`): seeded games fingerprinted (moves, every log
  line, the rendered HUD and modals). An intended change is recorded with `npm run golden`.
- **Persistence:** `localStorage` holds worlds and the run in progress per world; older saves
  migrate on read. The live worlds and their pending calls are saved per browser.
- **Determinism:** seeded RNG everywhere. Layout = f(world seed, depth).
- **Parked code.** Rules arriving one by one at shrines (`?rulebook=0`), heirs, graves, repeals
  and Ages, expeditions and Boons, themed premises and Means of Harm other than Strike still
  exist in the code and old saves. New worlds don't use them.

## 7. Balance

All tuning numbers live in `src/engine/balance.ts`. `tools/probe.ts` plays many runs with the
explorer bot and reports the economy per floor and a rule-by-rule comparison;
`tools/dial-probe.ts` does the same per dial level. Targets:

- **Food** supplies roughly 1.3–1.6× what a thorough player burns.
- **Early Peril** floors are a threat, not a wall: most fresh runs survive past depth 4.
- **Optional rules are near-even trades** for a sensible player; Bestiary is harder by design.
- **No character dominates** across worlds (bet 004 probe: mean depths 11.9 to 12.6).

## 8. Open questions

- Do rule levels change how a world plays, or only how it reads? (bet 003 needs longer play)
- With three worlds live, do you watch the home screen or only one world? (bet 006)
- Gold has little use outside Commerce worlds.
