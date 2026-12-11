import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { DEPOT, returnToDepot, takeFromDepot, takenOn, takesLeft } from '../engine/depot.ts';
import { assignHero, haulOf, unassignHero } from '../engine/roster.ts';
import { memoryKV, Store } from '../engine/world.ts';
import { ManyWorlds } from '../ui/many-worlds.ts';

function setup() {
  const kv = memoryKV();
  let t = 0;
  const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
  many.load();
  return { kv, many, store: many.store, depot: many.roster.depot };
}

/** Send a hero (or build a Fighter) into a new world, and win it carrying a blade and a potion. */
function winWith(many: ManyWorlds, seed: number, heroId?: string) {
  const w = many.create(seed);
  const game = Game.start(w, true);
  if (heroId) assignHero(game, many.heroes().find((h) => h.hero.id === heroId)!.hero, many.roster.depot);
  else game.chooseCharacter('fighter');
  many.store.saveWorld(w);
  many.store.saveRun(game.snapshot());
  many.enlist(game);
  many.approve(w.id);
  const run = many.store.run(w.id)!;
  run.player.heroId = game.run.player.heroId;
  Object.assign(run, { turn: 300, depth: 6, over: true, won: true });
  run.player.level = 4;
  run.player.weapon = { id: 9001, kind: 'weapon', name: 'Test blade', atk: 4 } as never;
  run.player.inventory = [{ id: 9002, kind: 'potion', name: 'Test potion' } as never];
  many.store.saveRun(run);
  return { w, id: run.player.heroId! };
}

/** A new world's Hero step, saved as the UI saves it. */
function heroStep(many: ManyWorlds, seed: number) {
  const w = many.create(seed);
  const g = Game.start(w, true);
  g.chooseCharacter('lamplighter');
  many.store.saveWorld(w);
  many.store.saveRun(g.snapshot());
  return g;
}

describe('the shared depot (bet 029)', () => {
  it("a winner's one thing goes into the depot, tagged with who brought it and from where", () => {
    const { many, depot } = setup();
    const { w, id } = winWith(many, 41);
    many.heroes();
    const all = depot.entries();
    expect(all).toHaveLength(1);
    expect(all[0].item.name).toBe('Test blade');
    expect(all[0].from).toMatchObject({ heroId: id, worldId: w.id, world: w.name });
    expect(many.roster.hero(id)!.kit!.banked).toEqual([all[0].id]);
    // Syncing again banks nothing more.
    many.heroes();
    expect(depot.entries()).toHaveLength(1);
  });

  it('changing the pick swaps it in the depot until someone takes it out', () => {
    const { many, depot } = setup();
    const { id } = winWith(many, 42);
    many.heroes();
    const haul = haulOf(many.roster.hero(id)!.kit!);
    many.roster.keep(id, haul.findIndex((i) => i.name === 'Test potion'));
    expect(depot.entries().map((e) => e.item.name)).toEqual(['Test potion']);
    // Another hero takes it into a world and sets off: the pick is settled.
    const g = heroStep(many, 43);
    expect(takeFromDepot(g, depot, depot.entries()[0].id)).toBe(true);
    g.run.turn = 5;
    many.store.saveRun(g.snapshot());
    many.heroes();
    expect(depot.entries()).toHaveLength(0);
    many.roster.keep(id, haul.findIndex((i) => i.name === 'Test blade'));
    expect(depot.entries()).toHaveLength(0);
  });

  it('a returning hero takes their own thing back by default; others can take it instead', () => {
    const { many, depot } = setup();
    const { id } = winWith(many, 44);
    many.heroes();
    const entry = depot.entries()[0];
    // Someone else takes it first: it is held for their world.
    const other = heroStep(many, 45);
    expect(takeFromDepot(other, depot, entry.id)).toBe(true);
    expect(other.run.player.inventory.concat(other.run.player.weapon ? [other.run.player.weapon] : []).some((i) => i.name === 'Test blade')).toBe(true);
    expect(depot.free()).toHaveLength(0);
    many.store.saveRun(other.snapshot());
    // So the winner, sent to a third world, goes without it.
    const g = heroStep(many, 46);
    assignHero(g, many.roster.hero(id)!, depot);
    expect(takenOn(g.run.player)).toEqual([]);
    // Put back, it's free, and the winner takes it by default.
    expect(returnToDepot(other, depot, entry.id)).toBe(true);
    many.store.saveRun(other.snapshot());
    assignHero(g, many.roster.hero(id)!, depot);
    expect(g.run.player.weapon?.name).toBe('Test blade');
    expect(takenOn(g.run.player)).toEqual([entry.id]);
    // Switching to a new hero puts it back.
    unassignHero(g, depot);
    expect(depot.free()).toHaveLength(1);
  });

  it('a hero may take at most DEPOT.take things', () => {
    const { many, depot } = setup();
    winWith(many, 47);
    winWith(many, 48);
    many.heroes();
    expect(depot.entries()).toHaveLength(2);
    const g = heroStep(many, 49);
    const limit = DEPOT.take(g.run.player.level);
    const ids = depot.entries().map((e) => e.id);
    expect(takeFromDepot(g, depot, ids[0])).toBe(true);
    expect(takeFromDepot(g, depot, ids[1])).toBe(limit > 1);
    expect(takesLeft(g)).toBe(Math.max(0, limit - takenOn(g.run.player).length));
  });

  it('forgetting a world before its hero sets off frees what they took; a fall loses it', () => {
    const { many, depot } = setup();
    winWith(many, 50);
    many.heroes();
    const id = depot.entries()[0].id;
    const g = heroStep(many, 51);
    takeFromDepot(g, depot, id);
    many.store.saveRun(g.snapshot());
    many.forget(g.world.id);
    many.heroes();
    expect(depot.free().map((e) => e.id)).toEqual([id]);
    // Taken, set off, fell: gone for good.
    const g2 = heroStep(many, 52);
    takeFromDepot(g2, depot, id);
    Object.assign(g2.run, { turn: 40, over: true });
    many.store.saveRun(g2.snapshot());
    many.heroes();
    expect(depot.entries()).toHaveLength(0);
  });

  it('a taken thing gets a fresh id in its new world and nothing can be taken after setting off', () => {
    const { many, depot } = setup();
    winWith(many, 53);
    many.heroes();
    const g = heroStep(many, 54);
    const next = g.run.nextId;
    takeFromDepot(g, depot, depot.entries()[0].id);
    expect(g.run.player.weapon?.id).toBe(next);
    returnToDepot(g, depot, depot.entries()[0].id);
    g.run.turn = 1;
    expect(takeFromDepot(g, depot, depot.entries()[0].id)).toBe(false);
  });

  it('start over empties the depot', () => {
    const { many, depot } = setup();
    winWith(many, 55);
    many.heroes();
    expect(depot.entries()).toHaveLength(1);
    many.startOver(1);
    expect(depot.entries()).toHaveLength(0);
  });

  it('a win saved the way the game saves it (the won run is cleared) still banks the pick and counts', () => {
    // Phil 2026-12-11: heroes brought nothing home and the depot stayed empty, because a won run
    // is cleared from the store on save before any roster sync saw it.
    const { many, depot } = setup();
    const hero = many.heroes()[0].hero;
    const w = many.create(60);
    const g = Game.start(w, true);
    assignHero(g, hero, depot);
    many.store.saveRun(g.snapshot());
    many.approve(w.id);
    const lane = many.pin(w.id)!;
    Object.assign(lane.game.run, { turn: 200, over: true, won: true });
    lane.game.run.player.weapon = { id: 9101, kind: 'weapon', name: 'Won blade', atk: 3 } as never;
    many.save(lane);
    expect(many.store.run(w.id)).toBeNull();
    const back = many.heroes().find((h) => h.hero.id === hero.id)!;
    expect(back.where.state).toBe('free');
    expect(back.hero.wins?.map((x) => x.id)).toEqual([w.id]);
    expect(depot.entries().map((e) => e.item.name)).toEqual(['Won blade']);
    expect(many.roster.unlocks.wins).toBe(1);
    // Saving again changes nothing.
    many.save(lane);
    expect(depot.entries()).toHaveLength(1);
  });
});
