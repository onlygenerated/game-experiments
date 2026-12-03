/**
 * The expedition screen in the game: begin from the title, watch each heir go
 * down this rung's dungeon (or let the bot play the rest instantly), see the
 * tally against the quota, edit the Orders, and pick Boons between rungs.
 *
 * Kept apart from app.ts on purpose: the app only calls in at a few points
 * (title card, a run ending, the Orders the watching hero follows).
 */
import './expedition.css';
import { Game } from '../engine/game.ts';
import { randomSeed, type Store } from '../engine/world.ts';
import type { World } from '../engine/types.ts';
import { boon, effects, equipHeir, passes, PATTERN_RULES, playHeir, resultOf, score, withUnlocks, DEFAULT_BATCH, DEFAULT_ORDERS, type BoonId, type HeirResult, type Orders } from '../sim/batch.ts';
import { heirsPerRung, newExpedition, nextHeirSeed, outlook, pickBoon, quotaNow, recordHeir, rungDone, startRung, type ExpeditionState } from '../sim/expedition.ts';
import { applyOrderInput, loadOrders, orderOutputText, ordersListHTML, saveOrders } from '../sim/orders-ui.ts';

const KEY = 'unfolding.expedition';
const BEST = 'unfolding.expedition.best';
const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** What the expedition needs from the app. */
export interface ExpeditionHost {
  root: HTMLElement;
  store: Store;
  plain(): boolean;
  /** Start playing this game on the map, saved, with the hero watching. */
  playWatched(game: Game): void;
  title(): void;
}

function read<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* won't persist */
  }
}

/** Shown before the first heir of a new expedition. */
const INTRO = `<ol class="exp-intro">
  <li><b>You don't steer the hero.</b> You write their Orders: when to drink a potion, when to eat, what to do at a shrine. Every heir follows them.</li>
  <li><b>Ten heirs go down this dungeon, one after another.</b> Each inherits the rules the last one chose. Watch them at any speed, or play the rest instantly.</li>
  <li><b>Beat the quota to climb a rung.</b> Pick a Boon that helps every heir after. The next rung is a new dungeon with a deeper quota. Miss one and the expedition ends.</li>
</ol>`;

export class Expedition {
  private host: ExpeditionHost;
  x: ExpeditionState | null;
  private best: { rung: number; renown: number };
  private skipping = false;
  private last: { r: HeirResult; watched: boolean } | null = null;

  constructor(host: ExpeditionHost) {
    this.host = host;
    this.x = read<ExpeditionState>(KEY);
    this.best = read(BEST) ?? { rung: 0, renown: 0 };
    host.root.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (!t.closest('.expedition-screen')) return;
      const text = orderOutputText(t);
      const out = t.parentElement?.querySelector('output');
      if (text !== null && out) out.textContent = text;
    });
    host.root.addEventListener('change', (e) => {
      const t = e.target as HTMLInputElement;
      if (!t.closest('.expedition-screen')) return;
      const o = loadOrders();
      if (applyOrderInput(o, t)) saveOrders(o);
    });
  }

  private save() {
    write(KEY, this.x);
    write(BEST, this.best);
  }

  /** Nobody has started an expedition in this browser yet. */
  fresh(): boolean {
    return !this.x && !this.best.rung;
  }

  /** An expedition is under way. */
  live(): boolean {
    return !!this.x && !this.x.over;
  }

  /** Is this world the current rung's dungeon? */
  owns(worldId: string | undefined): boolean {
    return !!worldId && !!this.x && !this.x.over && this.x.worldId === worldId;
  }

  /** The Orders the watching hero follows: yours, with locked ones played the explorer's way. */
  ordersFor(worldId: string | undefined): Orders {
    const o = loadOrders();
    return this.owns(worldId) ? withUnlocks(o, effects(this.x!.boons).unlocked) : o;
  }

  /** The title screen's card. */
  titleCardHTML(): string {
    const x = this.x;
    const live = x && !x.over;
    const where = live ? (x.offer ? `Rung ${x.rung} cleared, a Boon to pick` : `Rung ${x.rung} · heir ${x.results.length + 1} of ${heirsPerRung(x)}`) : '';
    return `<section class="start-expedition">
      <h2>${live ? 'Your expedition' : 'Send heirs down for you'}</h2>
      <p class="muted">You write the Orders; ten heirs go down each dungeon and follow them while you watch. Beat each rung's quota to earn Boons that help every heir after. Miss one and the expedition ends.</p>
      <button class="primary big" data-cmd="${live ? 'exp-open' : 'exp-new'}">${live ? 'Continue the expedition' : 'Begin an expedition'}</button>
      ${live ? `<span class="muted small">${esc(where)}</span>` : this.best.rung ? `<span class="muted small">Best: rung ${this.best.rung}, ${this.best.renown} Renown</span>` : ''}
    </section>`;
  }

  /** The app's buttons with `exp-…` commands land here. */
  onCmd(cmd: string, d: DOMStringMap) {
    switch (cmd) {
      case 'exp-new':
        this.begin();
        break;
      case 'exp-open':
        this.show();
        break;
      case 'exp-watch':
        this.watchNext();
        break;
      case 'exp-skip':
        void this.skip();
        break;
      case 'exp-boon':
        if (this.x && pickBoon(this.x, d.boon as BoonId)) {
          this.save();
          this.show();
        }
        break;
      case 'exp-orders-reset':
        saveOrders({ ...DEFAULT_ORDERS });
        this.show();
        break;
      case 'exp-abandon':
        if (this.x) this.x.over = true;
        this.save();
        this.show();
        break;
    }
  }

  private begin() {
    const old = this.x?.worldId;
    if (old) this.host.store.deleteWorld(old);
    this.x = newExpedition();
    this.ensureRung();
    this.save();
    this.show();
  }

  /** The current rung's dungeon, made when the rung starts. */
  private ensureRung(): World | null {
    const x = this.x;
    if (!x || x.over || x.offer) return null;
    const have = x.worldId ? this.host.store.world(x.worldId) : null;
    if (have) return have;
    const world = startRung(x, randomSeed() % 1_000_000);
    this.host.store.saveWorld(world);
    return world;
  }

  private watchNext() {
    const x = this.x;
    const world = this.ensureRung();
    if (!x || !world || rungDone(x)) return;
    x.rulesAtStart = world.rules.length;
    this.save();
    const game = Game.start(world, this.host.plain());
    equipHeir(game, effects(x.boons));
    this.host.playWatched(game);
  }

  /** The app reports that an heir of this rung died or reached the Heart. */
  heirEnded(game: Game) {
    const x = this.x;
    if (!x) return;
    const r = resultOf(game, x.results.length, nextHeirSeed(x), x.rulesAtStart);
    this.last = { r, watched: true };
    recordHeir(x, r, true);
    this.afterHeir();
    this.show();
  }

  /** Play the rest of the rung's heirs with the bot, quickly, in the same dungeon. */
  private async skip() {
    const x = this.x;
    const world = this.ensureRung();
    if (!x || !world || this.skipping) return;
    this.skipping = true;
    this.show();
    const fx = effects(x.boons);
    const orders = withUnlocks(loadOrders(), fx.unlocked);
    try {
      while (!rungDone(x)) {
        const r = playHeir(world, x.results.length, nextHeirSeed(x), orders, DEFAULT_BATCH, fx);
        this.last = { r, watched: false };
        recordHeir(x, r, false);
        this.host.store.saveWorld(world);
        this.host.store.clearRun(world.id);
        this.show();
        await new Promise((res) => setTimeout(res, 30));
      }
    } finally {
      this.skipping = false;
      this.afterHeir();
      this.show();
    }
  }

  private afterHeir() {
    const x = this.x!;
    if (rungDone(x)) {
      const reached = x.over ? x.rung - 1 : x.rung;
      if (reached > this.best.rung || (reached === this.best.rung && x.renown > this.best.renown)) this.best = { rung: reached, renown: x.renown };
      // The rung's dungeon is finished with: keep the world list for your own worlds.
      if (x.worldId) this.host.store.deleteWorld(x.worldId);
    }
    this.save();
  }

  // -------------------------------------------------------------------------
  // The screen
  // -------------------------------------------------------------------------

  show() {
    const x = this.x;
    if (!x) return this.begin();
    if (!x.over && !x.offer) this.ensureRung();
    const q = quotaNow(x);
    const fx = effects(x.boons);
    const n = heirsPerRung(x);
    const sc = score(x.results, q);
    const done = rungDone(x);
    const look = outlook(x);
    const lastLog = x.log[x.log.length - 1];
    let head: string;
    let lede: string;
    if (x.over) {
      head = 'The expedition is over';
      lede = lastLog ? `Rung ${lastLog.rung} needed ${lastLog.quota.count} heirs past depth ${lastLog.quota.depth}; ${lastLog.passed} made it. You climbed ${x.rung - 1} rung${x.rung === 2 ? '' : 's'} and earned ${x.renown} Renown.` : 'Abandoned.';
    } else if (x.offer) {
      head = `Rung ${x.rung} cleared`;
      lede = `${lastLog?.passed ?? sc.passed} of ${lastLog?.heirs ?? n} heirs got past depth ${q.depth}. Pick a Boon${x.picks > 1 ? ` (${x.picks} picks: a Full house)` : ''}. It helps every heir for the rest of the expedition.`;
    } else {
      head = `Rung ${x.rung}: heir ${x.results.length + 1} of ${n}`;
      lede = `Quota: ${q.count} of ${n} heirs past depth ${q.depth}. ${look.need ? `${look.need} more needed, ${look.left} heirs left.` : 'Quota met: the rest are for Renown.'}${look.possible ? '' : ' It can no longer be met.'}`;
    }
    const lastLine = this.last && !x.offer && !x.over && x.results.length ? `<p class="exp-last">${this.last.watched ? 'You watched' : 'The bot played'} heir ${this.last.r.index + 1}: ${esc(this.last.r.cause)}${this.last.r.won ? '' : ` on depth ${this.last.r.depth}`}. They inherited ${this.last.r.rulesAtStart} rule${this.last.r.rulesAtStart === 1 ? '' : 's'} from the heirs before.</p>` : '';
    const buttons = x.over
      ? `<button class="primary big" data-cmd="exp-new">Begin a new expedition</button><button class="ghost" data-cmd="title">Title</button>`
      : x.offer
        ? ''
        : this.skipping
          ? `<button class="primary big" disabled>Playing heir ${x.results.length + 1} of ${n}…</button>`
          : done
            ? ''
            : `<button class="primary big" data-cmd="exp-watch">Watch heir ${x.results.length + 1}</button>
               <button class="ghost" data-cmd="exp-skip">Play the remaining ${n - x.results.length} instantly</button>
               <button class="ghost" data-cmd="title">Main menu</button>`;
    const offer = x.offer
      ? `<div class="exp-offer">${x.offer.map((id) => `<button class="exp-card" data-cmd="exp-boon" data-boon="${id}"><b>${esc(boon(id).name)}</b><span>${esc(boon(id).text)}</span></button>`).join('')}</div>`
      : '';
    const shown = x.offer || x.over ? (lastLog ? x.results : []) : x.results;
    const boons = x.boons.length
      ? `<ul class="exp-boons">${x.boons.map((id) => `<li><b>${esc(boon(id).name)}</b> <span class="muted">${esc(boon(id).text)}</span></li>`).join('')}</ul>`
      : '<p class="muted small">None yet. Clear a rung to pick one.</p>';
    const ladder = x.log.length
      ? `<table class="exp-ladder"><thead><tr><th>Rung</th><th>Quota</th><th>Passed</th><th>Watched</th><th>Boon</th></tr></thead><tbody>${[...x.log]
          .reverse()
          .map((l) => `<tr><td>${l.rung}</td><td>${l.quota.count} past ${l.quota.depth}</td><td class="${l.ok ? 'good' : 'bad'}">${l.passed}/${l.heirs}</td><td>${l.watched}</td><td>${l.boons.map((b) => esc(boon(b).name)).join(', ')}</td></tr>`)
          .join('')}</tbody></table>`
      : '';
    this.host.root.innerHTML = `<div class="screen expedition-screen">
      <span class="eyebrow">Expedition · Rung ${x.rung} · ${x.renown} Renown${this.best.rung ? ` · best rung ${this.best.rung}` : ''}</span>
      <h1>${esc(head)}</h1>
      <p class="lede">${esc(lede)}</p>
      ${x.rung === 1 && !x.results.length && !x.log.length && !x.over ? INTRO : ''}
      ${lastLine}
      ${offer}
      <div class="heir-btns">${buttons}</div>
      ${this.shafts(shown, lastLog && (x.offer || x.over) ? lastLog.quota : q, x.offer || x.over ? shown.length : n)}
      ${sc.patterns.length && !x.offer && !x.over ? `<div class="exp-pats">${sc.patterns.map((p) => `<span class="badge" title="${esc(p.rule)}"><b>${esc(p.name)}</b> ${esc(p.note)} <span class="gold">+${p.renown}</span></span>`).join('')}</div>` : ''}
      <div class="exp-cols">
        <section class="exp-panel">
          <h2>The hero's Orders</h2>
          <p class="muted small">Every heir follows these, watched or not. Change them between heirs.</p>
          ${ordersListHTML(loadOrders(), fx.unlocked, this.skipping)}
          <button class="ghost" data-cmd="exp-orders-reset">Reset to the explorer's habits</button>
        </section>
        <section class="exp-panel">
          <h2>Boons held</h2>
          ${boons}
          ${ladder}
          <p class="muted small">Renown patterns: ${PATTERN_RULES.map((p) => `<b>${esc(p.name)}</b> ${esc(p.rule.toLowerCase())}`).join(' · ')}</p>
          ${!x.over ? `<button class="ghost danger" data-cmd="exp-abandon">Abandon the expedition</button>` : ''}
        </section>
      </div>
    </div>`;
  }

  private shafts(rs: HeirResult[], q: { count: number; depth: number }, n: number): string {
    const count = Math.max(n, rs.length);
    const deepest = Math.max(20, ...rs.map((r) => r.depth));
    const y = (d: number) => ((d - 1) / (deepest - 1)) * 100;
    const wells: string[] = [];
    const labs: string[] = [];
    for (let i = 0; i < count; i++) {
      const r = rs[i];
      if (!r) {
        wells.push('<div class="exp-well"></div>');
        labs.push('<div class="exp-lab">–</div>');
        continue;
      }
      const seen = !!this.x?.watched.includes(i);
      const cls = `${passes(r, q) ? 'pass' : ''}${r.won ? ' heart' : ''}`;
      wells.push(`<div class="exp-well ${cls}" title="Heir ${i + 1}: ${esc(r.cause)}"><i style="height:${y(r.depth)}%"></i><span style="top:${y(r.depth)}%">${r.won ? '♥' : '†'}</span></div>`);
      labs.push(`<div class="exp-lab ${cls}"><b>${r.depth}</b>${seen ? 'seen' : ''}</div>`);
    }
    const grid = `grid-template-columns:repeat(${count},minmax(0,1fr))`;
    return `<div class="exp-shafts">
      <div class="exp-plot"><div class="exp-wells" style="${grid}">${wells.join('')}</div><div class="exp-quota" style="top:${y(q.depth + 0.5)}%"><em>past depth ${q.depth}</em></div></div>
      <div class="exp-labs" style="${grid}">${labs.join('')}</div>
    </div>`;
  }
}
