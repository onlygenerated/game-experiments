import { describe, expect, it } from 'vitest';
import { BALANCE as B } from '../engine/balance.ts';
import { Game } from '../engine/game.ts';
import { floorLogFrom } from '../engine/game.ts';
import { createWorld } from '../engine/world.ts';
import { floorLogText } from '../copy/floor-log-text.ts';
import { floorLogHTML, trailHTML } from '../ui/world-view.ts';

/** Jump straight to a floor (tests only). */
const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);
const kill = (g: Game, m: unknown) => (g as unknown as { kill(m: unknown): void }).kill(m);

describe('floor log (I-25)', () => {
  it('knows a floor once reached, with its type, and nothing deeper', () => {
    const g = Game.start(createWorld(31));
    const log = g.world.floorLog!;
    expect(Object.keys(log)).toEqual(['1']);
    expect(log[1].type).toBe(g.run.floor.type);
    enter(g, 2);
    expect(Object.keys(log).sort()).toEqual(['1', '2']);
    expect(log[2].type).toBe(g.run.floor.type);
  });

  it('names a boss only once sighted, and marks it slain', () => {
    const g = Game.start(createWorld(11, { almanac: 'family:rat' }));
    const E = B.bosses.every;
    enter(g, E);
    const boss = g.run.monsters.find((m) => m.boss)!;
    // Arriving on a boss floor isn't seeing the boss.
    if (!g.isVisible(boss.x, boss.y)) expect(g.world.floorLog![E].boss).toBeUndefined();
    g.run.player.x = boss.x - 1 >= 0 ? boss.x - 1 : boss.x + 1;
    g.run.player.y = boss.y;
    g.refreshVision();
    expect(g.world.floorLog![E].boss).toBe('seen');
    kill(g, boss);
    expect(g.world.floorLog![E].boss).toBe('slain');
  });

  it('a shop goes in once in sight', () => {
    let g: Game | null = null;
    // Find a floor with a shop.
    for (let seed = 1; seed < 40 && !g; seed++) {
      const t = Game.start(createWorld(seed));
      for (let d = 1; d <= 4; d++) {
        if (d > 1) enter(t, d);
        if (t.run.floor.merchant) { g = t; break; }
      }
    }
    expect(g).not.toBeNull();
    const f = g!.run.floor;
    const note = g!.world.floorLog![g!.run.depth];
    const pos = f.merchant!.pos;
    if (!g!.isVisible(pos.x, pos.y)) expect(note.shop).toBeUndefined();
    g!.run.player.x = pos.x;
    g!.run.player.y = pos.y;
    g!.refreshVision();
    expect(note.shop).toBe(true);
  });

  it('reads as one line per floor, in Phil\'s shape', () => {
    expect(floorLogText(3, { type: 'maze', shop: true, room: 'larder', boss: 'seen' })).toBe('3: Maze. shop, larder, boss');
    expect(floorLogText(4, { type: 'caverns', room: 'den', portal: true })).toBe('4: Caverns. den, portal');
    expect(floorLogText(2, { type: 'rooms', boss: 'slain' })).toBe('2: Rooms and corridors. boss slain');
    expect(floorLogText(1, {})).toBe('1: nothing of note');
  });

  it('lists floors in order on the page and marks the hero\'s floor', () => {
    const w = createWorld(5);
    w.floorLog = { 10: { type: 'maze' }, 2: { type: 'rooms', shop: true }, 1: {} };
    const html = floorLogHTML(w, 2);
    const order = [...html.matchAll(/class="fl-n">(\d+)</g)].map((m) => m[1]);
    expect(order).toEqual(['1', '2', '10']);
    expect(html).toContain('hero here');
    expect(floorLogHTML(createWorld(6))).toContain('No floors reached yet.');
  });

  it('rebuilds the log from a run saved before it existed', () => {
    const g = Game.start(createWorld(31));
    (g as unknown as { leaveFloor(): void }).leaveFloor();
    enter(g, 2);
    g.run.floor.portalSeen = true;
    const log = floorLogFrom(g.run);
    expect(Object.keys(log).sort()).toEqual(['1', '2']);
    expect(log[2].portal).toBe(true);
    // A game opened on such a run fills the log in.
    const w = structuredClone(g.world);
    delete w.floorLog;
    g.run.turn = 5;
    const back = new Game(w, structuredClone(g.run));
    expect(Object.keys(back.world.floorLog!).sort()).toEqual(['1', '2']);
  });
});

describe('landmark trail (B-25)', () => {
  it('fills as the hero walks up to landmarks, newest last, and one crumb per stop', () => {
    const g = Game.start(createWorld(31));
    g.run.turn = 1;
    const s = g.run.floor.stairs;
    g.run.player.x = s.x;
    g.run.player.y = s.y;
    g.refreshVision();
    g.refreshVision();
    expect(g.world.trail).toEqual([{ depth: 1, kind: 'stairs' }]);
    expect(trailHTML(g.world)).toContain('stairs, floor 1');
  });
});
