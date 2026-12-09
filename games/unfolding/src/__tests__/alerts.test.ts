import { describe, expect, it } from 'vitest';
import { memoryKV, Store } from '../engine/world.ts';
import { ManyWorlds } from '../ui/many-worlds.ts';
import { AlertBook, checkAlerts, DEFAULT_ALERTS, newMemo, type Alerts } from '../ui/alerts.ts';

function setup() {
  const kv = memoryKV();
  let t = 0;
  const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
  return { kv, many };
}

function only(on: Partial<Alerts['on']>, hpPct = 0.25): Alerts {
  return { on: { lowhp: 'off', levelup: 'off', shrine: 'off', shop: 'off', boss: 'off', room: 'off', rare: 'off', quest: 'off', portal: 'off', ...on }, hpPct };
}

function hero(many: ManyWorlds, seed: number) {
  const id = many.create(seed).id;
  many.quickHero(id);
  return many.pin(id)!;
}

describe('alerts (bet 007)', () => {
  it('copies the defaults into a world when its hero is approved; later defaults leave it alone', () => {
    const { kv, many } = setup();
    many.book.setDefaults(only({ shop: 'pause' }));
    const lane = hero(many, 3);
    expect(many.alertsOf(lane.worldId).on.shop).toBe('pause');
    many.book.setDefaults(only({ shop: 'off' }));
    expect(new AlertBook(kv).of(lane.worldId).on.shop).toBe('pause');
    many.forget(lane.worldId);
    expect(many.book.has(lane.worldId)).toBe(false);
  });

  it('fires low health once when HP crosses the line, again only after it climbs back', () => {
    const { many } = setup();
    const lane = hero(many, 4);
    const g = lane.game;
    const a = only({ lowhp: 'pause' }, 0.5);
    const memo = newMemo();
    const max = g.stats.maxHp;
    g.run.player.hp = max;
    expect(checkAlerts(g, a, memo)).toBe(null);
    g.run.player.hp = Math.floor(max * 0.3);
    expect(checkAlerts(g, a, memo)?.id).toBe('lowhp');
    expect(checkAlerts(g, a, memo)).toBe(null);
    g.run.player.hp = max;
    expect(checkAlerts(g, a, memo)).toBe(null);
    g.run.player.hp = 1;
    expect(checkAlerts(g, a, memo)).toMatchObject({ id: 'lowhp', response: 'pause' });
  });

  it('a Pause stops the world until you let it carry on; a Flag lights the card and keeps going', () => {
    const { many } = setup();
    const lane = hero(many, 6);
    many.book.set(lane.worldId, only({ lowhp: 'pause' }, 0.5));
    many.setRunning(lane.worldId, true);
    lane.game.run.player.hp = 1;
    many.stepAll();
    expect(lane.waiting?.id).toBe('lowhp');
    const turn = lane.game.run.turn;
    for (let i = 0; i < 5; i++) many.stepAll();
    expect(lane.game.run.turn).toBe(turn);
    many.aiDecides(lane.worldId);
    expect(lane.waiting).toBe(null);
    for (let i = 0; i < 5; i++) many.stepAll();
    expect(lane.game.run.turn).toBeGreaterThan(turn);

    const b = hero(many, 8);
    many.book.set(b.worldId, only({ lowhp: 'flag' }, 0.5));
    many.setRunning(b.worldId, true);
    b.game.run.player.hp = 1;
    many.stepAll();
    expect(b.waiting).toBe(null);
    expect(b.flag?.id).toBe('lowhp');
    expect(b.game.run.turn).toBeGreaterThan(0);
  });

  it('flags a shop the first time its merchant comes into sight on a floor', () => {
    const { many } = setup();
    many.book.setDefaults(only({ shop: 'pause' }));
    const lane = hero(many, 154); // a world with Commerce
    many.setRunning(lane.worldId, true);
    for (let i = 0; i < 3000 && !lane.waiting && !lane.game.run.over; i++) many.step(lane);
    expect(lane.waiting).toMatchObject({ id: 'shop', detail: 'a shop on floor 1' });
    many.aiDecides(lane.worldId);
    for (let i = 0; i < 50; i++) many.step(lane);
    expect(lane.waiting).toBe(null); // once per floor
  });

  it('calls out a boss and a rare item once each when first seen, and a special room once per floor', () => {
    const { many } = setup();
    const lane = hero(many, 12);
    const g = lane.game;
    const a = only({ boss: 'pause', rare: 'flag', room: 'flag' });
    const memo = newMemo();
    const p = g.run.player;
    const m = g.run.monsters[0] ?? null;
    expect(m).not.toBe(null);
    m!.boss = true;
    m!.x = p.x;
    m!.y = p.y; // stand-in position: on the hero's own tile, always in sight
    g.refreshVision();
    expect(checkAlerts(g, a, memo)).toMatchObject({ id: 'boss', response: 'pause' });
    expect(checkAlerts(g, a, memo)).toBe(null);
    m!.boss = false;
    const fi = g.run.items[0];
    expect(fi).toBeTruthy();
    fi.item.rare = true;
    fi.x = p.x;
    fi.y = p.y;
    expect(checkAlerts(g, a, memo)).toMatchObject({ id: 'rare', response: 'flag' });
    expect(checkAlerts(g, a, memo)).toBe(null);
    g.run.floor.special = { kind: 'armoury', room: { x: p.x - 1, y: p.y - 1, w: 3, h: 3 }, found: true };
    expect(checkAlerts(g, a, memo)).toMatchObject({ id: 'room', detail: `an armoury on floor ${g.run.depth}` });
    expect(checkAlerts(g, a, memo)).toBe(null);
  });

  it('"Wait for my calls" off silences every alert', () => {
    const { many } = setup();
    const lane = hero(many, 9);
    many.book.set(lane.worldId, only({ lowhp: 'pause' }, 0.5));
    many.setAlerting(false);
    many.setRunning(lane.worldId, true);
    lane.game.run.player.hp = 1;
    many.stepAll();
    expect(lane.waiting).toBe(null);
    expect(lane.game.run.turn).toBeGreaterThan(0);
  });

  it('defaults pause at low health and decisions, flag shops', () => {
    expect(DEFAULT_ALERTS.on).toMatchObject({ lowhp: 'pause', levelup: 'pause', shrine: 'pause', shop: 'flag' });
    expect(new AlertBook(memoryKV()).of('nope')).toEqual(DEFAULT_ALERTS);
  });
});

describe('alert presets (Phil, 2026-12-09)', () => {
  it('three distinct presets; Balanced is the default; a hand change makes it custom', async () => {
    const { ALERT_PRESETS, alertPresetOf } = await import('../ui/alerts.ts');
    expect(ALERT_PRESETS.map((p) => p.id)).toEqual(['handson', 'balanced', 'handsoff']);
    for (const p of ALERT_PRESETS) expect(alertPresetOf(p.alerts)).toBe(p.id);
    expect(alertPresetOf(DEFAULT_ALERTS)).toBe('balanced');
    expect(alertPresetOf({ ...DEFAULT_ALERTS, on: { ...DEFAULT_ALERTS.on, shop: 'pause' } })).toBe(null);
    // Hands-off keeps a world running: nothing but very low health pauses it.
    const off = ALERT_PRESETS.find((p) => p.id === 'handsoff')!.alerts;
    expect(Object.entries(off.on).filter(([, r]) => r === 'pause').map(([id]) => id)).toEqual(['lowhp']);
  });
});

describe('quest alert (bet 014)', () => {
  it('calls once on reaching the quest floor and once when the relic comes into sight', () => {
    const { many } = setup();
    const id = many.create(5, { almanac: 'goal:relic' }).id;
    many.quickHero(id);
    const g = many.pin(id)!.game;
    const a = only({ quest: 'pause' });
    const memo = newMemo();
    expect(checkAlerts(g, a, memo)).toBe(null);
    g.run.depth = g.world.heart!;
    const hit = checkAlerts(g, a, memo);
    expect(hit?.id).toBe('quest');
    expect(hit?.detail).toMatch(/^the quest floor: Recover /);
    expect(checkAlerts(g, a, memo)).toBe(null);
    g.run.floor.relic = { x: 1, y: 1 };
    g.run.floor.relicSeen = true;
    expect(checkAlerts(g, a, memo)?.detail).toMatch(/^the relic in sight: /);
    expect(checkAlerts(g, a, memo)).toBe(null);
  });
});
