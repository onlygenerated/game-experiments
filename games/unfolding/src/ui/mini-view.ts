/**
 * Idea I-05 (bet 006): a live mini view on each dashboard card. A small crop of
 * the map around the hero, drawn with the same tile and sprite art as the main
 * map but none of its extras: no lighting, glow, animation, props or effects.
 * The dashboard redraws it only when that world has moved, a few times a second.
 */
import { MONSTERS } from '../engine/content.ts';
import { idx } from '../engine/dungeon.ts';
import type { Game } from '../engine/game.ts';
import { T_HEART, T_STAIRS, T_UP, T_WALL } from '../engine/types.ts';
import { drawArcherMark, drawBossMark, drawFoe, drawHeart, drawHunterMark, drawRareSparkle, drawRelic, drawPortal, drawItem, drawKey, drawLock, drawPlayer, drawStairs } from './art/sprites.ts';
import { strataPalette } from './art/strata.ts';
import { drawFloor, drawWall, palette, tileHash } from './art/tiles.ts';
import { foeTraits } from './art/traits.ts';
import { COLORS } from './render.ts';

/** Tiles across and down. Odd, so the hero sits in the middle. */
export const MINI_W = 9;
export const MINI_H = 7;

/**
 * Draw `game`'s map around its hero into `canvas`, sized to the canvas's CSS
 * width. Returns false when the canvas isn't laid out (nothing drawn).
 */
export function drawMini(canvas: HTMLCanvasElement, game: Game): boolean {
  const cssW = canvas.clientWidth;
  if (!cssW) return false;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = Math.max(4, Math.floor((cssW * dpr) / MINI_W));
  const W = c * MINI_W;
  const H = c * MINI_H;
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const run = game.run;
  const f = run.floor;
  const p = run.player;
  const dark = game.has('darkness');
  const T = game.lex.premise.tiles;
  const P = strataPalette(palette(T), run.depth);
  const seed = game.world.seed;
  const cave = !!f.caverns;
  // Centre on the hero, but keep the crop on the floor's grid.
  const ox = Math.max(0, Math.min(f.w - MINI_W, p.x - (MINI_W >> 1)));
  const oy = Math.max(0, Math.min(f.h - MINI_H, p.y - (MINI_H >> 1)));
  const wall = (x: number, y: number) => x < 0 || y < 0 || x >= f.w || y >= f.h || f.tiles[y * f.w + x] === T_WALL;
  const open = (x: number, y: number) => !wall(x, y);
  const shown = (i: number) => !dark || game.visible.has(i) || f.explored[i] === 1;
  const sees = (x: number, y: number) => game.visible.has(idx(f, x, y));

  ctx.fillStyle = T.void;
  ctx.fillRect(0, 0, W, H);
  for (let ty = 0; ty < MINI_H; ty++) {
    for (let tx = 0; tx < MINI_W; tx++) {
      const x = ox + tx;
      const y = oy + ty;
      if (x >= f.w || y >= f.h) continue;
      const i = idx(f, x, y);
      if (!shown(i)) continue;
      const sx = tx * c;
      const sy = ty * c;
      const tl = f.tiles[i];
      const h = tileHash(seed, run.depth, x, y);
      if (tl === T_WALL) {
        const edge = open(x - 1, y) || open(x + 1, y) || open(x, y - 1) || open(x, y + 1) || open(x - 1, y - 1) || open(x + 1, y - 1) || open(x - 1, y + 1) || open(x + 1, y + 1);
        if (!edge) {
          ctx.fillStyle = P.rock;
          ctx.fillRect(sx, sy, c, c);
        } else drawWall(ctx, sx, sy, c, P, !wall(x, y + 1), { n: !wall(x, y - 1), w: !wall(x - 1, y), e: !wall(x + 1, y) }, x, y, h);
        continue;
      }
      drawFloor(ctx, sx, sy, c, P, !!T.floorAlt && (x + y) % 2 === 1, h, tileHash(seed, run.depth, x, y, 1), cave, { n: wall(x, y - 1), w: wall(x - 1, y), e: wall(x + 1, y) });
      if (tl === T_STAIRS) drawStairs(ctx, sx, sy, c, true, P.floor, COLORS.stairs);
      else if (tl === T_UP) drawStairs(ctx, sx, sy, c, false, P.floor, COLORS.stairsUp);
      else if (tl === T_HEART) drawHeart(ctx, sx + c / 2, sy + c / 2, c, COLORS.heart, 0, true);
    }
  }

  const inCrop = (x: number, y: number) => x >= ox && y >= oy && x < ox + MINI_W && y < oy + MINI_H;
  const cx = (x: number) => (x - ox) * c + c / 2;
  const cy = (y: number) => (y - oy) * c + c / 2;
  const elements = game.has('elements');
  for (const fi of run.items) {
    if (!inCrop(fi.x, fi.y) || !sees(fi.x, fi.y)) continue;
    const el = fi.item.element && elements ? game.lex.element(fi.item.element).color : null;
    drawItem(ctx, cx(fi.x), cy(fi.y), c, fi.item, fi.item.rare ? COLORS.rare : COLORS[fi.item.kind], el, 0, true);
    if (fi.item.rare) drawRareSparkle(ctx, cx(fi.x), cy(fi.y), c, COLORS.rare, 0, true);
  }
  const relic = run.floor.relic;
  if (relic && inCrop(relic.x, relic.y) && sees(relic.x, relic.y)) drawRelic(ctx, cx(relic.x), cy(relic.y), c, COLORS.relic, 0, true);
  const portal = run.floor.portal;
  if (portal && inCrop(portal.x, portal.y) && sees(portal.x, portal.y)) drawPortal(ctx, cx(portal.x), cy(portal.y), c, COLORS.portal, 0, true);
  const key = run.floor.key;
  if (key) {
    const st = run.floor.stairs;
    if (inCrop(st.x, st.y) && run.floor.tiles[idx(run.floor, st.x, st.y)] === T_STAIRS) drawLock(ctx, cx(st.x) - c / 2, cy(st.y) - c / 2, c, COLORS.stairs);
    if (inCrop(key.x, key.y) && sees(key.x, key.y)) drawKey(ctx, cx(key.x), cy(key.y), c, COLORS.key, 0, true);
  }
  const ranged = game.ctx.harm === 'volley';
  const foes = run.monsters.filter((m) => inCrop(m.x, m.y) && sees(m.x, m.y)).sort((a, b) => a.y - b.y);
  for (const m of foes) {
    const def = MONSTERS[m.kind];
    const tr = foeTraits({ maxHp: m.maxHp, atk: m.atk, def: m.def, speed: def.speed, erratic: def.erratic, ranged: ranged && !!def.skirmish, element: elements ? m.element : null });
    const X = cx(m.x);
    const Y = cy(m.y);
    drawFoe(ctx, X, Y, c, tr, game.lex.foe(m.kind).color, {
      t: 0,
      seed: (m.id * 0.618) % 1,
      aware: !dark || m.aware,
      stunned: m.stun > 0,
      facing: { x: p.x >= m.x ? 1 : -1, y: 0 },
      look: { x: p.x - m.x, y: p.y - m.y },
      still: true,
    });
    if (m.hunter) drawHunterMark(ctx, X, Y, c, COLORS.hunter, 0, true);
    if (m.boss) drawBossMark(ctx, X, Y, c, COLORS.boss, 0, true);
    if (m.archer) drawArcherMark(ctx, X, Y, c, COLORS.archer);
    if (m.hp < m.maxHp) {
      const w = c * 0.7;
      const by = Y + c / 2 - Math.max(2, c * 0.1);
      ctx.fillStyle = 'rgba(10,6,8,0.85)';
      ctx.fillRect(X - w / 2 - 1, by - 1, w + 2, Math.max(2, c * 0.08) + 2);
      ctx.fillStyle = COLORS.bad;
      ctx.fillRect(X - w / 2, by, Math.max(1, (w * m.hp) / m.maxHp), Math.max(2, c * 0.08));
    }
  }
  const weapon = p.weapon;
  drawPlayer(ctx, cx(p.x), cy(p.y), c, {
    t: 0,
    facing: { x: 1, y: 0 },
    weapon: weapon?.atk ?? 0,
    weaponColor: weapon?.element && elements ? game.lex.element(weapon.element).color : COLORS.weapon,
    armour: p.armor?.def ?? 0,
    still: true,
  });
  // Remembered but out of sight: dimmed, so you can tell what the hero sees now.
  if (dark) {
    ctx.fillStyle = 'rgba(4,5,8,0.55)';
    for (let ty = 0; ty < MINI_H; ty++) {
      for (let tx = 0; tx < MINI_W; tx++) {
        const x = ox + tx;
        const y = oy + ty;
        if (x < f.w && y < f.h && !game.visible.has(idx(f, x, y))) ctx.fillRect(tx * c, ty * c, c, c);
      }
    }
  }
  return true;
}
