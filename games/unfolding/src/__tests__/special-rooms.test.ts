import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { BALANCE as B } from '../engine/balance.ts';
import { makeRare } from '../engine/content.ts';
import type { Item } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';

type Inner = { enterFloor(depth: number, via: 'down' | 'up'): void; enterTile(): number };
const inner = (g: Game) => g as unknown as Inner;

/** Walk a fresh game down to `depth` (new floors each time) and return it. */
function at(seed: number, depth: number, opts: Parameters<typeof createWorld>[1] = {}) {
  const g = Game.start(createWorld(seed, opts), true);
  inner(g).enterFloor(depth, 'down');
  return g;
}

function floorsWithRooms(opts: Parameters<typeof createWorld>[1] = {}) {
  const out: Game[] = [];
  for (let s = 1; s <= 60; s++) {
    const g = at(s, 3, opts);
    if (g.run.floor.special) out.push(g);
  }
  return out;
}

describe('special rooms and rare items (bet 011)', () => {
  it('some floors from depth 2 have a special room; floor 1 and rulebook worlds never do', () => {
    const found = floorsWithRooms();
    expect(found.length).toBeGreaterThan(60 * B.special.chance * 0.5);
    expect(found.length).toBeLessThan(60 * B.special.chance * 1.6);
    expect(new Set(found.map((g) => g.run.floor.special!.kind)).size).toBeGreaterThanOrEqual(3);
    for (let s = 1; s <= 20; s++) expect(Game.start(createWorld(s), true).run.floor.special ?? null).toBeNull();
    for (let s = 1; s <= 20; s++) expect(at(s, 3, { rulebook: true }).run.floor.special ?? null).toBeNull();
  });

  it('a special room never holds the arrival or the stairs, and the same world rolls the same room', () => {
    for (const g of floorsWithRooms()) {
      const { room } = g.run.floor.special!;
      const inside = (p: { x: number; y: number }) => p.x >= room.x && p.x < room.x + room.w && p.y >= room.y && p.y < room.y + room.h;
      expect(inside(g.run.floor.start)).toBe(false);
      expect(inside(g.run.floor.stairs)).toBe(false);
      expect(at(g.world.seed, 3).run.floor.special).toEqual(g.run.floor.special);
    }
  });

  it('treasuries and armouries hold a rare piece; dens hold sleeping foes of the ruling family', () => {
    const kinds = new Set<string>();
    for (const g of floorsWithRooms()) {
      const sp = g.run.floor.special!;
      const inRoom = (p: { x: number; y: number }) => p.x >= sp.room.x && p.x < sp.room.x + sp.room.w && p.y >= sp.room.y && p.y < sp.room.y + sp.room.h;
      const items = g.run.items.filter(inRoom);
      kinds.add(sp.kind);
      if (sp.kind === 'treasury' || sp.kind === 'armoury') expect(items.some((fi) => fi.item.rare)).toBe(true);
      if (sp.kind === 'den') {
        const fam = g.world.model!.descriptors.family;
        expect(g.run.monsters.filter((m) => inRoom(m) && m.kind === fam && !m.aware).length).toBeGreaterThanOrEqual(B.special.denFoes[0] - 1);
      }
    }
    expect(kinds.has('treasury') || kinds.has('armoury')).toBe(true);
  });

  it('stepping into the room announces it once: a log line, a room event, and specialRoomHere()', () => {
    const g = floorsWithRooms()[0];
    const sp = g.run.floor.special!;
    const p = g.run.player;
    const spot = { x: sp.room.x + 1, y: sp.room.y + 1 };
    g.run.monsters = g.run.monsters.filter((m) => m.x !== spot.x || m.y !== spot.y);
    g.events = [];
    p.x = spot.x;
    p.y = spot.y;
    inner(g).enterTile();
    inner(g).enterTile();
    expect(g.events.filter((e) => e.type === 'room')).toEqual([{ type: 'room', kind: sp.kind, depth: 3 }]);
    expect(sp.found).toBe(true);
    expect(g.specialRoomHere()).toBe(sp);
  });

  it('a rare item is news the first time it comes into sight: rareInSight() and one rare event', () => {
    const g = floorsWithRooms().find((x) => x.run.items.some((fi) => fi.item.rare))!;
    const fi = g.run.items.find((x) => x.item.rare)!;
    g.events = [];
    g.run.player.x = fi.x;
    g.run.player.y = fi.y;
    g.refreshVision();
    g.refreshVision();
    expect(g.rareInSight()).toContain(fi);
    // Bet 027 slice 4: a treasury or armoury also holds a locked Masterwork piece, which is news too.
    const ev = g.events.filter((e) => e.type === 'rare' && e.id === fi.item.id);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ id: fi.item.id, depth: 3 });
    expect((ev[0] as { name: string }).name).toMatch(/^Masterwork /);
  });

  it('a rare piece hits or guards harder and lasts longer; anything else is left alone', () => {
    const w = { id: 1, kind: 'weapon', key: 'dagger', name: 'Dagger', atk: 3, weight: 1, element: null, dur: 10, maxDur: 10 } as Item;
    makeRare(w);
    expect(w).toMatchObject({ rare: true, atk: 3 + B.rare.atk, dur: 10 * B.rare.dur, maxDur: 10 * B.rare.dur });
    makeRare(w);
    expect(w.atk).toBe(3 + B.rare.atk);
    const a = makeRare({ id: 2, kind: 'armor', key: 'leather', name: 'Leather', def: 1, weight: 1, element: null, dur: 5, maxDur: 5 } as Item);
    expect(a.def).toBe(1 + B.rare.def);
    const f = makeRare({ id: 3, kind: 'food', key: 'ration', name: 'Ration', weight: 1, element: null, dur: 0, maxDur: 0 } as Item);
    expect(f.rare).toBeUndefined();
  });
});
