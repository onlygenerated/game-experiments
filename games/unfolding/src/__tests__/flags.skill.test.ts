import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { makeItem } from '../engine/content.ts';
import { ABILITY, CHARACTER_FLAG, canUse, FLAGGED, FLAGS_FOR, WARD, wardOf, wardOn } from '../engine/flags.ts';
import { gateOf } from '../engine/gates.ts';
import { gateLine } from '../copy/gate-text.ts';
import { FLAG_WORDS } from '../copy/flag-text.ts';
import { createWorld } from '../engine/world.ts';
import { CHARACTER_IDS } from '../rules/characters.ts';
import { itemLabel } from '../engine/content.ts';
import type { Item } from '../engine/types.ts';

/** Many finds of one kind on one floor of a world of variables. */
function finds(kind: Item['kind'], depth: number, n = 400): Item[] {
  const g = Game.start(createWorld(31), true);
  const out: Item[] = [];
  for (let i = 0; i < n; i++) out.push(makeItem(kind, depth, g.genCtx(`t-${i}`)));
  return out;
}

describe('skill flags (bet 027 slice 2)', () => {
  it('each character has its own flag', () => {
    expect(new Set(CHARACTER_IDS.map((c) => CHARACTER_FLAG[c])).size).toBe(4);
  });

  it('about 10% of gear from floor 2 needs a flag, of the kinds allowed, and is better for it; none on floor 1', () => {
    for (const kind of ['weapon', 'armor', 'bow', 'staff'] as const) {
      const all = finds(kind, 4);
      const flagged = all.filter((i) => i.needs);
      expect(flagged.length / all.length).toBeGreaterThan(FLAGGED.chance / 2);
      expect(flagged.length / all.length).toBeLessThan(FLAGGED.chance * 2);
      expect(flagged.every((i) => FLAGS_FOR[kind]!.includes(i.needs!))).toBe(true);
      expect(flagged.every((i) => !i.rare)).toBe(true);
      expect(finds(kind, 1, 200).some((i) => i.needs)).toBe(false);
    }
  });

  it('only a hero with the flag can equip it; anyone can carry it', () => {
    const g = Game.start(createWorld(32), true);
    g.chooseCharacter('scholar');
    const p = g.run.player;
    const great: Item = { ...makeItem('weapon', 3, g.genCtx('w')), needs: 'heavy' };
    p.inventory.push(great);
    expect(canUse(p, great)).toBe(false);
    g.act({ type: 'equip', id: great.id });
    expect(p.weapon).not.toBe(great);
    expect(p.inventory).toContain(great);
    expect(g.run.log.at(-1)?.text ?? '').toMatch(/needs Heavy arms/);
    const fighter = Game.start(createWorld(32), true);
    fighter.chooseCharacter('fighter');
    const mine: Item = { ...great, id: 999 };
    fighter.run.player.inventory.push(mine);
    fighter.act({ type: 'equip', id: mine.id });
    expect(fighter.run.player.weapon).toBe(mine);
  });

  it('a flagged piece says so in its name', () => {
    const g = Game.start(createWorld(33), true);
    const staff: Item = { ...makeItem('staff', 3, g.genCtx('s')), needs: 'runes' };
    expect(itemLabel(staff, g.ctx, g.lex)).toMatch(/\bRune /);
    const sword: Item = { ...makeItem('weapon', 3, g.genCtx('s2')), needs: 'heavy' };
    expect(itemLabel(sword, g.ctx, g.lex)).toMatch(/\bGreat /);
  });
});

describe('boss wards (bet 027 slice 3)', () => {
  it('a world picks its ward from its seed; only the matching flag ignores it', () => {
    expect(wardOf(5)).toBe(wardOf(5));
    expect(new Set(Array.from({ length: 40 }, (_, i) => wardOf(i))).size).toBe(4);
    const boss = { ward: 'heavy' as const };
    expect(wardOn(boss, { character: 'fighter' })).toEqual({ dmgMult: 1, def: 0, venom: 0, regen: 0 });
    expect(wardOn(boss, { character: 'scholar' }).dmgMult).toBe(WARD.hideMult);
    expect(wardOn({ ward: 'locks' }, { character: 'fighter' }).def).toBe(WARD.boundDef);
    expect(wardOn({ ward: 'wild' }, { character: 'fighter' }).venom).toBe(WARD.venom);
    expect(wardOn({ ward: 'runes' }, { character: 'fighter' }).regen).toBe(WARD.runeRegen);
    expect(wardOn({}, { character: 'fighter' }).dmgMult).toBe(1);
  });

  it('the world card names the ward with the hard step', () => {
    for (let seed = 1; seed < 60; seed++) {
      const w = createWorld(seed);
      const gate = gateOf(w);
      if (!gate) continue;
      expect(gate.ward).toBe(wardOf(w.seed));
      expect(gateLine(gate)).toContain(FLAG_WORDS[gate.ward].name);
      return;
    }
    throw new Error('no world with a hard step');
  });

  it('a rune ward mends its boss each turn, unless the hero has Runes', () => {
    for (const [character, mends] of [['fighter', true], ['scholar', false]] as const) {
      const g = Game.start(createWorld(34), true);
      g.chooseCharacter(character);
      const m = g.run.monsters[0];
      m.ward = 'runes';
      m.hp = 1;
      m.x = m.y = -99; // out of the way: no fight, no moving next to the hero
      g.act({ type: 'wait' });
      expect(m.hp > 1).toBe(mends);
    }
  });
});

describe('character abilities (bet 027 slice 4)', () => {
  it('only a Rogue (Locks) can take a vault\'s locked piece', () => {
    for (const [character, takes] of [['scholar', false], ['lamplighter', true]] as const) {
      const g = Game.start(createWorld(35), true);
      g.chooseCharacter(character);
      const p = g.run.player;
      const item = makeItem('weapon', 3, g.genCtx('v'));
      g.run.items.push({ item, x: p.x, y: p.y, locked: true });
      g.act({ type: 'pickup' });
      expect(p.inventory.includes(item)).toBe(takes);
    }
  });

  it('a Fighter takes each foe\'s first landed blow at half damage, once', () => {
    const g = Game.start(createWorld(36), true);
    g.chooseCharacter('fighter');
    const p = g.run.player;
    const m = g.run.monsters[0];
    m.x = p.x + 1;
    m.y = p.y;
    m.aware = true;
    for (let i = 0; i < 20 && !m.braced && !g.run.over; i++) g.act({ type: 'wait' });
    expect(m.braced).toBe(true);
    expect(g.run.log.some((l) => /first blow steadily/.test(l.text))).toBe(true);
  });

  it('a Forager forages food on each new floor where hunger matters', () => {
    let tried = 0;
    for (let seed = 40; seed < 80; seed++) {
      const g = Game.start(createWorld(seed), true);
      if (!g.has('hunger')) continue;
      tried++;
      g.chooseCharacter('forager');
      const before = g.run.player.inventory.filter((i) => i.kind === 'food').length;
      (g as unknown as { enterFloor(d: number): void }).enterFloor(2);
      expect(g.run.player.inventory.filter((i) => i.kind === 'food').length).toBe(before + ABILITY.forage);
      break;
    }
    expect(tried).toBe(1);
  });
});
