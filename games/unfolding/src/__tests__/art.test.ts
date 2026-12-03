import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../engine/content.ts';
import { foeTraits } from '../ui/art/traits.ts';

const of = (k: keyof typeof MONSTERS, extra = {}) => {
  const d = MONSTERS[k];
  return foeTraits({ maxHp: d.hp, atk: d.atk, def: d.def, speed: d.speed, erratic: d.erratic, ...extra });
};

describe('foe shapes follow abilities', () => {
  it('harder hitters grow more and longer spines', () => {
    const weak = foeTraits({ maxHp: 5, atk: 1, def: 0, speed: 1 });
    const strong = foeTraits({ maxHp: 5, atk: 4, def: 0, speed: 1 });
    expect(strong.spikes).toBeGreaterThan(weak.spikes);
    expect(strong.spikeLen).toBeGreaterThan(weak.spikeLen);
  });

  it('defence makes the body blocky, none leaves it round', () => {
    expect(of('rat').sides).toBe(0);
    expect(of('goblin').sides).toBeGreaterThan(0);
    expect(foeTraits({ maxHp: 5, atk: 1, def: 3, speed: 1 }).sides).toBeLessThan(of('goblin').sides);
  });

  it('speed sets the silhouette, erratic movers get wings', () => {
    expect(of('bat').pace).toBe('swift');
    expect(of('bat').erratic).toBe(true);
    expect(of('slime').pace).toBe('sluggish');
    expect(of('rat').pace).toBe('steady');
  });

  it('more health is a bigger body', () => {
    expect(of('slime').mass).toBeGreaterThan(of('rat').mass);
  });

  it('abilities only show when a rule turns them on', () => {
    expect(of('goblin').ranged).toBe(false);
    expect(of('goblin', { ranged: true }).ranged).toBe(true);
    expect(of('rat', { element: 'ember' }).element).toBe('ember');
  });
});
