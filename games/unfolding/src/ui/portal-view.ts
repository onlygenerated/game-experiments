/**
 * Bet 005: the portal screen. When the hero you're playing steps into their world's
 * portal, it lists the worlds that can take a visitor (no hero in them now, not won)
 * and crosses on a tap. The crossing itself is Game.crossPortal (engine).
 */
import type { Game } from '../engine/game.ts';
import { openToVisitors, portalDepth } from '../engine/portal.ts';
import type { RunState, World } from '../engine/types.ts';
import type { Store } from '../engine/world.ts';
import { portalScreen } from '../copy/portal-text.ts';
import { questLine, questTarget } from '../copy/world-text.ts';
import { approvedSet, type ManyWorlds } from './many-worlds.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

export interface PortalChoice {
  world: World;
  run: RunState | null;
}

/**
 * Worlds this hero could step into: every other world open to visitors. A hero you built
 * and approved who hasn't set off yet keeps their world; a live world's run is read from
 * its lane (newer than the save).
 */
export function portalChoices(game: Game, store: Store, many: ManyWorlds): PortalChoice[] {
  const approved = approvedSet(store.kv);
  const out: PortalChoice[] = [];
  for (const world of store.worlds()) {
    if (world.id === game.world.id) continue;
    const lane = many.lane(world.id);
    const run = lane ? lane.game.run : store.run(world.id);
    if (!openToVisitors(world, run)) continue;
    if (run && !run.over && approved.has(world.id)) continue;
    out.push({ world, run });
  }
  return out;
}

/** Who was here last, in a few words. */
function lastHero(c: PortalChoice): string {
  const r = c.run;
  if (r?.left) return portalScreen('rowLeft', { name: r.left.name, world: r.left.toName });
  const end = c.world.history[c.world.history.length - 1];
  if (r?.over || end) return portalScreen('rowFell', { name: r?.player.name ?? end!.name, n: r?.depth ?? end!.depth });
  return portalScreen('rowNobody');
}

export function portalHTML(game: Game, choices: PortalChoice[]): string {
  const p = game.run.player;
  const rows = choices
    .map((c) => {
      const m = c.world.model;
      const goal = m ? questLine(m.descriptors.goal, questTarget(c.world.seed, m.descriptors.goal, m.descriptors.family), c.world.heart ?? 0) : '';
      return `<li class="portal-row">
        <div><b>${esc(c.world.name)}</b>
        <span class="muted small">${esc(lastHero(c))} · ${esc(portalScreen('rowPortal', { n: portalDepth(c.world) ?? 0 }))}</span>
        ${goal ? `<span class="portal-goal">${esc(goal)}</span>` : ''}</div>
        <button class="primary" data-cmd="portal-cross" data-world="${c.world.id}">${esc(portalScreen('cross'))}</button>
      </li>`;
    })
    .join('');
  return `<div class="modal portal-pick" role="dialog" aria-label="${esc(portalScreen('title'))}">
    <header class="modal-head"><span class="eyebrow">${esc(portalScreen('eyebrow', { n: game.run.depth }))}</span>
    <h1>${esc(portalScreen('title'))}</h1>
    <p class="muted">${esc(choices.length ? portalScreen('lede', { name: p.name, world: game.world.name }) : portalScreen('none'))}</p></header>
    ${rows ? `<ul class="portal-list">${rows}</ul>` : ''}
    <footer class="confirm-btns"><button class="ghost" data-cmd="dismiss"><kbd>Esc</kbd> ${esc(portalScreen('stay'))}</button></footer>
  </div>`;
}
