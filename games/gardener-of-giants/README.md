# Gardener of Giants

You start out salvaging dead giants and end up healing living ones. Huge beasts roam the world, like Mossbacks, Burrowbacks and Titans. Each one is a walking ecosystem, closer to a moving forest than an animal.

## Planning docs

- The [MVP PRD](docs/mvp-prd.md) defines the MVP and the order of milestones for the first build.
- The [game world concept](docs/concept.md) describes the wider design.

## Play the combat prototype

Run `npm install` at the repository root, then `npm run dev` in this folder.
Use `npm run build` for a static build in `dist/`.

Run `npm test` here with Node 22.6 or newer for the combat rules.

Pick a hero's lane and fill up to 60 ticks. Step (15) and Dash (25)
ask for a highlighted hex. Quick shot (20) and Aimed shot (40) queue
immediately against the selected foe. Tap an eligible foe to change aim.
For example, Step, Dash and Quick shot fill one lane. Select the other
hero to plan independently. Undo removes the last action and Clear resets
the selected lane. Go plays both lanes together over three seconds.

Orders start at the left edge of their block. Shots aim at a foe's position
at that moment and land after simultaneous movement. Incoming warnings
list the targeted hex and tick. Unused time is spent waiting.

The playtest question is whether you can tell when to move to dodge a
shot and how much time remains for a counterattack. Costs are provisional.

Map opens the original exploration board. Tap a hex to inspect it, drag
to pan, and use the crosshair to return to the selection. Fight resumes
the current encounter.
