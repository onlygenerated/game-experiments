import { describe, expect, it } from 'vitest';
import { makeItem } from '../engine/content.ts';
import { DIRS, passable } from '../engine/dungeon.ts';
import { Game } from '../engine/game.ts';
import { BOWS, MAGIC, RANGED, shotDamage, STAFFS } from '../engine/ranged.ts';
import { Rng } from '../engine/rng.ts';
import type { Item, Monster } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { MAGIC_MESSAGES, RANGED_MESSAGES } from '../copy/ranged-text.ts';
import { thirdPerson } from '../copy/voice.ts';
import { explorerAction, fightAction } from './bot.ts';

function game(seed = 4): Game {
  const g = Game.start(createWorld(seed, { almanac: 'layout:rooms' }), true);
  g.run.monsters = [];
  return g;
}

function bow(g: Game, i = 1): Item {
  const it = makeItem('bow', 1, g.genCtx(`test-bow-${i}`));
  delete it.enchant;
  delete it.curse;
  it.key = `bow:${i}`;
  it.atk = BOWS[i].dmg;
  it.range = BOWS[i].range;
  return it;
}

function wield(g: Game, it: Item) {
  g.run.player.inventory.push(it);
  expect(g.act({ type: 'equip', id: it.id })).toBe(true);
}

/** A straight open line of `n` tiles from the hero; returns the direction. */
function openLine(g: Game, n: number): { x: number; y: number } {
  const f = g.run.floor;
  for (let tries = 0; tries < 2000; tries++) {
    const p = g.run.player;
    for (const d of DIRS) {
      let ok = true;
      for (let k = 1; k <= n && ok; k++) ok = passable(f, p.x + d.x * k, p.y + d.y * k);
      if (ok) return d;
    }
    // Move the hero somewhere roomier.
    const i = new Rng(tries).int(0, f.w * f.h - 1);
    const x = i % f.w;
    const y = Math.floor(i / f.w);
    if (passable(f, x, y)) {
      p.x = x;
      p.y = y;
    }
  }
  throw new Error('no open line');
}

function foeAt(g: Game, x: number, y: number, hp = 200, id = 900): Monster {
  const m: Monster = { id, kind: 'goblin', x, y, hp, maxHp: hp, atk: 0, def: 0, xp: 1, aware: true, stun: 0, element: null };
  g.run.monsters.push(m);
  return m;
}

describe('ranged weapons (bet 017)', () => {
  it('floor 1 of a world of variables has a sling or short bow; deeper floors sometimes have one', () => {
    let first = 0;
    for (const seed of [1, 2, 3, 5, 8]) {
      const g = Game.start(createWorld(seed), true);
      const bows = g.run.items.filter((fi) => fi.item.kind === 'bow');
      if (bows.length) first++;
      for (const fi of bows) expect(BOWS[Number(fi.item.key!.split(':')[1])].minDepth).toBe(1);
    }
    expect(first).toBe(5);
    const g = Game.start(createWorld(11), true);
    let deeper = 0;
    for (let d = 2; d <= 41; d++) {
      (g as unknown as { enterFloor(d: number): void }).enterFloor(d);
      deeper += g.run.items.filter((fi) => fi.item.kind === 'bow' || fi.item.kind === 'staff').length;
    }
    expect(deeper).toBeGreaterThan(5);
    expect(deeper).toBeLessThan(25);
  });

  it('a bow goes in its own slot beside the melee weapon, and lets the hero aim', () => {
    const g = game();
    expect(g.canFire).toBe(false);
    const sword = makeItem('weapon', 1, g.genCtx('sword'));
    delete sword.curse;
    wield(g, sword);
    const b = bow(g);
    wield(g, b);
    expect(g.run.player.weapon).toBe(sword);
    expect(g.run.player.bow).toBe(b);
    expect(g.canFire).toBe(true);
    expect(g.lex.itemName(b)).toBe('Short bow');
    expect(g.act({ type: 'unequip', slot: 'bow' })).toBe(true);
    expect(g.run.player.bow).toBeNull();
    expect(g.canFire).toBe(false);
  });

  it('fires along a line at a foe in range, never runs out, and the first body stops the shot', () => {
    const g = game();
    wield(g, bow(g, 1));
    const d = openLine(g, 4);
    const p = g.run.player;
    const near = foeAt(g, p.x + d.x * 2, p.y + d.y * 2, 200, 901);
    const far = foeAt(g, p.x + d.x * 4, p.y + d.y * 4, 200, 902);
    expect(g.targets()[0]).toBe(near);
    expect(g.targets()).not.toContain(far);
    for (let i = 0; i < 40; i++) {
      g.run.player.hp = 999;
      near.stun = far.stun = 9;
      g.act({ type: 'fire', x: far.x, y: far.y });
    }
    expect(near.hp).toBeLessThan(200);
    expect(far.hp).toBe(200);
    expect(g.run.items.some((fi) => fi.item.kind === 'ammo')).toBe(false);
  });

  it('does not reach past its range', () => {
    const g = game();
    wield(g, bow(g, 0));
    const d = openLine(g, BOWS[0].range + 1);
    const p = g.run.player;
    foeAt(g, p.x + d.x * (BOWS[0].range + 1), p.y + d.y * (BOWS[0].range + 1));
    expect(g.targets()).toEqual([]);
  });

  it('hits weaker than a good melee weapon and grows with the hero level', () => {
    const g = game();
    const b = bow(g, 1);
    expect(shotDamage({ level: 1 }, b)).toBe(BOWS[1].dmg);
    expect(shotDamage({ level: 1 + RANGED.levelsPerDmg }, b)).toBe(BOWS[1].dmg + 1);
    expect(shotDamage({ level: 1 + 4 * RANGED.levelsPerDmg }, b)).toBe(BOWS[1].dmg + 4);
    // Every launcher hits below the strongest melee weapons.
    for (const def of BOWS) expect(def.dmg).toBeLessThan(6);
  });

  it('carries weapon enchantments and curses: a cursed bow sticks until Enchant Weapon lifts it', () => {
    const g = game();
    const b = bow(g, 1);
    b.curse = 'clumsy';
    wield(g, b);
    expect(b.curseKnown).toBe(true);
    expect(g.act({ type: 'unequip', slot: 'bow' })).toBe(false);
    const sword = makeItem('weapon', 1, g.genCtx('sword2'));
    delete sword.curse;
    wield(g, sword);
    const scroll = makeItem('scroll', 2, g.genCtx('ew'));
    scroll.scroll = 'enchantWeapon';
    scroll.key = 'scroll:enchantWeapon';
    g.run.player.inventory.push(scroll);
    g.act({ type: 'use', id: scroll.id });
    expect(b.curse).toBeUndefined();
    expect(b.atk).toBe(BOWS[1].dmg + 1);
  });

  it('Vampiric on a bow heals on a shot that lands', () => {
    const g = game();
    const b = bow(g, 1);
    b.enchant = 'vampiric';
    wield(g, b);
    const d = openLine(g, 3);
    const p = g.run.player;
    foeAt(g, p.x + d.x * 3, p.y + d.y * 3);
    p.hp = 5;
    for (let i = 0; i < 10; i++) g.act({ type: 'fire' });
    expect(p.hp).toBeGreaterThan(5);
  });

  it('the AI shoots what is coming and swings up close when its weapon hits harder', () => {
    const g = game();
    const sword = makeItem('weapon', 3, g.genCtx('big'));
    delete sword.curse;
    sword.atk = 10;
    wield(g, sword);
    wield(g, bow(g, 0));
    const d = openLine(g, 3);
    const p = g.run.player;
    const m = foeAt(g, p.x + d.x * 3, p.y + d.y * 3);
    expect(fightAction(g)).toEqual({ type: 'fire', x: m.x, y: m.y });
    m.x = p.x + d.x;
    m.y = p.y + d.y;
    expect(fightAction(g)).toEqual({ type: 'move', dx: d.x, dy: d.y });
    // Not at a boss it is steering clear of.
    m.x = p.x + d.x * 3;
    m.y = p.y + d.y * 3;
    expect(fightAction(g, m)).toBeNull();
  });

  it('the AI takes up a bow it carries, and a better one over a worse one', () => {
    const g = game();
    const rng = new Rng(1);
    const sling = bow(g, 0);
    g.run.player.inventory.push(sling);
    expect(explorerAction(g, rng)).toEqual({ type: 'equip', id: sling.id });
    g.act({ type: 'equip', id: sling.id });
    const short = bow(g, 1);
    g.run.player.inventory.push(short);
    expect(explorerAction(g, rng)).toEqual({ type: 'equip', id: short.id });
  });

  it('AI heroes in worlds of variables pick up bows and shoot', () => {
    let shots = 0;
    let withBow = 0;
    for (const seed of [1, 2, 3, 4]) {
      const g = Game.start(createWorld(seed), true);
      const rng = new Rng(seed);
      for (let i = 0; i < 600 && !g.run.over; i++) g.act(explorerAction(g, rng));
      if (g.run.player.bow) withBow++;
      // Bet 021: darts now and then beat a sling, so count throws as ranged attacks too.
      shots += (g.tally['shots'] ?? 0) + (g.tally['throws'] ?? 0);
    }
    expect(withBow).toBeGreaterThan(2);
    expect(shots).toBeGreaterThan(10);
  }, 30000);

  it('log lines retell in the third person', () => {
    for (const line of Object.values(RANGED_MESSAGES)) {
      const t = thirdPerson(line.replace('{item}', 'sling').replace('{shot}', 'stone').replace('{foe}', 'rat').replace('{n}', '2').replace('{notes}', ''), 'Sable');
      expect(t).not.toMatch(/\byou\b/i);
    }
  });
});

function staff(g: Game, i: number): Item {
  const it = makeItem('staff', 2, g.genCtx(`test-staff-${i}`));
  it.key = `staff:${i}`;
  it.atk = STAFFS[i].dmg;
  it.range = STAFFS[i].range;
  it.charges = it.maxCharges = STAFFS[i].charges;
  return it;
}

describe('ranged magic (bet 018)', () => {
  it('floor 2 of a world of variables has a staff', () => {
    for (const seed of [1, 2, 3]) {
      const g = Game.start(createWorld(seed), true);
      (g as unknown as { enterFloor(d: number): void }).enterFloor(2);
      expect(g.run.items.some((fi) => fi.item.kind === 'staff')).toBe(true);
    }
    expect(MAGIC.secondFloor).toBe(true);
  });

  it('a staff goes in the ranged slot, spends a charge per bolt, and waits when empty', () => {
    const g = game();
    const st = staff(g, 0);
    wield(g, st);
    expect(g.run.player.bow).toBe(st);
    expect(g.lex.itemName(st)).toBe('Staff of Firebolt');
    const d = openLine(g, 3);
    const p = g.run.player;
    const m = foeAt(g, p.x + d.x * 3, p.y + d.y * 3);
    for (let i = 0; i < STAFFS[0].charges; i++) {
      m.stun = 9;
      expect(g.act({ type: 'fire', x: m.x, y: m.y })).toBe(true);
    }
    expect(st.charges).toBe(0);
    const turn = g.run.turn;
    expect(g.act({ type: 'fire', x: m.x, y: m.y })).toBe(false);
    expect(g.run.turn).toBe(turn);
    expect(g.run.log.at(-1)!.text).toMatch(/no charges/);
  });

  it('charges come back by themselves, one every few turns, up to the most', () => {
    const g = game();
    const st = staff(g, 0);
    st.charges = 0;
    g.run.player.inventory.push(st);
    for (let i = 0; i < STAFFS[0].recharge * 10; i++) g.act({ type: 'wait' });
    expect(st.charges).toBe(STAFFS[0].charges);
  });

  it('Lightning passes through every foe on its line; Frost stuns', () => {
    const g = game();
    wield(g, staff(g, 1));
    const d = openLine(g, 4);
    const p = g.run.player;
    const a = foeAt(g, p.x + d.x * 2, p.y + d.y * 2, 200, 901);
    const b = foeAt(g, p.x + d.x * 4, p.y + d.y * 4, 200, 902);
    for (let i = 0; i < 3; i++) {
      a.stun = b.stun = 9;
      g.act({ type: 'fire', x: b.x, y: b.y });
    }
    expect(a.hp).toBeLessThan(200);
    expect(b.hp).toBeLessThan(200);
    const h = game(5);
    wield(h, staff(h, 2));
    const e = openLine(h, 2);
    const q = h.run.player;
    const m = foeAt(h, q.x + e.x * 2, q.y + e.y * 2);
    h.run.player.hp = 999;
    for (let i = 0; i < 3 && m.hp === 200; i++) h.act({ type: 'fire', x: m.x, y: m.y });
    expect(m.stun).toBeGreaterThan(0);
  });

  it('the AI zaps while charged and swings or waits once the staff is empty', () => {
    const g = game();
    const st = staff(g, 0);
    wield(g, st);
    const d = openLine(g, 3);
    const p = g.run.player;
    const m = foeAt(g, p.x + d.x * 3, p.y + d.y * 3);
    expect(fightAction(g)).toEqual({ type: 'fire', x: m.x, y: m.y });
    st.charges = 0;
    expect(fightAction(g)).toBeNull();
  });

  it('log lines retell in the third person', () => {
    for (const line of Object.values(MAGIC_MESSAGES)) {
      const t = thirdPerson(line.replace('{item}', 'staff of Frost').replace('{n}', '3').replace('{turns}', '12'), 'Sable');
      expect(t).not.toMatch(/\byou\b/i);
    }
  });
});
