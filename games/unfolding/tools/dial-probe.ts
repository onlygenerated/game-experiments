/**
 * Dial probe: every level of each rule dial, or the low and high ends of each
 * almanac line, played by the explorer bot on the same seeds. Prints the
 * median depth and flags anything more than 1.5 floors from level 2 / today.
 * The simulator's Low / high probe panel runs the same thing in the browser.
 *
 *   npx vite-node tools/dial-probe.ts [worlds=12] [dials|almanac|<rule>|<line>]
 */
import { ALMANAC_LINES } from '../src/engine/almanac.ts';
import { DIALLED } from '../src/rules/dials.ts';
import { median, runProbe, type ProbeTarget } from '../src/sim/dials-ui.ts';

const N = Number(process.argv[2] ?? 12);
const only = process.argv[3];
const targets: ProbeTarget[] = [
  ...(!only || only === 'dials' || DIALLED.includes(only as never) ? DIALLED.filter((r) => !only || only === 'dials' || r === only).map((rule) => ({ kind: 'dial' as const, rule })) : []),
  ...(!only || only === 'almanac' || ALMANAC_LINES.some((l) => l.key === only) ? ALMANAC_LINES.filter((l) => !only || only === 'almanac' || l.key === only).map((l) => ({ kind: 'alm' as const, key: l.key })) : []),
];
for (const t of targets) {
  const r = await runProbe(t, N, () => {});
  const cells = r.variants.map((v) => {
    const m = median(v.depths);
    const flag = Math.abs(m - r.baseline) > 1.5 ? ' ✗' : '';
    return `${v.label}: ${m}${flag} (${Math.round((v.deaths / v.depths.length) * 100)}% died)`;
  });
  console.log(`${r.name.padEnd(16)} ${cells.join(' · ')}`);
}
