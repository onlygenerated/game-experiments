# game-experiments

The home for our game-making: how we design, how we build, what to avoid, what we've tried and
what we've learned. New games start here. A game that proves itself moves to its own repo.

Start with the [docs index](docs/README.md). Agents start with [AGENTS.md](AGENTS.md).

## Games

| Game | What it is | State |
|---|---|---|
| [`unfolding`](games/unfolding/) | A roguelike about many worlds, each with its own rulebook and one hero; the AI plays, you can take over. | Playable, in progress |
| [`sightline`](games/sightline/) | Hex-grid squad tactics for phones: plan your heroes, then watch the round play out. | Playable proof of concept |
| [`bury`](games/bury/) | Nine cards, seven positions, a pip cap; buried cards come back with the ghost of that line. | Playable prototype |
| [`kangaroo`](games/kangaroo/) | A word toy for finding kangaroo words (`lager` carries `ale`) by stripping letters off tile racks. | Playable |
| [Gardener of Giants](https://github.com/onlygenerated/gardener-of-giants) | Salvage dead giants, then heal living ones. | Moved to its own repo |
| [The Walking Hills](https://github.com/onlygenerated/the-walking-hills) | Creature fights with one lane per hero. | Moved to its own repo |
| [`grid-cards`](archive/grid-cards/) | Place a card on a grid and score every line it joins. | Archived, explored out |
| [`qwirkle-3d`](archive/qwirkle-3d/) | Qwirkle in a cubic lattice. | Archived, spec only |

## Layout

- `docs/`: design, development, mechanics, lessons and tropes to avoid.
- `games/`: games being tried now.
- `archive/`: games we're done with, kept for reference.
- `template/`: the starter folder for a new game.
- `site/`: the landing page and redirects.
- `tools/`: environment infrastructure such as commit signing and headless Chromium launch. No game logic.

## Running things

```bash
npm install                      # once, at the root (it's a workspace over games/*)
cd games/unfolding && npm run dev
npm test                         # every game's tests, from the root
```

Archived games and `template/` are outside the workspace. Run `npm install` inside their folder.

## Browsing them all

`site/index.html` is a landing page that links every game. To build it with
every game behind it:

```bash
npm run site            # builds each game into _site/<game>/
npm run site:preview    # http://localhost:4300
```

On every push to `main`, `.github/workflows/pages.yml` builds the same `_site/`
and publishes it with GitHub Pages (Settings → Pages → Source: GitHub Actions).
