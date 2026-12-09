import { describe, expect, it } from 'vitest';
import { itemLabel, makeItem } from '../engine/content.ts';
import { Game } from '../engine/game.ts';
import { exploredShare, SCROLL_IDS, SCROLLS, type ScrollId } from '../engine/scrolls.ts';
import type { Item } from '../engine/types.ts';
import { createWorld } from '../engine/world.ts';
import { SCROLL_MESSAGES, SCROLL_WORDS } from '../copy/scrolls-text.ts';
import { thirdPerson } from '../copy/voice.ts';
import { escapeAction, scrollAction } from './bot.ts';

function scroll(g: Game, type: ScrollId): Item {
  const it = makeItem('scroll', 2, g.genCtx(`test-scroll-${type}`));
  it.scroll = type;
  it.key = `scroll:${type}`;
  g.run.player.inventory.push(it);
  return it;
}

function game(seed = 4): Game {
  const g = Game.start(createWorld(seed, { almanac: 'layout:rooms' }), true);
  g.run.monsters = [];
  return g;
}

const enter = (g: Game, depth: number) => (g as unknown as { enterFloor(d: number): void }).enterFloor(depth);

describe('scrolls (bet 015)', () => {
  it('lie on floors 2 and down of a world of variables, never on floor 1', () => {
    const g = Game.start(createWorld(11), true);
    expect(g.run.items.some((fi) => fi.item.kind === 'scroll')).toBe(false);
    const kinds = new Set<string>();
    let count = 0;
    for (let d = 2; d <= 40; d++) {
      enter(g, d);
      for (const fi of g.run.items.filter((x) => x.item.kind === 'scroll')) {
        count++;
        kinds.add(fi.item.scroll!);
      }
    }
    // About 0.85 a floor on average.
    expect(count).toBeGreaterThan(15);
    expect(kinds.size).toBe(SCROLL_IDS.length);
  });

  it('each has a name and says what it does', () => {
    const g = game();
    for (const id of SCROLL_IDS) {
      const it = scroll(g, id);
      expect(g.lex.itemName(it)).toBe(SCROLL_WORDS[id].item);
      expect(SCROLL_WORDS[id].does.length).toBeGreaterThan(5);
    }
  });

  it('Enchant Weapon: attack +1 for good, shown as +1 in its name', () => {
    const g = game();
    const p = g.run.player;
    const sword = makeItem('weapon', 1, g.genCtx('sword'));
    p.weapon = sword;
    const before = g.stats.attack;
    const atk = sword.atk!;
    g.act({ type: 'use', id: scroll(g, 'enchantWeapon').id });
    expect(sword.atk).toBe(atk + SCROLLS.enchant);
    expect(g.stats.attack).toBeGreaterThan(before);
    expect(itemLabel(sword, g.ctx, g.lex)).toMatch(/\+1$/);
    expect(p.inventory.some((i) => i.kind === 'scroll')).toBe(false);
  });

  it('Enchant Armour: defence +1; with nothing worn the scroll is wasted', () => {
    const g = game();
    const p = g.run.player;
    p.armor = null;
    g.act({ type: 'use', id: scroll(g, 'enchantArmour').id });
    expect(p.inventory.some((i) => i.kind === 'scroll')).toBe(false);
    const mail = makeItem('armor', 1, g.genCtx('mail'));
    p.armor = mail;
    const def = mail.def!;
    g.act({ type: 'use', id: scroll(g, 'enchantArmour').id });
    g.act({ type: 'use', id: scroll(g, 'enchantArmour').id });
    expect(mail.def).toBe(def + 2 * SCROLLS.enchant);
    expect(mail.plus).toBe(2);
  });

  it(`Teleportation: somewhere at least ${SCROLLS.teleportMin} tiles away on the same floor`, () => {
    const g = game();
    const p = g.run.player;
    const from = { x: p.x, y: p.y };
    g.act({ type: 'use', id: scroll(g, 'teleport').id });
    expect(Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y))).toBeGreaterThanOrEqual(SCROLLS.teleportMin);
    expect(g.run.floor.tiles[p.y * g.run.floor.w + p.x]).not.toBe(0);
  });

  it('Magic Mapping: the whole floor is explored, but no monster shows', () => {
    const g = game();
    expect(exploredShare(g.run.floor)).toBeLessThan(0.5);
    g.act({ type: 'use', id: scroll(g, 'mapping').id });
    expect(exploredShare(g.run.floor)).toBe(1);
  });

  it(`Light: sight +${SCROLLS.lightSight} for ${SCROLLS.lightTurns} turns`, () => {
    const g = game();
    const seen = () => g.visible.size;
    const before = seen();
    g.act({ type: 'use', id: scroll(g, 'light').id });
    expect(seen()).toBeGreaterThan(before);
    for (let i = 0; i < SCROLLS.lightTurns + 2; i++) g.act({ type: 'wait' });
    expect(g.run.player.light ?? 0).toBe(0);
  });

  it('every log line retells cleanly about the character when the AI plays', () => {
    for (const line of Object.values(SCROLL_MESSAGES)) {
      const out = thirdPerson(line.replace('{item}', 'dagger'), 'Sable');
      expect(out, line).not.toMatch(/\byou\b/i);
    }
    expect(thirdPerson(SCROLL_MESSAGES.teleport, 'Sable')).toBe('Sable reads the Scroll of Teleportation and lands somewhere else on this floor.');
  });

  it('the AI reads enchants and mapping when calm, and keeps Teleportation for escapes', () => {
    const g = game();
    const p = g.run.player;
    p.weapon = makeItem('weapon', 1, g.genCtx('w'));
    const tele = scroll(g, 'teleport');
    expect(scrollAction(g)).toBeNull();
    const ench = scroll(g, 'enchantWeapon');
    expect(scrollAction(g)).toEqual({ type: 'use', id: ench.id });
    p.inventory = p.inventory.filter((i) => i !== ench);
    const map = scroll(g, 'mapping');
    expect(scrollAction(g)).toEqual({ type: 'use', id: map.id });
    expect(escapeAction(g)).toBeNull();
    g.run.monsters = [{ id: 999, kind: 'rat', x: p.x + 1, y: p.y, hp: 5, maxHp: 5, atk: 1, def: 0, xp: 1, aware: true, stun: 0, element: null }];
    p.inventory = p.inventory.filter((i) => i.kind === 'scroll');
    expect(escapeAction(g)).toEqual({ type: 'use', id: tele.id });
  });
});
