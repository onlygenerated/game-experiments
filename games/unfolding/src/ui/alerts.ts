/**
 * Bet 007: alerts, the moments a live world calls you. Each alert has a
 * trigger and a response: Pause (the world stops and its card lights up until
 * you decide) or Flag (the card lights up, the world keeps going), or Off.
 * Every world has its own alerts, copied from the New world defaults when the
 * hero is built. No DOM here, so it can be tested.
 */
import { ALERT_PRESET_TEXT, ALERT_TEXT } from '../copy/alerts-text.ts';
import type { Game } from '../engine/game.ts';
import { SPECIAL_WORDS } from '../copy/world-text.ts';
import type { KV } from '../engine/world.ts';

export type AlertId = 'lowhp' | 'levelup' | 'shrine' | 'shop' | 'boss' | 'quest' | 'room' | 'rare' | 'portal';
export type AlertResponse = 'pause' | 'flag' | 'off';

export interface Alerts {
  on: Record<AlertId, AlertResponse>;
  /** Low health fires when the hero drops below this share of max HP. */
  hpPct: number;
}

/** In the order the Alerts screen lists them. */
export const ALERT_IDS: AlertId[] = ['lowhp', 'levelup', 'shrine', 'shop', 'boss', 'quest', 'portal', 'room', 'rare'];

/** Triggers the engine can't report yet. Bosses (bet 010), special rooms and rare items (bet 011) are in now. */
export const ALERT_SOON = new Set<AlertId>([]);

export const ALERT_WORDS: Record<AlertId, { name: string; line: string; card: string }> = ALERT_TEXT;

export const HP_STEPS = [0.15, 0.25, 0.35, 0.5, 0.65];

export const DEFAULT_ALERTS: Alerts = {
  on: { lowhp: 'pause', levelup: 'pause', shrine: 'pause', shop: 'flag', boss: 'pause', quest: 'pause', room: 'flag', rare: 'flag', portal: 'flag' },
  hpPct: 0.25,
};

/**
 * Three starting points for a world's alerts (Phil, 2026-12-09), like Behaviour's
 * presets: tap one, then change any alert under it.
 */
export type AlertPresetId = 'handson' | 'balanced' | 'handsoff';
export const ALERT_PRESETS: { id: AlertPresetId; name: string; line: string; alerts: Alerts }[] = [
  {
    id: 'handson',
    ...ALERT_PRESET_TEXT.handson,
    alerts: { on: { lowhp: 'pause', levelup: 'pause', shrine: 'pause', shop: 'pause', boss: 'pause', quest: 'pause', room: 'flag', rare: 'flag', portal: 'pause' }, hpPct: 0.35 },
  },
  {
    id: 'balanced',
    ...ALERT_PRESET_TEXT.balanced,
    alerts: DEFAULT_ALERTS,
  },
  {
    id: 'handsoff',
    ...ALERT_PRESET_TEXT.handsoff,
    alerts: { on: { lowhp: 'pause', levelup: 'off', shrine: 'off', shop: 'off', boss: 'flag', quest: 'flag', room: 'flag', rare: 'flag', portal: 'flag' }, hpPct: 0.15 },
  },
];

/** Which preset these alerts match, or null once one has been changed by hand. */
export function alertPresetOf(a: Alerts): AlertPresetId | null {
  return ALERT_PRESETS.find((p) => p.alerts.hpPct === a.hpPct && ALERT_IDS.every((id) => id === 'shrine' || p.alerts.on[id] === a.on[id]))?.id ?? null;
}

const DEFAULTS_KEY = 'unfolding.alerts.defaults.v1';
const WORLDS_KEY = 'unfolding.alerts.worlds.v1';

function clean(a: unknown): Alerts {
  const x = (a ?? {}) as Partial<Alerts>;
  const on = { ...DEFAULT_ALERTS.on };
  for (const id of ALERT_IDS) {
    const r = x.on?.[id];
    if (r === 'pause' || r === 'flag' || r === 'off') on[id] = r;
  }
  const hpPct = typeof x.hpPct === 'number' && x.hpPct > 0 && x.hpPct < 1 ? x.hpPct : DEFAULT_ALERTS.hpPct;
  return { on, hpPct };
}

function read<T>(kv: KV, key: string, fallback: T): T {
  try {
    const v = JSON.parse(kv.getItem(key) ?? 'null');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function write(kv: KV, key: string, v: unknown) {
  try {
    kv.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode */
  }
}

/** New world defaults (Options) and each world's own alerts, saved per browser. */
export class AlertBook {
  constructor(private kv: KV) {}

  defaults(): Alerts {
    return clean(read(this.kv, DEFAULTS_KEY, null));
  }

  setDefaults(a: Alerts) {
    write(this.kv, DEFAULTS_KEY, clean(a));
  }

  private all(): Record<string, Alerts> {
    return read<Record<string, Alerts>>(this.kv, WORLDS_KEY, {});
  }

  /** This world's alerts; a world that has none yet uses the defaults. */
  of(worldId: string): Alerts {
    const a = this.all()[worldId];
    return a ? clean(a) : this.defaults();
  }

  has(worldId: string): boolean {
    return worldId in this.all();
  }

  set(worldId: string, a: Alerts) {
    write(this.kv, WORLDS_KEY, { ...this.all(), [worldId]: clean(a) });
  }

  /** A new hero copies the defaults, so changing the defaults later leaves this world alone. */
  copyDefaults(worldId: string) {
    this.set(worldId, this.defaults());
  }

  drop(worldId: string) {
    const all = this.all();
    if (!(worldId in all)) return;
    delete all[worldId];
    write(this.kv, WORLDS_KEY, all);
  }
}

/** One alert going off. */
export interface AlertHit {
  id: AlertId;
  response: 'pause' | 'flag';
  /** For the card: "Gil waits for your call: low health (22%)". */
  detail: string;
}

/**
 * What each world remembers so an alert fires once per occasion, not every
 * turn: low health fires when HP crosses the line (again only after it climbs
 * back over), a shop once per floor it's seen on, a decision once per decision.
 */
export interface AlertMemo {
  low: boolean;
  shopAt: number;
  /** The pending decision already raised (cleared when it's made). */
  pending: string | null;
  /** Bosses and rare items already called out (by id), and the floor whose special room was. */
  bosses: number[];
  rares: number[];
  roomAt: number;
  /** Bet 014: the quest floor already called out, and whether the relic was. */
  questAt: number;
  relic: boolean;
  /** Bet 005: the floor whose portal was already called out. */
  portalAt?: number;
}

export function newMemo(): AlertMemo {
  return { low: false, shopAt: 0, pending: null, bosses: [], rares: [], roomAt: 0, questAt: 0, relic: false };
}

/** The decision kinds the old "wait for my calls" covered, as alerts. */
function pendingAlert(kind: string | undefined): AlertId | null {
  if (kind === 'levelup') return 'levelup';
  if (kind === 'shrine' || kind === 'schism') return 'shrine';
  return null;
}

/**
 * The alert this world raises before its next move, if any. Updates the memo:
 * call it once per step. A decision the hero is waiting on comes first.
 */
export function checkAlerts(game: Game, alerts: Alerts, memo: AlertMemo): AlertHit | null {
  const run = game.run;
  const hits: AlertHit[] = [];

  const kind = run.pending?.kind;
  const pid = pendingAlert(kind);
  if (!pid) memo.pending = null;
  else if (memo.pending !== kind) {
    memo.pending = kind!;
    const r = alerts.on[pid];
    if (r !== 'off') hits.push({ id: pid, response: r, detail: kind === 'schism' ? 'a schism shrine' : ALERT_WORDS[pid].card });
  }

  const max = game.stats.maxHp;
  const share = max > 0 ? run.player.hp / max : 1;
  if (share < alerts.hpPct && run.player.hp > 0) {
    if (!memo.low) {
      memo.low = true;
      const r = alerts.on.lowhp;
      if (r !== 'off') hits.push({ id: 'lowhp', response: r, detail: `low health (${Math.round(share * 100)}%)` });
    }
  } else if (share >= alerts.hpPct) memo.low = false;

  const mc = run.floor.merchant;
  if (mc && memo.shopAt !== run.depth && game.isVisible(mc.pos.x, mc.pos.y)) {
    memo.shopAt = run.depth;
    const r = alerts.on.shop;
    if (r !== 'off') hits.push({ id: 'shop', response: r, detail: `a shop on floor ${run.depth}` });
  }

  // Bet 010: a boss, the first time it comes into sight.
  const boss = game.bossInSight();
  if (boss && !memo.bosses.includes(boss.id)) {
    memo.bosses.push(boss.id);
    const r = alerts.on.boss;
    if (r !== 'off') hits.push({ id: 'boss', response: r, detail: `a boss: ${game.monsterName(boss)}, floor ${run.depth}` });
  }

  // Bet 014: arriving on the quest's floor, and the relic coming into sight (once each).
  if (game.questFloor(run.depth) && memo.questAt !== run.depth) {
    memo.questAt = run.depth;
    const r = alerts.on.quest;
    if (r !== 'off') hits.push({ id: 'quest', response: r, detail: `the quest floor: ${game.quest().short}` });
  }
  if (run.floor.relicSeen && run.floor.relic && !memo.relic) {
    memo.relic = true;
    const r = alerts.on.quest;
    if (r !== 'off') hits.push({ id: 'quest', response: r, detail: `the relic in sight: ${game.quest().target ?? 'the relic'}` });
  }

  // Bet 005: the portal comes into sight (once per floor). Pause: you choose whether to cross;
  // otherwise the AI crosses when another world suits its hero better (many-worlds.ts).
  if (run.floor.portal && run.floor.portalSeen && memo.portalAt !== run.depth) {
    memo.portalAt = run.depth;
    const r = alerts.on.portal;
    if (r !== 'off') hits.push({ id: 'portal', response: r, detail: `a portal to other worlds on floor ${run.depth}` });
  }

  // Bet 011: the hero steps into a special room (once per floor), or a rare item comes into sight.
  const room = game.specialRoomHere();
  if (room && memo.roomAt !== run.depth) {
    memo.roomAt = run.depth;
    const r = alerts.on.room;
    const name = SPECIAL_WORDS[room.kind].name.toLowerCase();
    if (r !== 'off') hits.push({ id: 'room', response: r, detail: `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name} on floor ${run.depth}` });
  }
  for (const fi of game.rareInSight()) {
    if (memo.rares.includes(fi.item.id)) continue;
    memo.rares.push(fi.item.id);
    const r = alerts.on.rare;
    if (r !== 'off') hits.push({ id: 'rare', response: r, detail: `a rare item on floor ${run.depth}` });
  }

  return hits.find((h) => h.response === 'pause') ?? hits[0] ?? null;
}
