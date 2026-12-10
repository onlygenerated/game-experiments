import type { AutoPickup } from '../engine/game.ts';
import type { KV } from '../engine/world.ts';
import { OPTION_TEXT } from '../copy/options-text.ts';

/** Per-viewer play preferences. Kept in browser storage; never part of a world or run. */
export interface Options {
  autoPickup: AutoPickup;
  /** Ask before taking the stairs past a shrine you haven't answered. */
  confirmShrine: boolean;
  /** Mouse only: describe whatever tile is under the pointer. */
  hoverInspect: boolean;
  travelSpeed: 'slow' | 'normal' | 'fast';
  holdDelay: 'short' | 'normal' | 'long';
  tileSize: 'small' | 'normal' | 'large';
  dpad: 'auto' | 'always' | 'never';
  vibrate: boolean;
  reduceMotion: boolean;
  /** Call everything by its mechanical name (HP, common monster, healing item) instead of the world's own words. */
  plainLabels: boolean;
  /** Testing mode: every new floor puts the shrine, the stairs, sample items and one of every foe and hazard close by. */
  testing: boolean;
  /** Bet 008, for testing: give every new world these twists. */
  forceFlags: 'none' | 'hunted' | 'locked' | 'both';
  /** Bet 026, for testing: show a world's hidden scales and twists under its story. */
  showScales: boolean;
}

export const DEFAULT_OPTIONS: Options = {
  autoPickup: 'all',
  confirmShrine: true,
  hoverInspect: true,
  travelSpeed: 'normal',
  holdDelay: 'normal',
  tileSize: 'normal',
  dpad: 'auto',
  vibrate: true,
  reduceMotion: false,
  plainLabels: false,
  testing: false,
  forceFlags: 'none',
  showScales: false,
};

export const TRAVEL_STEP_MS = { slow: 140, normal: 70, fast: 25 } as const;
export const HOLD_MS = { short: 250, normal: 380, long: 600 } as const;
/** Smallest and largest map tile, in CSS pixels. */
export const TILE_PX = { small: [14, 28], normal: [20, 38], large: [26, 50] } as const;
/** On a narrow (phone) screen the map zooms in and follows you: this many tiles across. */
export const PHONE_TILES_ACROSS = { small: 11, normal: 9.5, large: 8 } as const;
/** Below this board width the map uses the phone camera. */
export const PHONE_BOARD_PX = 640;

type Choice = { value: string; label: string };
export interface OptionDef {
  key: keyof Options;
  group: 'Gameplay' | 'Controls' | 'Display' | 'Testing';
  label: string;
  help: string;
  choices: Choice[];
}

/** Order, group and allowed values of each option. Words: copy/options-text.ts. */
const LAYOUT: { key: keyof Options; group: OptionDef['group'] }[] = [
  { key: 'autoPickup', group: 'Gameplay' },
  { key: 'confirmShrine', group: 'Testing' },
  { key: 'travelSpeed', group: 'Controls' },
  { key: 'holdDelay', group: 'Controls' },
  { key: 'hoverInspect', group: 'Controls' },
  { key: 'dpad', group: 'Controls' },
  { key: 'vibrate', group: 'Controls' },
  { key: 'tileSize', group: 'Display' },
  { key: 'reduceMotion', group: 'Display' },
  { key: 'plainLabels', group: 'Display' },
  { key: 'testing', group: 'Testing' },
  { key: 'forceFlags', group: 'Testing' },
  { key: 'showScales', group: 'Testing' },
];

export const OPTION_DEFS: OptionDef[] = LAYOUT.map(({ key, group }) => {
  const t = OPTION_TEXT[key];
  return {
    key,
    group,
    label: t.label,
    help: t.help,
    choices: Object.entries(t.choices).map(([value, label]) => ({ value, label })),
  };
});

const KEY = 'unfolding.options.v1';

/** Read options, keeping only known keys with allowed values. */
export function loadOptions(kv: KV): Options {
  const out: Options = { ...DEFAULT_OPTIONS };
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(kv.getItem(KEY) ?? '{}') ?? {};
  } catch {
    raw = {};
  }
  for (const def of OPTION_DEFS) {
    const v = raw[def.key];
    if (v === undefined || !def.choices.some((c) => c.value === String(v))) continue;
    (out as unknown as Record<string, unknown>)[def.key] = typeof DEFAULT_OPTIONS[def.key] === 'boolean' ? v === true || v === 'true' : v;
  }
  return out;
}

export function saveOptions(kv: KV, o: Options) {
  try {
    kv.setItem(KEY, JSON.stringify(o));
  } catch {
    /* storage blocked: options last for this visit only */
  }
}

/** Parse a choice value from the form back into the option's type. */
export function parseOption<K extends keyof Options>(key: K, value: string): Options[K] {
  return (typeof DEFAULT_OPTIONS[key] === 'boolean' ? value === 'true' : value) as Options[K];
}
