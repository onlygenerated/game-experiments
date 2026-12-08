import { describe, expect, it } from 'vitest';
import { memoryKV, Store } from '../engine/world.ts';
import { ManyWorlds, MAX_LANES, worldState } from '../ui/many-worlds.ts';

function setup() {
  const kv = memoryKV();
  let t = 0;
  const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
  return { kv, many };
}

/** A world with an approved hero, pinned. */
function live(many: ManyWorlds, seed: number) {
  const id = many.create(seed).id;
  many.quickHero(id);
  return many.pin(id)!;
}


describe('many worlds (bet 006)', () => {
  it('starts with no worlds; a created world is listed but not live', () => {
    const { many } = setup();
    many.load();
    expect(many.lanes).toEqual([]);
    const w = many.create(11);
    expect(many.store.worlds().map((x) => x.id)).toEqual([w.id]);
    expect(many.lanes).toEqual([]);
    expect(worldState(w, many.store)).toBe('new');
    expect(many.pin(w.id)).toBe(null); // no hero yet: build and approve one first
    expect(many.quickHero(w.id)).toBe(true);
    expect(worldState(many.store.world(w.id)!, many.store)).toBe('ready');
    const lane = many.pin(w.id)!;
    expect(lane.running).toBe(false); // pinning doesn't run it
  });

  it('plays only the live worlds that are running, each on its own', () => {
    const { many } = setup();
    many.setAlerting(false);
    const a = live(many, 11);
    const b = live(many, 22);
    expect(a.game.run.player.character).toBeTruthy();
    many.setRunning(a.worldId, true);
    for (let i = 0; i < 50; i++) many.stepAll();
    expect(a.game.run.turn).toBeGreaterThan(0);
    expect(b.game.run.turn).toBe(0);
    expect(a.stats.samples.length).toBeGreaterThan(0);
  });

  it('leaves a world alone while you look in on it', () => {
    const { many } = setup();
    many.setAlerting(false);
    const a = live(many, 31);
    many.setRunning(a.worldId, true);
    a.watched = true;
    for (let i = 0; i < 10; i++) many.stepAll();
    expect(a.game.run.turn).toBe(0);
    a.watched = false;
    many.stepAll();
    expect(a.game.run.turn).toBeGreaterThan(0);
  });

  it('stops a world at a level-up until you decide, or let the AI pick', () => {
    const { many } = setup();
    const only = many.book.defaults();
    many.book.setDefaults({ ...only, on: { ...only.on, lowhp: 'off', shop: 'off' } });
    const lane = live(many, 5);
    many.setRunning(lane.worldId, true);
    for (let i = 0; i < 20000 && !lane.waiting && !lane.game.run.over; i++) many.stepAll();
    expect(lane.waiting?.id).toBe('levelup');
    const turn = lane.game.run.turn;
    for (let i = 0; i < 10; i++) many.stepAll();
    expect(lane.game.run.turn).toBe(turn);
    expect(many.waiting).toEqual([lane]);
    many.aiDecides(lane.worldId);
    expect(lane.game.run.pending?.kind).not.toBe('levelup');
    many.setAlerting(false);
    for (let i = 0; i < 300; i++) many.stepAll();
    expect(lane.waiting).toBe(null);
    expect(lane.game.run.turn).toBeGreaterThan(turn);
  });

  it('keeps at most three live, any number listed, and remembers which are live', () => {
    const { kv, many } = setup();
    many.setAlerting(false);
    const ids = Array.from({ length: 5 }, (_, i) => many.create(100 + i).id);
    for (const id of ids) { many.quickHero(id); many.pin(id); }
    expect(MAX_LANES).toBe(3);
    expect(many.lanes.length).toBe(3);
    expect(many.store.worlds().length).toBe(5);
    many.setRunning(ids[0], true);
    for (let i = 0; i < 20; i++) many.stepAll();
    many.setRunning(ids[0], false);
    const turn = many.lanes[0].game.run.turn;
    const again = new ManyWorlds(new Store(kv), kv, true);
    again.load();
    expect(again.lanes.map((l) => l.worldId)).toEqual(ids.slice(0, 3));
    expect(again.lanes[0].game.run.turn).toBe(turn);
    expect(again.lanes.every((l) => !l.running)).toBe(true);
    // Off the live view, the hero stays where they were.
    again.remove(ids[0]);
    expect(worldState(again.store.world(ids[0])!, again.store)).toBe('going');
    expect(again.pin(ids[0])!.game.run.turn).toBe(turn);
  });

  it('gives a world one hero: once they fall, the world is over and cannot go live again', () => {
    const { many } = setup();
    many.setAlerting(false);
    const lane = live(many, 7);
    many.setRunning(lane.worldId, true);
    for (let i = 0; i < 20000 && !lane.game.run.over; i++) many.step(lane);
    expect(lane.game.run.over).toBe(true);
    expect(lane.running).toBe(false);
    const w = many.store.world(lane.worldId)!;
    expect(['fallen', 'won']).toContain(worldState(w, many.store));
    many.remove(lane.worldId);
    expect(many.pin(lane.worldId)).toBe(null);
    many.forget(lane.worldId);
    expect(many.store.worlds()).toEqual([]);
  });
});
