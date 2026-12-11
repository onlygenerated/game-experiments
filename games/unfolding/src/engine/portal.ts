/**
 * Portals (bet 005): every world of variables has one portal, on a floor between
 * BALANCE.portals.depth, above its last floor. A hero standing in it can step out of
 * their world and into another world that has no hero in it now (its hero fell or
 * left, or it never had one), arriving on that world's portal floor with everything
 * they carry, to carry on its quest. The world they leave waits, open, for a visitor.
 *
 * Crossing itself is Game.crossPortal (it needs the game's floor handling).
 */
import { BALANCE as B } from './balance.ts';
import { hashSeed, Rng } from './rng.ts';
import type { RunState, World } from './types.ts';

/** The floor this world's portal stands on, or null (an older kind of world, or too shallow). */
export function portalDepth(world: World): number | null {
  if (!world.model) return null;
  const [lo, hi] = B.portals.depth;
  const top = Math.min(hi, (world.heart ?? hi + 1) - 1);
  if (top < 2) return null;
  const from = Math.min(lo, top);
  return new Rng(hashSeed(world.seed, 'portal')).int(from, top);
}

/** Has anyone won this world? A won world is finished: no portal leads into it. */
export function worldWon(world: World): boolean {
  return world.history.some((c) => c.won);
}

/**
 * Can a hero step into this world through a portal? It needs a portal, must not be won,
 * and must have no hero in it now: no run, a run whose hero fell or left (`over`), or a
 * run whose hero never took a step (`turn` 0). The UI decides whether a hero that is
 * built and approved but hasn't set off should keep the world for itself.
 */
export function openToVisitors(world: World, run: RunState | null): boolean {
  if (portalDepth(world) === null || worldWon(world)) return false;
  if (!run) return true;
  if (run.won) return false;
  // A hero sent into a fallen or left world (bet 030, B-19) holds it, even before setting off.
  if (!run.over && (run.rejoined || run.recover)) return false;
  return run.over || run.turn === 0;
}
