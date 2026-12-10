/**
 * Bet 007: the Alerts editor, shown as the fourth setup screen, in Edit setup,
 * and (for New world defaults) in Options. Taps go to the dashboard as
 * dash-alert / dash-alert-hp with a scope: "world" (the world on screen) or
 * "defaults".
 */
import { ALERT_IDS, ALERT_PRESETS, ALERT_SOON, ALERT_WORDS, alertPresetOf, HP_STEPS, type AlertResponse, type Alerts } from './alerts.ts';
import { esc } from './hud.ts';
import { ALERTS_SCREEN as W } from '../copy/alerts-text.ts';
import { fill } from '../copy/fill.ts';

const RESPONSES: { id: AlertResponse; name: string }[] = (['pause', 'flag', 'off'] as const).map((id) => ({ id, name: W.responses[id] }));

function hpNotchOf(p: number): number {
  let best = 0;
  HP_STEPS.forEach((x, i) => {
    if (Math.abs(x - p) < Math.abs(HP_STEPS[best] - p)) best = i;
  });
  return best;
}

/** The three alert presets as chips, with the picked one's line (or "Custom"). */
export function alertPresetsHTML(a: Alerts, scope: 'world' | 'defaults', withLine = true): string {
  const on = alertPresetOf(a);
  const chips = ALERT_PRESETS.map(
    (p) => `<button class="style-chip${p.id === on ? ' on' : ''}" data-cmd="dash-alert-preset" data-scope="${scope}" data-preset="${p.id}" aria-pressed="${p.id === on}">${esc(p.name)}</button>`,
  ).join('');
  const line = on ? ALERT_PRESETS.find((p) => p.id === on)!.line : W.custom;
  return `<div class="style-chips alert-presets" role="group" aria-label="${esc(W.presetsLabel)}">${chips}</div>${withLine ? `<p class="muted small alert-preset-line">${esc(line)}</p>` : ''}`;
}

export function alertsEditorHTML(a: Alerts, scope: 'world' | 'defaults'): string {
  // Shrines only exist in old-style test worlds (?rulebook=0), so their alert stays out of sight.
  const rows = ALERT_IDS.filter((id) => id !== 'shrine').map((id) => {
    const w = ALERT_WORDS[id];
    if (ALERT_SOON.has(id)) {
      return `<li class="alert-row soon"><div class="ohead"><b>${esc(w.name)}</b><span class="oval">${esc(W.notYet)}</span></div><p class="muted small">${esc(w.line)}</p></li>`;
    }
    const r = a.on[id];
    const choice = `<span class="ochoice">${RESPONSES.map(
      (x) => `<button class="${x.id === r ? 'on' : ''}" data-cmd="dash-alert" data-scope="${scope}" data-id="${id}" data-r="${x.id}" aria-pressed="${x.id === r}">${esc(x.name)}</button>`,
    ).join('')}</span>`;
    let extra = '';
    if (id === 'lowhp') {
      const at = hpNotchOf(a.hpPct);
      extra = `<div class="ohead"><span class="muted small">${esc(W.below)}</span><span class="oval">${esc(fill(W.hp, { n: Math.round(HP_STEPS[at] * 100) }))}</span></div><span class="oslider" style="--n:${HP_STEPS.length};--lv:${at}">${HP_STEPS.map(
        (p, i) => `<button class="notch${i <= at ? ' fill' : ''}${i === at ? ' knob' : ''}" data-cmd="dash-alert-hp" data-scope="${scope}" data-i="${i}" aria-label="${esc(fill(W.hp, { n: Math.round(p * 100) }))}" aria-pressed="${i === at}"></button>`,
      ).join('')}</span>`;
    }
    return `<li class="alert-row order-row choice"><div class="ohead"><b>${esc(w.name)}</b></div>${choice}<p class="muted small">${esc(w.line)}</p>${extra}</li>`;
  }).join('');
  return `<ol class="orders alerts">${rows}</ol>`;
}

/** The New world defaults section of Options. */
export function alertDefaultsHTML(a: Alerts, master = true): string {
  return `<section class="opt-group alert-defaults"><h3>${esc(W.section)}</h3>
    <div class="opt"><div class="ohead"><b>${esc(W.master)}</b></div><p class="muted small">${esc(W.masterLine)}</p>
      <button class="ghost dash-asks" data-cmd="dash-asks" aria-pressed="${master}">${esc(master ? W.on : W.off)}</button></div>
    <h3>${esc(W.defaults)}</h3>
    <p class="muted small">${fill(esc(W.defaultsLine), { pause: `<b>${esc(W.responses.pause)}</b>`, flag: `<b>${esc(W.responses.flag)}</b>` })}</p>
    ${alertPresetsHTML(a, 'defaults')}
    ${alertsEditorHTML(a, 'defaults')}
  </section>`;
}
