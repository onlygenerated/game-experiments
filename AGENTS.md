# Working in game-experiments

- Planning docs in `games/<game>/docs/` are the source of truth. Read the relevant docs before starting work. When a change alters a decision, update the affected docs in the same PR.
- Gardener of Giants moved to [onlygenerated/gardener-of-giants](https://github.com/onlygenerated/gardener-of-giants).
- Before naming, writing, drawing or designing anything new, check [docs/game-tropes.md](docs/game-tropes.md). It is the canonical list for all of Phil's games, including the ones in other repos.
- Never use em dashes in docs, code comments, commit messages or UI text.
- Build mobile-first web games that also work in desktop browsers.
- Keep changes small. Run the existing tests with `npm test` from the repo root before opening a PR. State in the PR what you could not check in a browser.

Follow the additional [prototype guidelines](CLAUDE.md) for game isolation, playtesting and implementation.
