import { describe, expect, it } from 'vitest';
import { roll } from './rng.ts';

function rolls(seed: number, count: number): number[] {
  const out: number[] = [];
  let state = seed;
  for (let i = 0; i < count; i++) {
    const r = roll(state, 6);
    out.push(r.value);
    state = r.state;
  }
  return out;
}

describe('seeded rolls', () => {
  it('replays the same run from the same seed', () => {
    expect(rolls(42, 20)).toEqual(rolls(42, 20));
    expect(rolls(42, 20)).not.toEqual(rolls(43, 20));
  });

  it('stays in range and reaches every face', () => {
    expect(new Set(rolls(7, 600))).toEqual(new Set([1, 2, 3, 4, 5, 6]));
  });
});
