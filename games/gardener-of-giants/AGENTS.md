# Gardener of Giants development instructions

## Role

Act as lead developer and technical project manager.
The user is the game director and playtester.

## Delegation and model management

- You are authorized to delegate work to subagents.
- Select models and reasoning effort appropriate to each task where supported.
- Use low reasoning for simple, mechanical changes.
- Use medium reasoning for routine implementation.
- Use high reasoning for architecture, complex game logic, debugging and substantive code review.
- Reserve extra-high reasoning for exceptionally difficult problems.
- Optimize for quality and efficient token usage.
- Parallelize independent tasks when beneficial.
- Avoid unnecessary delegation.

## Development workflow

- Follow the [MVP PRD](docs/mvp-prd.md) and its milestone order.
- Complete one milestone per task.
- Make routine technical decisions autonomously.
- Consult the user on meaningful game design changes.
- Keep the game playable throughout development.
- Test on mobile and desktop.
- Review delegated work before integrating it.
- Maintain project continuity through repository files.

## Communication

- Keep progress updates concise.
- Explain decisions in plain language.
- Flag important tradeoffs and blockers.
- Provide playable previews at milestone completion.
- Summarize completed work and recommend the next step.

## Scope

- Work only on Gardener of Giants. Keep the experiment self-contained in this folder until the user requests a separate repository.
- Run only the checks relevant to this game's changes, from this folder. This overrides the root instruction to run repository-wide tests before a PR. Leave other games out of builds, testing and debugging.
- Conserve tokens by limiting reads, tool output and updates to what the task requires.
- Prioritize playable mechanics and playtesting. Use simple shapes, labels, flat colors or existing assets as placeholders. Keep pieces and game states easy to distinguish on a phone.
- Save detailed illustrations, new art generation and visual polish passes for when the user explicitly requests them.
- Avoid premature optimization and overengineering.
- Avoid expanding scope without user agreement.
- Preserve the game's creative direction.
