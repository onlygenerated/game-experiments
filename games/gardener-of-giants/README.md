# Gardener of Giants

You start out salvaging dead giants and end up healing living ones. Huge beasts roam the world, like Mossbacks, Burrowbacks and Titans. Each one is a walking ecosystem, closer to a moving forest than an animal.

## Planning docs

- The [MVP PRD](docs/mvp-prd.md) defines the MVP and the order of milestones for the first build.
- The [game world concept](docs/concept.md) describes the wider design.

## Play the combat prototype

Run `npm install` at the repository root, then `npm run dev` in this folder.
Use `npm run build` for a static build in `dist/`.

Run `npm test` here with Node 22.6 or newer for the combat rules.

Pick a hero, choose Move or Shoot, and tap a highlighted hex. The next
unplanned hero is selected automatically. End turn resolves both sides.
Shots land on the chosen hex after movement, so you can dodge a warning
or aim ahead of a moving foe. Open Log & rules for details and restart.

The playtest question is whether a warned hero has a meaningful choice
between dodging and staying to fire. Hero and enemy stats are temporary.

Map opens the original exploration board. Tap a hex to inspect it, drag
to pan, and use the crosshair to return to the selection. Fight resumes
the current encounter.
