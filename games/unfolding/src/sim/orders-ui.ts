/**
 * The hero's Orders editor, shared by the Run batches page and the game's
 * expedition screen. Markup only plus two helpers to read the inputs back;
 * each page styles `.olist` / `.ord` itself.
 */
import { boon, DEFAULT_ORDERS, type BoonId, type LockedOrder, type Orders } from './batch.ts';

const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Where the Orders are kept, so the batch page and the game share them. */
export const ORDERS_KEY = 'unfolding.batch.orders';

export function loadOrders(): Orders {
  try {
    const v = localStorage.getItem(ORDERS_KEY);
    return v ? { ...DEFAULT_ORDERS, ...JSON.parse(v) } : { ...DEFAULT_ORDERS };
  } catch {
    return { ...DEFAULT_ORDERS };
  }
}

export function saveOrders(o: Orders) {
  try {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(o));
  } catch {
    /* they just won't stick */
  }
}

const UNLOCK_BOON: Record<LockedOrder, BoonId> = { fleeBelow: 'retreat', diveFrom: 'dive', levelStat: 'train' };

/** The Orders as an ordered list of controls. Locked Orders show which Boon opens them. */
export function ordersListHTML(o: Orders, unlocked: Set<LockedOrder>, disabled = false): string {
  const dis = disabled ? 'disabled' : '';
  const row = (n: number, label: string, ctl: string, note = '', lock?: LockedOrder) => {
    if (lock && !unlocked.has(lock)) return `<li class="ord locked"><span class="n">–</span><div><div class="ol">${label}</div><div class="muted small">Locked. Earn the <b>${esc(boon(UNLOCK_BOON[lock]).name)}</b> Boon to set this. Until then the hero plays it the explorer's way.</div></div></li>`;
    return `<li class="ord${lock ? ' won' : ''}"><span class="n">${n}</span><div><div class="ol">${label}${lock ? ' <span class="gold small">Boon</span>' : ''}</div>${ctl}${note ? `<div class="muted small">${note}</div>` : ''}</div></li>`;
  };
  const range = (id: string, min: number, max: number, step: number, v: number, out: string) =>
    `<div class="rng"><input type="range" id="${id}" data-order min="${min}" max="${max}" step="${step}" value="${v}" ${dis}><output for="${id}">${out}</output></div>`;
  const sel = (id: string, opts: [string, string][], v: string) => `<select id="${id}" data-order ${dis}>${opts.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const check = (id: string, v: boolean, label: string) => `<label class="toggle"><input type="checkbox" id="${id}" data-order ${v ? 'checked' : ''} ${dis}> ${label}</label>`;
  return `<ol class="olist">
      ${row(1, 'Drink a healing potion when HP is below', range('o-heal', 0, 0.8, 0.05, o.healBelow, pct(o.healBelow)), 'Uses Mend instead once Arcana arrives and there is no potion.')}
      ${row(2, 'Out of potions and HP below this: run for the stairs', range('o-flee', 0, 0.5, 0.05, o.fleeBelow, o.fleeBelow ? pct(o.fleeBelow) : 'never'), '', 'fleeBelow')}
      ${row(3, 'Eat when satiety is below', range('o-eat', 0, 500, 25, o.eatBelow, String(o.eatBelow)), 'Only matters once Hunger arrives.')}
      ${row(4, 'Arms', check('o-equip', o.equip, 'Equip better arms as they turn up'))}
      ${row(5, 'At a rule shrine', sel('o-shrines', [['take', 'take a random offer'], ['refuse', 'refuse every offer']], o.shrines))}
      ${row(6, 'At a level-up, raise', sel('o-level', [['random', 'a random stat'], ['str', 'STR'], ['agi', 'AGI'], ['vit', 'VIT']], o.levelStat), '', 'levelStat')}
      ${row(7, 'Merchants', check('o-shop', o.shop, 'Visit once per floor to buy potions and food'))}
      ${row(8, 'Explore every room until depth', range('o-dive', 1, 21, 1, Math.min(o.diveFrom, 21), o.diveFrom >= 21 ? 'always' : String(o.diveFrom)), 'From that depth on, head straight for the stairs, past loot, shrines and merchants.', 'diveFrom')}
      <li class="ord fallback"><span class="n">·</span><div class="ol">Otherwise fight what comes, collect loot, then take the stairs.</div></li>
    </ol>`;
}

/** While a slider moves: the number beside it. */
export function orderOutputText(el: HTMLInputElement): string | null {
  if (el.type !== 'range' || !el.id.startsWith('o-')) return null;
  const v = Number(el.value);
  return el.id === 'o-eat' ? String(v) : el.id === 'o-dive' ? (v >= 21 ? 'always' : String(v)) : el.id === 'o-flee' && !v ? 'never' : pct(v);
}

/** A changed Orders control: write it into `o`. False if it wasn't one. */
export function applyOrderInput(o: Orders, t: HTMLInputElement): boolean {
  switch (t.id) {
    case 'o-heal': o.healBelow = Number(t.value); return true;
    case 'o-flee': o.fleeBelow = Number(t.value); return true;
    case 'o-eat': o.eatBelow = Number(t.value); return true;
    case 'o-dive': o.diveFrom = Number(t.value) >= 21 ? 99 : Number(t.value); return true;
    case 'o-equip': o.equip = t.checked; return true;
    case 'o-shop': o.shop = t.checked; return true;
    case 'o-shrines': o.shrines = t.value as Orders['shrines']; return true;
    case 'o-level': o.levelStat = t.value as Orders['levelStat']; return true;
  }
  return false;
}
