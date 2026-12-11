import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { portalDepth } from '../engine/portal.ts';
import { memoryKV, Store } from '../engine/world.ts';
import { ManyWorlds, worldState } from '../ui/many-worlds.ts';

const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);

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
});
