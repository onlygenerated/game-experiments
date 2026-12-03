/**
 * The simulator's dials side: rule levels you can turn, the world almanac with
 * sliders, and a low/high probe that plays real runs with the explorer bot.
 */
import type { Game } from '../engine/game.ts';
import { ALMANAC_LINES, NEUTRAL, type Almanac, type AlmanacKey, type AlmanacLine } from '../engine/almanac.ts';
import { Rng } from '../engine/rng.ts';
import type { RuleId } from '../engine/types.ts';
import { CLASSIC_LOOK, newWorld } from '../engine/world.ts';
import { Game as GameClass } from '../engine/game.ts';
import { DIAL_CATALOGUE, DIALLED, LEVEL_NAME, levelOf } from '../rules/dials.ts';
import { ALMANAC_WORDS, DIAL_WORDS } from '../theme/dials-text.ts';
import { RULE_ORDER } from '../rules/rules.ts';
import { explorerAction } from '../__tests__/bot.ts';

const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const pips = (lv: number) => `<span class="pips" aria-label="level ${lv} of 4">${[1, 2, 3, 4].map((i) => `<i class="${i <= lv ? 'on' : ''}"></i>`).join('')}</span>`;

// ---------------------------------------------------------------------------
// Rule dials
// ---------------------------------------------------------------------------

export function dialsPanel(g: Game): string {
  const ctx = g.ctx;
  const w = g.world;
  const rows = DIALLED.map((id) => {
    const lv = levelOf(ctx, id);
    const info = DIAL_WORDS[id];
    const start = w.almanac?.start[id];
    const text = lv ? DIAL_WORDS[id]?.levels?.[lv - 1] : start && w.dials ? `Sleeping: arrives at ${start} (${LEVEL_NAME[start]}) once it emerges.` : 'Not in the world.';
    const btn = (to: number, label: string, title: string) =>
      `<button class="dialbtn" data-setlevel="${id}:${to}" ${to < 0 || to > 4 ? 'disabled' : ''} title="${esc(title)}">${label}</button>`;
    return `<li class="dial ${lv ? '' : 'off'}">
      <div class="dialhead">
        <b>${esc(g.lex.rule(id).name)}</b>
        ${pips(lv)}
        <span class="lvname">${lv ? `${lv} ${LEVEL_NAME[lv]}` : start && w.dials ? `sleeps at ${start}` : 'dormant'}</span>
        <span class="dialbtns">${btn(lv - 1, '−', lv === 1 ? 'Take it out of the world' : `Lower to ${lv - 1}`)}${btn(lv + 1, '+', lv ? `Raise to ${lv + 1}` : 'Bring it in at 1')}</span>
      </div>
      <p class="small"><span class="good">+</span> ${esc(info.up)} <span class="bad">−</span> ${esc(info.down)}</p>
      <p class="small muted">${esc(text ?? '')}</p>
    </li>`;
  }).join('');
  const todo = Object.entries(DIAL_CATALOGUE).filter(([, d]) => !d.built).map(([id, d]) => [id, { ...d, ...DIAL_WORDS[id] }] as const);
  return `<section class="panel dials">
    <h3>Rule dials</h3>
    <p class="muted small">Level 2 is today's game. − and + set a level from this moment on and record it as a step in your branches, so you can compare. ${w.dials ? 'This is a <b>dials world</b>: rules arrive at level 1 (or at the starting rulebook level), shrines offer raise and lower cards, and Peril and Bestiary creep up with depth.' : 'Dials world is off: rules arrive at level 2 and shrines only draft.'}</p>
    <ul class="diallist">${rows}</ul>
    <details><summary class="small">Not built yet (${todo.length})</summary>
      <ul class="todo small">${todo.map(([, d]) => `<li><b>${esc(d.name)}</b> <span class="muted">${d.start === 'seeded' ? `Seeded, needs ${esc(d.needs ?? '')}` : d.start === 'never' ? 'Never' : 'Starter'}</span><br><span class="good">+</span> ${esc(d.up)} <span class="bad">−</span> ${esc(d.down)}</li>`).join('')}</ul>
    </details>
  </section>`;
}

// ---------------------------------------------------------------------------
// The almanac
// ---------------------------------------------------------------------------

function fmt(l: AlmanacLine, v: number): string {
  if (l.unit === '%') return `${Math.round(v)}`;
  if (l.unit === 'share') return `${Math.round(v * 100)}% ember`;
  return `×${(+v.toFixed(2)).toString()}`;
}

/** The almanac in force here, the draft the sliders hold, and the buttons that apply it. */
export function almanacPanel(g: Game, draft: Partial<Almanac>): string {
  const live = g.world.almanac ?? NEUTRAL;
  const groups = ['Items', 'Foes', 'World'] as const;
  const changed = Object.keys(draft).length > 0;
  const body = groups.map((grp) => `<h4>${grp}</h4>${ALMANAC_LINES.filter((l) => l.group === grp).map((l) => {
    const v = (draft[l.key] as number | undefined) ?? live[l.key];
    const dirty = draft[l.key] !== undefined && draft[l.key] !== live[l.key];
    return `<label class="almrow ${dirty ? 'dirty' : ''}" title="${esc(`${ALMANAC_WORDS[l.key].note} Rolled range ${fmt(l, l.lo)}–${fmt(l, l.hi)}. Today: ${fmt(l, NEUTRAL[l.key])}.`)}">
      <span>${esc(ALMANAC_WORDS[l.key].label)}</span>
      <input type="range" data-alm="${l.key}" min="${l.min}" max="${l.max}" step="${l.step}" value="${v}">
      <output>${esc(fmt(l, v))}</output>
    </label>`;
  }).join('')}`).join('');
  const start = Object.entries(live.start) as [RuleId, number][];
  return `<section class="panel almanac">
    <h3>World almanac</h3>
    <p class="muted small">How much of each thing this world holds. Rule levels multiply these. ${g.world.almanac ? (g.world.dials ? 'Rolled from the seed.' : 'Set by overrides.') : "Today's odds (no almanac rolled)."} Hover a line for its range.</p>
    ${start.length ? `<p class="small">Starting rulebook: ${start.map(([id, lv]) => `<b>${esc(g.lex.rule(id).name)} ${lv}</b>`).join(', ')}</p>` : ''}
    <div class="almgrid">${body}</div>
    <div class="almbtns">
      <button data-cmd="alm-here" ${changed ? '' : 'disabled'} title="Floors you haven't reached yet follow the new numbers. Recorded as a step.">Change from here</button>
      <button data-cmd="alm-new" ${changed ? '' : 'disabled'} title="Reopen this seed from the start with these numbers.">Restart with these</button>
      <button data-cmd="alm-reset" ${changed ? '' : 'disabled'}>Undo changes</button>
    </div>
  </section>`;
}

// ---------------------------------------------------------------------------
// The probe: low and high ends, played out by the explorer bot
// ---------------------------------------------------------------------------

export type ProbeTarget = { kind: 'dial'; rule: RuleId } | { kind: 'alm'; key: AlmanacKey };

export interface ProbeVariant {
  label: string;
  depths: number[];
  deaths: number;
  kills: number;
}

export interface ProbeResult {
  target: ProbeTarget;
  name: string;
  variants: ProbeVariant[];
  baseline: number;
}

const MAX_DEPTH = 12;
/** Every rule but Bestiary from the start (the probe's "full" scenario), so each dial has something to act on. */
const FULL = RULE_ORDER.filter((r) => r !== 'bestiary');

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};

function playOne(seed: number, setup: (w: ReturnType<typeof newWorld>) => void): { depth: number; dead: boolean; kills: number } {
  const w = newWorld(seed * 7919, CLASSIC_LOOK);
  w.rules = [...FULL];
  setup(w);
  const g = GameClass.start(w);
  const rng = new Rng(seed);
  for (let i = 0; i < 500 * MAX_DEPTH && !g.run.over && g.run.depth <= MAX_DEPTH; i++) g.act(explorerAction(g, rng));
  return { depth: Math.min(g.run.depth, MAX_DEPTH + 1), dead: g.run.over && !g.run.won, kills: g.run.player.kills };
}

export function probeName(t: ProbeTarget): string {
  return t.kind === 'dial' ? DIAL_WORDS[t.rule].name : ALMANAC_WORDS[t.key].label;
}

/** Runs the probe a few games at a time so the page stays responsive. */
export async function runProbe(t: ProbeTarget, seeds: number, progress: (done: number, total: number) => void): Promise<ProbeResult> {
  const variants: { label: string; setup: (w: ReturnType<typeof newWorld>) => void }[] = [];
  if (t.kind === 'dial') {
    for (const lv of [1, 2, 3, 4]) variants.push({ label: `${lv} ${LEVEL_NAME[lv]}`, setup: (w) => (w.levels = { [t.rule]: lv }) });
  } else {
    const l = ALMANAC_LINES.find((x) => x.key === t.key)!;
    const v = (x: number) => (w: ReturnType<typeof newWorld>) => (w.almanac = { ...NEUTRAL, [t.key]: x });
    variants.push({ label: `Low ${fmt(l, l.lo)}`, setup: v(l.lo) }, { label: `Today ${fmt(l, NEUTRAL[t.key])}`, setup: v(NEUTRAL[t.key]) }, { label: `High ${fmt(l, l.hi)}`, setup: v(l.hi) });
  }
  const total = variants.length * seeds;
  let done = 0;
  const out: ProbeVariant[] = [];
  for (const variant of variants) {
    const r: ProbeVariant = { label: variant.label, depths: [], deaths: 0, kills: 0 };
    for (let s = 1; s <= seeds; s++) {
      const one = playOne(s, variant.setup);
      r.depths.push(one.depth);
      if (one.dead) r.deaths++;
      r.kills += one.kills;
      progress(++done, total);
      await new Promise((res) => setTimeout(res, 0));
    }
    out.push(r);
  }
  const base = t.kind === 'dial' ? out[1] : out[1];
  return { target: t, name: probeName(t), variants: out, baseline: median(base.depths) };
}

export function probePanel(result: ProbeResult | null, running: string | null, target: string, seeds: number): string {
  const opts = [
    `<optgroup label="Rule dials (levels 1–4)">${DIALLED.map((id) => `<option value="dial:${id}" ${target === `dial:${id}` ? 'selected' : ''}>${esc(DIAL_WORDS[id].name)}</option>`).join('')}</optgroup>`,
    `<optgroup label="Almanac (low and high ends)">${ALMANAC_LINES.map((l) => `<option value="alm:${l.key}" ${target === `alm:${l.key}` ? 'selected' : ''}>${esc(ALMANAC_WORDS[l.key].label)}</option>`).join('')}</optgroup>`,
  ].join('');
  let table = '';
  if (result) {
    const rows = result.variants.map((v) => {
      const m = median(v.depths);
      const off = m - result.baseline;
      const ok = Math.abs(off) <= 1.5;
      const max = MAX_DEPTH + 1;
      const bar = `<span class="pbar"><i style="width:${(m / max) * 100}%"></i></span>`;
      return `<tr><th>${esc(v.label)}</th><td>${bar} ${m}${off ? ` <span class="${ok ? 'muted' : 'bad'}">(${off > 0 ? '+' : ''}${off})</span>` : ''}</td><td>${Math.round((v.deaths / v.depths.length) * 100)}%</td><td>${(v.kills / v.depths.length).toFixed(1)}</td><td>${ok ? '<span class="good">✓</span>' : '<span class="bad">✗</span>'}</td></tr>`;
    }).join('');
    table = `<p class="small"><b>${esc(result.name)}</b>, ${result.variants[0].depths.length} worlds each, every rule but Bestiary in from the start, explorer bot, up to depth ${MAX_DEPTH}.</p>
      <table class="probe"><thead><tr><th></th><th>Median depth</th><th>Died</th><th>Kills</th><th>Fair</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="muted small">Fair: the median lands within 1.5 floors of level 2 (or today's almanac value), the design's guardrail. Reaching ${MAX_DEPTH + 1} means it survived the whole probe.</p>`;
  }
  return `<section class="panel probe">
    <h3>Low / high probe</h3>
    <p class="muted small">Plays real runs with the test bot at each level of a dial, or at the low and high end of an almanac line, on the same seeds.</p>
    <div class="probectl">
      <select id="probe-target">${opts}</select>
      <select id="probe-seeds">${[6, 12, 24].map((n) => `<option value="${n}" ${seeds === n ? 'selected' : ''}>${n} worlds</option>`).join('')}</select>
      <button data-cmd="probe" ${running ? 'disabled' : ''}>${running ? esc(running) : 'Run'}</button>
    </div>
    ${table}
  </section>`;
}
