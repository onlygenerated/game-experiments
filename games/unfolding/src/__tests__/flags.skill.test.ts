import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { makeItem } from '../engine/content.ts';
import { CHARACTER_FLAG, canUse, FLAGGED, FLAGS_FOR } from '../engine/flags.ts';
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
