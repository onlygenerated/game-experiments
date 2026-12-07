/**
 * The opening card (bet 003): a new world is born with its whole rulebook, and
 * this card is the first thing you see: every rule in the same order each world,
 * a notched slider for its level, coloured where it is weaker, stronger or absent
 * compared with the usual game. One glance, one tap to descend.
 */
import type { Game } from '../engine/game.ts';
import type { RuleId } from '../engine/types.ts';
import { isDialled, LEVEL_NAME, rulebookRows } from '../rules/dials.ts';
import { RULES } from '../rules/rules.ts';
import { DIAL_WORDS } from '../theme/dials-text.ts';
import { esc } from './hud.ts';
import '../styles/opening.css';

/** A notched slider, 0 (absent) to 4, the knob on this world's level and a tick at the usual one. */
function slider(lv: number, normal: number): string {
  let notches = '';
  for (let i = 0; i <= 4; i++) notches += `<i class="n${i === normal ? ' usual' : ''}${i <= lv && lv > 0 ? ' fill' : ''}${i === lv ? ' knob' : ''}"></i>`;
  return `<span class="slider" style="--lv:${lv}" role="img" aria-label="${esc(LEVEL_NAME[lv])}, ${lv} of 4">${notches}</span>`;
}

export interface BookEntry {
  id: RuleId;
  name: string;
  level: number;
  normal: number;
  /** For colour: absent, weaker or stronger than the usual game, or usual. */
  shade: 'absent' | 'low' | 'high' | 'usual';
  what: string;
}

/** What a rule does at this level: the dial's own line, or the rule's tagline at the usual level. */
function whatAt(id: RuleId, lv: number, normal: number, tagline: string): string {
  if (!lv) return 'Not in this world.';
  const line = DIAL_WORDS[id]?.levels?.[lv - 1];
  return !line || lv === normal ? tagline : line;
}

/** The world's rulebook as the card shows it: every rule in the engine's fixed order, absent ones included. */
export function openingBook(game: Game): { rows: BookEntry[]; always: string[] } {
  const L = game.lex;
  const rows = rulebookRows(game.ctx).map((r) => {
    const t = L.rule(r.rule);
    return { id: r.rule, name: t.name, level: r.level, normal: r.normal, shade: r.absent ? 'absent' : r.off ?? 'usual', what: whatAt(r.rule, r.level, r.normal, t.tagline) } as BookEntry;
  });
  const always = game.world.rules.filter((r) => !RULES[r].group && !isDialled(r)).map((r) => L.rule(r).name);
  return { rows, always };
}

export function openingHTML(game: Game): string {
  const { rows, always } = openingBook(game);
  const row = (e: BookEntry) => `<li class="book-rule ${e.shade}"><details>
      <summary><b>${esc(e.name)}</b>${slider(e.level, e.normal)}<span class="lvname">${esc(e.level ? LEVEL_NAME[e.level] : 'Absent')}</span></summary>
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
