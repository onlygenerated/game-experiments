# Resources

Tools, assets and reading, sorted by what you need. Checked means we read the tool's own page on the date shown. Nobody here has used a tool until the Tried column says so.

## Before you use anything here

- Ask Phil before installing, signing up or adding a skill, server or library from this page. Skills and servers run other people's code.
- Prototypes use placeholder art. Don't reach for an art tool until the game is fun.
- Art that AI made has to be disclosed on Steam, and it brings the look [game-tropes.md](game-tropes.md) warns about.
- Record the source and license of every asset you add, next to the asset.
- After trying something, fill in Tried with one line, good or bad. Remove what didn't help.

## Sound

| Resource | What it is | Cost and terms | Checked | Tried |
| --- | --- | --- | --- | --- |
| [Soundza](https://soundza.com/developers) | 20,000+ effects, music and ambience, searchable by an agent | Free, commercial use, credit asked but not required. Some sounds are AI-made, and each one's metadata says so | Jan 2027 | No |

## 2D art and maps

| Resource | What it is | Cost and terms | Checked | Tried |
| --- | --- | --- | --- | --- |
| [Sprite Fusion](https://www.spritefusion.com/) | Browser tilemap editor. Exports JSON, Phaser, Godot and Unity. Also has AI pixel art tools | Free in the browser, commercial use allowed. Read its terms before shipping generated art | Jan 2027 | No |
| [SpriteGrid](https://thespritewizard.itch.io/sprite-grid) | Cleans up pixel art: fewer colors, no background, transparent PNG | Name your own price. Windows app. No license shown, so ask the maker before shipping | Jan 2027 | No |
| [SpritePress](https://thespritewizard.itch.io/sprite-press) | Turns 3D models into pixel sprite sheets | Price and license not shown. Early version | Jan 2027 | No |
| [ComfyUI](https://comfy.org/) | Runs image, video and 3D models on your own computer | Free to start. Needs a capable graphics card, or its paid cloud | Jan 2027 | No |
| Aseprite, LibreSprite, Blender | Standard hand tools for sprites and 3D | Recommended in the thread, not checked | No | No |

## Getting better visuals from an agent

- **Compare with a target picture.** [dream-loop](https://github.com/achimala/dream-loop) (MIT) is a skill that makes a target picture, builds toward it, and has a separate critic compare screenshots until they match. The idea works without the skill: give the agent one approved picture, and have a second agent list the differences. It can use a lot of tokens, so set a time limit.
- **Ask for it.** Claude's [Opus 5.6 guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-6) says visuals stay simple unless you ask for more, and that asking used about 15 to 40% more output tokens.

## Working with coding agents

| Resource | Take from it |
| --- | --- |
| [Claude Code best practices](https://code.claude.com/docs/en/best-practices) | Give the agent a way to check its own work |
| [Codex best practices](https://learn.chatgpt.com/guides/best-practices) | State the goal, context, limits and what done means. Keep AGENTS.md short, and add a rule only after a repeated mistake |
| [Your Game Is a Harness](https://kylekukshtel.com/ai-harness-engineering-game-development-claude-code) | Repeatable randomness, rules that run without a screen, and results as text |

## 3D and vehicles, if a game ever needs them

| Resource | What it is | Cost and terms | Checked | Tried |
| --- | --- | --- | --- | --- |
| [Vehicle Fundamentals](https://vehicle-fundamentals.prototypeeverything.com/) | How to build arcade car handling in any engine, with a text version for agents | Free to read | Jan 2027 | No |
| [Godot Easy Vehicle Physics](https://github.com/DAShoe1/Godot-Easy-Vehicle-Physics) | Ready car controller for Godot 4.2 and up | MIT. Last changed Aug 2025 | Jan 2027 | No |
| [ThreeNative](https://threenative.com/) | 3D engine on Three.js for agents, with playtest tools | Engine is MIT, hosted studio has paid plans | Jan 2027 | No |
| [Directed Workbench](https://github.com/idnn-productions/NFGames-Map-Editor) | Map editor and workflow tool for Three.js games | GPL 3, so don't copy its code into a game without asking Phil | Jan 2027 | No |
| [loverocks and others](https://github.com/wrong-nebula) | Procedural rocks, castles and lighting for the browser | Check each project's license | Jan 2027 | No |

## Learning

- [Water Finds a Crack](https://www.designer-notes.com/game-developer-column-17-water-finds-a-crack/), Soren Johnson. Why players spoil their own fun.
- [Sid Meier on interesting decisions](https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions).
- [How many players do I need for a playtest](https://gamesuserresearch.com/how-many-players-do-i-need-for-a-playtest/), Steve Bromley.
- [Mechanics Atlas](https://mechanicsatlas.app/). See [mechanics.md](mechanics.md).
- YouTube channels named in the thread: Game Maker's Toolkit for design, Brackeys and Code Monkey for building, Stefan3D for AI with Blender and Unreal. Not checked.

## Finding more

[AIGamer's tool directory](https://www.aigamer.gg/tools) lists about 150 entries in 10 groups, with prices. Look there before searching the web for a tool. Its agent skills, asset tools and playtesting groups fit us best.

## Looked at and left out

| Resource | Why |
| --- | --- |
| Foundry (joinfoundry.xyz) | A marketplace for finding collaborators and selling assets, posted by its maker. Not something we need now |
| skill-tap.com | Posted by its maker, mostly paid generation. Not checked |
| Embergrid Workshop | A sample game to learn from. Its own page calls it an unverified alpha |
| Wan sprite animation models on Civitai | Need a strong graphics card and your own training |
| Zed | A code editor. It changes nothing for how we work |

## Where this came from

Mostly the r/aigamedev thread "Subreddit Resource List", saved January 1, 2027, plus reading we already used. Makers posted several of these themselves, so treat praise there as advertising until we've tried it.
