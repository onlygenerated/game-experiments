/**
 * Seeded random numbers (mulberry32), so a run can be replayed and a bug reproduced.
 * The state is a plain number: pass it in, get the next one back.
 */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next };
}

/** A whole number from 1 to `sides`. */
export function roll(state: number, sides: number): { value: number; state: number } {
  const r = nextRandom(state);
  return { value: 1 + Math.floor(r.value * sides), state: r.state };
}
