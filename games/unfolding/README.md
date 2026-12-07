# Unfolding

A roguelike that starts almost too simple — one quiet room, a shrine, stairs down; no
foes, not even HP — and grows
its own rulebook as you play. You draft which rules each world adopts at Rule Shrines, and
every rule cuts both ways, so the right pick depends on your build and your loot.

Design: [DESIGN.md](DESIGN.md). Roadmap: [ROADMAP.md](ROADMAP.md). Playable build: https://claude.ai/artifact/NyhdTzivmYsKK66g5xS9N3
(republish with `npm run single`, then publish `dist/artifact.html` to that URL).

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # engine tests, including bot-driven fuzz runs under every rule
npm run smoke    # build, serve, and play it in headless Chromium (desktop + phone)
npm run single   # dist/unfolding.html — the whole game in one file (+ dist/artifact.html)
npm run single:sim   # dist-sim/sim.html — the branch simulator in one file (+ sim-artifact.html)
npm run single:batch # dist-batch/batch.html — the run-batch page in one file (+ batch-artifact.html)
npx vite-node tools/probe.ts 60   # balance probe: per-floor economy + rule-by-rule comparison
PROBE_DEPTH=25 npx vite-node tools/probe.ts 60 full   # how deep the late game goes
```

No framework: TypeScript, a canvas for the map and plain DOM for panels. Worlds and the
run in progress are saved in `localStorage`.

## Branch simulator

`sim.html` (on the site: `unfolding/sim.html`) steps through a world's choices without
walking it. It runs the real engine: each choice ("go to the rule shrine", "fight every
foe", "take the stairs") is carried out with ordinary moves, so foes still close in and
clocks still tick. Every decision is kept in a tree; tap any step to go back and choose
differently. A rule graph shows which rules are in, on offer, draftable, waiting to emerge
or locked, and a legend fixes one icon, colour and plain name per kind of thing (choices,
Means of Harm, foes, floor shapes, time, hazards). Code: `src/sim/`; tests:
`src/__tests__/sim.test.ts`.

## Run batches (experiment)

`batch.html` (on the site: `unfolding/batch.html`) tests the idea of watching the bot play
the hero, as an **expedition**. Each batch is a new dungeon; ten heirs go down it in turn,
each inheriting the rules earlier heirs drafted. Beat the rung's quota (rung 1: 3 of 10
past depth 6, rising each rung) to climb and pick one of three **Boons**, which last for
the rest of the expedition: unlock a locked Order (Retreat, Dive, Train), heirloom
potions, more potions per dungeon, +2 VIT, fewer foes, an eleventh heir. A Full house
earns a second pick. Miss the quota and the expedition ends. Patterns across the batch
(Triplets, Nemesis, Staircase, Abstainer, Hearthbound, Full house) score Renown.

The **Orders** are the explorer bot's habits with their numbers exposed (heal below, flee,
eat, arms, shrines, level-ups, merchants, dive from depth); with the defaults it plays
exactly as before. Logic: `src/sim/batch.ts` (tested in `batch.test.ts`); page:
`src/sim/batch-main.ts`.

**Watch mode** (in the game itself): the Watch button in the action row hands the hero to the
bot, playing under the Orders saved on the Run batches page (same browser) at 1×–10×.
It pauses for rule shrines, schism shrines and level-ups so you choose; "Let the hero
decide … from now on" hands that kind of decision over for the session. Moving, waiting,
firing, taking the stairs or tapping the map takes the wheel back. While watching, the
camera zooms in and glides after the hero, and a depth marker down the map's right edge
shows the current depth, the world's record and where earlier heirs fell. Every death
screen replays the last few seconds before the heir fell.

**Expeditions in the game**: "Begin an expedition" on the title screen. Each rung is a new
dungeon (saved like any world); you watch each heir with Watch mode, or play the rest
instantly. Clear the quota, pick a Boon, and it applies to every later heir in the game.
The expedition screen holds the Orders editor, the shaft chart and the ladder. Logic:
`src/sim/expedition.ts` (tested in `expedition.test.ts`); screen: `src/ui/expedition.ts`.
Orders are shared with the batch page through `src/sim/orders-ui.ts`.

The expedition is the front door: a first visit (no worlds of your own) opens straight into
one, with a three-line intro before heir 1. Once you have made a world yourself, the title
screen comes first, with the expedition on top and "Or play a hero yourself" below.

Open: is it fun to tune Orders and climb? Which Orders and Boons are missing? Measured
2026-12-03 with default Orders: one world passes "5 of 10 past depth 10" about 93% of
batches, ten fresh worlds about 43%.

### Rule dials and the world almanac

Every dialled rule has a level, 0 (dormant) to 4 (absolute); **level 2 is the game as it
was**, so golden tests and probes still describe it. Numbers per level: `src/rules/dials.ts`;
words: `src/theme/dials-text.ts`. Monsters obey the same dials (Peril hits them and you
alike, Darkness shrinks how far they see, Things lets them carry and drink potions).

The **almanac** (`src/engine/almanac.ts`) is what a world is made of: item mix, items per
floor, foe mix and density, hazard stones, ember share, gold, and the starting rulebook.
Rule levels multiply it. A world with no almanac uses today's odds.

A **dials world** (`world.dials`, on by default in the simulator, off in the game until it
has UI for it) rolls an almanac and a starting rulebook from its seed; its rules arrive at
level 1 or their starting level (the starting rules wake by themselves after floor 1);
shrines add raise and lower cards (raising heals, lowering doesn't); Peril and Bestiary
creep up with depth.

In the simulator: **Rule dials** (− / + set any level as a step in the tree),
**World almanac** (sliders; change from here or restart the seed), **Autopilot to the
next shrine decision**, and the **Low / high probe**. URLs pin a world:
`sim.html?seed=123&almanac=food:40,goblin:2,hunger:3` (rule names set starting levels;
`&dials=0` turns dials worlds off). The game takes `?seed=` and `?almanac=` too.
`npx vite-node tools/dial-probe.ts 12` runs the probe for every dial and almanac line.

New worlds are the classic dungeon (The Old Stone, Strike, rooms and corridors, plain
turns) while `BALANCE.world.classic` is on; the other premises and axioms stay in the
code and in old saves.

## Controls and options

Arrows / vi keys / numpad move; tap the map to step, hold a spot to walk there, drag to
look around. `;` or `v` (or **Look**) inspects any tile without moving; `g` picks up
what's underfoot. In worlds where harm reaches (Volley, Arcanum, Discourse), `f` (or
**Aim**, or tapping a foe) harms the nearest foe in reach, and `f` in Look mode aims at
the cursor. **Options** (`o`) is saved per browser:

| Option | Choices |
|---|---|
| Auto pickup | Everything · Currency only · Off |
| Warn before leaving a shrine behind | On · Off |
| Walk speed (hold-to-walk) | Slow · Normal · Fast |
| Hold to walk after | 0.25 s · 0.4 s · 0.6 s |
| Describe tiles on hover (mouse) | On · Off |
| On-screen controls | Auto · Always · Never |
| Vibrate when a walk starts | On · Off |
| Map tile size | Small · Normal · Large |
| Reduce motion | On · Off |
| Plain labels (call things what they do: HP, common foe, healing item) | On · Off |

## Layout

| Path | What |
|---|---|
| `src/rules/modules.ts` | Each rule's behaviour: prerequisites and hooks |
| `src/rules/rules.ts` | The rule graph (frontier, groups, pool), derived stats, shrine previews |
| `src/rules/harm.ts` | Means of Harm: Strike, Volley, Arcanum, Discourse |
| `src/engine/aim.ts` | Aiming geometry: lines and rays |
| `src/theme/` | The lexicon, base vocabulary and bundles; *The Old Stone* and *The Plain* |
| `src/theme/premises/` | The six themed premises: every word a world of that kind shows |
| `src/engine/game.ts` | Turn loop, combat, shrines, rule adoption, death and graves |
| `src/engine/dungeon.ts` | Floor layout — a pure function of world seed and depth |
| `src/engine/content.ts` | Item and monster catalogues, floor population |
| `src/engine/world.ts` | World creation, heir names, persistence |
| `src/ui/` | Canvas renderer, sidebar/modals, app controller and input |
| `src/ui/art/` | The illustrated map: procedural sprites, tiles, foe traits, and depth strata (stone colour and props every 3 depths) |
| `src/ui/fx.ts` | Spell and hit effects: missiles, rings, particles |
| `src/ui/describe.ts` | What Look mode / hover says about a tile |
| `src/ui/options.ts` | Play options: definitions, defaults, storage |

## How the map looks

The map is drawn, not typed: three-quarter-view walls with brick faces,
flagstone floors in the premise's palette, soft lighting from the player's
lantern (tight pools under Darkness), and glowing shrines, Hearts and hazards.
Everything is procedural shapes, so there are no image files and it stays crisp
at any zoom. Reduce motion turns off the idle bobbing, sliding and flicker.

Foes stay abstract, and their shape *is* their stat block, the same in every
premise (`src/ui/art/traits.ts`):

| Shape | Means |
|---|---|
| Bigger body | More HP |
| More, longer spines | Hits harder in melee |
| Fewer sides, plated rim, rivets (round = soft) | Higher defence |
| Sleek teardrop with speed streaks | Fast (acts more than once a turn) |
| Melting, dripping dome | Slow |
| Wings, hovering, jitter | Moves erratically |
| One big tracking lens, orbiting shards | Attacks from range (only once a rule enables it) |
| Glowing ring with motes | Casts magic (no foe yet) |
| Flames / ice crystals and glow | Ember / frost (once Elements is adopted) |
| Closed eyes, X eyes | Unaware (under Darkness), stunned |

A new ability is a field on `FoeStats`, a trait in `foeTraits`, and a few lines
in `drawFoe`. Items work the same way: longer blades for stronger weapons,
bigger shields for more defence.

## How rules hook in

Every item and the player carry their full property set from the start (weight,
durability, element, STR/AGI/VIT…). Rules decide what gets read:

- `derive(player, ctx)` turns character + active rules into the numbers combat uses.
  The shrine preview is `derive` with the candidate rule minus `derive` without it.
- `Game.adopt(rule)` brings a rule in mid-run and reinterprets the current floor
  (objects appear, the lights go out, glimmering stones awaken).
- Content generation reads the active rules; floor geography never does, so heirs walk
  the same halls and find graves where their predecessors fell.

## Status

MVP: twelve rules (Halls, Peril, Things, Growth, Arms, Weight, Durability, Elements,
Darkness, Hunger, Arcana, Bestiary), shrines with personal previews on every floor,
per-world emergence depths (basic rules usually arrive early, occasionally very late),
mastery and imposed arrivals, rolled world variants, new world / new heir with one repeal, graves and a chronicle, keyboard
and touch controls. Every world rolls one of seven premises — an office mid-merger, a
singing garden, a society season, a tide pool, a bureaucracy, a dream — so no two worlds
share a noun; Plain labels turns the costume off. Each premise also has its own
tileset (palette, floor pattern, a scatter of cosmetic decorations), and the story is
put up front: a run opens with a card to read, and kills, level-ups, finds and new
floors flash over the map as headlines (they're in the log too). And worlds fight differently: each
rolls (or settles at a schism shrine) a Means of Harm — strike up close, shoot along a
line with shots you have to collect, pierce lines with mana, or say things that carry
around corners — with its own words in every premise. Commerce puts a merchant on
every floor. `npx vite-node tools/probe.ts 160 harm` measures parity between the means. Every tuning number is in `src/engine/balance.ts`; see DESIGN.md §8
for what the probe measures and the targets.
