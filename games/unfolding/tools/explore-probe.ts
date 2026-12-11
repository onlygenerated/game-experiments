/**
 * B-28 explore probe: how carefully the explorer walks a floor.
 * `npx vite-node tools/explore-probe.ts [worlds]`
 * Per floor: trap hits (steps onto a known ember or frost stone while Elements is on),
 * U-turns (a step straight back the way it just came), and revisits (steps onto a tile it
 * already stood on this floor), and returns (heading back for a target it had turned away
 * from on this floor before reaching it: a back-and-forth trip). Also depth reached and deaths, so careful doesn't mean worse.
 */
import { Game } from '../src/engine/game.ts';
import { Rng } from '../src/engine/rng.ts';
import { createWorld } from '../src/engine/world.ts';
import { idx } from '../src/engine/dungeon.ts';
import { explorerAction, exploreHeading } from '../src/__tests__/bot.ts';

const n = Number(process.argv[2] ?? 60);
const t = { floors: 0, elementFloors: 0, trapHits: 0, knownTrapHits: 0, uturns: 0, returns: 0, revisits: 0, steps: 0, turns: 0, depth: 0, deaths: 0 };
for (let seed = 1; seed <= n; seed++) {
  const g = Game.start(createWorld(seed));
  const rng = new Rng(seed);
  let floor = g.run.floor;
  let stood = new Set<number>();
  let last: { dx: number; dy: number } | null = null;
  const start = g.run.turn;
  let abandoned = new Set<string>();
  let heading: string | undefined;
  const newFloor = () => {
    t.floors++;
    if (g.has('elements')) t.elementFloors++;
    floor = g.run.floor;
    stood = new Set([idx(floor, g.run.player.x, g.run.player.y)]);
    last = null;
    abandoned = new Set();
    heading = undefined;
  };
  newFloor();
  for (let i = 0; i < 40000 && !g.run.over && g.run.depth <= 10; i++) {
    const p = g.run.player;
    const bx = p.x;
    const by = p.y;
    const f0 = g.run.floor;
    const known = g.has('elements') ? Object.keys(f0.glimmer).map(Number).filter((k) => f0.explored[k]) : [];
    g.act(explorerAction(g, rng));
    g.events = [];
    const h = exploreHeading(g);
    const now = h ? `${h.x},${h.y}` : undefined;
    if (now !== heading && g.run.floor === f0) {
      if (heading && heading !== `${bx},${by}`) abandoned.add(heading);
      if (now && abandoned.has(now)) t.returns++;
      if (now) heading = now;
    }
    if (g.run.floor !== floor) {
      newFloor();
      continue;
    }
    if (p.x === bx && p.y === by) continue;
    const dx = p.x - bx;
    const dy = p.y - by;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      last = null; // teleport
      continue;
    }
    t.steps++;
    const i2 = idx(floor, p.x, p.y);
    if (g.has('elements') && floor.glimmer[i2]) {
      t.trapHits++;
      if (known.includes(i2)) t.knownTrapHits++;
    }
    if (last && last.dx === -dx && last.dy === -dy) t.uturns++;
    if (stood.has(i2)) t.revisits++;
    stood.add(i2);
    last = { dx, dy };
  }
  t.turns += g.run.turn - start;
  t.depth += g.run.depth;
  if (g.run.over && !g.run.won) t.deaths++;
}
const per = (k: number, d = t.floors) => +(k / d).toFixed(2);
console.log(
  JSON.stringify({
    worlds: n,
    floors: t.floors,
    trapHitsPerElementFloor: per(t.trapHits, t.elementFloors),
    knownTrapHitsPerElementFloor: per(t.knownTrapHits, t.elementFloors),
    returnsPerFloor: per(t.returns),
    uturnsPerFloor: per(t.uturns),
    revisitShare: per(t.revisits, t.steps),
    stepsPerFloor: per(t.steps),
    avgDepth: per(t.depth, n),
    deaths: t.deaths,
  }),
);
