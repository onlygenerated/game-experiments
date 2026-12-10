import { describe, expect, it } from 'vitest';
import { BALANCE as B } from '../engine/balance.ts';
import { Game, type GameEvent } from '../engine/game.ts';
import { openToVisitors, portalDepth } from '../engine/portal.ts';
import { createWorld } from '../engine/world.ts';

/** Jump straight to a floor (tests only). */
const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);
const portals = (g: Game) => g.events.filter((e): e is Extract<GameEvent, { type: 'portal' }> => e.type === 'portal');

/** A hero standing in their world's portal. */
function atPortal(seed: number, almanac?: string): Game {
  const g = Game.start(createWorld(seed, almanac ? { almanac } : {}));
  enter(g, portalDepth(g.world)!);
  Object.assign(g.run.player, g.run.floor.portal);
  g.run.turn = 40;
  return g;
}

describe('portals (bet 005)', () => {
  it('every world of variables has one portal floor, above its last floor, the same every time', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const w = createWorld(seed);
      const d = portalDepth(w)!;
      expect(d).toBe(portalDepth(createWorld(seed)));
      expect(d).toBeGreaterThanOrEqual(B.portals.depth[0]);
      expect(d).toBeLessThanOrEqual(B.portals.depth[1]);
      expect(d).toBeLessThan(w.heart!);
    }
  });

  it('the portal stands on its floor only, on an open tile away from the stairs, and is news when seen', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = Game.start(createWorld(seed));
      const d = portalDepth(g.world)!;
      enter(g, d - 1);
      expect(g.run.floor.portal).toBeFalsy();
      g.events = [];
      enter(g, d);
      const f = g.run.floor;
      const p = f.portal!;
      expect(p).toBeTruthy();
      expect(p).not.toEqual(f.stairs);
      expect(p).not.toEqual(f.start);
      expect(g.monsterAt(p.x, p.y)).toBeUndefined();
      expect(g.run.log.some((l) => /portal stands/.test(l.text))).toBe(true);
      // Walk the hero next to it: it comes into sight once.
      Object.assign(g.run.player, p);
      g.refreshVision();
      g.refreshVision();
      expect(portals(g).filter((e) => e.step === 'seen')).toHaveLength(1);
    }
  });

  it('stepping into the portal tells the UI', () => {
    const g = atPortal(4);
    const p = g.run.floor.portal!;
    // Step off and back on.
    const f = g.run.floor;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const [dx, dy] = dirs.find(([dx, dy]) => f.tiles[(p.y + dy) * f.w + p.x + dx] === f.tiles[p.y * f.w + p.x] && !g.monsterAt(p.x + dx, p.y + dy))!;
    Object.assign(g.run.player, { x: p.x + dx, y: p.y + dy });
    g.events = [];
    g.act({ type: 'move', dx: -dx, dy: -dy });
    expect(g.onPortal()).toBe(true);
    expect(portals(g).map((e) => e.step)).toContain('here');
  });

  it('a hero crosses with all they carry to the other world’s portal, and the world they left waits for a visitor', () => {
    const home = atPortal(11);
    const hero = home.run.player;
    hero.gold = 77;
    hero.level = 4;
    const away = createWorld(12);
    expect(openToVisitors(away, null)).toBe(true);
    const there = home.crossPortal(away, null)!;
    expect(there).toBeTruthy();
    // Home: over for this world, but not won or fallen; open to the next visitor.
    expect(home.run.over).toBe(true);
    expect(home.run.won).toBeFalsy();
    expect(home.run.left).toEqual({ to: away.id, toName: away.name, name: hero.name });
    expect(home.world.history).toHaveLength(0);
    expect(openToVisitors(home.world, home.run)).toBe(true);
    // There: the same hero, on the portal floor, standing in its portal.
    const r = there.run;
    expect(r.player.name).toBe(hero.name);
    expect(r.player.gold).toBe(77);
    expect(r.player.level).toBe(4);
    expect(r.player).not.toBe(hero);
    expect(r.depth).toBe(portalDepth(away));
    expect({ x: r.player.x, y: r.player.y }).toEqual(r.floor.portal);
    expect(r.over).toBe(false);
    expect(r.visitor).toEqual({ from: home.world.id, fromName: home.world.name });
    expect(there.events.map((e) => e.type)).toEqual(expect.arrayContaining(['story', 'portal']));
    // Away now has its hero: nobody else can come in.
    expect(openToVisitors(away, r)).toBe(false);
  });

  it('a visitor carries on where a fallen hero left the world, and can win its quest', () => {
    const away = Game.start(createWorld(21, { almanac: 'goal:relic' }));
    away.run.turn = 100;
    enter(away, 2);
    (away as unknown as { die(c: string): void }).die('a test');
    expect(away.run.over).toBe(true);
    expect(openToVisitors(away.world, away.run)).toBe(true);
    const home = atPortal(22);
    const there = home.crossPortal(away.world, away.run)!;
    expect(there.run.depth).toBe(portalDepth(away.world));
    // The floor the fallen hero died on is kept, with their grave.
    expect(there.run.visited?.[2]).toBeTruthy();
    expect(there.world.graves).toHaveLength(1);
    // The quest is the visitor's: take the relic.
    enter(there, there.world.heart!);
    Object.assign(there.run.player, there.run.floor.relic);
    (there as unknown as { enterTile(): number }).enterTile();
    expect(there.run.won).toBe(true);
    expect(there.world.history.at(-1)!.name).toBe(home.run.player.name);
  });

  it('no portal leads into a won world, a world whose hero is on the way down, or back into your own', () => {
    const home = atPortal(31);
    const busy = Game.start(createWorld(32));
    busy.run.turn = 5;
    expect(home.crossPortal(busy.world, busy.run)).toBeNull();
    expect(home.crossPortal(home.world, home.run)).toBeNull();
    const won = createWorld(33);
    won.history.push({ gen: 1, name: 'X', depth: 9, level: 5, turns: 900, cause: 'won', rules: [], won: true });
    expect(openToVisitors(won, null)).toBe(false);
    expect(home.crossPortal(won, null)).toBeNull();
    // Off the portal, nothing happens.
    home.run.player.x = home.run.floor.start.x;
    home.run.player.y = home.run.floor.start.y;
    expect(home.crossPortal(createWorld(34), null)).toBeNull();
    expect(home.run.over).toBe(false);
  });

  it('a hero can come back home the same way', () => {
    const home = atPortal(41);
    const away = createWorld(42);
    const name = home.run.player.name;
    const there = home.crossPortal(away, null)!;
    Object.assign(there.run.player, there.run.floor.portal);
    const back = there.crossPortal(home.world, home.run)!;
    expect(back).toBeTruthy();
    expect(back.run.player.name).toBe(name);
    expect(back.run.depth).toBe(portalDepth(home.world));
    expect(back.run.left).toBeUndefined();
    expect(back.run.visitor).toBeUndefined();
    expect(there.run.left?.to).toBe(home.world.id);
  });
});

describe('portal screen and home (bet 005)', async () => {
  const { memoryKV, Store } = await import('../engine/world.ts');
  const { ManyWorlds, worldState } = await import('../ui/many-worlds.ts');
  const { portalChoices } = await import('../ui/portal-view.ts');

  it('offers only other worlds with no hero; after crossing, home waits and keeps its floors', () => {
    const kv = memoryKV();
    const store = new Store(kv);
    const many = new ManyWorlds(store, kv);
    const home = atPortal(51);
    store.saveWorld(home.world);
    store.saveRun(home.snapshot());
    const empty = many.create(52);
    const ready = many.create(53);
    many.quickHero(ready.id);
    const won = many.create(54);
    won.history.push({ gen: 1, name: 'X', depth: 9, level: 5, turns: 900, cause: 'won', rules: [], won: true });
    store.saveWorld(won);
    const ids = portalChoices(home, store, many).map((c) => c.world.id);
    expect(ids).toEqual([empty.id]);
    const there = home.crossPortal(empty, null)!;
    store.saveRun(home.snapshot());
    store.saveWorld(there.world);
    store.saveRun(there.snapshot());
    expect(worldState(home.world, store)).toBe('left');
    expect(worldState(there.world, store)).toBe('going');
    expect(store.run(home.world.id)?.visited?.[portalDepth(home.world)!]).toBeTruthy();
  });
});

describe('the AI and the Portal alert (bet 005)', async () => {
  const { memoryKV, Store } = await import('../engine/world.ts');
  const { ManyWorlds, CROSS_MARGIN } = await import('../ui/many-worlds.ts');
  const { checkAlerts, newMemo, DEFAULT_ALERTS } = await import('../ui/alerts.ts');
  const { believedFit } = await import('../rules/lore.ts');

  /** A live world whose hero stands next to its portal, and an empty world that suits them much better. */
  function setup(portalAlert: 'pause' | 'flag') {
    const kv = memoryKV();
    const store = new Store(kv);
    let t = 0;
    const many = new ManyWorlds(store, kv, true, () => (t += 100));
    for (let seed = 1; seed < 400; seed++) {
      const home = many.create(seed);
      many.quickHero(home.id);
      const ch = store.run(home.id)!.player.character!;
      // Bet 026: the AI goes by what's known (story hints, learned scales), not the hidden values.
      const here = believedFit(ch, home).score;
      const other = [1000 + seed, 2000 + seed, 3000 + seed].map((s) => createWorld(s)).find((w) => believedFit(ch, w).score >= here + CROSS_MARGIN + 1);
      if (!other) {
        many.forget(home.id);
        continue;
      }
      store.saveWorld(other);
      const lane = many.pin(home.id)!;
      const book = many.alertsOf(home.id);
      many.book.set(home.id, { ...book, on: { ...book.on, portal: portalAlert, levelup: 'off', lowhp: 'off', boss: 'off', quest: 'off' } });
      const g = lane.game;
      enter(g, portalDepth(g.world)!);
      g.run.turn = 50;
      g.run.monsters = [];
      const p = g.run.floor.portal!;
      Object.assign(g.run.player, p);
      g.refreshVision();
      g.run.player.x = g.run.floor.start.x;
      g.run.player.y = g.run.floor.start.y;
      g.refreshVision();
      lane.running = true;
      return { many, store, lane, home, other };
    }
    throw new Error('no pair found');
  }

  it('the Portal alert fires once per floor when the portal comes into sight', () => {
    const g = atPortal(61);
    g.refreshVision();
    const memo = newMemo();
    const hit = checkAlerts(g, DEFAULT_ALERTS, memo);
    expect(hit?.id).toBe('portal');
    expect(hit?.response).toBe('flag');
    expect(checkAlerts(g, DEFAULT_ALERTS, memo)?.id).not.toBe('portal');
  });

  it('on Flag, the AI walks to the portal and crosses into a world that suits its hero better; the live slot follows', () => {
    const { many, store, lane, home, other } = setup('flag');
    const name = lane.game.run.player.name;
    for (let i = 0; i < 400 && lane.worldId === home.id; i++) many.step(lane, true);
    expect(lane.worldId).toBe(other.id);
    expect(lane.game.run.player.name).toBe(name);
    expect(lane.game.run.visitor?.from).toBe(home.id);
    expect(store.run(home.id)?.left?.to).toBe(other.id);
    expect(store.run(other.id)?.player.name).toBe(name);
  });

  it('on Pause, the world stops for you and the AI does not cross', () => {
    const { many, lane, home } = setup('pause');
    for (let i = 0; i < 50; i++) many.step(lane);
    expect(lane.worldId).toBe(home.id);
    expect(lane.waiting?.id).toBe('portal');
    // "Carry on" lets the AI decide: it crosses.
    many.aiDecides(home.id);
    for (let i = 0; i < 400 && lane.worldId === home.id; i++) many.step(lane);
    expect(lane.worldId).not.toBe(home.id);
  });

  it('the AI stays when no world suits the hero clearly better', () => {
    const kv = memoryKV();
    const store = new Store(kv);
    const many = new ManyWorlds(store, kv, true);
    const home = many.create(5);
    many.quickHero(home.id);
    const g = many.pin(home.id)!.game;
    store.saveWorld(createWorld(5));
    expect(many.bestCrossing(g)).toBeNull();
  });
});
