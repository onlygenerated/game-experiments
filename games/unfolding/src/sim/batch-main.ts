/**
 * Run batches page: an expedition. Write the hero's Orders, send ten heirs down
 * one dungeon, beat the rung's quota, pick a Boon that helps every later batch,
 * and climb until a batch fails.
 */
import './sim.css';
import './batch.css';
import { randomSeed } from '../engine/world.ts';
import { boon, boonOffer, DEFAULT_BATCH, DEFAULT_ORDERS, effects, PATTERN_RULES, passes, quotaFor, runBatch, score, type BoonId, type HeirResult, type LockedOrder, type Orders, type Quota } from './batch.ts';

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

interface Rung {
  rung: number;
  seed: number;
  quota: Quota;
  passed: number;
  heirs: number;
  ok: boolean;
  renown: number;
  boons: BoonId[];
}

interface Expedition {
  rung: number;
  boons: BoonId[];
  renown: number;
  log: Rung[];
  over: boolean;
  /** Boons on offer after a passed rung, and how many to pick. */
  offer: BoonId[] | null;
  picks: number;
}

const fresh = (): Expedition => ({ rung: 1, boons: [], renown: 0, log: [], over: false, offer: null, picks: 0 });

const state = {
  orders: load<Orders>('unfolding.batch.orders', DEFAULT_ORDERS),
  exp: load<Expedition>('unfolding.batch.expedition', fresh()),
  best: load<{ rung: number; renown: number }>('unfolding.batch.best', { rung: 0, renown: 0 }),
  seed: 0,
  results: [] as HeirResult[],
  running: false,
  focus: null as number | null,
};

const HABIT: Record<string, string> = { heal: 'healing', eat: 'eating', flee: 'fleeing to the stairs', equip: 'changing arms', fight: 'fighting', explore: 'exploring', dive: 'diving for the stairs' };

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

const pct = (x: number) => `${Math.round(x * 100)}%`;

const UNLOCK_BOON: Record<LockedOrder, BoonId> = { fleeBelow: 'retreat', diveFrom: 'dive', levelStat: 'train' };

function ordersPanel(): string {
  const o = state.orders;
  const dis = state.running ? 'disabled' : '';
  const open = effects(state.exp.boons).unlocked;
  const row = (n: number, label: string, ctl: string, note = '', lock?: LockedOrder) => {
    if (lock && !open.has(lock)) return `<li class="ord locked"><span class="n">–</span><div><div class="ol">${label}</div><div class="muted small">Locked. Earn the <b>${esc(boon(UNLOCK_BOON[lock]).name)}</b> Boon to set this. Until then the hero plays it the explorer's way.</div></div></li>`;
    return `<li class="ord${lock ? ' won' : ''}"><span class="n">${n}</span><div><div class="ol">${label}${lock ? ' <span class="gold small">Boon</span>' : ''}</div>${ctl}${note ? `<div class="muted small">${note}</div>` : ''}</div></li>`;
  };
  const range = (id: string, min: number, max: number, step: number, v: number, out: string) =>
    `<div class="rng"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}" ${dis}><output for="${id}">${out}</output></div>`;
  const sel = (id: string, opts: [string, string][], v: string) => `<select id="${id}" ${dis}>${opts.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const check = (id: string, v: boolean, label: string) => `<label class="toggle"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} ${dis}> ${label}</label>`;
  return `<section class="panel orders">
    <h3>The hero's Orders</h3>
    <p class="muted small">Every heir follows these. Checked top to bottom every turn; the first that applies is what the hero does. You can change them between batches.</p>
    <ol class="olist">
      ${row(1, 'Drink a healing potion when HP is below', range('o-heal', 0, 0.8, 0.05, o.healBelow, pct(o.healBelow)), 'Uses Mend instead once Arcana arrives and there is no potion.')}
      ${row(2, 'Out of potions and HP below this: run for the stairs', range('o-flee', 0, 0.5, 0.05, o.fleeBelow, o.fleeBelow ? pct(o.fleeBelow) : 'never'), '', 'fleeBelow')}
      ${row(3, 'Eat when satiety is below', range('o-eat', 0, 500, 25, o.eatBelow, String(o.eatBelow)), 'Only matters once Hunger arrives.')}
      ${row(4, 'Arms', check('o-equip', o.equip, 'Equip better arms as they turn up'))}
      ${row(5, 'At a rule shrine', sel('o-shrines', [['take', 'take a random offer'], ['refuse', 'refuse every offer']], o.shrines))}
      ${row(6, 'At a level-up, raise', sel('o-level', [['random', 'a random stat'], ['str', 'STR'], ['agi', 'AGI'], ['vit', 'VIT']], o.levelStat), '', 'levelStat')}
      ${row(7, 'Merchants', check('o-shop', o.shop, 'Visit once per floor to buy potions and food'))}
      ${row(8, 'Explore every room until depth', range('o-dive', 1, 21, 1, Math.min(o.diveFrom, 21), o.diveFrom >= 21 ? 'always' : String(o.diveFrom)), 'From that depth on, head straight for the stairs, past loot, shrines and merchants.', 'diveFrom')}
      <li class="ord fallback"><span class="n">·</span><div class="ol">Otherwise fight what comes, collect loot, then take the stairs.</div></li>
    </ol>
    <button class="ghost" data-cmd="reset-orders" ${dis}>Reset to the explorer's habits</button>
  </section>`;
}

function expeditionPanel(): string {
  const x = state.exp;
  const q = quotaFor(x.rung);
  const fx = effects(x.boons);
  const held = x.boons.length
    ? `<ul class="boons">${x.boons.map((id) => `<li><b>${esc(boon(id).name)}</b> <span class="muted">${esc(boon(id).text)}</span></li>`).join('')}</ul>`
    : '<p class="muted small">None yet. Pass a rung to pick one.</p>';
  return `<section class="panel expedition">
    <h3>Expedition</h3>
    <p class="big">Rung ${x.rung}</p>
    <p>Quota: <b>${q.count} of ${10 + fx.heirs} heirs</b> must get past <b>depth ${q.depth}</b>.</p>
    <p class="muted small">Renown ${x.renown}${state.best.rung ? ` · best expedition: rung ${state.best.rung}, ${state.best.renown} Renown` : ''}</p>
    <h3>Boons held</h3>
    ${held}
    <p class="muted small">Boons last for the rest of this expedition and apply to every heir in every later batch.</p>
    <button class="ghost" data-cmd="new-exp" ${state.running ? 'disabled' : ''}>Abandon and start a new expedition</button>
  </section>`;
}

const HOW = `<section class="panel how">
  <h3>How an expedition works</h3>
  <ol>
    <li><b>Each batch is a new dungeon.</b> Ten heirs go down it one after another. Later heirs inherit the rules earlier heirs drafted at shrines, so the dungeon changes as the batch goes on.</li>
    <li><b>Beat the quota to climb a rung.</b> Reaching the Heart always counts. Each rung asks for more.</li>
    <li><b>Then pick a Boon.</b> It helps every heir in every later batch: unlock an Order, carry potions, more heirs. A Full house earns a second pick.</li>
    <li><b>Miss the quota and the expedition ends.</b> Your Orders are kept; Boons are not.</li>
  </ol>
</section>`;

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

const heirCount = () => DEFAULT_BATCH.heirs + effects(state.exp.boons).heirs;
/** The quota the results on screen were played against. */
const shownQuota = () => (state.running || !state.exp.log.length ? quotaFor(state.exp.rung) : state.exp.log[state.exp.log.length - 1].quota);

function shafts(rs: HeirResult[]): string {
  const n = Math.max(rs.length, state.running ? heirCount() : rs.length || heirCount());
  const q = shownQuota();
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
  const x = state.exp;
  if (x.offer) return '';
  if (x.over) return `<div class="go"><button class="primary" data-cmd="new-exp">Start a new expedition</button></div>`;
  return `<div class="go">
    <button class="primary" data-cmd="run" ${state.running ? 'disabled' : ''}>${state.running ? `Playing heir ${state.results.length + 1} of ${heirCount()}…` : `Send ${heirCount()} heirs down (rung ${x.rung})`}</button>
  </div>`;
}

function offerPanel(): string {
  const x = state.exp;
  if (!x.offer) return '';
  return `<div class="offer">
    <h3>Rung ${x.rung} cleared. Pick a Boon${x.picks > 1 ? ` (${x.picks} picks left)` : ''}</h3>
    <div class="cards">${x.offer.map((id) => `<button class="card" data-boon="${id}"><b>${esc(boon(id).name)}</b><span>${esc(boon(id).text)}</span></button>`).join('')}</div>
  </div>`;
}

function resultPanel(): string {
  const rs = state.results;
  const q = shownQuota();
  const done = rs.length > 0 && !state.running;
  const sc = score(rs, q);
  const last = state.exp.log[state.exp.log.length - 1];
  const head = !rs.length
    ? `<p class="big muted">Rung ${state.exp.rung}: no batch yet</p><p class="muted">Set the Orders, then send the heirs down. A batch takes ten to twenty seconds.</p>`
    : done && last
      ? `<p class="big ${sc.ok ? 'pass' : 'fail'}">Rung ${last.rung} ${sc.ok ? 'passed' : 'failed'}: ${sc.passed} of ${rs.length}</p><p class="muted">needed ${q.count} past depth ${q.depth}${sc.renown ? ` · <b class="gold">+${sc.renown} Renown</b>` : ''}${state.exp.over ? ' · <b class="fail">expedition over</b>' : ''}</p>`
      : `<p class="big muted">${sc.passed} past depth ${q.depth} so far</p><p class="muted">${rs.length} of ${heirCount()} heirs down</p>`;
  const pats = sc.patterns.length
    ? sc.patterns.map((p) => `<span class="badge" title="${esc(p.rule)}"><b>${esc(p.name)}</b> ${esc(p.note)} <span class="gold">+${p.renown}</span></span>`).join('')
    : rs.length
      ? '<span class="muted small">No patterns yet.</span>'
      : '';
  return `<section class="panel results">
    ${goButtons()}
    ${offerPanel()}
    <div class="rhead"><div>${head}</div><div class="pats">${pats}</div></div>
    ${shafts(rs)}
    ${heirDetail()}
    ${state.seed ? `<p class="muted small mono">Dungeon seed ${state.seed}</p>` : ""}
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
    <p class="muted">Set out into a dungeon with <b>${r.rulesAtStart} rule${r.rulesAtStart === 1 ? '' : 's'}</b> already drafted by earlier heirs${i === 0 ? ' (the first heir finds it empty)' : ''}. Level ${r.level} · ${r.kills} kills · ${r.potions} potions drunk · ${r.turns} turns. Last doing: <b>${esc(HABIT[r.lastHabit] ?? r.lastHabit)}</b>.</p>
    <ul class="habits">${habits}</ul>
  </div>`;
}

function historyPanel(): string {
  const log = state.exp.log;
  if (!log.length) return '';
  const rows = [...log]
    .reverse()
    .map((r) => `<tr><td>${r.rung}</td><td>${r.quota.count} past ${r.quota.depth}</td><td class="${r.ok ? 'pass' : 'fail'}">${r.passed}/${r.heirs}</td><td>${r.renown || ''}</td><td>${r.boons.map((id) => esc(boon(id).name)).join(', ')}</td><td class="mono">${r.seed}</td></tr>`)
    .join('');
  return `<section class="panel history">
    <h3>This expedition</h3>
    <div class="scroll"><table><thead><tr><th>Rung</th><th>Quota</th><th>Passed</th><th>Renown</th><th>Boon taken</th><th>Seed</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted small">Renown patterns: ${PATTERN_RULES.map((p) => `<b>${esc(p.name)}</b> ${esc(p.rule.toLowerCase())}`).join(' · ')}</p>
  </section>`;
}

function render() {
  $('#left').innerHTML = expeditionPanel() + ordersPanel();
  $('#right').innerHTML = resultPanel() + historyPanel() + HOW;
}

// ---------------------------------------------------------------------------
// Running
// ---------------------------------------------------------------------------

async function go(seed: number) {
  const x = state.exp;
  if (state.running || x.over || x.offer) return;
  state.seed = seed;
  state.results = [];
  state.focus = null;
  state.running = true;
  render();
  const quota = quotaFor(x.rung);
  try {
    await runBatch(
      seed,
      { ...state.orders },
      DEFAULT_BATCH,
      (r) => {
        state.results.push(r);
        render();
      },
      () => new Promise((res) => setTimeout(res, 16)),
      [...x.boons],
    );
    const sc = score(state.results, quota);
    x.renown += sc.renown;
    x.log.push({ rung: x.rung, seed, quota, passed: sc.passed, heirs: state.results.length, ok: sc.ok, renown: sc.renown, boons: [] });
    if (sc.ok) {
      x.picks = sc.patterns.some((p) => p.id === 'fullhouse') ? 2 : 1;
      x.offer = boonOffer(x.boons, seed);
    } else {
      x.over = true;
    }
    if (x.rung - (sc.ok ? 0 : 1) > state.best.rung || (x.rung - (sc.ok ? 0 : 1) === state.best.rung && x.renown > state.best.renown)) {
      state.best = { rung: x.rung - (sc.ok ? 0 : 1), renown: x.renown };
    }
  } finally {
    state.running = false;
    persist();
    render();
  }
}

function pick(id: BoonId) {
  const x = state.exp;
  if (!x.offer?.includes(id)) return;
  x.boons.push(id);
  x.log[x.log.length - 1].boons.push(id);
  x.picks--;
  if (x.picks > 0) x.offer = boonOffer(x.boons, state.seed + x.boons.length);
  else {
    x.offer = null;
    x.rung++;
  }
  persist();
  render();
}

function persist() {
  save('unfolding.batch.orders', state.orders);
  save('unfolding.batch.expedition', state.exp);
  save('unfolding.batch.best', state.best);
}

function wire() {
  document.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const cmd = t.closest<HTMLElement>('[data-cmd]')?.dataset.cmd;
    if (cmd === 'run') return void go(randomSeed() % 100000);
    if (cmd === 'new-exp' && !state.running) {
      state.exp = fresh();
      state.results = [];
      state.focus = null;
      persist();
      return render();
    }
    const bn = t.closest<HTMLElement>('[data-boon]');
    if (bn) return pick(bn.dataset.boon as BoonId);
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
    }
    persist();
    render();
  });
}

document.getElementById('app')!.innerHTML = `
  <header class="top">
    <div class="brand"><h1>Unfolding <span>Run batches</span></h1><p>The bot plays the hero under your Orders. Send ten heirs down a dungeon, beat the quota, earn Boons, climb.</p></div>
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
