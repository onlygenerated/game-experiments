import { describe, expect, it } from 'vitest';
import { memoryKV, Store } from '../engine/world.ts';
import { ManyWorlds, MAX_LANES } from '../ui/many-worlds.ts';

function setup() {
  const kv = memoryKV();
  let t = 0;
  const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
  return { kv, many };
}

describe('many worlds (bet 006)', () => {
  it('plays only the worlds that are running, each on its own', () => {
    const { many } = setup();
    const a = many.addNew(11)!;
    const b = many.addNew(22)!;
    expect(a.game.run.player.character).toBeTruthy();
    many.setRunning(a.worldId, true);
    for (let i = 0; i < 50; i++) many.stepAll();
    expect(a.game.run.turn).toBeGreaterThan(0);
    expect(b.game.run.turn).toBe(0);
    expect(a.stats.samples.length).toBeGreaterThan(0);
  });

  it('leaves a world alone while you look in on it', () => {
    const { many } = setup();
    const a = many.addNew(31)!;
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
    const lane = many.addNew(5)!;
    many.setRunning(lane.worldId, true);
    for (let i = 0; i < 20000 && !lane.waiting && !lane.game.run.over; i++) many.stepAll();
    expect(lane.waiting).toBe('levelup');
    const turn = lane.game.run.turn;
    for (let i = 0; i < 10; i++) many.stepAll();
    expect(lane.game.run.turn).toBe(turn);
    expect(many.waiting).toEqual([lane]);
    many.aiDecides(lane.worldId);
    expect(lane.game.run.pending?.kind).not.toBe('levelup');
    many.setAsks({ levelup: false, shrine: false, schism: false });
    for (let i = 0; i < 300; i++) many.stepAll();
    expect(lane.waiting).toBe(null);
    expect(lane.game.run.turn).toBeGreaterThan(turn);
  });

  it('caps the dashboard and remembers its worlds', () => {
    const { kv, many } = setup();
    for (let i = 0; i < MAX_LANES + 2; i++) many.addNew(100 + i);
    expect(many.lanes.length).toBe(MAX_LANES);
    many.setRunning(many.lanes[0].worldId, true);
    for (let i = 0; i < 20; i++) many.stepAll();
    many.setRunning(many.lanes[0].worldId, false);
    const turn = many.lanes[0].game.run.turn;
    const again = new ManyWorlds(new Store(kv), kv, true);
    again.load();
    expect(again.lanes.map((l) => l.worldId)).toEqual(many.lanes.map((l) => l.worldId));
    expect(again.lanes[0].game.run.turn).toBe(turn);
    expect(again.lanes.every((l) => !l.running)).toBe(true);
  });

  it('sends the next heir with the same character once a hero falls', () => {
    const { many } = setup();
    many.setAsks({ levelup: false, shrine: false, schism: false });
    const lane = many.addNew(7)!;
    const ch = lane.game.run.player.character;
    many.setRunning(lane.worldId, true);
    for (let i = 0; i < 20000 && !lane.game.run.over; i++) many.step(lane);
    expect(lane.game.run.over).toBe(true);
    expect(lane.running).toBe(false);
    const gen = lane.game.run.gen;
    const first = many.tally(lane);
    expect(first.heirs).toBe(1);
    expect(first.kills).toBe(lane.game.run.player.kills);
    expect(first.xp).toBeGreaterThan(0);
    many.nextHeir(lane.worldId);
    expect(many.tally(lane)).toEqual(first); // banked once, new heir adds nothing yet
    for (let i = 0; i < 200; i++) many.step(lane);
    expect(many.tally(lane).turns).toBe(first.turns + lane.game.run.turn);
    expect(many.total().kills).toBe(many.tally(lane).kills);
    expect(lane.game.run.gen).toBe(gen + 1);
    expect(lane.game.run.player.character).toBe(ch);
    expect(lane.game.run.over).toBe(false);
  });
});
