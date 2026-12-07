/**
 * The opening card (bet 003): a new world is born with its whole rulebook, and
 * this card is the first thing you see: every rule in the same order each world,
 * a notched slider for its level, coloured where it is weaker, stronger or absent
 * compared with the usual game. One glance, one tap to descend.
 */
import type { Game } from '../engine/game.ts';
import type { RuleId } from '../engine/types.ts';
import { isDialled, LEVEL_NAME } from '../rules/dials.ts';
import { RULE_ORDER, RULES } from '../rules/rules.ts';
import { levelWhat } from '../theme/dials-text.ts';
import { esc } from './hud.ts';
import '../styles/opening.css';

/** Level 2 (Firm) is the game as it always was: the usual setting every rule is measured from. */
const USUAL = 2;

/** How a level sits against the usual game, for colour: absent, weaker, usual or stronger. */
export function shade(lv: number): 'absent' | 'low' | 'usual' | 'high' {
  return lv === 0 ? 'absent' : lv < USUAL ? 'low' : lv === USUAL ? 'usual' : 'high';
}

/** A notched slider, 0 (absent) to 4, the knob on this world's level and a tick at the usual one. */
function slider(lv: number): string {
  let notches = '';
  for (let i = 0; i <= 4; i++) notches += `<i class="n${i === USUAL ? ' usual' : ''}${i <= lv && lv > 0 ? ' fill' : ''}${i === lv ? ' knob' : ''}"></i>`;
  return `<span class="slider" style="--lv:${lv}" role="img" aria-label="${esc(LEVEL_NAME[lv])}, ${lv} of 4">${notches}</span>`;
}

export interface BookEntry {
  id: RuleId;
  name: string;
  level: number;
  what: string;
}

/**
 * The world's rulebook as the card shows it: every dialled rule in one fixed order
 * (the order they used to unlock in), so worlds compare row by row; absent rules included.
 */
export function openingBook(game: Game): { rows: BookEntry[]; always: string[] } {
  const L = game.lex;
  const rows = RULE_ORDER.filter((r) => isDialled(r)).map((id) => {
    const t = L.rule(id);
    const level = game.has(id) ? game.level(id) : 0;
    return { id, name: t.name, level, what: level ? levelWhat(id, level, t.tagline) : 'Not in this world.' };
  });
  const always = game.world.rules.filter((r) => !RULES[r].group && !isDialled(r)).map((r) => L.rule(r).name);
  return { rows, always };
}

export function openingHTML(game: Game): string {
  const { rows, always } = openingBook(game);
  const row = (e: BookEntry) => `<li class="book-rule ${shade(e.level)}"><details>
      <summary><b>${esc(e.name)}</b>${slider(e.level)}<span class="lvname">${esc(e.level ? LEVEL_NAME[e.level] : 'Absent')}</span></summary>
      <p>${esc(e.what)}</p></details></li>`;
  const p = game.run.player;
  return `<div class="modal opening" role="dialog" aria-label="${esc(game.world.name)}: the rulebook">
    <header>
      <span class="eyebrow">A new world · ${esc(p.name)} descends</span>
      <h1>${esc(game.world.name)}</h1>
      <p class="legend"><span class="key low">weaker</span><span class="key usual">usual</span><span class="key high">stronger</span><span class="key absent">absent</span></p>
    </header>
    <ul class="book">${rows.map(row).join('')}</ul>
    <p class="muted small book-foot">${always.length ? `Always on: ${esc(always.join(', '))}. ` : ''}Tap a rule for what its level does. Levels can rise as you go deeper.</p>
    <button class="primary big" data-cmd="dismiss"><kbd>Enter</kbd> Descend</button>
  </div>`;
}
