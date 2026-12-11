import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { fallenItems, fallenLeft, RESCUE } from '../engine/rescue.ts';
import { whereIs, type RosterHero } from '../engine/roster.ts';
import { openToVisitors, portalDepth } from '../engine/portal.ts';
import { createWorld } from '../engine/world.ts';
import { T_FLOOR, type Item, type Monster } from '../engine/types.ts';

type Inner = {
  enterFloor(d: number, via?: string): void;
  die(cause: string): void;
  leaveFloor(): void;
  loot(m: Monster): boolean;
  kill(m: Monster): void;
};
const inner = (g: Game) => g as unknown as Inner;
const enter = (g: Game, depth: number) => inner(g).enterFloor(depth);

/** A hero on floor `depth` who carries a sword, armour, a potion and some gold, then falls there. */
function fallOn(seed: number, depth = 3): Game {
  const g = Game.start(createWorld(seed));
  g.run.turn = 50;
  enter(g, 2);
  inner(g).leaveFloor();
  enter(g, depth);
  const p = g.run.player;
  p.heroId = 'h-fallen';
  p.name = 'Ines';
  p.gold = 37;
  const sword: Item = { ...structuredClone(g.run.items.find((fi) => fi.item.kind === 'weapon')?.item ?? anyItem(g)), id: 9001, depot: 'd1' };
  p.weapon = sword;
  p.inventory = [{ ...anyItem(g), id: 9002 }];
  // Fall in the middle of the floor, away from the stairs.
  const f = g.run.floor;
  const room = f.rooms[Math.floor(f.rooms.length / 2)];
  for (let y = room.y; y < room.y + room.h; y++)
    for (let x = room.x; x < room.x + room.w; x++)
      if (f.tiles[y * f.w + x] === T_FLOOR && !(x === f.start.x && y === f.start.y)) Object.assign(p, { x, y });
  inner(g).die('a rat');
  return g;
}

function anyItem(g: Game): Item {
  for (let d = 1; d < 8; d++) {
    const it = g.run.items[0]?.item;
    if (it) return structuredClone(it);
    enter(g, g.run.depth + 1);
  }
  throw new Error('no item');
}

describe('fallen heroes leave their things (bet 030)', () => {
  it('everything the hero carried, and their gold, drops where they fell, tagged with their name', () => {
    const g = fallOn(5);
    const p = g.run.player;
    const pile = fallenItems(g.run);
    expect(pile.length).toBe(3);
    for (const fi of pile) {
      expect(fi.item.fallen).toBe('Ines');
      expect(fi).toMatchObject({ x: p.x, y: p.y });
      // Bet 029: what came from the depot is the world's now.
      expect(fi.item.depot).toBeUndefined();
    }
    expect(pile.find((fi) => fi.item.kind === 'gold')!.item.amount).toBe(37);
    // The grave keeps only the epitaph: the things are on the floor.
    expect(g.world.graves.at(-1)!.item).toBeNull();
    expect(g.run.log.some((l) => /Ines’s things lie where they fell/.test(l.text))).toBe(true);
  });

  it('a new hero rejoins on floor 1 with the floors as they were, and finds the pile on the fall floor', () => {
    const g = fallOn(7, 3);
    const at = { x: g.run.player.x, y: g.run.player.y };
    const r = Game.rejoin(g.world, g.run)!;
    expect(r).toBeTruthy();
    expect(r.run.depth).toBe(1);
    expect(r.run.turn).toBe(0);
    expect(r.run.over).toBe(false);
    expect(r.run.recover).toEqual({ name: 'Ines', depth: 3, heroId: 'h-fallen' });
    expect(r.run.player.inventory.some((i) => i.fallen)).toBe(false);
    expect(fallenLeft(r.run)).toBe(3);
    expect(r.events.some((e) => e.type === 'story' && e.lines.some((l) => /Ines fell on floor 3/.test(l)))).toBe(true);
    // Floor 2 comes back as left; floor 3 holds the pile where Ines fell.
    r.run.turn = 1;
    inner(r).leaveFloor();
    enter(r, 2);
    inner(r).leaveFloor();
    enter(r, 3);
    const pile = fallenItems(r.run).concat();
    const carried = r.run.monsters.flatMap((m) => m.loot ?? []).filter((i) => i.fallen);
    expect(pile.length + carried.length).toBe(3);
    for (const fi of pile) expect(fi).toMatchObject(at);
    expect(r.run.log.some((l) => /Ines fell somewhere on this floor/.test(l.text))).toBe(true);
    // Walking onto the pile picks the things up, and says whose they were.
    if (pile.length) {
      r.run.monsters = [];
      Object.assign(r.run.player, at);
      r.act({ type: 'pickup' });
      expect(r.run.log.some((l) => /You take up Ines’s/.test(l.text))).toBe(true);
      expect(r.run.player.inventory.some((i) => i.fallen)).toBe(false);
    }
  });

  it('only a run whose hero fell can be rejoined', () => {
    const g = Game.start(createWorld(3));
    expect(Game.rejoin(g.world, g.run)).toBeNull();
    g.run.over = true;
    g.run.won = true;
    expect(Game.rejoin(g.world, g.run)).toBeNull();
  });

  it('a world whose hero left through the portal can be rejoined, with no pile; a hero walking back in is refused while the new one is there', () => {
    const home = Game.start(createWorld(11));
    enter(home, portalDepth(home.world)!);
    Object.assign(home.run.player, home.run.floor.portal);
    home.run.turn = 40;
    const away = createWorld(12);
    const there = home.crossPortal(away, null)!;
    expect(home.run.left).toBeTruthy();
    const r = Game.rejoin(home.world, home.run)!;
    expect(r).toBeTruthy();
    expect(r.run.depth).toBe(1);
    expect(r.run.turn).toBe(0);
    expect(r.run.recover).toEqual({ name: home.run.left!.name, depth: home.run.depth, left: true });
    expect(r.run.visited?.[portalDepth(home.world)!]).toBeTruthy();
    expect(fallenLeft(r.run)).toBe(0);
    // The hero who left is not fallen, and the world is held: no visitor, not even them.
    expect(openToVisitors(r.world, r.run)).toBe(false);
    expect(openToVisitors(r.world, home.run)).toBe(true); // the left run itself is still open until replaced
    // Once the new hero has fallen, the first hero can walk back in and nothing breaks.
    r.run.turn = 9;
    expect(openToVisitors(r.world, r.run)).toBe(false);
    inner(r).die('a rat');
    expect(openToVisitors(r.world, r.run)).toBe(true);
    inner(there).enterFloor(portalDepth(there.world)!);
    Object.assign(there.run.player, there.run.floor.portal);
    const back = there.crossPortal(r.world, r.run)!;
    expect(back).toBeTruthy();
    expect(back.run.player.name).toBe(home.run.left!.name);
    expect(back.run.over).toBe(false);
  });

  it('the fallen hero stays fallen on the roster after another hero rejoins', () => {
    const g = fallOn(9);
    const r = Game.rejoin(g.world, g.run)!;
    r.run.player.heroId = 'h-rescuer';
    const fallen: RosterHero = { id: 'h-fallen', name: 'Ines', character: 'fighter', created: 0 };
    expect(whereIs(fallen, [g.world], () => r.run).state).toBe('fell');
  });
});

describe('looters (bet 030)', () => {
  it('some rats and goblins are looters, the same every time, never bosses or archers', () => {
    let looters = 0;
    let fits = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const g = Game.start(createWorld(seed));
      for (let d = 2; d <= 4; d++) {
        enter(g, d);
        for (const m of g.run.monsters) {
          if (m.looter) {
            looters++;
            expect(RESCUE.kinds).toContain(m.kind);
            expect(m.boss || m.archer || m.hunter).toBeFalsy();
          }
          if (RESCUE.kinds.includes(m.kind) && !m.boss && !m.archer) fits++;
        }
      }
    }
    expect(looters).toBeGreaterThan(0);
    expect(looters / fits).toBeGreaterThan(RESCUE.share * 0.5);
    expect(looters / fits).toBeLessThan(RESCUE.share * 1.6);
  });

  it('a looter walks to a fallen hero\'s things, picks them up and drops them all when it dies', () => {
    const g = fallOn(11);
    const pile = fallenItems(g.run);
    const spot = { x: pile[0].x, y: pile[0].y };
    const r = Game.rejoin(g.world, g.run)!;
    r.run.turn = 1;
    inner(r).leaveFloor();
    enter(r, 3);
    // Keep the hero far away, and one looter a few steps from the pile.
    const m = r.run.monsters.find((x) => !x.boss) ?? r.run.monsters[0];
    r.run.monsters = [m];
    m.looter = true;
    m.aware = false;
    m.loot = [];
    const f = r.run.floor;
    const open: { x: number; y: number }[] = [];
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (Math.max(Math.abs(x - spot.x), Math.abs(y - spot.y)) === 3 && f.tiles[y * f.w + x] === T_FLOOR && !r.monsterAt(x, y)) open.push({ x, y });
    if (!open.length) return;
    Object.assign(m, open[0]);
    for (let i = 0; i < 30 && fallenItems(r.run).length; i++) inner(r).loot(m);
    expect(fallenItems(r.run).length).toBe(0);
    expect(m.loot!.filter((i) => i.fallen).length).toBe(Math.min(3, RESCUE.carry));
    expect(fallenLeft(r.run)).toBe(3);
    // Killing it spills everything back onto the floor, still Ines's.
    inner(r).kill(m);
    expect(fallenItems(r.run).length).toBe(3);
    expect(fallenLeft(r.run)).toBe(3);
  });

  it('a looter with room grabs what it stands on; a full one leaves it', () => {
    const g = Game.start(createWorld(2));
    enter(g, 2);
    const fi = g.run.items[0];
    const m = { ...g.run.monsters[0], x: fi.x, y: fi.y, looter: true, loot: [] as Item[] };
    g.run.monsters = [m];
    expect(inner(g).loot(m)).toBe(true);
    expect(m.loot).toHaveLength(1);
    expect(g.run.items.includes(fi)).toBe(false);
  });
});

describe('sending a hero into a fallen world (bet 030 slice 2)', () => {
  it('rejoin gives the world a fresh run that waits for its Hero step; the fallen hero stays fallen', async () => {
    const { memoryKV, Store } = await import('../engine/world.ts');
    const { ManyWorlds, worldState } = await import('../ui/many-worlds.ts');
    const kv = memoryKV();
    const many = new ManyWorlds(new Store(kv), kv, true, () => 0);
    const id = many.create(21).id;
    expect(many.rejoin(id)).toBe(false); // nobody has fallen yet
    many.quickHero(id);
    const world = many.store.world(id)!;
    const g = new Game(world, many.store.run(id)!, true);
    g.run.turn = 10;
    const fallenId = g.run.player.heroId;
    inner(g).die('a rat');
    many.store.saveWorld(g.world);
    many.store.saveRun(g.run);
    expect(worldState(many.store.world(id)!, many.store)).toBe('fallen');
    expect(many.rejoin(id)).toBe(true);
    const run = many.store.run(id)!;
    expect(run.turn).toBe(0);
    expect(run.recover?.heroId).toBe(fallenId);
    expect(worldState(many.store.world(id)!, many.store)).toBe('new');
    const fallen = many.heroes().find((h) => h.hero.id === fallenId)!;
    expect(fallen.where.state).toBe('fell');
    expect(many.freeHeroes(id).some((h) => h.id === fallenId)).toBe(false);
  });

  it('a world whose hero left through its portal offers Send a hero, and rejoin works; offers() still counts it as not ended', async () => {
    const { memoryKV, Store } = await import('../engine/world.ts');
    const { ManyWorlds, worldState } = await import('../ui/many-worlds.ts');
    const kv = memoryKV();
    const many = new ManyWorlds(new Store(kv), kv, true, () => 0);
    const id = many.create(21).id;
    many.quickHero(id);
    const g = new Game(many.store.world(id)!, many.store.run(id)!, true);
    g.run.turn = 10;
    const name = g.run.player.name;
    g.run.over = true;
    g.run.left = { to: 'w-else', toName: 'Elsewhere', name };
    many.store.saveRun(g.run);
    expect(worldState(many.store.world(id)!, many.store)).toBe('left');
    const offer = many.offers()[0];
    many.pool.take(offer.id, id);
    many.offers();
    expect(many.pool.follows(id)).toBe(true); // a left world has not ended
    expect(many.rejoin(id)).toBe(true);
    const run = many.store.run(id)!;
    expect(run.turn).toBe(0);
    expect(run.left).toBeUndefined();
    expect(run.recover).toMatchObject({ name, left: true });
    expect(worldState(many.store.world(id)!, many.store)).toBe('new');
  });
});
