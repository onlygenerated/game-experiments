import { describe, expect, it } from 'vitest';
import { BALANCE as B } from '../engine/balance.ts';
import { makeItem, makeMonster } from '../engine/content.ts';
import { applyEnchant, SLAYABLE } from '../engine/enchantments.ts';
import { Game } from '../engine/game.ts';
import { GATES, gateOf, giftOf, onHardStep } from '../engine/gates.ts';
import { portalDepth } from '../engine/portal.ts';
import { Rng } from '../engine/rng.ts';
import { createWorld } from '../engine/world.ts';
import { bossAction, canBeatBoss } from './bot.ts';

/** Jump straight to a floor (tests only). */
const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);
const bossOf = (g: Game) => g.run.monsters.find((m) => m.boss);

/** A game in a world with a full hard step whose last floor isn't the quest floor. */
function gated(): Game {
  for (let seed = 1; seed < 200; seed++) {
    const g = Game.start(createWorld(seed));
    const gate = g.gate();
    if (gate && gate.to === B.bosses.every * GATES.at && !g.questFloor(gate.to)) return g;
  }
  throw new Error('no gated world');
}

describe('gated floors (bet 019)', () => {
  it('worlds that reach it have a hard step (floors 7–9) after the portal, fixed by the seed', () => {
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const w = createWorld(seed);
      const gate = gateOf(w);
      expect(giftOf(w)).not.toBe(w.model!.descriptors.family);
      expect(giftOf(createWorld(seed))).toBe(giftOf(w));
      if (w.heart! < 7) {
        expect(gate).toBeNull();
        continue;
      }
      n++;
      expect(gate!.from).toBe(7);
      expect(gate!.to).toBe(Math.min(9, w.heart!));
      expect(gate!.family).toBe(w.model!.descriptors.family);
      expect(portalDepth(w)!).toBeLessThan(gate!.from);
      expect(onHardStep(w, 6)).toBe(false);
      expect(onHardStep(w, 7)).toBe(true);
      expect(onHardStep(w, 10)).toBe(false);
    }
    expect(n).toBeGreaterThan(40);
  });

  it('Slaying found in a world never slays its own Ruling family', () => {
    const g = gated();
    const own = g.gate()!.family;
    const slays = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      const item = makeItem('weapon', 2 + (i % 10), g.genCtx(`probe-${i}`));
      if (item.enchant === 'slaying') slays.add(item.slays!);
    }
    expect(slays.has(own)).toBe(false);
    expect(slays.size).toBe(SLAYABLE.length - 1);
  });

  it("the hard step's foes come deeper, and its boss is tougher than the step above's", () => {
    const g = gated();
    const gate = g.gate()!;
    enter(g, gate.from - 1);
    const above = makeMonster('rat', g.run.depth, g.genCtx('t'), 0, 0);
    const aboveBoss = bossOf(g)!;
    g.run.log = [];
    enter(g, gate.from);
    const onStep = makeMonster('rat', g.run.depth, g.genCtx('t'), 0, 0);
    expect(onStep.maxHp).toBeGreaterThan(above.maxHp);
    expect(g.run.log.some((l) => /next floors are much harder/.test(l.text))).toBe(true);
    enter(g, gate.to);
    const boss = bossOf(g)!;
    expect(boss.gatekeeper).toBe(true);
    expect(aboveBoss.gatekeeper).toBeFalsy();
    expect(boss.maxHp).toBeGreaterThan(aboveBoss.maxHp * 2);
    // Nothing is locked: past the boss, the stairs work.
    g.run.monsters = g.run.monsters.filter((m) => m !== boss);
    Object.assign(g.run.player, g.run.floor.stairs);
    g.act({ type: 'descend' });
    expect(g.run.depth).toBe(gate.to + 1);
  });

  it("a Slaying weapon lies beside every world's portal, against another family", () => {
    for (let seed = 1; seed <= 15; seed++) {
      const g = Game.start(createWorld(seed));
      enter(g, portalDepth(g.world)!);
      const f = g.run.floor;
      const gift = g.run.items.find((fi) => fi.item.gift)!;
      expect(gift.item.kind).toBe('weapon');
      expect(gift.item.enchant).toBe('slaying');
      expect(gift.item.slays).toBe(giftOf(g.world));
      expect(gift.item.curse).toBeFalsy();
      expect(g.eases(gift.item)).toBe(false);
      expect(Math.max(Math.abs(gift.x - f.portal!.x), Math.abs(gift.y - f.portal!.y))).toBeLessThanOrEqual(3);
    }
  });

  it("the bot counts a weapon that slays the boss's kind, and wields one it carries", () => {
    const g = gated();
    enter(g, g.gate()!.to);
    const boss = bossOf(g)!;
    boss.spotted = true;
    boss.aware = true;
    const p = g.run.player;
    p.inventory = [];
    const plainWeapon = makeItem('weapon', 9, g.genCtx('w'));
    delete plainWeapon.enchant;
    delete plainWeapon.curse;
    const slayer = { ...plainWeapon, id: plainWeapon.id + 1000 };
    applyEnchant(slayer, 'slaying', new Rng(1));
    slayer.slays = boss.kind;
    expect(g.eases(slayer)).toBe(true);
    // Some HP where the plain weapon loses and the same weapon with Slaying wins.
    let found = false;
    for (let hp = 1; hp < 1000 && !found; hp++) {
      p.hp = hp;
      p.weapon = plainWeapon;
      const plain = canBeatBoss(g, boss);
      p.weapon = slayer;
      const slain = canBeatBoss(g, boss);
      if (!plain && slain) found = true;
    }
    expect(found).toBe(true);
    p.weapon = plainWeapon;
    p.inventory.push(slayer);
    expect(bossAction(g, new Rng(1))).toEqual({ type: 'equip', id: slayer.id });
  });
});

describe('gated floors slice 2: the AI fetches help through a portal', async () => {
  const { memoryKV, Store } = await import('../engine/world.ts');
  const { ManyWorlds } = await import('../ui/many-worlds.ts');
  const { carriesSlayer, holdsHelp } = await import('../engine/gates.ts');

  /** A live world with a hard step, its hero by the portal, and an empty world whose portal gift slays its family. */
  function setup() {
    const kv = memoryKV();
    const store = new Store(kv);
    let t = 0;
    const many = new ManyWorlds(store, kv, true, () => (t += 100));
    for (let seed = 1; seed < 200; seed++) {
      const home = many.create(seed);
      const other = [1000 + seed, 2000 + seed, 3000 + seed, 4000 + seed].map((s) => createWorld(s)).find((w) => holdsHelp(w, home));
      if (!gateOf(home) || !other) {
        many.forget(home.id);
        continue;
      }
      many.quickHero(home.id);
      store.saveWorld(other);
      const lane = many.pin(home.id)!;
      const book = many.alertsOf(home.id);
      many.book.set(home.id, { ...book, on: { ...book.on, portal: 'flag', levelup: 'off', lowhp: 'off', boss: 'off', quest: 'off' } });
      const g = lane.game;
      enter(g, portalDepth(g.world)!);
      g.run.turn = 50;
      g.run.monsters = [];
      g.run.player.hp = 999;
      Object.assign(g.run.player, g.run.floor.portal!);
      g.refreshVision();
      lane.running = true;
      return { many, store, lane, home, other };
    }
    throw new Error('no pair found');
  }

  it('crosses to the world whose gift slays its family, picks it up, and comes home with it', () => {
    const { many, lane, home, other } = setup();
    const family = gateOf(home)!.family;
    expect(many.bestCrossing(lane.game)?.world.id).toBe(other.id);
    for (let i = 0; i < 400 && lane.worldId === home.id; i++) many.step(lane, true);
    expect(lane.worldId).toBe(other.id);
    expect(lane.game.run.player.errand).toEqual({ home: home.id, family });
    // Fetch it, then go back.
    lane.game.run.monsters = [];
    lane.game.run.player.hp = 999;
    for (let i = 0; i < 600 && lane.worldId === other.id; i++) many.step(lane, true);
    expect(lane.worldId).toBe(home.id);
    const p = lane.game.run.player;
    expect(carriesSlayer(p, family)).toBe(true);
    expect(p.errand).toBeUndefined();
    expect(p.helpTried).toEqual([other.id]);
    // Home, with the weapon: no more crossing for help.
    expect(many.helpCrossing(lane.game)).toBeUndefined();
  });
});
