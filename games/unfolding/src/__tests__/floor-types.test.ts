import { describe, expect, it } from 'vitest';
import { distanceMap, generateLayout, idx } from '../engine/dungeon.ts';
import { Game } from '../engine/game.ts';
import { Rng } from '../engine/rng.ts';
import { T_WALL, type World } from '../engine/types.ts';
import { createWorld, memoryKV, migrateWorld, Store } from '../engine/world.ts';
import { centreOf, FLOOR_TYPE_IDS, floorTypeAt, neutralModel, rollModel, withModelOverrides } from '../rules/world-model.ts';
import { floorMixWords, worldCard } from '../theme/world-text.ts';
import { explorerAction } from './bot.ts';

describe('floor types that vary by floor (I-07)', () => {
  it('every type builds a connected floor with stairs far from the start', () => {
    for (const type of FLOOR_TYPE_IDS)
      for (const seed of [1, 2, 3]) {
        const f = generateLayout(seed * 101, 2, { halls: true, sprawl: false, type });
        expect(f.type).toBe(type);
        const dist = distanceMap(f, f.start);
        expect(dist[idx(f, f.stairs.x, f.stairs.y)], `${type} ${seed}`).toBeGreaterThan(8);
        for (let i = 0; i < f.tiles.length; i++) if (f.tiles[i] !== T_WALL) expect(dist[i], `${type} ${seed} tile ${i}`).toBeGreaterThanOrEqual(0);
        expect(f.rooms.length).toBeGreaterThan(2);
      }
  });

  it('each floor rolls its own type from the world shares; a share of 0 never appears', () => {
    const m = withModelOverrides(neutralModel(), 'floor:rooms:50,floor:maze:50,floor:caverns:0');
    const seen = new Set(Array.from({ length: 40 }, (_, d) => floorTypeAt(m, 77, d + 1)));
    expect([...seen].sort()).toEqual(['maze', 'rooms']);
    expect(floorTypeAt(m, 77, 5)).toBe(floorTypeAt(m, 77, 5));
    // A neutral world is rooms and corridors throughout: today's game.
    for (let d = 1; d < 10; d++) expect(floorTypeAt(neutralModel(), 5, d)).toBe('rooms');
  });

  it('descriptors tilt the mix: Caves lean Caverns, Fortresses lean the Pillared hall', () => {
    expect(centreOf({ setting: 'caves', family: 'rat' }, 'floor:caverns')).toBeGreaterThan(70);
    expect(centreOf({ setting: 'fortress', family: 'rat' }, 'floor:hall')).toBeGreaterThan(70);
    let mixed = 0;
    for (let s = 1; s <= 200; s++) {
      const m = rollModel(s);
      if (FLOOR_TYPE_IDS.filter((t) => m.floors[t] > 0).length >= 2) mixed++;
    }
    expect(mixed).toBeGreaterThan(150);
  });

  it('a run changes shape as you descend, and the log names each new shape', () => {
    const g = Game.start(createWorld(3, { almanac: 'floor:rooms:50,floor:maze:50,floor:hall:50,floor:caverns:0,floor:warrens:0,floor:ruins:0,goal:bottom' }), true);
    const rng = new Rng(3);
    const types = new Set<string>();
    for (let i = 0; i < 8000 && !g.run.over && g.run.depth < 7; i++) {
      g.act(explorerAction(g, rng));
      types.add(g.run.floor.type!);
    }
    expect(types.size).toBeGreaterThanOrEqual(2);
    expect(g.run.log.some((l) => /maze of narrow|great hall|corridors\./.test(l.text))).toBe(true);
  });

  it('the AI clears floors of every type', () => {
    for (const type of FLOOR_TYPE_IDS) {
      const g = Game.start(createWorld(9, { almanac: `layout:${type},toughness:20` }), true);
      const rng = new Rng(9);
      for (let i = 0; i < 4000 && !g.run.over && g.run.depth < 3; i++) g.act(explorerAction(g, rng));
      expect(g.run.over || g.run.depth >= 3, type).toBe(true);
    }
  });

  it('the world card names the mix; worlds saved with one Layout keep it as their only floor type', () => {
    const m = withModelOverrides(neutralModel(), 'floor:rooms:20,floor:caverns:80');
    expect(worldCard(m).descriptors.find((d) => d.key === 'layout')!.value).toBe('Mostly Caverns, some Rooms and corridors');
    expect(worldCard(m).floors.map((f) => f.id)).toEqual([...FLOOR_TYPE_IDS]);
    expect(floorMixWords([{ id: 'maze', part: 1 }])).toBe('Maze only');
    const w = createWorld(4);
    const old = { ...w, model: { ...w.model!, descriptors: { ...w.model!.descriptors, layout: 'maze' }, floors: undefined } } as unknown as World;
    expect(migrateWorld(old).model!.floors.maze).toBe(100);
    const kv = memoryKV();
    kv.setItem('unfolding.worlds.v2', JSON.stringify([old]));
    expect(new Store(kv).worlds()[0].model!.floors.maze).toBe(100);
  });
});
