import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { assignHero, haulOf, keptOf, unassignHero } from '../engine/roster.ts';
import { locksAfter, UNLOCK_TRACK, Unlocks } from '../engine/unlocks.ts';
import { memoryKV, Store, createWorld } from '../engine/world.ts';
import { rollModel, worldSheet, FAMILY_IDS, SETTING_IDS } from '../rules/world-model.ts';
import { ManyWorlds } from '../ui/many-worlds.ts';

function setup() {
  const kv = memoryKV();
  let t = 0;
  const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
  many.load();
  return { kv, many, store: many.store };
}

/** Build a hero in a new world and win it at `level` with a sword. */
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
  run.turn = 300;
  run.depth = 6;
  run.over = true;
  run.won = true;
  run.player.level = 5;
  run.player.xp = 40;
  run.player.str += 2;
  run.player.gold = 77;
  run.player.weapon = { id: 9001, kind: 'weapon', name: 'Test blade', atk: 4 } as never;
  many.store.saveRun(run);
  return { w, id: run.player.heroId! };
}

describe('world unlocks and hero reuse (I-20)', () => {
  it('a winner comes home free at their level, bringing one thing for the next world', () => {
    const { many } = setup();
    const { id } = winWith(many, 31);
    const me = many.heroes().find((h) => h.hero.id === id)!;
    expect(me.where.state).toBe('free');
    expect(me.hero.wins).toHaveLength(1);
    expect(me.hero.kit).toMatchObject({ level: 5, xp: 40 });
    const haul = haulOf(me.hero.kit!);
    expect(haul.map((i) => i.name)).toContain('Test blade');
    // The AI's pick: the best gear, one thing.
    expect(keptOf(me.hero.kit!).map((i) => haul[i].name)).toEqual(['Test blade']);
    // Sent to another world, they start it at their level with that one thing, and no gold.
    const w2 = many.create(32);
    const g2 = Game.start(w2, true);
    expect(assignHero(g2, me.hero, many.roster.depot)).toBe(true);
    expect(g2.run.player).toMatchObject({ level: 5, xp: 40, gold: 0, name: me.hero.name });
    expect(g2.run.player.weapon?.name).toBe('Test blade');
    expect(g2.run.player.inventory).toHaveLength(0);
    expect(g2.run.player.hp).toBe(g2.stats.maxHp);
    // Picking a new hero instead drops everything they brought.
    unassignHero(g2, many.roster.depot);
    expect(g2.run.player).toMatchObject({ level: 1, xp: 0, gold: 0, weapon: null });
    expect(g2.run.player.str).toBe(5); // a Fighter as built
  });

  it('the player picks the one thing to bring; it replaces the pick', () => {
    const { many } = setup();
    const { w, id } = winWith(many, 35);
    const run = many.store.run(w.id)!;
    void run;
    many.heroes();
    const hero = () => many.roster.hero(id)!;
    const haul = haulOf(hero().kit!);
    const potion = { id: 9002, kind: 'potion', name: 'Test potion' } as never;
    // Give them a second thing in the haul, then pick it.
    many.roster['write'](many.roster.heroes().map((h) => (h.id === id ? { ...h, kit: { ...h.kit!, haul: [...haul, potion] } } : h)));
    many.roster.keep(id, haul.length);
    expect(keptOf(hero().kit!)).toEqual([haul.length]);
    const g = Game.start(many.create(36), true);
    assignHero(g, hero(), many.roster.depot);
    expect(g.run.player.weapon).toBeNull();
    expect(g.run.player.inventory.map((i) => i.name)).toEqual(['Test potion']);
  });

  it('starters are four random race and character pairs; building is earned', () => {
    const { many } = setup();
    const all = many.heroes();
    expect(all).toHaveLength(4);
    expect(new Set(all.map((h) => `${h.hero.race}/${h.hero.character}`)).size).toBe(4);
    expect(many.canBuild()).toBe(false);
    winWith(many, 61);
    many.heroes();
    expect(many.canBuild()).toBe(false); // first win: a new hero joins
    winWith(many, 62, many.heroes().find((h) => h.where.state === 'free')!.hero.id);
    many.heroes();
    expect(many.roster.unlocks.has('build')).toBe(true);
    expect(many.canBuild()).toBe(true);
  });

  it('with every hero fallen you can still build one', () => {
    const { many } = setup();
    const all = many.roster.heroes();
    many.roster['write'](all.map((h) => ({ ...h, fell: { world: 'x', depth: 1 } })));
    expect(many.canBuild()).toBe(true);
  });

  it('each world won counts once and opens the next unlock; the first brings a recruit', () => {
    const { many } = setup();
    expect(many.heroes()).toHaveLength(4);
    winWith(many, 41);
    many.heroes();
    many.heroes();
    const u = many.roster.unlocks;
    expect(u.wins).toBe(1);
    expect(u.earned()).toEqual([UNLOCK_TRACK[0]]);
    expect(UNLOCK_TRACK[0].kind).toBe('recruit');
    const all = many.heroes();
    expect(all).toHaveLength(6); // four starters, the winner, the recruit
    const recruit = all.find((h) => h.hero.recruit)!;
    expect(recruit.where.state).toBe('free');
    // The recruit's name is one nobody on the roster had.
    expect(all.filter((h) => h.hero.name === recruit.hero.name)).toHaveLength(1);
    expect(u.fresh()).toHaveLength(1);
    u.markSeen();
    expect(u.fresh()).toHaveLength(0);
  });

  it('a winner who falls in a later world is gone; their win still counts', () => {
    const { many } = setup();
    const { id } = winWith(many, 51);
    many.heroes();
    const w2 = many.create(52);
    const g2 = Game.start(w2, true);
    assignHero(g2, many.heroes().find((h) => h.hero.id === id)!.hero, many.roster.depot);
    many.store.saveWorld(w2);
    many.approve(w2.id);
    const r = g2.snapshot();
    r.turn = 10;
    r.over = true;
    many.store.saveRun(r);
    const me = many.heroes().find((h) => h.hero.id === id)!;
    expect(me.where.state).toBe('fell');
    expect(many.roster.unlocks.wins).toBe(1);
  });

  it('locked settings, families and twists stay out of new worlds', () => {
    const locks = locksAfter(0);
    expect(locks.families).toContain('slime');
    expect(locks.settings).toEqual(expect.arrayContaining(['crypt', 'fortress']));
    for (let seed = 1; seed < 300; seed++) {
      const m = rollModel(seed, locks);
      expect(locks.settings).not.toContain(m.descriptors.setting);
      expect(locks.families).not.toContain(m.descriptors.family);
      expect(m.flags.filter((f) => locks.flags.includes(f))).toEqual([]);
      expect(m.absent).toEqual(['slime']);
      expect(worldSheet(m).families.map((r) => r.id)).not.toContain('slime');
    }
    const w = createWorld(7, { locks });
    expect(w.almanac?.slime).toBe(0);
    // Everything open: rolls as before.
    expect(rollModel(5, locksAfter(UNLOCK_TRACK.length))).toEqual(rollModel(5));
    expect(SETTING_IDS.length + FAMILY_IDS.length).toBeGreaterThan(0);
  });

  it('the track runs out into a recruit per win', () => {
    const u = new Unlocks(memoryKV());
    for (let i = 0; i < UNLOCK_TRACK.length + 2; i++) u.record(`w${i}`);
    expect(u.record('w0')).toBeNull();
    expect(u.next()).toEqual({ kind: 'recruit' });
    expect(u.locks()).toEqual({ families: [], settings: [], flags: [] });
  });
});
