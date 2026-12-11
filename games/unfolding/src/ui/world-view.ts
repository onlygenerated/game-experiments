/**
 * Bet 008: a world's variables on screen. Descriptors up front (Setting, Ruling
 * family, Layout, Goal), then only the scales far from the usual (below 25 or
 * above 75), with an arrow that opens every scale with big labels and icons.
 * Used by the home screen's rows and cards and by the World setup screen.
 * Numbers and words come from copy/world-text.ts (worldCard).
 */
import { OUTLIER_HIGH, OUTLIER_LOW, type ScaleId, type WorldModel } from '../rules/world-model.ts';
import { loreView } from '../rules/lore.ts';
import { LORE_WORDS, loreFrom, loreRange, loreWord } from '../copy/lore-text.ts';
import { questLine, SCALE_WORDS, worldCard, type WorldCard } from '../copy/world-text.ts';
import { questTarget } from '../story/names.ts';
import type { World } from '../engine/types.ts';
import { gateOf, giftOf } from '../engine/gates.ts';
import { gateLine, giftLine } from '../copy/gate-text.ts';
import { FLOOR_LOG_WORDS, TRAIL_WORDS, floorLogLine, trailText } from '../copy/floor-log-text.ts';
import { STORY_WORDS, storyText } from '../story/intros.ts';
import { fill } from '../copy/fill.ts';

/**
 * Bet 026: the world's story, as its teller tells it: the offer on the World screen, a recap
 * (`recap`: only the hints, under "What Maud told you") on the world page. Empty for an old-style world.
 */
export function storyHTML(w: World, recap = false): string {
  const m = w.model;
  if (!m) return '';
  const t = storyText(m, w.seed, questTarget(w.seed, m.descriptors.goal, m.descriptors.family), w.heart ?? 0);
  if (recap)
    return `<section class="wv-story recap" aria-label="${esc(STORY_WORDS.title)}">
      <p class="wv-teller">${esc(fill(STORY_WORDS.recall, { name: t.name }))}</p>
      ${t.hints.length ? `<ul>${t.hints.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : `<p>${esc(STORY_WORDS.quiet)}</p>`}
    </section>`;
  return `<section class="wv-story" aria-label="${esc(STORY_WORDS.title)}">
    <h2 class="wv-head">${esc(STORY_WORDS.title)}</h2>
    <p class="wv-teller">${esc(t.teller)}</p>
    <blockquote>${t.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</blockquote>
  </section>`;
}

/**
 * Bet 026 slice 2: every scale as heroes know it so far: "?" , a range that narrows, or the
 * number once known. Known outliers (below 25, above 75) are marked as on the old card.
 */
export function knownScalesHTML(w: World): string {
  const m = w.model;
  if (!m) return '';
  const view = loreView(m, w.lore, w.seed);
  const any = view.some((k) => k.state !== 'unknown');
  const rows = view
    .map((k) => {
      const n = SCALE_WORDS[k.scale];
      if (k.state === 'unknown')
        return `<li class="wv-scale lore unknown">${SCALE_ICON[k.scale]}<b class="wv-name">${esc(n.name)}</b><span class="wv-bar" role="img" aria-label="unknown"></span><b class="wv-val">${esc(LORE_WORDS.unknown)}</b><span class="wv-ends muted">${esc(loreFrom(k.scale))}</span></li>`;
      if (k.state === 'range')
        return `<li class="wv-scale lore range">${SCALE_ICON[k.scale]}<b class="wv-name">${esc(n.name)}</b><span class="wv-bar" role="img" aria-label="${k.lo} to ${k.hi} of 100"><i style="left:${k.lo}%;width:${Math.max(2, k.hi - k.lo)}%"></i></span><b class="wv-val">${esc(loreRange(k.lo, k.hi))}</b><span class="wv-ends muted">${esc(loreFrom(k.scale))}</span></li>`;
      const odd = k.value < OUTLIER_LOW ? 'low' : k.value > OUTLIER_HIGH ? 'high' : '';
      return `<li class="wv-scale lore known${odd ? ` odd ${odd}` : ''}">${SCALE_ICON[k.scale]}<b class="wv-name">${esc(n.name)}</b><span class="wv-bar" role="img" aria-label="${k.value} of 100"><i style="width:${k.value}%"></i></span><b class="wv-val">${k.value}</b><span class="wv-ends muted">${esc(loreWord(k.scale, k.value))}</span></li>`;
    })
    .join('');
  return `<section class="wv-lore" aria-label="${esc(LORE_WORDS.title)}">
    <h2 class="wv-head">${esc(LORE_WORDS.title)}</h2>
    ${any ? '' : `<p class="muted small">${esc(LORE_WORDS.none)}</p>`}
    <ol class="wv-scales">${rows}</ol>
    <p class="muted small">${esc(LORE_WORDS.how)}</p>
  </section>`;
}

/** For testing (Options › Show hidden scales): the real twists, outliers and every scale, closed by default. */
export function hiddenScalesHTML(m: WorldModel): string {
  const c = worldCard(m);
  return `<details class="wv-more wv-peek"><summary>Hidden scales (testing)</summary>${flagsHTML(c)}${outliersHTML(c)}${allScalesHTML(c)}</details>`;
}

/** Bet 014: a world's quest in words, from the world alone (no game needed). Empty for an old-style world. */
export function questOf(w: World, short = false): string {
  const m = w.model;
  if (!m) return '';
  const goal = m.descriptors.goal;
  return questLine(goal, questTarget(w.seed, goal, m.descriptors.family), w.heart ?? 0, short);
}

/**
 * Bet 019: the world's hard step (and the Slaying weapon that helps there) and the Slaying
 * weapon beside its portal, so you can see which world holds what another one needs. Empty for an old-style world.
 */
export function gateHTML(w: World): string {
  if (!w.model) return '';
  const gate = gateOf(w);
  const lines = [gate ? `<li><span aria-hidden="true">⛨</span> ${esc(gateLine(gate))}</li>` : '', `<li><span aria-hidden="true">✦</span> ${esc(giftLine(giftOf(w)))}</li>`];
  return `<ul class="wv-gate">${lines.join('')}</ul>`;
}

/**
 * I-25 floor log: one line per floor any hero reached, with what was seen there, deepest last.
 * `here`: the floor the hero stands on now, marked.
 */
export function floorLogHTML(w: World, here?: number): string {
  const W = FLOOR_LOG_WORDS;
  const rows = Object.entries(w.floorLog ?? {})
    .map(([d, n]) => [Number(d), n] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([d, n]) => {
      const l = floorLogLine(d, n);
      const mark = d === here ? ` <i class="fl-here">● ${esc(W.here)}</i>` : '';
      const hot = n.boss || n.portal || n.relic || n.bottom ? ' hot' : '';
      return `<li class="fl-row${hot}"><b class="fl-n">${esc(l.floor)}</b><span class="fl-what">${l.type ? `<span class="fl-type">${esc(l.type)}.</span> ` : ''}<span class="fl-found${l.found === W.nothing ? ' muted' : ''}">${esc(l.found)}</span>${mark}</span></li>`;
    });
  return `<section class="floor-log" aria-label="${esc(W.title)}">
    <h2 class="fl-title">${esc(W.title)}</h2>
    ${rows.length ? `<ol class="fl-list">${rows.join('')}</ol>` : `<p class="muted small">${esc(W.empty)}</p>`}
  </section>`;
}

/** B-25 breadcrumb: the last `max` landmarks any hero walked up to, newest first. */
export function trailHTML(w: World, max = 8): string {
  const rows = (w.trail ?? []).slice(-max).reverse().map((c) => `<li>${esc(trailText(c))}</li>`);
  return `<section class="trail" aria-label="${esc(TRAIL_WORDS.title)}">
    <h2 class="fl-title">${esc(TRAIL_WORDS.title)}</h2>
    ${rows.length ? `<ol class="trail-list">${rows.join('')}</ol>` : `<p class="muted small">${esc(TRAIL_WORDS.empty)}</p>`}
  </section>`;
}

/** The quest as a banner line on the world card. */
export function questHTML(line: string): string {
  return line ? `<p class="wv-quest"><span aria-hidden="true">⚑</span> ${esc(line)}</p>` : '';
}
import { esc } from './hud.ts';

const svg = (d: string) => `<svg class="wv-ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

/** Line icons, 24×24, drawn in the text colour. */
export const SCALE_ICON: Record<ScaleId, string> = {
  density: svg('<circle cx="7" cy="8" r="2.5"/><circle cx="16" cy="7" r="2.5"/><circle cx="11" cy="16" r="2.5"/><circle cx="18.5" cy="16.5" r="2"/>'),
  toughness: svg('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/>'),
  ramp: svg('<path d="M4 19l6-6 4 3 6-9"/><path d="M15 7h5v5"/>'),
  aggression: svg('<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><path d="M9 9.5l6 5M15 9.5l-6 5"/>'),
  abundance: svg('<path d="M4 10h16l-1.5 10h-13z"/><path d="M8 10l2-5M16 10l-2-5"/>'),
  weapons: svg('<path d="M19 4l-9.5 9.5M19 4v4l-8 8M19 4h-4l-8 8"/><path d="M7 14l3 3M5 19l2.5-2.5"/>'),
  armour: svg('<path d="M8 4l4 2 4-2 4 3-2 4v9H6v-9L4 7z"/>'),
  potions: svg('<path d="M10 3h4M10.5 3v5L6 16.5A2.5 2.5 0 0 0 8.2 20h7.6a2.5 2.5 0 0 0 2.2-3.5L13.5 8V3"/><path d="M8 14h8"/>'),
  food: svg('<path d="M12 7c-4 0-7 3-7 7s3 6 7 6 7-2 7-6-3-7-7-7z"/><path d="M12 7c0-2 1-3.5 3-4"/>'),
  appetite: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2"/><path d="M9 3h6"/>'),
  light: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.8 1.8M17.2 17.2 19 19M5 19l1.8-1.8M17.2 6.8 19 5"/>'),
  growth: svg('<path d="M12 20V5M6 11l6-6 6 6"/><path d="M5 20h14"/>'),
  magic: svg('<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M18 16l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>'),
};

/** Setting, Ruling family, Layout, Goal: what you can tell before the run. */
/**
 * Phil 2026-12-10: no Floors box (the kinds of rooms); the Setting says enough, and the box took
 * up room. Setting, Ruling family and Goal fit one row.
 */
export function descriptorsHTML(c: WorldCard, big = false): string {
  return `<dl class="wv-desc${big ? ' big' : ''}">${c.descriptors.filter((d) => d.key !== 'layout').map((d) => `<div><dt>${esc(d.label)}</dt><dd>${esc(d.value)}</dd></div>`).join('')}</dl>`;
}

/** Only the scales far from the usual, as chips: "▲ Density 82 Swarming". */
export function outliersHTML(c: WorldCard): string {
  const odd = c.scales.filter((s) => s.outlier);
  if (!odd.length) return `<p class="wv-odd none muted small">Nothing unusual.</p>`;
  return `<ul class="wv-odd">${odd
    .map(
      (s) =>
        `<li class="wv-chip ${s.outlier}" title="${esc(s.name)} ${s.value} of 100: ${esc(s.does)}">${SCALE_ICON[s.id]}<span>${s.outlier === 'high' ? '▲' : '▼'} ${esc(s.name)} <b>${s.value}</b> <i>${esc(s.outlier === 'high' ? s.high : s.low)}</i></span></li>`,
    )
    .join('')}</ul>`;
}

/** Every scale as a big row: icon, name, a bar with the usual middle marked, the number and the word at each end. */
export function allScalesHTML(c: WorldCard): string {
  const rows = c.scales
    .map(
      (s) => `<li class="wv-scale${s.outlier ? ` odd ${s.outlier}` : ''}">
      ${SCALE_ICON[s.id]}
      <b class="wv-name">${esc(s.name)}</b>
      <span class="wv-bar" role="img" aria-label="${s.value} of 100"><i style="width:${s.value}%"></i></span>
      <b class="wv-val">${s.value}</b>
      <span class="wv-ends muted">${esc(s.low)} · ${esc(s.high)}</span>
      <span class="wv-does muted">${esc(s.does)}</span>
    </li>`,
    )
    .join('');
  const share = (title: string, rows: { name: string; part: number }[]) =>
    `<p class="wv-share"><span class="muted">${title}</span> ${rows
      .slice()
      .sort((a, b) => b.part - a.part)
      .map((r) => `<span>${esc(r.name)} <b>${Math.round(r.part * 100)}%</b></span>`)
      .join('')}</p>`;
  return `<ol class="wv-scales">${rows}</ol>
    ${floorMixHTML(c)}
    ${share('Monsters', c.families)}
    ${potionMixHTML(c)}
    <p class="muted small">Each scale runs 0 to 100, and 50 is normal. Red means below 25 or above 75.</p>`;
}

/** A world's twists (bet 008 flags), as stamps with what they do. Nothing when the world has none. */
export function flagsHTML(c: WorldCard): string {
  if (!c.flags.length) return '';
  return `<ul class="wv-flags">${c.flags.map((f) => `<li><span class="wv-stamp">${esc(f.name)}</span> <span class="muted small">${esc(f.does)}</span></li>`).join('')}</ul>`;
}

/** A mix (floor types, potions): each one's part of the whole, most common first, with what it does if known. */
function mixHTML(title: string, what: string, list: { name: string; part: number; does?: string }[]): string {
  const rows = list
    .slice()
    .sort((a, b) => b.part - a.part)
    .map(
      (p) => `<li><b class="wv-pname">${esc(p.name)}</b><span class="wv-bar small" role="img" aria-label="${Math.round(p.part * 100)}% of ${what}"><i style="width:${Math.round(p.part * 100)}%"></i></span><b class="wv-val">${Math.round(p.part * 100)}%</b>${p.does ? `<span class="wv-does muted">${esc(p.does)}</span>` : ''}</li>`,
    )
    .join('');
  return `<div class="wv-potions"><span class="muted">${title}</span><ol>${rows}</ol></div>`;
}

/** The potion mix: each type's part of the potions you'll find. */
export function potionMixHTML(c: WorldCard): string {
  return mixHTML('Potion mix', 'potions', c.potions);
}

/** The floor mix (bet 009): how often each floor type turns up as you go down. */
export function floorMixHTML(c: WorldCard): string {
  return c.floors.length ? mixHTML('Floor mix', 'floors', c.floors) : '';
}

/**
 * The world part of the world page: descriptors, quest, gate, and what the teller said (bet 026:
 * the scales stay hidden; `peek` shows them for testing).
 */
export function worldPartHTML(w: World, peek = false): string {
  const m = w.model!;
  const c = worldCard(m);
  return `<div class="dl-world wv">
      <span class="dl-label">World</span>
      ${descriptorsHTML(c)}
      ${questHTML(questOf(w))}
      ${gateHTML(w)}
      ${storyHTML(w, true)}
      <details class="wv-more"><summary>${esc(LORE_WORDS.title)}</summary>${knownScalesHTML(w)}</details>
      ${peek ? hiddenScalesHTML(m) : ''}
    </div>`;
}

/**
 * Bet 012: a world in one line for the compact home rows: Setting · Ruling family.
 * Bet 026: no scale or twist chips; those stay hidden behind the story.
 */
export function worldLineHTML(m: WorldModel): string {
  const c = worldCard(m);
  const of = (k: string) => c.descriptors.find((d) => d.key === k)?.value;
  // No floor kind here either (Phil 2026-12-10): the Setting says enough.
  const words = [of('setting'), of('family')].filter(Boolean).join(' · ');
  return `<span class="wl-words">${esc(words)}</span>`;
}

/**
 * The in-game World sheet (copy report 2026-12-09): for a world with scales, what
 * used to be the Codex of rules. Goal, descriptors, twists, what's unusual, every scale.
 */
export function aboutWorldHTML(w: World, here?: number, peek = false): string {
  const m = w.model!;
  const c = worldCard(m);
  return `<div class="modal codex about-world" role="dialog" aria-label="About this world">
    <header class="modal-head"><span class="eyebrow">${esc(w.name)}</span><h1>About this world</h1></header>
    ${questHTML(questOf(w))}
    ${gateHTML(w)}
    ${descriptorsHTML(c, true)}
    ${storyHTML(w, true)}
    ${knownScalesHTML(w)}
    ${floorLogHTML(w, here)}
    ${trailHTML(w)}
    ${peek ? hiddenScalesHTML(m) : ''}
    <footer><button data-cmd="dismiss" class="primary"><kbd>Esc</kbd> Close</button></footer>
  </div>`;
}
