# Roguelike Design Reference

Dec 7, 2026 · @Phil

A roguelike is fun when each run creates meaningful choices under uncertainty, deaths feel fair, and the player's growing skill is the real progression. This doc collects the genre's core design principles and the mobile vs. desktop tradeoffs, as a reference for the unfolding game, which targets mobile first. The checklist near the end is meant to be reviewed at each milestone.

## Roguelike vs. roguelite

The two labels sit on one spectrum, defined by how much the player keeps after a run ends.

| Term | What carries over | Examples |
| --- | --- | --- |
| Roguelike (strict) | Nothing but the player's knowledge. Permadeath, procedural levels. | NetHack, Brogue, Spelunky |
| Roguelite | Meta-progression: unlocks, currency, or story persist between runs. | Hades, Dead Cells, Rogue Legacy |

The design question for any project is where on this spectrum to land, and what kind of thing persists.

## What makes the genre fun

Six pleasures drive the genre. A design decision should strengthen at least one of them.

- **Every run is its own story.** "I almost died on floor 3, then found the relic that saved me" is a story the player wrote. Designers set up these moments; they can't script them.
- **Decisions under uncertainty.** The core loop is: see three options, take one, without knowing what comes next. Every pick is a small bet.
- **Builds and synergies.** The genre's biggest high is a combo that breaks the game (Balatro, Slay the Spire, Vampire Survivors). Players love feeling clever, and even more, overpowered.
- **The player's knowledge is the real progression.** Run 50 goes better than run 1 because the player understands the game, not because the numbers grew.
- **Failure is cheap and fast.** A death costs minutes and the next run starts right away. That is the "one more run" pull.
- **Variety from combinations, not volume.** 40 items that interact well outlast 400 that don't.

## Design principles

Eight principles separate a roguelike that holds players from one they drop after a few runs.

1. **Prefer input randomness over output randomness.** Randomness before the player decides (map layout, card offers, enemy mix) creates interesting problems. Randomness after the player commits (a 30% miss on a planned hit) feels like cheating.
2. **Make every death the player's fault.** Telegraph attacks, keep information readable, and avoid hidden instant kills. A player who can't say why they died won't try again.
3. **Constrain procedural generation.** Pure randomness produces noise. Assemble hand-built pieces by rules (Spelunky's room templates), and guarantee a reachable exit and fair hazard spacing.
4. **Make the first 5 minutes fast and varied.** The opening of a run gets replayed hundreds of times. Many games quietly speed up or skip early floors.
5. **Balance meta-progression.** Too much turns skill into a grind. Too little loses newer players. Unlocks that add options (characters, items in the pool) age better than unlocks that add raw power. Hades uses story as its meta-progression.
6. **Plan for life after the first win.** Difficulty ladders such as Slay the Spire's Ascension and Hades' Heat keep skilled players going.
7. **Build testing tools early.** Seeded runs make bugs reproducible. Pick rates and win rates expose dead or overpowered items. Bots running thousands of simulated runs can check balance.
8. **Scope with systems, not content.** Get one character, a small item pool, and the core loop right first. A loop that isn't fun with 15 items won't be fun with 150.

## Mobile vs. desktop

The unfolding game is mobile first, so design for touch first: a touch-friendly, turn-based design ports easily to desktop, but a mouse-and-keyboard design rarely ports cleanly to a phone.

| Dimension | Mobile | Desktop |
| --- | --- | --- |
| Best-fit play styles | Turn-based, card, dice, grid tactics; auto-attack with one-thumb steering | Precise real-time action and aiming; deep, system-heavy runs |
| Session length | Runs of 5 to 20 minutes, or instant save and resume | Long runs are fine |
| Saving | Must save mid-run, ideally every action, because the OS can kill the app | Optional mid-run saves |
| Inspecting items | No hover. Needs a long-press or info button, which is easy to get wrong | Hover tooltips |
| Text and UI density | Cramped. Short effect text or icons | Dense UI and hotkeys work |
| Input precision | Real-time dodging and aiming feel poor on touch | Mouse and keyboard precision |
| Performance | Many entities and particles cause heat, battery drain, and throttling | Far more headroom |
| Market | Free-to-play energy timers clash with "one more run." Premium sells (Balatro) | Steam audience knows and loves the genre; mod support |

**Mobile references:** Slay the Spire, Balatro, Dicey Dungeons, Shattered Pixel Dungeon (turn-based); Vampire Survivors, Archero, 20 Minutes Till Dawn (auto-attack); Downwell (portrait, one-handed).

**Desktop references (for a later port):** Enter the Gungeon and Noita (precise real-time); Caves of Qud and Tales of Maj'Eyal (long, deep runs).

For a small team, the most achievable target is a turn-based or auto-battler roguelite with short runs and a small, highly synergistic item pool. Test on a real phone early, because touch problems only show up on a device.

## Design checklist

Review the current build against these at each milestone.

- [ ] Each run offers frequent choices among a few options, made before the outcome is known.
- [ ] Randomness lands before player decisions, not after.
- [ ] A playtester can explain why they died, every time.
- [ ] Generated levels are always completable and never stack unfair hazards.
- [ ] At least one synergy lets a player break the game on a good run.
- [ ] The first few minutes of a run are fast and vary between runs.
- [ ] Restarting after a death takes seconds.
- [ ] A full run fits in 5 to 20 minutes.
- [ ] The game saves mid-run and resumes after the OS kills the app.
- [ ] Every item and effect can be inspected without hover, by long-press or an info button.
- [ ] Core actions are reachable with one thumb in the chosen orientation.
- [ ] Effect text is short enough to read on a phone screen.
- [ ] Frame rate holds and the phone stays cool during the busiest fights.
- [ ] Tested on a real phone, not just the editor.
- [ ] Meta-progression adds options more than raw power.
- [ ] A post-win difficulty ladder exists or is planned.
- [ ] Runs can be seeded and replayed.
- [ ] Pick rates and win rates are logged.

## Games worth studying

Each of these is the clearest example of one principle above.

| Game | What to study |
| --- | --- |
| Slay the Spire | Three-option picks, readable enemy intent, the Ascension difficulty ladder |
| Balatro | Game-breaking synergies from a small set of rules; premium success on mobile |
| Hades | Story as meta-progression; the Heat system for post-win difficulty |
| Spelunky | Procedural levels assembled from hand-built room templates |
| Vampire Survivors | Auto-attack design that plays well one-handed on touch |
| Downwell | A whole game built around a portrait phone screen |
| Shattered Pixel Dungeon | Open source: how a mature mobile roguelike handles saves, item inspection, and small-screen UI |
| Slice & Dice | Game-breaking synergies; a large set of game modes that each explore a different kind of play, for replayability; dice faces as a party's abilities, rolled before the player decides; dense combat info that stays readable on a phone |
| Dead Cells | Real-time action with roguelite unlocks that widen the item pool |
