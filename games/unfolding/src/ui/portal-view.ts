/**
 * Bet 005: the portal screen. When the hero you're playing steps into their world's
 * portal, it lists the worlds that can take a visitor (no hero in them now, not won)
 * and crosses on a tap. The crossing itself is Game.crossPortal (engine).
 */
import type { Game } from '../engine/game.ts';
import { portalDepth } from '../engine/portal.ts';
import type { Store } from '../engine/world.ts';
import { portalScreen } from '../copy/portal-text.ts';
import { questLine } from '../copy/world-text.ts';
import { questTarget } from '../story/names.ts';
import type { ManyWorlds, PortalChoice } from './many-worlds.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

export type { PortalChoice };

/** Worlds this hero could step into (see ManyWorlds.openWorlds). */
export function portalChoices(game: Game, _store: Store, many: ManyWorlds): PortalChoice[] {
  return many.openWorlds(game);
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
