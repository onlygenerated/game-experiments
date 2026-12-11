import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { openToVisitors, portalDepth } from '../engine/portal.ts';
import { memoryKV, Store } from '../engine/world.ts';
import { ManyWorlds, worldState } from '../ui/many-worlds.ts';

const inner = (g: Game) => g as unknown as { enterFloor(d: number): void; die(cause: string): void };
const enter = (g: Game, depth: number) => inner(g).enterFloor(depth);

/** World X's roster hero walks through X's portal into world Y. Both saved; X is left. */
function crossed() {
  const kv = memoryKV();
  const store = new Store(kv);
  let t = 0;
  const many = new ManyWorlds(store, kv, true, () => (t += 100));
  many.loadRoster();
  const x = many.create(61);
  const y = many.create(62);
  many.quickHero(x.id);
  const home = new Game(store.world(x.id)!, store.run(x.id)!);
  enter(home, portalDepth(home.world)!);
  Object.assign(home.run.player, home.run.floor.portal);
  home.run.turn = 40;
  const there = home.crossPortal(store.world(y.id)!, null)!;
  store.saveWorld(home.world);
  store.saveRun(home.snapshot());
  store.saveWorld(there.world);
  store.saveRun(there.snapshot());
  return { many, store, x, y, home, there, leaver: home.run.player };
}

describe('a world whose hero left through its portal takes another hero (B-19)', () => {
  it('Game.rejoin starts a new run from floor 1, floors as left, with nothing to recover', () => {
    const { home } = crossed();
    const left = home.snapshot();
    const g = Game.rejoin(home.world, left)!;
    expect(g).not.toBeNull();
    expect(g.run.depth).toBe(1);
    expect(g.run.turn).toBe(0);
    expect(g.run.over).toBe(false);
    expect(g.run.recover).toBeUndefined();
    expect(g.run.visited?.[portalDepth(home.world)!]).toBeTruthy();
    expect(g.run.log.some((l) => /stepped through the portal/.test(l.text))).toBe(true);
  });

  it('home sends a free hero in; the one who left stays out in the other world', () => {
    const { many, store, x, y, leaver } = crossed();
    expect(worldState(store.world(x.id)!, store)).toBe('left');
    expect(many.rejoin(x.id)).toBe(true);
    expect(worldState(store.world(x.id)!, store)).toBe('new');
    // The hero who left is still on the way down in Y, not free and not fallen.
    const at = many.heroes().find((h) => h.hero.id === leaver.heroId)!;
    expect(at.where).toMatchObject({ state: 'out', worldId: y.id });
    // A free starter can be sent in, and the world plays again.
    const free = many.freeHeroes(x.id);
    expect(free.length).toBeGreaterThan(0);
  });
  it('a sent hero holds the world, even before setting off; once they fall, the first hero can walk back in', () => {
    const { home, there } = crossed();
    const left = home.snapshot();
    expect(openToVisitors(home.world, left)).toBe(true); // left and waiting: open to a visitor
    const r = Game.rejoin(home.world, left)!;
    expect(r.run.turn).toBe(0);
    expect(openToVisitors(r.world, r.run)).toBe(false); // held before setting off
    r.run.turn = 9;
    expect(openToVisitors(r.world, r.run)).toBe(false);
    inner(r).die('a rat');
    expect(openToVisitors(r.world, r.run)).toBe(true);
    enter(there, portalDepth(there.world)!);
    Object.assign(there.run.player, there.run.floor.portal);
    const back = there.crossPortal(r.world, r.run)!;
    expect(back).toBeTruthy();
    expect(back.run.player.name).toBe(home.run.player.name);
    expect(back.run.over).toBe(false);
  });

  it('a left world has not ended: the pool still follows it', () => {
    const { many, x } = crossed();
    many.pool.take(many.offers()[0].id, x.id); // as if x came from an offer
    many.offers(); // a world that ended would leave the pool here
    expect(many.pool.follows(x.id)).toBe(true);
  });
});
