# Gardener of Giants

You start out salvaging dead giants and end up healing living ones. Huge beasts roam the world, like Mossbacks, Burrowbacks and Titans. Each one is a walking ecosystem, closer to a moving forest than an animal.

## Planning docs

- The [MVP PRD](docs/mvp-prd.md) defines the MVP and the order of milestones for the first build.
- The [game world concept](docs/concept.md) describes the wider design.

## Play the combat prototype

Run `npm install` at the repository root, then `npm run dev` in this folder.
Use `npm run build` for a static build in `dist/`.

Run `npm test` here with Node 22.6 or newer for the combat rules.

Open Arena to select the Hunter, Brewer or both against a moss-backed
boar, a hollow deer or both. Start new fight resets health and supplies.
Fight again repeats the same matchup.

The test arena is wide open. All 37 hexes are visible, with range and
unit collisions still in effect.

Each hero has 60 ticks. Step (15) and Dash (25) ask for a highlighted hex.
Quick (20), Aimed (40) and Mark (20) queue against the selected foe.
Tap a visible foe in range to change aim. Go plays all lanes together.
Pause, step through actions, or tap a tick to review the board at that
moment. Replay repeats the round. Next round resumes planning.
Orders start at the left edge of their block. Shots lock on before movement
and land afterward. Unused ticks are spent waiting.

Try marking the boar and throwing a bomb at D4 as it charges. Mark gives
both heroes +2 damage against that creature for this round. Bomb (30)
hits enemies in the selected hex and its neighbors. Salve (20) restores
up to 4 HP to a living hero. The Brewer starts with two of each.

The playtest question is whether setting up a combo is worth the ticks
and supplies compared with shooting or dodging.

Map opens the original exploration board. Tap a hex to inspect it, drag
to pan, and use the crosshair to return to the selection. Fight resumes
the current encounter.
