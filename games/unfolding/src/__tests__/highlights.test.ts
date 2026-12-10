import { describe, expect, it, vi } from 'vitest';
import { memoryKV, Store } from '../engine/world.ts';
import { ManyWorlds } from '../ui/many-worlds.ts';
import { HIGHLIGHTS, highlightOf, movesThisTick, newPace } from '../ui/highlights.ts';

function setup() {
  const kv = memoryKV();
  let t = 0;
  const many = new ManyWorlds(new Store(kv), kv, true, () => (t += 100));
  many.setAlerting(false);
  return many;
}

function live(many: ManyWorlds, seed: number) {
  const id = many.create(seed).id;
  many.quickHero(id);
  return many.pin(id)!;
}

describe('highlights speed (bet 013)', () => {
  it('a quiet stretch races; a foe in sight drops to one move a tick, held for a few ticks', () => {
    const many = setup();
    const g = live(many, 7).game;
    g.run.monsters = [];
    const memo = newPace(g);
    memo.arrivedTurn = -99; // past the new-floor moment
    expect(highlightOf(g, memo)).toBe(null);
    expect(movesThisTick(g, memo)).toBe(HIGHLIGHTS.quietSteps);
    const p = g.run.player;
    g.run.monsters = [{ id: 1, kind: 'rat', x: p.x, y: p.y, hp: 5, maxHp: 5, atk: 1, def: 0, xp: 1, aware: true, stun: 0, element: null } as never];
    expect(highlightOf(g, memo)).toBe('fight');
    expect(movesThisTick(g, memo)).toBe(1);
    g.run.monsters = [];
    for (let i = 0; i < HIGHLIGHTS.hold; i++) expect(movesThisTick(g, memo)).toBe(1);
    expect(movesThisTick(g, memo)).toBe(HIGHLIGHTS.quietSteps);
  });

  it('a new floor and a big hit are worth watching', () => {
    const many = setup();
    const g = live(many, 8).game;
    g.run.monsters = [];
    const memo = newPace(g);
    expect(highlightOf(g, memo)).toBe('new floor');
    memo.arrivedTurn = -99;
    g.run.player.hp -= Math.ceil(g.stats.maxHp * HIGHLIGHTS.bigHit);
    expect(highlightOf(g, memo)).toBe('hurt');
    expect(highlightOf(g, memo)).toBe(null);
  });

  it('at a chosen speed, a quiet world takes that many moves a tick', () => {
    const many = setup();
    const a = live(many, 21);
    a.running = true;
    // Quiet: nothing to fight (which hero the AI picks for this world can change with what it knows).
    a.game.run.monsters = [];
    for (let i = 0; i < 40; i++) many.stepHighlights(4, 4);
    expect(a.game.run.turn).toBeGreaterThan(40);
  });

  it('a world with something worth watching drops to one move every slowTicks ticks (2×)', () => {
    const many = setup();
    const a = live(many, 21);
    a.running = true;
    const step = vi.spyOn(many, 'step');
    a.pace.why = 'fight';
    a.pace.hold = 99;
    for (let i = 0; i < 12; i++) many.stepHighlights(4, 4);
    expect(step).toHaveBeenCalledTimes(3);
  });
});

describe('highlights while watching one world (bet 013 slice 2)', () => {
  it('says why to slow to 2× for a foe in sight, and nothing through a quiet stretch', async () => {
    const { watchSlowFor } = await import('../ui/highlights.ts');
    const many = setup();
    const g = live(many, 9).game;
    g.run.monsters = [];
    const memo = newPace(g);
    memo.arrivedTurn = -99;
    expect(watchSlowFor(g, memo)).toBe(null);
    const p = g.run.player;
    g.run.monsters = [{ id: 1, kind: 'rat', x: p.x, y: p.y, hp: 5, maxHp: 5, atk: 1, def: 0, xp: 1, aware: true, stun: 0, element: null } as never];
    expect(watchSlowFor(g, memo)).toBe('fight');
  });
});

describe('the AI shopping and putting on gear (B-12, B-13)', () => {
  it('new gear and a trade at the merchant linger; the hold after does not', async () => {
    const { lingers } = await import('../ui/highlights.ts');
    const many = setup();
    const g = live(many, 11).game;
    g.run.monsters = [];
    const memo = newPace(g);
    memo.arrivedTurn = -99;
    expect(movesThisTick(g, memo)).toBe(HIGHLIGHTS.quietSteps);
    const p = g.run.player;
    p.weapon = { id: 9999, kind: 'weapon', key: 'sword', name: 'sword', weight: 0, element: null, dur: 0, maxDur: 0 } as never;
    expect(movesThisTick(g, memo)).toBe(1);
    expect(memo.why).toBe('new gear');
    expect(lingers(memo)).toBe(true);
    expect(movesThisTick(g, memo)).toBe(1); // held at 2×, not lingering
    expect(lingers(memo)).toBe(false);
    g.run.pending = { kind: 'shop' };
    expect(highlightOf(g, memo)).toBe('merchant');
    p.gold += 5;
    expect(movesThisTick(g, memo)).toBe(1);
    expect(memo.why).toBe('shopping');
    expect(lingers(memo)).toBe(true);
  });

  it('home waits lingerTicks after a trade instead of slowTicks', () => {
    const many = setup();
    const a = live(many, 21);
    a.running = true;
    const step = vi.spyOn(many, 'step');
    a.pace.why = 'shopping';
    a.pace.fresh = true;
    a.pace.hold = 99;
    for (let i = 0; i < 6; i++) many.stepHighlights(4, 2, 6);
    expect(step).toHaveBeenCalledTimes(1);
  });

  it('the AI flashes its buys and new gear; the player does not', () => {
    const many = setup();
    const g = live(many, 12).game;
    const p = g.run.player;
    const sword = { id: 9998, kind: 'weapon', key: 'sword', name: 'sword', atk: 9, weight: 0, element: null, dur: 0, maxDur: 0 } as never;
    p.inventory.push(sword);
    g.events.splice(0);
    g.aiPlaying = false;
    g.act({ type: 'equip', id: 9998 });
    expect(g.events.some((e) => e.type === 'say')).toBe(false);
    g.act({ type: 'unequip', slot: 'weapon' });
    g.aiPlaying = true;
    g.act({ type: 'equip', id: 9998 });
    expect(g.events.some((e) => e.type === 'say' && e.tone === 'good')).toBe(true);
  });
});
