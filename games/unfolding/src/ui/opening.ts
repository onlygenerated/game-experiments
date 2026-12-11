/**
 * The opening card (bet 003): a new world is born with its whole rulebook, and
 * this card is the first thing you see: every rule in the same order each world,
 * a notched slider for its level, coloured where it is weaker, stronger or absent
 * compared with the usual game. One glance, one tap to descend.
 */
import { POOL_WORDS } from '../copy/pool-text.ts';
import type { Game } from '../engine/game.ts';
import type { RuleId } from '../engine/types.ts';
import { isDialled, rulebookRows } from '../rules/dials.ts';
import { RULES } from '../rules/rules.ts';
import { DIAL_WORDS } from '../copy/dials-text.ts';
import { CHARACTER_IDS, STYLE_IDS, type CharacterId, type StyleId } from '../rules/characters.ts';
import { DEFAULT_ORDERS, STYLE_ORDERS, type Orders } from '../sim/batch.ts';
import { CHARACTER_WORDS, STYLE_WORDS } from '../copy/characters-text.ts';
import { leaningLines } from '../copy/leaning-text.ts';
import { esc } from './hud.ts';
import { alertPresetsHTML, alertsEditorHTML } from './alerts-view.ts';
import { descriptorsHTML, gateHTML, hiddenScalesHTML, questHTML, storyHTML } from './world-view.ts';
import { worldCard } from '../copy/world-text.ts';
import { ALERT_IDS, ALERT_WORDS, type AlertId, type AlertResponse, type Alerts } from './alerts.ts';
import type { App } from './app.ts';
import { assignHero, unassignHero, type RosterHero } from '../engine/roster.ts';
import { DEPOT, returnToDepot, takeFromDepot, takenOn, type Depot } from '../engine/depot.ts';
import { itemLabel } from '../engine/content.ts';
import { DEPOT_WORDS, depotFromLine, takeNote } from '../copy/depot-text.ts';
import { heirName } from '../engine/world.ts';
import { ROSTER_WORDS, levelTag } from '../copy/roster-text.ts';
import { RACE_IDS, type RaceId } from '../rules/races.ts';
import { CHARACTER_FLAG } from '../engine/flags.ts';
import { ABILITY_LINES, FLAG_UI } from '../copy/flag-text.ts';
import { RACE_UI, RACE_WORDS, characterTrait, heroStats, raceAndCharacter } from '../copy/race-text.ts';
import '../styles/opening.css';

/** A notched slider, 0 (absent) to 4, the knob on this world's level and a tick at the usual one. */
function slider(lv: number, normal: number): string {
  let notches = '';
  for (let i = 0; i <= 4; i++) notches += `<i class="n${i === normal ? ' usual' : ''}${i <= lv && lv > 0 ? ' fill' : ''}${i === lv ? ' knob' : ''}"></i>`;
  return `<span class="slider" style="--lv:${lv}" role="img" aria-label="${lv ? `Level ${lv} of 4` : 'Off'}">${notches}</span>`;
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
 * The four setup screens (bet 004, Phil 2026-12-08; Alerts from bet 007): the world, who
 * descends, how the AI plays, and when a pinned world calls you.
 */
export type OpeningStep = 'world' | 'hero' | 'style' | 'alerts';
/** Bet 012: three screens. Habits ('style') holds Behaviour and Alerts; 'alerts' is kept as another name for it. */
const STEPS: { id: OpeningStep; name: string }[] = [
  { id: 'world', name: 'World' },
  { id: 'hero', name: 'Hero' },
  { id: 'style', name: 'Habits' },
];
/** Why the setup screens are open: a run starting, building a world's hero (ends in Approve), or Edit setup (ends in Done). */
export type SetupMode = 'play' | 'build' | 'edit';

/**
 * Every Order as a notched slider (same look as the rule sliders) or a row of choices.
 * Notches are the values a player can pick; the tick marks Balanced's value.
 */
interface OrderDial {
  key: keyof Orders;
  label: string;
  values: (number | string | boolean)[];
  names: string[];
  note?: string;
  /** Only shown when it can matter in this world. */
  when?: (game: Game) => boolean;
}

export const ORDER_DIALS: OrderDial[] = [
  { key: 'healBelow', label: 'Drink a potion below', values: [0.2, 0.3, 0.4, 0.5, 0.6, 0.8], names: ['20% HP', '30% HP', '40% HP', '50% HP', '60% HP', '80% HP'], },
  { key: 'fleeBelow', label: 'No potion left: run for the stairs below', values: [0, 0.15, 0.25, 0.35, 0.5], names: ['Never', '15% HP', '25% HP', '35% HP', '50% HP'] },
  { key: 'diveFrom', label: 'Skip unexplored rooms from', values: [2, 3, 5, 8, 12, 99], names: ['Floor 2', 'Floor 3', 'Floor 5', 'Floor 8', 'Floor 12', 'Never'], note: 'From there on, straight for the stairs.' },
  { key: 'eatBelow', label: 'Eat when satiety is below', values: [100, 150, 250, 400, 500], names: ['100', '150', '250', '400', 'Always topped up'], when: (g) => g.has('hunger') },
  { key: 'levelStat', label: 'At a level-up, raise', values: ['random', 'str', 'agi', 'vit'], names: ['Any', 'STR', 'AGI', 'VIT'] },
  { key: 'equip', label: 'Better arms', values: [true, false], names: ['Equip', 'Ignore'], when: (g) => g.has('arms') },
  { key: 'shop', label: 'Merchants', values: [true, false], names: ['Visit', 'Pass by'], when: (g) => g.has('commerce') },
  { key: 'shrines', label: 'Rule shrines', values: ['take', 'refuse'], names: ['Take an offer', 'Refuse'], when: (g) => !g.world.rulebook },
];

/** The run's Orders: set on the behaviour screen, else its preset, else Balanced. */
export function runOrders(game: Game): Orders {
  return game.run.orders ?? STYLE_ORDERS[game.run.style ?? 'balanced'] ?? DEFAULT_ORDERS;
}

/** Which preset the Orders match, or null once a slider has moved off every preset. */
export function presetOf(o: Orders): StyleId | null {
  return STYLE_IDS.find((id) => (Object.keys(o) as (keyof Orders)[]).every((k) => STYLE_ORDERS[id][k] === o[k])) ?? null;
}

/** Index of a value on its dial, snapping a number that isn't a notch to the nearest one. */
function notchOf(d: OrderDial, v: Orders[keyof Orders]): number {
  const i = d.values.indexOf(v as never);
  if (i >= 0 || typeof v !== 'number') return Math.max(0, i);
  let best = 0;
  d.values.forEach((x, j) => {
    if (Math.abs((x as number) - v) < Math.abs((d.values[best] as number) - v)) best = j;
  });
  return best;
}

function orderRowHTML(d: OrderDial, o: Orders): string {
  const at = notchOf(d, o[d.key]);
  const usual = notchOf(d, DEFAULT_ORDERS[d.key]);
  const numeric = typeof d.values[0] === 'number';
  const ctl = numeric
    ? `<span class="oslider" style="--n:${d.values.length};--lv:${at}">${d.values
        .map((_, i) => `<button class="notch${i === usual ? ' usual' : ''}${i <= at ? ' fill' : ''}${i === at ? ' knob' : ''}" data-cmd="set-order" data-key="${d.key}" data-i="${i}" aria-label="${esc(d.names[i])}" aria-pressed="${i === at}"></button>`)
        .join('')}</span>`
    : `<span class="ochoice">${d.values
        .map((_, i) => `<button class="${i === at ? 'on' : ''}" data-cmd="set-order" data-key="${d.key}" data-i="${i}" aria-pressed="${i === at}">${esc(d.names[i])}</button>`)
        .join('')}</span>`;
  return `<li class="order-row${numeric ? '' : ' choice'}"><div class="ohead"><b>${esc(d.label)}</b>${numeric ? `<span class="oval">${esc(d.names[at])}</span>` : ''}</div>${ctl}${d.note ? `<p class="muted small">${esc(d.note)}</p>` : ''}</li>`;
}

function stepsHTML(step: OpeningStep, picked: boolean): string {
  return `<nav class="opening-steps" aria-label="Steps">${STEPS.map((s, i) => {
    const locked = s.id === 'style' && !picked;
    return `<button data-cmd="opening-step" data-step="${s.id}" class="${s.id === step ? 'on' : ''}"${locked ? ' disabled' : ''} aria-current="${s.id === step ? 'step' : 'false'}"><span class="num">${i + 1}</span>${s.name}</button>`;
  }).join('')}</nav>`;
}

/** I-36: a world's difficulty, the hero level it suits (1: a new hero). */
function difficultyHTML(n: number | undefined): string {
  const d = n ?? 1;
  return `<p class="wv-difficulty"><span class="offer-diff"><b>${d}</b><small>${esc(POOL_WORDS.difficulty)}</small></span><span>${esc(d > 1 ? POOL_WORDS.difficultyLine(d) : POOL_WORDS.easiest)}</span></p>`;
}

/**
 * `reveal`: a world on show (bet 012), with Reroll and Keep; 'offer': one from the board (I-36), with Back and Take.
 * `busy` (B-15): no hero is free and building is locked, so it can't be kept: nobody could go.
 */
function worldHTML(game: Game, lines: string[], reveal: boolean | 'offer' = false, peek = false, busy = false): string {
  const m = game.world.model;
  if (m) {
    // Bet 026: Setting, Ruling family and Goal are known; the rest comes as the teller's story.
    const c = worldCard(m);
    return `${descriptorsHTML(c, true)}
    ${difficultyHTML(m.difficulty)}
    ${questHTML(game.quest().line)}
    ${gateHTML(game.world)}
    ${storyHTML(game.world)}
    ${peek ? hiddenScalesHTML(m) : ''}
    ${reveal && busy ? `<p class="muted small opening-busy">${esc(POOL_WORDS.takeBusy)}</p>` : ''}
    ${
      reveal === 'offer'
        ? `<div class="opening-go">
      <button class="big" data-cmd="dash-offer-back">${esc(POOL_WORDS.back)}</button>
      <button class="primary big" data-cmd="dash-keep"${busy ? ' disabled' : ''}><kbd>Enter</kbd> ${esc(POOL_WORDS.take)}</button>
    </div>`
        : reveal
        ? `<div class="opening-go">
      <button class="big" data-cmd="dash-reroll">↻ Reroll</button>
      <button class="primary big" data-cmd="dash-keep"${busy ? ' disabled' : ''}><kbd>Enter</kbd> Keep this world</button>
    </div>`
        : `<div class="opening-go one">
      <button class="primary big" data-cmd="opening-step" data-step="hero"><kbd>Enter</kbd> Next: who descends</button>
    </div>`
    }`;
  }
  const { rows, always } = openingBook(game);
  const row = (e: BookEntry) => `<li class="book-rule ${e.shade}"><details>
      <summary><b>${esc(e.name)}</b>${slider(e.level, e.normal)}<span class="lvname">${e.level ? e.level : 'Off'}</span></summary>
      <p>${esc(e.what)}</p></details></li>`;
  return `<p class="legend"><span class="key low">weaker</span><span class="key usual">normal</span><span class="key high">stronger</span><span class="key absent">off</span></p>
    <ul class="book">${rows.map(row).join('')}</ul>
    ${lines.length ? `<div class="opening-story">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : ''}
    <p class="muted small book-foot">${always.length ? `Always on: ${esc(always.join(', '))}. ` : ''}Tap a rule for what its level does. Levels can rise as you go deeper.</p>
    <div class="opening-go one">
      <button class="primary big" data-cmd="opening-step" data-step="hero"><kbd>Enter</kbd> Next: who descends</button>
    </div>`;
}

/**
 * Who goes: free heroes from your roster (bet 024), or a new hero built from one of the four
 * characters. Bet 026: no fit badges; the picked one says what it thrives and struggles with,
 * to weigh against the story.
 * `free` is null outside building a world's hero (no roster to pick from).
 */
/**
 * Bet 029: what this world's hero takes from the shared depot before setting off. Tap to take,
 * tap again to put back; up to DEPOT.take(level). A returning hero has their own thing picked.
 */
function depotHTML(game: Game, depot: Depot): string {
  const p = game.run.player;
  const entries = depot.free(game.world.id);
  const taken = takenOn(p);
  const limit = DEPOT.take(p.level);
  const full = taken.length >= limit;
  const chips = entries
    .map((e) => {
      const on = taken.includes(e.id);
      return `<button class="hero-chip depot-chip${on ? ' on' : ''}" data-cmd="take-depot" data-entry="${esc(e.id)}" aria-pressed="${on}"${!on && full ? ' disabled' : ''}>
      <b>${esc(itemLabel(e.item, game.ctx, game.lex))}</b><span class="who">${esc(depotFromLine(e.from.hero, e.from.world))}</span></button>`;
    })
    .join('');
  return `<h3 class="hero-sub">${esc(DEPOT_WORDS.take)}</h3>
    ${entries.length ? `<div class="hero-chips depot">${chips}</div><p class="muted small">${esc(full ? DEPOT_WORDS.takeFull : takeNote(limit))}</p>` : `<p class="muted small">${esc(DEPOT_WORDS.takeEmpty)}</p>`}`;
}

function heroHTML(game: Game, free: RosterHero[] | null, canBuild = true, depot: Depot | null = null): string {
  const p = game.run.player;
  const W = ROSTER_WORDS;
  const roster = free
    ? `<h3 class="hero-sub">${esc(W.fromRoster)}</h3>${
        free.length
          ? `<div class="hero-chips roster">${free
              .map((h) => {
                const on = p.heroId === h.id;
                return `<button class="hero-chip${on ? ' on' : ''}" data-cmd="pick-hero" data-hero="${esc(h.id)}" aria-pressed="${on}">
      <b>${esc(h.name)}</b><span class="who">${esc(raceAndCharacter(h.character, h.race ?? 'human'))}${h.kit && h.kit.level > 1 ? ` · ${esc(levelTag(h.kit.level))}` : ''}</span></button>`;
              })
              .join('')}</div>`
          : `<p class="muted small">${esc(canBuild ? W.noneFree : W.noneFreeLocked)}</p>`
      }
      ${canBuild ? `<h3 class="hero-sub">${esc(W.newHero)}</h3>` : `<p class="muted small hero-locked">${esc(W.buildLocked)}</p>`}`
    : '';
  // Phil, 2026-12-10: building your own hero is earned by winning worlds.
  const building = !free || canBuild;
  const chips = CHARACTER_IDS.map((id) => {
    const on = !p.heroId && p.character === id;
    return `<button class="hero-chip${on ? ' on' : ''}" data-cmd="pick-char" data-char="${id}" aria-pressed="${on}">
      <b>${esc(CHARACTER_WORDS[id].name)}</b></button>`;
  }).join('');
  // Bet 027: a new hero picks a race too (a roster hero already has one).
  const race: RaceId = p.race ?? 'human';
  const races = p.heroId || !building
    ? ''
    : `<h3 class="hero-sub">${esc(RACE_UI.pick)}</h3><div class="hero-chips races">${RACE_IDS.map((id) => {
        const on = p.race === id || (!p.race && id === 'human' && !!p.character);
        return `<button class="hero-chip${on ? ' on' : ''}" data-cmd="pick-race" data-race="${id}" aria-pressed="${on}">
      <b>${esc(RACE_WORDS[id].name)}</b></button>`;
      }).join('')}</div>`;
  const c = p.character;
  const why = c
    ? `<div class="hero-why"><p class="small"><b>${esc(raceAndCharacter(c, race))}</b> · ${esc(heroStats(race, c))}</p>
      <p class="muted small">${esc(RACE_WORDS[race].trait)} ${esc(characterTrait(c))}</p>
      <p class="muted small">${esc(FLAG_UI.skill(CHARACTER_FLAG[c]))}${ABILITY_LINES[c] ? ` ${esc(ABILITY_LINES[c]!)}` : ''}</p><ul>${leaningLines(c)
        .map((l, i) => `<li class="${i === 0 ? 'good' : 'bad'}">${esc(l)}</li>`)
        .join('')}</ul></div>`
    : `<p class="hero-why muted small">${free ? esc(building ? W.pickHint : W.pickHintLocked) : esc(W.pickNew)}</p>`;
  return `<section class="hero-pick" aria-label="Who descends">
      <h2>${free ? esc(W.ask) : 'Who descends?'}</h2>
      ${roster}
      ${building ? `<div class="hero-chips">${chips}</div>` : ''}
      ${races}
      ${why}
      ${depot && c ? depotHTML(game, depot) : ''}
      ${!c && !building ? '' : `<label class="hero-name">Name <input type="text" data-input="hero-name" value="${esc(p.name)}" maxlength="24" autocomplete="off" spellcheck="false"></label>`}
    </section>
    <div class="opening-go">
      <button class="big" data-cmd="opening-step" data-step="world">Back</button>
      <button class="primary big" data-cmd="opening-step" data-step="style"${c && (building || p.heroId) ? '' : ' disabled'}><kbd>Enter</kbd> Choose</button>
    </div>`;
}

/** "Pauses on low health below 25%, level-up. Flags a shop, …": a world's alerts in a line. */
function alertsLine(a: Alerts): string {
  const ids = ALERT_IDS.filter((id) => id !== 'shrine');
  const name = (id: AlertId) => (id === 'lowhp' ? `low health below ${Math.round(a.hpPct * 100)}%` : ALERT_WORDS[id].name.toLowerCase());
  const of = (r: AlertResponse) => ids.filter((id) => a.on[id] === r).map(name).join(', ');
  const parts = [of('pause') && `Pauses on ${of('pause')}.`, of('flag') && `Flags ${of('flag')}.`].filter(Boolean);
  return parts.length ? parts.join(' ') : 'Never calls you: the AI handles everything.';
}

/**
 * Habits (bet 012): how the AI plays this hero and when the world calls you, on
 * one screen. Presets and a line of alerts up front; sliders behind Fine-tune and
 * the alert editor behind Change. Ends the setup.
 */
function habitsHTML(game: Game, alerts: Alerts, mode: SetupMode): string {
  const o = runOrders(game);
  const preset = presetOf(o);
  const chips = STYLE_IDS.map(
    (id) => `<button class="style-chip${id === preset ? ' on' : ''}" data-cmd="pick-style" data-style="${id}" aria-pressed="${id === preset}">${esc(STYLE_WORDS[id].name)}</button>`,
  ).join('');
  const who = game.run.player.character;
  const go =
    mode === 'build'
      ? `<div class="opening-go three">
      <button class="big" data-cmd="dash-approve" data-then="home" title="Keep this hero and go home">Later</button>
      <button class="big" data-cmd="dash-approve" data-then="live">▶ Go live</button>
      <button class="primary big" data-cmd="dash-approve" data-then="play"><kbd>Enter</kbd> Play</button>
    </div>`
      : mode === 'edit'
        ? `<div class="opening-go">
      <button class="big" data-cmd="opening-step" data-step="hero">Back</button>
      <button class="primary big" data-cmd="dash-setup-done"><kbd>Enter</kbd> Done</button>
    </div>`
        : `<div class="opening-go three">
      <button class="big" data-cmd="opening-step" data-step="hero">Back</button>
      <button class="primary big" data-cmd="dismiss"><kbd>Enter</kbd> Descend</button>
      <button class="big" data-cmd="descend-watch">Watch</button>
    </div>`;
  return `<section class="hero-pick habits" aria-label="Habits">
      <h2>How ${who ? `the ${esc(CHARACTER_WORDS[who].name)}` : 'the hero'} plays when the AI has it</h2>
      <div class="style-chips" role="group">${chips}</div>
      <p class="muted small style-line">${preset ? esc(STYLE_WORDS[preset].line) : 'Custom: your own settings.'}</p>
      <details class="fine-tune"><summary>Fine-tune</summary>
        <p class="muted small">The tick on each slider is Balanced.</p>
        <ol class="orders">${ORDER_DIALS.filter((d) => !d.when || d.when(game)).map((d) => orderRowHTML(d, o)).join('')}</ol>
        <p class="muted small style-line">Otherwise it fights what comes, picks up loot, and takes the stairs.</p>
      </details>
      <h2>When ${esc(game.world.name)} calls you</h2>
      ${alertPresetsHTML(alerts, 'world', false)}
      <p class="small alerts-line">${esc(alertsLine(alerts))}</p>
      <details class="alerts-change"><summary>Change</summary>
        <p class="muted small style-line">While this world is live, these make it call you. <b>Pause</b> stops it until you decide; <b>Flag</b> lights up its card and it keeps going. "Wait for my calls" in Options turns them all off and on.</p>
        ${alertsEditorHTML(alerts, 'world')}
      </details>
    </section>
    ${go}`;
}

/** Re-draw the card after a pick without jumping back to its top. */
function redrawKeepingScroll(app: App) {
  const modal = app.root.querySelector<HTMLElement>('.overlay .modal');
  const y = modal?.scrollTop ?? 0;
  app.renderOverlay();
  app.root.querySelector<HTMLElement>('.overlay .modal')?.scrollTo(0, y);
  app.refresh();
}

function openingOverlay(app: App) {
  const top = app.overlays[0];
  return top?.kind === 'opening' ? top : null;
}

/** Move between the three screens. Behaviour needs a character first. */
export function openingStep(app: App, step: OpeningStep) {
  const top = openingOverlay(app);
  if (!top || !app.game) return;
  if (step === 'alerts') step = 'style';
  if (step === 'style' && !app.game.run.player.character) step = 'hero';
  // Moving on from a world on show keeps it (bet 012), unless nobody could go (B-15).
  if (step !== 'world' && app.dash.revealing === app.game.world.id) {
    if (app.dash.heroless(app.game.world.id)) return;
    app.dash.kept();
  }
  top.step = step;
  app.renderOverlay();
}

/** Enter on the card: the next screen, then Descend. */
export function openingEnter(app: App) {
  const top = openingOverlay(app);
  if (!top || !app.game) return;
  const step = top.step ?? 'world';
  if (step === 'world' && app.dash.revealing === app.game.world.id) app.dash.keep();
  else if (step === 'world') openingStep(app, 'hero');
  else if (step === 'hero') openingStep(app, 'style');
  else if (app.dash.setupMode === 'build') app.dash.approve('play'); // bet 012: building a hero ends in Play
  else if (app.dash.setupMode === 'edit') app.dash.setupDone();
  else app.dismissOverlay();
}

export function pickCharacter(app: App, id: CharacterId) {
  const game = app.game;
  if (!game || (app.dash.setupMode !== 'play' && !app.dash.many.canBuild())) return;
  // Bet 024: from a roster hero back to a new one, who gets a name of their own.
  if (game.run.player.heroId && game.run.turn === 0) {
    unassignHero(game, app.dash.many.roster.depot);
    game.run.player.name = heirName(game.world, game.run.gen);
  }
  if (game.chooseCharacter(id, game.run.player.race ?? 'human')) {
    app.save();
    redrawKeepingScroll(app);
  }
}

/** Bet 029: take a thing from the depot for this world's hero, or put it back (only before they set off). */
export function toggleDepot(app: App, entryId: string) {
  const game = app.game;
  if (!game || !app.dash.canSwapHero()) return;
  const depot = app.dash.many.roster.depot;
  const ok = takenOn(game.run.player).includes(entryId) ? returnToDepot(game, depot, entryId) : takeFromDepot(game, depot, entryId);
  if (!ok) return;
  app.save();
  redrawKeepingScroll(app);
}

/** Bet 027: a new hero's race (a roster hero keeps theirs). Picks the Fighter if no character yet. */
export function pickRace(app: App, id: RaceId) {
  const game = app.game;
  if (!game || game.run.player.heroId || (app.dash.setupMode !== 'play' && !app.dash.many.canBuild())) return;
  if (game.chooseCharacter(game.run.player.character ?? 'fighter', id)) redrawKeepingScroll(app);
}

/** Bet 024: send a hero from the roster (while building a world's hero, or in Edit setup before they set off: B-17). */
export function pickHero(app: App, heroId: string) {
  const game = app.game;
  if (!game || !app.dash.canSwapHero()) return;
  const hero = app.dash.many.freeHeroes(game.world.id).find((h) => h.id === heroId);
  if (hero && assignHero(game, hero, app.dash.many.roster.depot)) {
    // Bet 029: save at once, so the depot sees what they took.
    app.save();
    redrawKeepingScroll(app);
  }
}

/** A preset: its Orders become the run's, as a starting point for the sliders. */
export function pickStyle(app: App, id: StyleId) {
  const game = app.game;
  if (!game) return;
  game.chooseStyle(id);
  game.run.orders = { ...STYLE_ORDERS[id] };
  redrawKeepingScroll(app);
}

/** A notch or choice on the behaviour screen. */
export function setOrder(app: App, key: string, i: number) {
  const game = app.game;
  const d = ORDER_DIALS.find((x) => x.key === key);
  if (!game || !d || !(i in d.values)) return;
  game.run.orders = { ...runOrders(game), [d.key]: d.values[i] } as Orders;
  redrawKeepingScroll(app);
}

/** "Watch": close the card and let the AI play the chosen hero with these Orders. */
export function descendWatching(app: App) {
  app.dismissOverlay();
  if (!app.watch) app.startWatch();
}

export function openingHTML(game: Game, alerts: Alerts, lines: string[] = [], step: OpeningStep = 'world', mode: SetupMode = 'play', reveal: boolean | 'offer' = false, free: RosterHero[] | null = null, peek = false, canBuild = true, depot: Depot | null = null): string {
  const p = game.run.player;
  // B-15: nobody free and building locked: a world on show can't be taken.
  const busy = !!free && !free.length && !canBuild;
  // B-16: building a hero can always go home; the world waits, New (an offer not taken goes back on the board).
  const home = mode === 'build' ? `<button class="ghost opening-home" data-cmd="dash-home" aria-label="${esc(ROSTER_WORDS.setupHomeLabel)}">${esc(ROSTER_WORDS.setupHome)}</button>` : '';
  const picked = !!p.character;
  if (step === 'alerts') step = 'style';
  if (step === 'style' && !picked) step = 'hero';
  const eyebrow = reveal ? 'A new world' : mode === 'build' ? `Build your hero · ${esc(p.name)}` : mode === 'edit' ? `Edit setup · ${esc(p.name)}` : `A new world · ${esc(p.name)} descends`;
  const body = step === 'world' ? worldHTML(game, lines, reveal, peek, busy) : step === 'hero' ? heroHTML(game, free, canBuild, depot) : habitsHTML(game, alerts, mode);
  return `<div class="modal opening step-${step}" role="dialog" aria-label="${esc(game.world.name)}: ${STEPS.find((s) => s.id === step)!.name}">
    <header>
      ${home}<span class="eyebrow">${eyebrow}</span>
      <h1>${esc(game.world.name)}</h1>
      ${stepsHTML(step, picked)}
    </header>
    ${body}
  </div>`;
}
