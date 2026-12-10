import { describe, expect, it } from 'vitest';
import { memoryKV, Store } from '../engine/world.ts';
import { ManyWorlds } from '../ui/many-worlds.ts';
import { shopNoteNow, shopStep, type ShopMemo } from '../ui/shop-summary.ts';
import { pairHintsHTML, synergiesHTML } from '../ui/hud.ts';

function live(seed: number) {
  const kv = memoryKV();
  let t = 0;
  const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
  many.setAlerting(false);
  const id = many.create(seed).id;
  many.quickHero(id);
  return many.pin(id)!.game;
}

const item = (id: number, extra: object) => ({ id, kind: 'weapon', key: 'sword', name: 'sword', atk: 3, weight: 0, element: null, dur: 0, maxDur: 0, ...extra }) as never;

describe('the AI shop summary on Home (B-12 follow-on)', () => {
  it('sums up a visit when the hero walks away, until it leaves the floor', () => {
    const g = live(31);
    const p = g.run.player;
    p.gold = 999;
    g.run.floor.merchant = { pos: { x: p.x, y: p.y }, stock: [item(801, { name: 'short sword' }), item(802, { name: 'club' })] } as never;
    p.inventory.push(item(803, { name: 'dagger' }));
    g.run.pending = { kind: 'shop' };
    const memo: ShopMemo = {};
    const step = (a: never) => shopStep(g, a, memo, () => g.act(a));
    step({ type: 'buy', id: 801 } as never);
    step({ type: 'sell', id: 803 } as never);
    expect(shopNoteNow(g, memo)).toBe(null); // still at the counter
    step({ type: 'leaveShop' } as never);
    const text = shopNoteNow(g, memo)!;
    expect(text).toMatch(/^Shop: bought .+ · sold .+/);
    g.run.depth += 1;
    expect(shopNoteNow(g, memo)).toBe(null);
  });

  it('a visit with no trades leaves no line', () => {
    const g = live(32);
    g.run.floor.merchant = { pos: { x: 0, y: 0 }, stock: [] } as never;
    g.run.pending = { kind: 'shop' };
    const memo: ShopMemo = {};
    shopStep(g, { type: 'leaveShop' } as never, memo, () => g.act({ type: 'leaveShop' } as never));
    expect(shopNoteNow(g, memo)).toBe(null);
  });
});

describe('synergy chips and pack hints (bet 022 UI)', () => {
  it('a chip shows for each pair on; an enchanted item names its partner', () => {
    const g = live(33);
    const p = g.run.player;
    p.buffs = {};
    p.weapon = item(811, { enchant: 'vampiric' });
    expect(synergiesHTML(p, 'sb')).toBe('');
    const hints = pairHintsHTML(p.weapon!, g);
    expect(hints).toContain('Pairs with Might: Bloodlust');
    expect(hints).not.toContain('ready');
    p.buffs = { might: 10 };
    expect(synergiesHTML(p, 'sb')).toContain('Bloodlust');
    expect(pairHintsHTML(p.weapon!, g)).toContain('pair-hint ready');
  });

  it('pairs that need another character stay hidden', () => {
    const g = live(34);
    const p = g.run.player;
    p.character = 'forager';
    const keen = pairHintsHTML(item(812, { enchant: 'keen' }), g);
    expect(keen).toBe(''); // Cutthroat is the Rogue's pair
  });
});
