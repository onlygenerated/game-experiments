import { describe, expect, it } from 'vitest';
import { makeItem } from '../engine/content.ts';
import { DIRS, passable } from '../engine/dungeon.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { THROWN, throwShot } from '../engine/throwing.ts';
import type { Item, Monster } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { thrownLabel } from '../copy/throw-text.ts';
import { throwAction } from './bot.ts';

function game(seed = 4): Game {
  const g = Game.start(createWorld(seed, { almanac: 'layout:rooms' }), true);
  g.run.monsters = [];
  g.run.items = [];
  return g;
}

function stack(g: Game, i: number, n: number): Item {
  const it = makeItem('thrown', 3, g.genCtx(`test-thrown-${i}`));
  Object.assign(it, { key: `thrown:${i}`, atk: THROWN[i].dmg, range: THROWN[i].range, amount: n });
  g.run.player.inventory.push(it);
  return it;
}

function openLine(g: Game, n: number): { x: number; y: number } {
  const f = g.run.floor;
  for (let tries = 0; tries < 2000; tries++) {
    const p = g.run.player;
    for (const d of DIRS) {
      let ok = true;
      for (let k = 1; k <= n + 1 && ok; k++) ok = passable(f, p.x + d.x * k, p.y + d.y * k);
      if (ok) return d;
    }
    const i = new Rng(tries).int(0, f.w * f.h - 1);
    if (passable(f, i % f.w, Math.floor(i / f.w))) Object.assign(p, { x: i % f.w, y: Math.floor(i / f.w) });
  }
  throw new Error('no open line');
}

function foeAt(g: Game, x: number, y: number, hp = 200, id = 900): Monster {
  const m: Monster = { id, kind: 'goblin', x, y, hp, maxHp: hp, atk: 0, def: 0, xp: 1, aware: true, stun: 0, element: null };
  g.run.monsters.push(m);
  return m;
}

describe('bet 021: throwing', () => {
  it('a dart hits, leaves the stack one short, and lands under the foe', () => {
    const g = game();
    g.stats.hit = 1;
    const darts = stack(g, 0, 5);
    const d = openLine(g, 4);
    const p = g.run.player;
    const m = foeAt(g, p.x + d.x * 3, p.y + d.y * 3);
    const at = { x: m.x, y: m.y };
    expect(g.act({ type: 'throw', id: darts.id })).toBe(true);
    expect(darts.amount).toBe(4);
    expect(m.hp).toBeLessThan(200);
    const pile = g.run.items.find((fi) => fi.item.kind === 'thrown');
    expect(pile && pile.x === at.x && pile.y === at.y).toBe(true);
  });

  it('walking over a landed dart puts it back on the stack, without a new pack slot', () => {
    const g = game();
    const darts = stack(g, 0, 5);
    const d = openLine(g, 4);
    const p = g.run.player;
    const lone = makeItem('thrown', 1, g.genCtx('lone'));
    Object.assign(lone, { key: 'thrown:0', amount: 1 });
    g.run.items.push({ item: lone, x: p.x + d.x, y: p.y + d.y });
    const slots = p.inventory.length;
    g.act({ type: 'move', dx: d.x, dy: d.y });
    expect(darts.amount).toBe(6);
    expect(p.inventory.length).toBe(slots);
    expect(g.run.items.length).toBe(0);
  });

  it('the last throw empties the slot; Use throws too', () => {
    const g = game();
    const jav = stack(g, 1, 1);
    const d = openLine(g, 4);
    const p = g.run.player;
    foeAt(g, p.x + d.x * 2, p.y + d.y * 2);
    expect(g.act({ type: 'use', id: jav.id })).toBe(true);
    expect(p.inventory.includes(jav)).toBe(false);
  });

  it('a fire flask is used up and burns every foe around where it bursts, never the hero', () => {
    const g = game();
    g.stats.hit = 1;
    const flask = stack(g, 2, 1);
    const d = openLine(g, 4);
    const p = g.run.player;
    const hp = p.hp;
    const a = foeAt(g, p.x + d.x * 3, p.y + d.y * 3, 200, 901);
    const b = foeAt(g, p.x + d.x * 4, p.y + d.y * 4, 200, 902);
    g.act({ type: 'throw', id: flask.id, x: a.x, y: a.y });
    expect(a.hp).toBeLessThan(200);
    expect(b.hp).toBeLessThan(200);
    expect(p.hp).toBe(hp);
    expect(g.run.items.some((fi) => fi.item.kind === 'thrown')).toBe(false);
  });

  it('nothing in reach: no turn spent, nothing thrown', () => {
    const g = game();
    const darts = stack(g, 0, 3);
    const turn = g.run.turn;
    expect(g.act({ type: 'throw', id: darts.id })).toBe(false);
    expect(darts.amount).toBe(3);
    expect(g.run.turn).toBe(turn);
  });

  it('damage grows with the hero level, as bows do', () => {
    const g = game();
    const jav = stack(g, 1, 2);
    const p = g.run.player;
    p.level = 1;
    const low = throwShot(p, jav).dmg;
    p.level = 5;
    expect(throwShot(p, jav).dmg).toBe(low + 2);
  });

  it('labels stacks with their count', () => {
    expect(thrownLabel({ key: 'thrown:0', amount: 6 })).toBe('Darts ×6');
    expect(thrownLabel({ key: 'thrown:2', amount: 1 })).toBe('Fire flask ×1');
  });

  it('floor 1 of a world of variables has a pile of darts', () => {
    let found = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = Game.start(createWorld(seed, { almanac: 'layout:rooms' }));
      if (g.run.items.some((fi) => fi.item.key === 'thrown:0')) found++;
    }
    expect(found).toBe(6);
  });

  it('the AI throws a flask at two foes together and a javelin at a foe walking up', () => {
    const g = game();
    const flask = stack(g, 2, 1);
    const d = openLine(g, 4);
    const p = g.run.player;
    const a = foeAt(g, p.x + d.x * 3, p.y + d.y * 3, 20, 901);
    foeAt(g, p.x + d.x * 4, p.y + d.y * 4, 20, 902);
    expect(throwAction(g, undefined, false)).toMatchObject({ type: 'throw', id: flask.id, x: a.x, y: a.y });
    g.run.player.inventory = [];
    g.run.monsters = [];
    const jav = stack(g, 1, 2);
    foeAt(g, p.x + d.x * 3, p.y + d.y * 3, 20, 903);
    expect(throwAction(g, undefined, false)).toMatchObject({ type: 'throw', id: jav.id });
  });

  it('aims at a chosen monster, not just the nearest (throwTargets lists who is in reach)', () => {
    const g = game();
    g.stats.hit = 1;
    const darts = stack(g, 0, 5);
    const d = openLine(g, 4);
    const p = g.run.player;
    // Two monsters on different lines: the nearer one straight ahead, the chosen one beside it.
    const near = foeAt(g, p.x + d.x * 2, p.y + d.y * 2, 200, 901);
    const side = DIRS.find((o) => (o.x !== d.x || o.y !== d.y) && passable(g.run.floor, p.x + o.x * 3, p.y + o.y * 3) && passable(g.run.floor, p.x + o.x, p.y + o.y) && passable(g.run.floor, p.x + o.x * 2, p.y + o.y * 2));
    if (!side) return;
    const far = foeAt(g, p.x + side.x * 3, p.y + side.y * 3, 200, 902);
    const reach = g.throwTargets(darts.id);
    expect(reach[0]).toBe(near);
    expect(reach).toContain(far);
    g.act({ type: 'throw', id: darts.id, x: far.x, y: far.y });
    expect(far.hp).toBeLessThan(200);
    expect(near.hp).toBe(200);
  });

  it('throwTargets is empty for something that is not a throwing stack', () => {
    const g = game();
    expect(g.throwTargets(12345)).toEqual([]);
  });
});
