/**
 * Run batches page: write the hero's Orders, send ten heirs down, see how deep
 * each got against a quota, and which patterns the batch scored.
 */
import './sim.css';
import './batch.css';
import { randomSeed } from '../engine/world.ts';
import { DEFAULT_BATCH, DEFAULT_ORDERS, PATTERN_RULES, passes, runBatch, score, type BatchOpts, type HeirResult, type Orders, type Quota } from './batch.ts';

const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

function load<T extends object>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? { ...fallback, ...JSON.parse(v) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}
function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* settings just won't stick */
  }
}

interface Past {
  n: number;
  seed: number;
  orders: Orders;
  opts: BatchOpts;
  quota: Quota;
  results: HeirResult[];
}

const state = {
  orders: load<Orders>('unfolding.batch.orders', DEFAULT_ORDERS),
  quota: load<Quota>('unfolding.batch.quota', { count: 5, depth: 10 }),
  opts: load<BatchOpts>('unfolding.batch.opts', DEFAULT_BATCH),
  seed: randomSeed() % 100000,
  results: [] as HeirResult[],
  running: false,
  focus: null as number | null,
  history: [] as Past[],
};

const HABIT: Record<string, string> = { heal: 'healing', eat: 'eating', flee: 'fleeing to the stairs', equip: 'changing arms', fight: 'fighting', explore: 'exploring', dive: 'diving for the stairs' };

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

const pct = (x: number) => `${Math.round(x * 100)}%`;

function ordersPanel(): string {
  const o = state.orders;
  const dis = state.running ? 'disabled' : '';
  const row = (n: number, label: string, ctl: string, note = '') => `<li class="ord"><span class="n">${n}</span><div><div class="ol">${label}</div>${ctl}${note ? `<div class="muted small">${note}</div>` : ''}</div></li>`;
  const range = (id: string, min: number, max: number, step: number, v: number, out: string) =>
    `<div class="rng"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}" ${dis}><output for="${id}">${out}</output></div>`;
  const sel = (id: string, opts: [string, string][], v: string) => `<select id="${id}" ${dis}>${opts.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const check = (id: string, v: boolean, label: string) => `<label class="toggle"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} ${dis}> ${label}</label>`;
  return `<section class="panel orders">
    <h3>The hero's Orders</h3>
    <p class="muted small">Checked top to bottom every turn; the first that applies is what the hero does. Anything they don't cover, the explorer bot decides.</p>
    <ol class="olist">
      ${row(1, 'Drink a healing potion when HP is below', range('o-heal', 0, 0.8, 0.05, o.healBelow, pct(o.healBelow)), 'Uses Mend instead once Arcana arrives and there is no potion.')}
      ${row(2, 'Out of potions and HP below this: run for the stairs', range('o-flee', 0, 0.5, 0.05, o.fleeBelow, o.fleeBelow ? pct(o.fleeBelow) : 'never'))}
      ${row(3, 'Eat when satiety is below', range('o-eat', 0, 500, 25, o.eatBelow, String(o.eatBelow)), 'Only matters once Hunger arrives.')}
      ${row(4, 'Arms', check('o-equip', o.equip, 'Equip better arms as they turn up'))}
      ${row(5, 'At a rule shrine', sel('o-shrines', [['take', 'take a random offer'], ['refuse', 'refuse every offer']], o.shrines))}
      ${row(6, 'At a level-up, raise', sel('o-level', [['random', 'a random stat'], ['str', 'STR'], ['agi', 'AGI'], ['vit', 'VIT']], o.levelStat))}
      ${row(7, 'Merchants', check('o-shop', o.shop, 'Visit once per floor to buy potions and food'))}
      ${row(8, 'Explore every room until depth', range('o-dive', 1, 21, 1, Math.min(o.diveFrom, 21), o.diveFrom >= 21 ? 'always' : String(o.diveFrom)), 'From that depth on, head straight for the stairs, past loot, shrines and merchants.')}
      <li class="ord fallback"><span class="n">·</span><div class="ol">Otherwise fight what comes, collect loot, then take the stairs.</div></li>
    </ol>
    <button class="ghost" data-cmd="reset-orders" ${dis}>Reset to the explorer's habits</button>
  </section>`;
}

function setupPanel(): string {
  const q = state.quota;
  const o = state.opts;
  const dis = state.running ? 'disabled' : '';
  return `<section class="panel setup">
    <h3>Quota and batch</h3>
    <div class="qrow">
      <select id="q-count" ${dis}>${Array.from({ length: o.heirs }, (_, i) => i + 1).map((n) => `<option ${n === q.count ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <span>of ${o.heirs} heirs must get past depth</span>
      <select id="q-depth" ${dis}>${[4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20].map((n) => `<option ${n === q.depth ? 'selected' : ''}>${n}</option>`).join('')}</select>
    </div>
    <p class="muted small">Reaching the Heart always counts as a pass.</p>
    <div class="qrow">
      <label class="toggle"><input type="radio" name="worlds" value="one" ${o.worlds === 'one' ? 'checked' : ''} ${dis}> One world, ten heirs in turn</label>
      <label class="toggle"><input type="radio" name="worlds" value="ten" ${o.worlds === 'ten' ? 'checked' : ''} ${dis}> Ten fresh worlds</label>
    </div>
    <p class="muted small">One world: each heir inherits the rules the last ones drafted, and a new Age begins after the Heart. Ten worlds: every heir starts from nothing.</p>
    <label class="toggle"><input type="checkbox" id="b-dials" ${o.dials ? 'checked' : ''} ${dis}> Dials worlds (rule levels, rolled almanac)</label>
  </section>`;
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

function shafts(rs: HeirResult[]): string {
  const n = state.opts.heirs;
  const q = state.quota;
  const deepest = Math.max(20, ...rs.map((r) => r.depth));
  const y = (d: number) => ((d - 1) / (deepest - 1)) * 100;
  const wells: string[] = [];
  const labs: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = rs[i];
    if (!r) {
      wells.push(`<div class="well empty">${state.running && i === rs.length ? '<span class="dig">…</span>' : ''}</div>`);
      labs.push(`<div class="lab"><b>–</b></div>`);
      continue;
    }
    const cls = [passes(r, q) ? 'pass' : '', r.won ? 'heart' : '', state.focus === i ? 'focus' : ''].join(' ');
    const who = r.won ? 'Heart' : (r.foe ?? r.cause).split(' ').slice(-1)[0];
    wells.push(`<button class="well ${cls}" data-heir="${i}" aria-label="Heir ${i + 1}: depth ${r.depth}, ${esc(r.cause)}"><i class="fill${state.running && i === rs.length - 1 ? ' new' : ''}" style="height:${y(r.depth)}%"></i><span class="end" style="top:${y(r.depth)}%">${r.won ? '♥' : '†'}</span></button>`);
    labs.push(`<div class="lab ${cls}"><b>${r.depth}</b>${esc(who)}</div>`);
  }
  const ticks = [1, 5, 10, 15, 20, 25, 30].filter((t) => t <= deepest);
  const grid = `grid-template-columns:repeat(${n},minmax(0,1fr))`;
  return `<div class="shafts">
    <div class="plot">
      <div class="axis">${ticks.map((t) => `<span style="top:${y(t)}%">${t}</span>`).join('')}</div>
      <div class="wells" style="${grid}">${wells.join('')}</div>
      <div class="quota" style="top:${y(q.depth + 0.5)}%"><em>quota: past depth ${q.depth}</em></div>
    </div>
    <div class="labs" style="${grid}">${labs.join('')}</div>
  </div>`;
}

function goButtons(): string {
  const o = state.opts;
  const dis = state.running ? 'disabled' : '';
  return `<div class="go">
        <button class="primary" data-cmd="run" ${dis}>${state.running ? `Playing heir ${state.results.length + 1} of ${o.heirs}…` : `Send ${o.heirs} heirs down`}</button>
        <button data-cmd="again" ${dis || (!state.history.length ? 'disabled' : '')} title="Replay the last batch's seeds with the Orders as they are now">Same seeds, new Orders</button>
      </div>`;
}

function resultPanel(): string {
  const rs = state.results;
  const q = state.quota;
  const done = rs.length === state.opts.heirs && !state.running;
  const sc = score(rs, q);
  const head = !rs.length
    ? `<p class="big muted">No batch yet</p><p class="muted">Set the Orders, then send the heirs down. A batch of ten takes ten to twenty seconds.</p>`
    : done
      ? `<p class="big ${sc.ok ? 'pass' : 'fail'}">${sc.ok ? 'Passed' : 'Failed'}, ${sc.passed} of ${rs.length}</p><p class="muted">needed ${q.count} past depth ${q.depth}${sc.renown ? ` · <b class="gold">${sc.renown} Renown</b>` : ''}</p>`
      : `<p class="big muted">${sc.passed} past depth ${q.depth} so far</p><p class="muted">${rs.length} of ${state.opts.heirs} heirs down</p>`;
  const pats = sc.patterns.length
    ? sc.patterns.map((p) => `<span class="badge" title="${esc(p.rule)}"><b>${esc(p.name)}</b> ${esc(p.note)} <span class="gold">+${p.renown}</span></span>`).join('')
    : rs.length
      ? '<span class="muted small">No patterns yet.</span>'
      : '';
  return `<section class="panel results">
    ${goButtons()}
    <div class="rhead"><div>${head}</div><div class="pats">${pats}</div></div>
    ${shafts(rs)}
    ${heirDetail()}
    <p class="muted small mono">Batch seed ${state.seed}</p>
  </section>`;
}

function heirDetail(): string {
  const rs = state.results;
  if (!rs.length) return `<p class="muted small">Tap a shaft to see how that heir's run went.</p>`;
  const i = state.focus ?? rs.length - 1;
  const r = rs[i];
  if (!r) return '';
  const total = Object.values(r.habits).reduce((a, b) => a + b, 0) || 1;
  const habits = Object.entries(r.habits)
    .sort((a, b) => b[1] - a[1])
    .map(([h, n]) => `<li><span>${esc(HABIT[h] ?? h)}</span><span class="hb"><i style="width:${(n / total) * 100}%"></i></span><span class="mono">${Math.round((n / total) * 100)}%</span></li>`)
    .join('');
  return `<div class="detail">
    <h4>Heir ${i + 1}: ${esc(r.cause)}${r.won ? '' : ` on depth ${r.depth}`}</h4>
    <p class="muted">Level ${r.level} · ${r.kills} kills · ${r.potions} potions drunk · ${r.turns} turns · ${r.rules} rules in the world at the end. Last doing: <b>${esc(HABIT[r.lastHabit] ?? r.lastHabit)}</b>.</p>
    <ul class="habits">${habits}</ul>
  </div>`;
}

function historyPanel(): string {
  if (!state.history.length) return '';
  const diff = (o: Orders) => {
    const d = DEFAULT_ORDERS;
    const bits: string[] = [];
    if (o.healBelow !== d.healBelow) bits.push(`heal <${pct(o.healBelow)}`);
    if (o.fleeBelow !== d.fleeBelow) bits.push(`flee <${pct(o.fleeBelow)}`);
    if (o.eatBelow !== d.eatBelow) bits.push(`eat <${o.eatBelow}`);
    if (o.equip !== d.equip) bits.push('no arms');
    if (o.shrines !== d.shrines) bits.push('refuse shrines');
    if (o.levelStat !== d.levelStat) bits.push(o.levelStat.toUpperCase());
    if (o.shop !== d.shop) bits.push('no shops');
    if (o.diveFrom !== d.diveFrom && o.diveFrom < 21) bits.push(`dive from ${o.diveFrom}`);
    return bits.join(', ') || "explorer's habits";
  };
  const rows = [...state.history]
    .reverse()
    .map((h) => {
      const sc = score(h.results, h.quota);
      const avg = h.results.reduce((s, r) => s + r.depth, 0) / h.results.length;
      return `<tr><td>${h.n}</td><td class="mono">${h.seed}</td><td>${esc(diff(h.orders))}</td><td>${h.opts.worlds === 'one' ? 'one' : 'ten'}</td><td class="${sc.ok ? 'pass' : 'fail'}">${sc.passed}/${h.results.length} past ${h.quota.depth}</td><td>${avg.toFixed(1)}</td><td>${sc.renown || ''}</td><td><button class="ghost sm" data-restore="${h.n}">Use</button></td></tr>`;
    })
    .join('');
  return `<section class="panel history">
    <h3>Batches so far</h3>
    <div class="scroll"><table><thead><tr><th>#</th><th>Seed</th><th>Orders changed</th><th>Worlds</th><th>Quota</th><th>Avg depth</th><th>Renown</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted small">Use "Same seeds, new Orders" to compare Orders on the same dungeons. Pattern list: ${PATTERN_RULES.map((p) => `<b>${esc(p.name)}</b> ${esc(p.rule.toLowerCase())}`).join(' · ')}</p>
  </section>`;
}

function render() {
  $('#left').innerHTML = ordersPanel() + setupPanel();
  $('#right').innerHTML = resultPanel() + historyPanel();
}

// ---------------------------------------------------------------------------
// Running
// ---------------------------------------------------------------------------

async function go(seed: number) {
  if (state.running) return;
  state.seed = seed;
  state.results = [];
  state.focus = null;
  state.running = true;
  render();
  const orders = { ...state.orders };
  const opts = { ...state.opts };
  const quota = { ...state.quota };
  try {
    await runBatch(
      seed,
      orders,
      opts,
      (r) => {
        state.results.push(r);
        render();
      },
      () => new Promise((res) => setTimeout(res, 16)),
    );
    state.history.push({ n: state.history.length + 1, seed, orders, opts, quota, results: state.results });
  } finally {
    state.running = false;
    render();
  }
}

function persist() {
  save('unfolding.batch.orders', state.orders);
  save('unfolding.batch.quota', state.quota);
  save('unfolding.batch.opts', state.opts);
}

function wire() {
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const cmd = t.closest<HTMLElement>('[data-cmd]')?.dataset.cmd;
    if (cmd === 'run') return void go(randomSeed() % 100000);
    if (cmd === 'again') return void go(state.history[state.history.length - 1].seed);
    if (cmd === 'reset-orders') {
      state.orders = { ...DEFAULT_ORDERS };
      persist();
      return render();
    }
    const h = t.closest<HTMLElement>('[data-heir]');
    if (h) {
      state.focus = Number(h.dataset.heir);
      return render();
    }
    const rs = t.closest<HTMLElement>('[data-restore]');
    if (rs && !state.running) {
      const past = state.history.find((x) => x.n === Number(rs.dataset.restore));
      if (past) {
        state.orders = { ...past.orders };
        state.quota = { ...past.quota };
        state.opts = { ...past.opts };
        state.results = past.results;
        state.seed = past.seed;
        state.focus = null;
        persist();
        render();
      }
    }
  });
  // Ranges: update the number while dragging; store on release.
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.type !== 'range') return;
    const v = Number(t.value);
    const out = t.parentElement?.querySelector('output');
    const text = t.id === 'o-eat' ? String(v) : t.id === 'o-dive' ? (v >= 21 ? 'always' : String(v)) : t.id === 'o-flee' && !v ? 'never' : pct(v);
    if (out) out.textContent = text;
  });
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    const o = state.orders;
    switch (t.id) {
      case 'o-heal': o.healBelow = Number(t.value); break;
      case 'o-flee': o.fleeBelow = Number(t.value); break;
      case 'o-eat': o.eatBelow = Number(t.value); break;
      case 'o-dive': o.diveFrom = Number(t.value) >= 21 ? 99 : Number(t.value); break;
      case 'o-equip': o.equip = t.checked; break;
      case 'o-shop': o.shop = t.checked; break;
      case 'o-shrines': o.shrines = t.value as Orders['shrines']; break;
      case 'o-level': o.levelStat = t.value as Orders['levelStat']; break;
      case 'q-count': state.quota.count = Number(t.value); break;
      case 'q-depth': state.quota.depth = Number(t.value); break;
      case 'b-dials': state.opts.dials = t.checked; break;
    }
    if (t.name === 'worlds') state.opts.worlds = t.value as BatchOpts['worlds'];
    persist();
    render();
  });
}

document.getElementById('app')!.innerHTML = `
  <header class="top">
    <div class="brand"><h1>Unfolding <span>Run batches</span></h1><p>The bot plays the hero under your Orders. Send ten heirs down and see how many beat the quota.</p></div>
    <nav class="controls">
      <a href="https://onlygenerated.github.io/game-experiments/unfolding/sim.html">Branch simulator</a>
      <a href="https://onlygenerated.github.io/game-experiments/unfolding/">Play the game</a>
    </nav>
  </header>
  <main class="blayout">
    <div id="left"></div>
    <div id="right"></div>
  </main>`;
wire();
render();

// For poking at from the console and for the smoke test.
(window as unknown as { batch: typeof state }).batch = state;
