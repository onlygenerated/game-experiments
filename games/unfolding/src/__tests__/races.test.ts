import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { assignHero } from '../engine/roster.ts';
import { createWorld, memoryKV, Store } from '../engine/world.ts';
import { CHARACTER_IDS, CHARACTERS } from '../rules/characters.ts';
import { BODY, RACE_IDS, RACES } from '../rules/races.ts';
import { ctxOf, derive } from '../rules/rules.ts';
import { ManyWorlds } from '../ui/many-worlds.ts';
import { heroStats, raceAndCharacter, RACE_WORDS } from '../copy/race-text.ts';

describe('races (bet 027)', () => {
  it('every race has 7 points; race plus character makes 10', () => {
    for (const r of RACE_IDS) expect(RACES[r].str + RACES[r].agi + RACES[r].vit).toBe(7);
    for (const r of RACE_IDS)
      for (const c of CHARACTER_IDS) {
        const g = Game.start(createWorld(3));
        g.chooseCharacter(c, r);
        const p = g.run.player;
        expect(p.str + p.agi + p.vit).toBe(10);
        expect(Math.min(p.str, p.agi, p.vit)).toBeGreaterThanOrEqual(1);
      }
  });

  it('a Human has exactly the character\'s numbers, and no race changes nothing', () => {
    for (const c of CHARACTER_IDS) {
      const human = Game.start(createWorld(5));
      human.chooseCharacter(c, 'human');
      const none = Game.start(createWorld(5));
      none.chooseCharacter(c);
      for (const g of [human, none]) expect([g.run.player.str, g.run.player.agi, g.run.player.vit]).toEqual([CHARACTERS[c].str, CHARACTERS[c].agi, CHARACTERS[c].vit]);
      expect(none.run.player.race).toBeUndefined();
    }
  });

  it('a Dwarf Fighter is stronger and slower; changing race on the card keeps the character', () => {
    const g = Game.start(createWorld(6));
    g.chooseCharacter('fighter', 'dwarf');
    expect([g.run.player.str, g.run.player.agi, g.run.player.vit]).toEqual([6, 1, 3]);
    g.chooseCharacter('scholar');
    expect(g.run.player.race).toBe('dwarf');
    expect([g.run.player.str, g.run.player.agi, g.run.player.vit]).toEqual([3, 3, 4]);
    expect(raceAndCharacter('scholar', 'dwarf')).toBe('Dwarf Scholar');
    expect(heroStats('dwarf', 'fighter')).toBe('STR 6 · AGI 1 · VIT 3');
  });

  it('each body trait changes its one number', () => {
    const w = createWorld(8, { rulebook: true });
    const ctx = ctxOf(w);
    const base = Game.start(w);
    base.chooseCharacter('forager');
    const plain = derive(base.run.player, ctx);
    const as = (race: (typeof RACE_IDS)[number]) => {
      const g = Game.start(w);
      g.chooseCharacter('forager', race);
      return { d: derive(g.run.player, ctx), p: g.run.player };
    };
    expect(as('human').d.maxHp).toBe(plain.maxHp + BODY.human.hp);
    expect(as('dwarf').d.defense).toBe(plain.defense + BODY.dwarf.defense);
    if (Number.isFinite(plain.sight)) expect(as('elf').d.sight).toBe(plain.sight + BODY.elf.sight);
    const half = as('halfling');
    const bare = derive({ ...half.p, race: undefined }, ctx);
    expect(half.d.enemyHit).toBeCloseTo(bare.enemyHit * BODY.halfling.enemyHit);
    for (const r of RACE_IDS) expect(RACE_WORDS[r].trait.length).toBeGreaterThan(5);
  });

  it('roster heroes carry a race into the world they are sent to; old heroes read as Human', () => {
    const kv = memoryKV();
    let t = 0;
    const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
    many.load();
    const all = many.heroes();
    expect(all.every((h) => h.hero.race && RACE_IDS.includes(h.hero.race))).toBe(true);
    const hero = { ...all[0].hero, race: 'elf' as const };
    const game = Game.start(createWorld(9), true);
    expect(assignHero(game, hero)).toBe(true);
    expect(game.run.player.race).toBe('elf');
    const { race: _r, ...old } = hero;
    const g2 = Game.start(createWorld(9), true);
    assignHero(g2, old);
    expect(g2.run.player.race).toBe('human');
  });
});
