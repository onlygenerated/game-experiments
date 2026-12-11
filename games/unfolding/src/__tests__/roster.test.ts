import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { assignHero, Roster, whereIs } from '../engine/roster.ts';
import { CHARACTER_IDS } from '../rules/characters.ts';
import { RACE_IDS } from '../rules/races.ts';
import { memoryKV, Store } from '../engine/world.ts';
import { approvedSet, ManyWorlds } from '../ui/many-worlds.ts';

function setup() {
  const kv = memoryKV();
  let t = 0;
  const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
  return { kv, many, store: many.store };
}

describe('roster of heroes (bet 024)', () => {
  it('a first visit gets four starters covering every race and character once, all free', () => {
    const { many } = setup();
    many.load();
    const all = many.heroes();
    expect(all).toHaveLength(4);
    expect(new Set(all.map((h) => `${h.hero.race}/${h.hero.character}`)).size).toBe(4);
    expect(new Set(all.map((h) => h.hero.race))).toEqual(new Set(RACE_IDS));
    expect(new Set(all.map((h) => h.hero.character))).toEqual(new Set(CHARACTER_IDS));
    expect(new Set(all.map((h) => h.hero.name)).size).toBe(4);
    expect(all.every((h) => h.where.state === 'free')).toBe(true);
    // Only once per browser.
    many.loadRoster();
    expect(many.heroes()).toHaveLength(4);
  });

  it('a hero assigned to an approved world waits there, then is out once they set off', () => {
    const { many, store } = setup();
    many.load();
    const hero = many.heroes()[0].hero;
    const w = many.create(11);
    const game = Game.start(w, true);
    expect(assignHero(game, hero)).toBe(true);
    expect(game.run.player.name).toBe(hero.name);
    expect(game.run.player.character).toBe(hero.character);
    store.saveWorld(w);
    store.saveRun(game.snapshot());
    // Not approved yet: a half-built world doesn't hold anyone.
    expect(many.freeHeroes('other').map((h) => h.id)).toContain(hero.id);
    many.enlist(game);
    many.approve(w.id);
    const at = many.heroes().find((h) => h.hero.id === hero.id)!.where;
    expect(at).toMatchObject({ state: 'waiting', worldId: w.id });
    expect(many.freeHeroes('other').map((h) => h.id)).not.toContain(hero.id);
    expect(many.freeHeroes(w.id).map((h) => h.id)).toContain(hero.id);
    game.run.turn = 5;
    game.run.depth = 3;
    store.saveRun(game.snapshot());
    expect(many.heroes().find((h) => h.hero.id === hero.id)!.where).toMatchObject({ state: 'out', depth: 3, level: 1 });
    // The roster entry kept no new copy: no second hero was made.
    expect(many.heroes()).toHaveLength(4);
  });

  it('a hero built on the Hero step joins the roster when approved', () => {
    const { many } = setup();
    many.load();
    const w = many.create(12);
    expect(many.quickHero(w.id)).toBe(true);
    const all = many.heroes();
    expect(all).toHaveLength(5);
    expect(all[4].where).toMatchObject({ state: 'waiting', worldId: w.id });
    expect(many.store.run(w.id)!.player.heroId).toBe(all[4].hero.id);
  });

  it('a fall is stamped and stays, even after the world is forgotten', () => {
    const { many, store } = setup();
    many.load();
    const w = many.create(13);
    many.quickHero(w.id);
    const run = store.run(w.id)!;
    const id = run.player.heroId!;
    run.turn = 40;
    run.depth = 4;
    run.over = true;
    store.saveRun(run);
    expect(many.heroes().find((h) => h.hero.id === id)!.where).toMatchObject({ state: 'fell', depth: 4, world: w.name });
    many.forget(w.id);
    expect(many.heroes().find((h) => h.hero.id === id)!.where.state).toBe('fell');
  });

  it('a hero whose waiting world is forgotten is free again', () => {
    const { many } = setup();
    many.load();
    const w = many.create(14);
    many.quickHero(w.id);
    const id = many.store.run(w.id)!.player.heroId!;
    many.forget(w.id);
    expect(many.heroes().find((h) => h.hero.id === id)!.where.state).toBe('free');
  });

  it('a hero who left through a portal is wherever they are now', () => {
    const roster = new Roster(memoryKV());
    const hero = roster.add('Ada', 'fighter', 1);
    const { store } = setup();
    const a = new ManyWorlds(store, store.kv, true).create(21);
    const b = new ManyWorlds(store, store.kv, true).create(22);
    const ga = Game.start(a, true);
    assignHero(ga, hero);
    const left = ga.snapshot();
    left.turn = 30;
    left.over = true;
    left.left = { to: b.id, toName: b.name, name: hero.name };
    const gb = Game.start(b, true);
    gb.run.player = structuredClone(left.player);
    gb.run.turn = 31;
    gb.run.depth = 4;
    const runs: Record<string, typeof left> = { [a.id]: left, [b.id]: gb.snapshot() };
    expect(whereIs(hero, [a, b], (id) => runs[id] ?? null)).toMatchObject({ state: 'out', worldId: b.id });
  });

  it('heroes built before the roster join it and keep their world', () => {
    const { kv, store } = setup();
    const many = new ManyWorlds(store, kv, true);
    const w = many.create(15);
    const game = Game.start(w, true);
    game.chooseCharacter('scholar');
    game.run.player.name = 'Old Wren';
    store.saveWorld(w);
    store.saveRun(game.snapshot());
    many.approve(w.id);
    expect(approvedSet(kv).has(w.id)).toBe(true);
    many.load();
    const old = many.heroes().find((h) => h.hero.name === 'Old Wren')!;
    expect(old.hero.character).toBe('scholar');
    expect(old.where).toMatchObject({ state: 'waiting', worldId: w.id });
    expect(store.run(w.id)!.player.heroId).toBe(old.hero.id);
  });

  it('a hero can be deleted unless they are in a world', () => {
    const { many } = setup();
    many.load();
    const free = many.heroes()[0].hero.id;
    expect(many.deleteHero(free)).toBe(true);
    expect(many.heroes().map((h) => h.hero.id)).not.toContain(free);
    const w = many.create(31);
    many.quickHero(w.id);
    const busy = many.store.run(w.id)!.player.heroId!;
    expect(many.deleteHero(busy)).toBe(false);
    expect(many.heroes().map((h) => h.hero.id)).toContain(busy);
  });

  it('heroRun finds the run a hero is in, or ended in', () => {
    const { many, store } = setup();
    many.load();
    expect(many.heroRun(many.heroes()[0].hero.id)).toBe(null);
    const w = many.create(32);
    many.quickHero(w.id);
    const id = store.run(w.id)!.player.heroId!;
    expect(many.heroRun(id)!.world.id).toBe(w.id);
    const run = store.run(w.id)!;
    run.over = true;
    store.saveRun(run);
    expect(many.heroRun(id)!.run.over).toBe(true);
  });

  it('start over forgets every world and hero and brings back four starters', () => {
    const { many } = setup();
    many.load();
    const before = many.heroes().map((h) => h.hero.id);
    const a = many.create(33);
    many.quickHero(a.id);
    many.pin(a.id);
    many.create(34);
    many.roster.unlocks.record(a.id);
    expect(many.roster.unlocks.wins).toBe(1);
    many.startOver(99);
    expect(many.roster.unlocks.wins).toBe(0);
    expect(many.store.worlds()).toEqual([]);
    expect(many.lanes).toEqual([]);
    const after = many.heroes();
    expect(after).toHaveLength(4);
    expect(after.every((h) => h.where.state === 'free')).toBe(true);
    expect(after.some((h) => before.includes(h.hero.id))).toBe(false);
  });
});
