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
import { CHARACTER_IDS, fitOf, STYLE_IDS, type CharacterId, type StyleId } from '../rules/characters.ts';
import { CHARACTER_WORDS, FIT_WORDS, reasonLine, STYLE_WORDS } from '../theme/characters-text.ts';
import { esc } from './hud.ts';
import type { App } from './app.ts';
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

/**
 * Bet 004: who descends and how the AI plays them. Four characters, each with a fit badge
 * against this world's rules; the picked one shows why. Three play styles for Watch.
 */
function heroPickHTML(game: Game): string {
  const p = game.run.player;
  const ruleName = (id: RuleId) => game.lex.rule(id).name;
  const chips = CHARACTER_IDS.map((id) => {
    const fit = fitOf(id, game.ctx);
    const on = p.character === id;
    return `<button class="hero-chip ${fit.verdict}${on ? ' on' : ''}" data-cmd="pick-char" data-char="${id}" aria-pressed="${on}">
      <b>${esc(CHARACTER_WORDS[id].name)}</b><span class="fit">${esc(FIT_WORDS[fit.verdict])}</span></button>`;
  }).join('');
  const c = p.character;
  const why = c
    ? `<div class="hero-why"><p class="muted small">${esc(CHARACTER_WORDS[c].blurb)}</p><ul>${fitOf(c, game.ctx)
        .reasons.map((r) => `<li class="${r.good ? 'good' : 'bad'}">${esc(reasonLine(c, r, ruleName))}</li>`)
        .join('')}</ul></div>`
    : `<p class="hero-why muted small">Pick who descends. The badge is how their strengths meet this world's rules.</p>`;
  const style = game.run.style ?? 'balanced';
  const styles = STYLE_IDS.map(
    (id) => `<button class="style-chip${id === style ? ' on' : ''}" data-cmd="pick-style" data-style="${id}" aria-pressed="${id === style}">${esc(STYLE_WORDS[id].name)}</button>`,
  ).join('');
  return `<section class="hero-pick" aria-label="Who descends">
      <h2>Who descends?</h2>
      <div class="hero-chips">${chips}</div>
      ${why}
      <h2>When the AI plays</h2>
      <div class="style-chips" role="group">${styles}</div>
      <p class="muted small style-line">${esc(STYLE_WORDS[style].line)}</p>
    </section>`;
}

/** Re-draw the card after a pick without jumping back to its top. */
function redrawKeepingScroll(app: App) {
  const modal = app.root.querySelector<HTMLElement>('.overlay .modal');
  const y = modal?.scrollTop ?? 0;
  app.renderOverlay();
  app.root.querySelector<HTMLElement>('.overlay .modal')?.scrollTo(0, y);
  app.refresh();
}

export function pickCharacter(app: App, id: CharacterId) {
  if (app.game?.chooseCharacter(id)) redrawKeepingScroll(app);
}

export function pickStyle(app: App, id: StyleId) {
  app.game?.chooseStyle(id);
  redrawKeepingScroll(app);
}

/** "Watch": close the card and let the AI play the chosen hero in the chosen style. */
export function descendWatching(app: App) {
  app.dismissOverlay();
  if (!app.watch) app.startWatch();
}

export function openingHTML(game: Game, lines: string[] = []): string {
  const { rows, always } = openingBook(game);
  const row = (e: BookEntry) => `<li class="book-rule ${e.shade}"><details>
      <summary><b>${esc(e.name)}</b>${slider(e.level, e.normal)}<span class="lvname">${esc(e.level ? LEVEL_NAME[e.level] : 'Absent')}</span></summary>
      <p>${esc(e.what)}</p></details></li>`;
  const p = game.run.player;
  const picked = !!p.character;
  const eyebrow = game.run.gen > 1 ? `Heir ${game.run.gen} · ${esc(p.name)}` : `A new world · ${esc(p.name)} descends`;
  return `<div class="modal opening" role="dialog" aria-label="${esc(game.world.name)}: the rulebook">
    <header>
      <span class="eyebrow">${eyebrow}</span>
      <h1>${esc(game.world.name)}</h1>
      <p class="legend"><span class="key low">weaker</span><span class="key usual">usual</span><span class="key high">stronger</span><span class="key absent">absent</span></p>
    </header>
    <ul class="book">${rows.map(row).join('')}</ul>
    ${lines.length ? `<div class="opening-story">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
    <p class="muted small book-foot">${always.length ? `Always on: ${esc(always.join(', '))}. ` : ''}Tap a rule for what its level does. Levels can rise as you go deeper.</p>
    ${heroPickHTML(game)}
    <div class="opening-go">
      <button class="primary big" data-cmd="dismiss"${picked ? '' : ' disabled'}><kbd>Enter</kbd> Descend</button>
      <button class="big" data-cmd="descend-watch"${picked ? '' : ' disabled'}>Watch</button>
    </div>
  </div>`;
}
