/**
 * How player-facing text writes a modifier: always as a plain number, never as
 * words like "half again" or "twice as often" (DECISIONS 2026-12-08).
 *   times(1.5) → "×1.5"   plus(2) → "+2"   plus(-1) → "−1"   pct(0.25) → "25%"
 */
const num = (n: number) => String(Math.round(n * 100) / 100);

/** A multiplier: ×1.5, ×0.5, ×2. */
export const times = (n: number) => `×${num(n)}`;

/** A flat change with its sign: +2, −1 (a real minus sign). */
export const plus = (n: number) => (n < 0 ? `−${num(-n)}` : `+${num(n)}`);

/** A fraction as a percentage: 0.25 → 25%. */
export const pct = (fraction: number) => `${num(fraction * 100)}%`;
