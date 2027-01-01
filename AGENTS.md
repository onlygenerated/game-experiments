# Working in game-experiments

These are the rules every agent follows here. This repo is where new games start and where we keep what we learn about making them.

## Rules

- Planning docs in `games/<game>/docs/` are the source of truth. Read the relevant ones before starting work. When a change alters a decision, update the affected docs in the same PR.
- Never use em dashes in docs, code comments, commit messages or UI text.
- Build mobile-first web games that also work in desktop browsers.
- Keep changes small. Run the existing tests with `npm test` from the repo root before opening a PR.
- State in the PR what you could not check in a browser.
- Never import across game folders. Copy what you need and let the copies diverge.
- Read sibling games for technique, not for design.
- Before naming, writing, drawing or designing anything new, check [docs/game-tropes.md](docs/game-tropes.md). It is the canonical list for all of Phil's games, including the ones in other repos.
- Leave pull requests open for Phil.

## Starting a new game

Copy `template/` to `games/<name>/`, rename it, and fill in the README first.

## Where to look

Read [docs/README.md](docs/README.md), the index, first. Then read only the pages your task needs.
