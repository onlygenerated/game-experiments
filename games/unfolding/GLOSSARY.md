# Unfolding — Glossary

One word per thing, in classic dungeon terms. Owned by the Copy stream; any thread adding
player-facing text checks it here first. Words live in `src/copy/`.

Rules for every line a player reads (from the copy report, 2026-12-09):

- Plain words, short sentences. Buttons start with a verb and name what happens.
- Numbers, not words: levels 0–4, scales 0–100, modifiers as ×1.5, +2, −25%.
- On a touch screen, say tap and hold; key hints only for keyboard players.
- The log says **you** when the player is playing, and the **character's name** when the AI
  is (Phil, 2026-12-09).

## Terms

| Use | Not | Notes |
|---|---|---|
| floor (Floor 4) | depth, level (for a floor) | `depth` stays in code |
| monster | foe, creature | "Foe" is fine in code |
| shop, shopkeeper | merchant, pedlar | "Shop" for the place and the alert, "shopkeeper" for the person |
| hunger | satiety | Appetite stays as the scale's name |
| goal | quest | A world's Goal: reach the bottom, slay the Warden, recover the relic |
| character | class, hero (for Fighter, Scholar…) | Phil, 2026-12-09: keep "characters" for now |
| race | species, kin, folk (for Human, Dwarf, Elf, Halfling) | Bet 027, 2026-12-10: classic dungeon term; shown as "Dwarf Fighter" |
| hero | heir | The one person a world gets. Heirs, graves and Ages are retired |
| Heroes (roster) | bench, barracks, party | Bet 024: every hero you have, free or in a world. "Your heroes" on the page title |
| unlock (Unlocks, "Next win opens") | blueprint, reward, achievement | Bet 025: what a world won opens for later worlds. A hero who joins that way is a new hero, not a recruit, on screen |
| depot ("The depot", "Take from the depot") | stash, storage, vault, bank | Bet 029: the one store all heroes share between worlds. "Vault" is taken by a world name style; "bank" is fine in code |
| looter ("looting rat") | thief, scavenger | Bet 030: a rat or goblin that picks up things lying near it and drops them when killed |
| Send a hero (a fallen world) | rescue, revive | Bet 030: a new hero rejoins a world whose hero fell, to use what they left. Nobody is revived |
| offer (The offer), teller | quest-giver, NPC, briefing, contract | Bet 026: a new world's story. The teller is named with their role ("Maud, the gravedigger"). Hints never show numbers |
| habits | behaviour, orders, play style | The third setup step; "Orders" stays in code |
| live / Go live / Pause / Resume | Run, Pin, Stop | A world the AI plays on the home screen. "Let the AI choose" answers a decision; "Carry on" dismisses any other call |
| normal (50) | usual, the usual game | Scales run 0–100, 50 is normal |
| gold | currency, coin | |
| bow (sling, short bow, longbow, crossbow) | ranged weapon, launcher | Fired with Fire. One shot is a stone, arrow or bolt; bows never run out |
| staff (Staff of Firebolt, Lightning, Frost) | wand, rod | Fires a bolt. Holds **charges** ("Charges 2/3"), one comes back every N turns |
| enchantment, enchanted | magic, blessed, ego | Weapons wear it in front ("Keen short sword"), armour after ("Leather armour of Thorns"). Slaying names the monster: "Goblin-slaying mace" |
| curse, cursed | hex, doomed | A cursed piece won't come off until an **Enchant scroll** lifts it. Named like an enchantment once known ("Clumsy short sword") |
| Potion of Might, Stoneskin, Regeneration | buff, boost | "Buff" stays in code. The pack says what it does and for how many turns |
| combo (Bloodlust, Shatter, Spiked Shell, Deep Mending, Battle Fury, Cutthroat, Herbalist, Brewer) | synergy, set bonus, duo | Bet 022. Phil, 2026-12-10: never "synergy" on screen (stays in code). Always names both parts and the number: "Bloodlust (Might + Vampiric): Vampiric heals 3 HP a hit, not 1". The log line varies each time (`SYNERGY_START_LINES`) |
| untried potion ("Fizzing amber potion") | unidentified, unknown | Named by its look until the hero drinks one |
| Floors seen (floor log) | overview, map, history | I-25: one line per floor reached, "3 Maze. shop, larder, boss". Only what a hero saw |
| hard floors | gate, gated floors, hard step | "Floors 9–12: much harder." Gates and the hard step stay in code. The help is a Slaying weapon, often from another world's portal |
| Defense | Defence | Matches the stat panel. Armour keeps its British spelling |
| HP, MP (mana), XP, level | lvl, ✦ on its own | The top bar reads "HP 22/22" and "MP 6/6"; abilities say "2 mana" |
| scale | rule, dial | Rules and dials are the retired system; world variables are scales |
| throw, Throw (button) | fire, toss, hurl | Bet 021: darts, javelins and fire flasks are thrown from the pack; Fire stays for bows and staffs |
| darts, javelins, fire flask | throwing knives, bombs, grenades | A stack reads "Darts ×6"; darts and javelins land and are picked up again, a flask is used up |
