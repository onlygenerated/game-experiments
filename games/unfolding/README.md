# Unfolding

A roguelike dungeon crawler about many worlds. Each world is born with its own full rulebook
(every rule at a level from 0 to 4, a few missing) and gets one hero. You pick the character
and how the AI plays them; the AI plays by default and you can take control at any time. Keep
as many worlds as you like, with up to three playing themselves live at once. When the hero
falls or reaches the Heart, that world is over.

Plan: [PLAN.md](PLAN.md) (current bets), [DECISIONS.md](DECISIONS.md), [CHECKUP.md](CHECKUP.md),
[BACKLOG.md](BACKLOG.md). Design: [DESIGN.md](DESIGN.md). Play it on the site:
https://onlygenerated.github.io/game-experiments/unfolding/ . Playable build:
https://claude.ai/artifact/NyhdTzivmYsKK66g5xS9N3 (republish with `npm run single`, then
publish `dist/artifact.html` to that URL).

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

## Watch mode and the AI

The AI is the explorer bot (`src/sim/batch.ts`), playing under the **Orders** set on a world's
Behaviour screen (heal below, flee, eat, arms, level-ups, dive from depth…; Cautious, Balanced
and Bold are presets). **Watch** in the action row hands the hero to it at 1×–10×; moving,
waiting, firing, taking the stairs or tapping the map takes the wheel back. It pauses for
level-ups so you choose; "Let the hero decide … from now on" hands that kind of decision over.
While watching, the camera follows the hero and a depth marker runs down the map's right edge.
A fallen hero's screen replays the last few seconds.

**Live worlds** (`src/ui/many-worlds.ts`, `src/ui/dashboard.ts`): the home screen lists every
world and holds up to three live ones, each card with a mini map (`src/ui/mini-view.ts`).

**Run batches** (`batch.html`) and **expeditions** (ten heirs per dungeon, quotas and Boons) are
parked: the code and the batch page stay, but they are not the direction (bet 001).

### Rule dials and the world almanac

Every dialled rule has a level, 0 (off) to 4; **level 2 is the game as it
was**, so golden tests and probes still describe it. Numbers per level: `src/rules/dials.ts`;
words: `src/copy/dials-text.ts`. Monsters obey the same dials (Peril hits them and you
alike, Darkness shrinks how far they see, Things lets them carry and drink potions).

The **almanac** (`src/engine/almanac.ts`) is what a world is made of: item mix, items per
floor, foe mix and density, hazard stones, ember share, gold, and the starting rulebook.
Rule levels multiply it. A world with no almanac uses today's odds.

A **full-rulebook world** (bet 003; `world.rulebook`, on by default in the game and the
simulator via `BALANCE.world.rulebook`) is a dials world born whole: every dialled rule has
a level rolled from the seed (`rollRulebook`: two or three of the optional rules absent, two
at 3, the rest at 1 or 2; `OPTIONAL_RULES` and the fixed reading order `RULEBOOK_ORDER`
live in `src/rules/dials.ts`, and `rulebookRows` gives the opening card its rows), and every rule is on from floor 1. The opening story reads the book out.
There are no shrines (removed for now, 2026-12-07); Peril and Bestiary creep up with depth.
`?rulebook=0` on the game or the simulator gives the old bare start (rules drafted at shrines); `?almanac=hunger:4,weight:0` pins levels in the book.

In the simulator: **Rule dials** (− / + set any level as a step in the tree),
**World almanac** (sliders; change from here or restart the seed) and the **Low / high probe**. URLs pin a world:
`sim.html?seed=123&almanac=food:40,goblin:2,hunger:3` (rule names set starting levels;
`&dials=0` turns dials worlds off). The game takes `?seed=` and `?almanac=` too.
`npx vite-node tools/dial-probe.ts 12` runs the probe for every dial and almanac line.

New worlds are the classic dungeon (The Old Stone, Strike, rooms and corridors, plain
turns) while `BALANCE.world.classic` is on. Themed premises, other Means of Harm, heirs,
graves, repeals and Ages stay in the code and in old saves; new worlds don't use them.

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

## Layout: UI files and mechanics files

The code is split so a **UI thread** and a **mechanics thread** can work at the
same time without editing the same files. Before starting, check which side your
change is on and stay there. If a change really needs both, do the mechanics
part in one small PR and the UI part in another.

**Mechanics** (rules, turn loop, content; no DOM, no canvas):

| Path | What |
|---|---|
| `src/engine/game.ts` | Turn loop, combat, rule adoption, death |
| `src/engine/dungeon.ts` | Floor layout, a pure function of world seed and depth |
| `src/engine/content.ts` | Item and monster catalogues, floor population |
| `src/engine/balance.ts` | Every tuning number |
| `src/engine/world.ts` | World creation, hero names, persistence |
| `src/engine/travel.ts`, `aim.ts`, `fov.ts` | Pathing for auto-travel, aiming lines, sight |
| `src/rules/` | Each rule's behaviour (`modules.ts`), the rule graph (`rules.ts`), Means of Harm (`harm.ts`), dials and axioms |
| `src/sim/` | The branch simulator and Run batches pages |

**Copy** (every word a player sees; owned by the Copy stream):

| Path | What |
|---|---|
| `src/copy/` | Player-facing text: the lexicon and premises (`lexicon.ts`, `base.ts`, *The Old Stone*, *The Plain*), world card and log lines (`world-text.ts`), characters (`characters-text.ts`), dials (`dials-text.ts`), number formats (`numbers.ts`), Options screen (`options-text.ts`), Alerts (`alerts-text.ts`) |
| `GLOSSARY.md` | One word per thing: the terms the game uses, and the ones it doesn't |

`src/copy/` may import numbers and types from the engine and rules (so text can quote
`BALANCE`), never anything from `src/ui/`. A UI or mechanics thread building a feature adds
the new words for it here; the Copy stream rewords existing text and keeps the glossary.
Some UI text is still written inline in `src/ui/`; it moves here one screen at a time.

**Story** (narrative prose; owned by the Story stream):

| Path | What |
|---|---|
| `src/story/` | Who offers each world and what they say (`intros.ts`), the Warden and relic names a quest picks (`names.ts`) |
| `STORY.md` | Story bible: voice, tellers per setting, naming and tone rules |

Copy owns interface wording (labels, buttons, log lines, screen text); Story owns what
characters in the world say and the world's lore. `src/story/` may use Copy helpers
(`fill()`, `world-text.ts` names) and engine/rules types, never `src/ui/`; `src/copy/` never
imports `src/story/`. Engine and UI import story text from `src/story/`.

**UI** (what the game looks like and how you control it):

| Path | What |
|---|---|
| `src/ui/app.ts` | Screens, the play loop (`act`, `refresh`, `draw`) and overlays. Keep it the hub; put new features in their own file |
| `src/ui/input/keys.ts` | Keyboard |
| `src/ui/input/clicks.ts` | Every `data-cmd` button |
| `src/ui/input/map-gestures.ts` | Map touch and mouse: tap to walk, long press, pinch and wheel zoom |
| `src/ui/autoplay.ts` | Watch mode and tap-to-travel pacing |
| `src/ui/camera.ts` | Tile size, following the hero, panning and zoom |
| `src/ui/render.ts` | Drawing the map each frame |
| `src/ui/fx.ts` | Spell and hit effects: missiles, rings, particles |
| `src/ui/art/` | Procedural sprites, tiles, foe traits, depth strata |
| `src/ui/hud.ts` | HTML for the sidebar, top bar, log and modals |
| `src/ui/describe.ts` | What Look mode and hover say about a tile |
| `src/ui/options.ts` | Play options: keys, order, defaults, storage (words in `src/copy/options-text.ts`) |
| `src/ui/dashboard.ts` | The home screen: your worlds and the live worlds |
| `src/ui/many-worlds.ts` | Live worlds: lanes, state, decisions that wait (tested) |
| `src/ui/mini-view.ts` | The mini map on each live card |
| `src/ui/opening.ts` | The World, Character and Behaviour screens |
| `src/ui/expedition.ts` | Expeditions (parked) |
| `src/style.css` → `src/styles/*.css` | Styles, one file per screen area (order matters, later files win) |

The one seam both sides touch is `GameEvent` in `src/engine/game.ts`: the
engine emits events (a hit, a cast, a `say` line) and the UI turns them into
effects. Adding a new event type is a small mechanics change that a UI PR can
then use.

**Golden snapshots.** `src/__tests__/golden.json` fingerprints play *and* the
text the HUD shows, so both kinds of PR may change it. If it conflicts when
merging main, don't hand-merge it: take either side, then run `npm run golden`
and commit the result.

## How the map looks

The map is drawn, not typed: three-quarter-view walls with brick faces,
flagstone floors in the premise's palette, soft lighting from the player's
lantern (tight pools under Darkness), and the glowing Heart and hazards.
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

- `derive(player, ctx)` turns character + rules and their levels into the numbers combat uses.
- `Game.adopt(rule)` brings a rule in mid-run and reinterprets the current floor (used by
  the parked shrine start).
- Content generation reads the rules; floor geography never does: layout is a pure
  function of world seed and depth.

## Status

Built: the home screen with your worlds and up to three live ones (bet 006); new worlds born
with their full rulebook, levels shown as 0–4 (bet 003); four characters with fit badges and
a Behaviour screen of Orders (bet 004); Watch mode, take control, decisions that wait; the
illustrated map and phone UI. Eleven dialled rules (Peril, Things, Growth, Darkness, Bestiary,
plus some of Hunger, Durability, Weight, Elements, Arcana, Commerce), with Halls and Arms as
fixed structure. Every tuning number is in `src/engine/balance.ts`; see DESIGN.md §7 for what
the probes measure.
