# 8. Synergies ("Combos", bet 022)

A synergy is a named pair: when both parts are active at once, one number changes. Parts are
things the hero already has: a running buff, an enchantment on what they hold or wear, or their
character. Code: `src/engine/synergies.ts`; words `src/copy/synergy-text.ts`.

| Pair | Part 1 | Part 2 | What changes | Number now | Phil's changes / notes |
|---|---|---|---|---|---|
| Bloodlust | Might | Vampiric | HP back per hit | 3 (instead of 1) | |
| Shatter | Might | Stunning | Damage to a stunned monster | ×1.5 | |
| Spiked Shell | Stoneskin | Thorns | Thorns damage | ×2 (4) | |
| Deep Mending | Regeneration | Mending | Regeneration heals every … turns | 1 (instead of 2) | |
| Battle Fury | Fighter | Might | Might's attack × | ×2 (instead of ×1.5) | |
| Cutthroat | Rogue | Keen | Keen's critical chance | ×2 (40%) | |
| Herbalist | Forager | Regeneration | HP per Regeneration tick | 2 (instead of 1) | |
| Brewer | Scholar | any buff potion | Buff length | ×1.5 (45 turns) | |

| Rule | Value now | Phil's changes / notes |
|---|---|---|
| Pairs stack with each other | Yes (Herbalist + Deep Mending = 2 HP every turn) | |
| Buff stacking | Drinking a running buff adds its turns, up to 2× its length; the effect never doubles | |
| AI | Drinks buffs and picks gear to line pairs up; gear that completes a pair is worth +1 to it | |
| Shown as | Gold chips; the pack says "Pairs with Might: Bloodlust" | |
| Off switch | `SYNERGY.on` | |
