import { describe, expect, it } from 'vitest';
import { ARCHERS } from '../engine/archers.ts';
import { DIRS, passable } from '../engine/dungeon.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import type { Monster } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { thirdPerson } from '../copy/voice.ts';

function game(seed = 4): Game {
  const g = Game.start(createWorld(seed, { almanac: 'layout:rooms' }), true);
  g.run.monsters = [];
  g.stats.enemyHit = 1;
  return g;
}

function openLine(g: Game, n: number): { x: number; y: number } {
  const f = g.run.floor;
  for (let tries = 0; tries < 2000; tries++) {
    const p = g.run.player;
    for (const d of DIRS) {
      let ok = true;
      for (let k = 1; k <= n && ok; k++) ok = passable(f, p.x + d.x * k, p.y + d.y * k);
      if (ok) return d;
    }
    const i = new Rng(tries).int(0, f.w * f.h - 1);
    if (passable(f, i % f.w, Math.floor(i / f.w))) Object.assign(p, { x: i % f.w, y: Math.floor(i / f.w) });
  }
  throw new Error('no open line');
}

function goblin(g: Game, x: number, y: number, archer: boolean, id = 900): Monster {
  const m: Monster = { id, kind: 'goblin', x, y, hp: 50, maxHp: 50, atk: 10, def: 0, xp: 1, aware: true, stun: 0, element: null, archer };
  g.run.monsters.push(m);
  return m;
}

const act = (g: Game, m: Monster) => (g as unknown as { monsterAct(m: Monster, d: Int16Array): boolean }).monsterAct(m, new Int16Array(g.run.floor.w * g.run.floor.h).fill(-1));
const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);

describe('monsters that shoot back (goblin archers)', () => {
  it('an archer shoots the hero from a few tiles off, softer than a blow', () => {
    const g = game();
    const d = openLine(g, 4);
    const p = g.run.player;
    const m = goblin(g, p.x + d.x * 3, p.y + d.y * 3, true);
    const hp = p.hp;
    expect(act(g, m)).toBe(true);
    expect(p.hp).toBeLessThan(hp);
    expect(hp - p.hp).toBeLessThanOrEqual(Math.ceil(m.atk * ARCHERS.dmg));
    expect(m.x === p.x + d.x * 3 && m.y === p.y + d.y * 3).toBe(true);
    expect(g.tally['shotsTaken']).toBe(1);
  });

  it('a plain goblin at the same distance walks instead of shooting', () => {
    const g = game();
    const d = openLine(g, 4);
    const p = g.run.player;
    const m = goblin(g, p.x + d.x * 3, p.y + d.y * 3, false);
    const hp = p.hp;
    act(g, m);
    expect(p.hp).toBe(hp);
  });

  it('another body in the way blocks the shot', () => {
    const g = game();
    const d = openLine(g, 4);
    const p = g.run.player;
    goblin(g, p.x + d.x * 2, p.y + d.y * 2, false, 901);
    const m = goblin(g, p.x + d.x * 3, p.y + d.y * 3, true, 902);
    const hp = p.hp;
    expect(act(g, m)).toBe(false);
    expect(p.hp).toBe(hp);
  });

  it('beyond its range it does not shoot', () => {
    const g = game();
    const d = openLine(g, ARCHERS.range + 2);
    const p = g.run.player;
    const m = goblin(g, p.x + d.x * (ARCHERS.range + 1), p.y + d.y * (ARCHERS.range + 1), true);
    expect(act(g, m)).toBe(false);
  });

  it('is called a goblin archer, and floor 1 never has one', () => {
    const g = game();
    const m = goblin(g, 0, 0, true);
    expect(g.monsterName(m)).toBe(`${g.lex.foe('goblin').name} archer`);
    let archers = 0;
    let goblins = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = Game.start(createWorld(seed, { almanac: 'family:goblin' }));
      expect(w.run.monsters.some((x) => x.archer)).toBe(false);
      for (let depth = 2; depth <= 6; depth++) {
        enter(w, depth);
        for (const x of w.run.monsters) {
          if (x.kind === 'goblin' && !x.boss) goblins++;
          if (x.archer) {
            archers++;
            expect(x.kind).toBe('goblin');
            expect(x.boss).toBeFalsy();
          }
        }
      }
    }
    expect(archers).toBeGreaterThan(0);
    expect(archers / goblins).toBeLessThan(ARCHERS.share * 2);
  });

  it('shot lines retell about the character', () => {
    expect(thirdPerson('The goblin archer hits you from afar for 3.', 'Sable')).not.toMatch(/\byou\b/i);
  });
});
