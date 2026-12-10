/**
 * Every word on the Alerts editor (bet 007): the alert names, the presets and
 * the Options section. src/ui/alerts.ts owns the ids, the order and what each
 * preset sets; the words live here (copy report, 2026-12-09).
 */
import { PORTAL_ALERT } from './portal-text.ts';

/** Per alert: its name, one line on when it fires, and how a world card names it ("paused for a boss"). */
export const ALERT_TEXT = {
  lowhp: { name: 'Low health', line: 'The hero drops below the health you set.', card: 'low health' },
  levelup: { name: 'Level-up', line: 'The hero can raise a stat.', card: 'a level-up' },
  shrine: { name: 'Shrine', line: 'A shrine makes an offer (old-style test worlds only).', card: 'a shrine' },
  shop: { name: 'Shop', line: 'A shopkeeper comes into sight.', card: 'a shop' },
  boss: { name: 'Boss in sight', line: 'A boss comes into sight.', card: 'a boss' },
  quest: { name: 'Quest', line: 'The hero reaches the quest’s floor, or the relic comes into sight.', card: 'the quest' },
  room: { name: 'Special room', line: 'The hero finds a special room.', card: 'a special room' },
  rare: { name: 'Rare item', line: 'A rare item comes into sight.', card: 'a rare item' },
  portal: PORTAL_ALERT,
} as const;

export const ALERT_PRESET_TEXT = {
  handson: {
    name: 'Hands-on',
    line: 'Pauses for every call: low health below 35%, level-ups, shops, bosses, the quest and portals. Flags rooms and rare finds.',
  },
  balanced: {
    name: 'Balanced',
    line: 'Pauses for low health below 25%, level-ups, bosses and the quest. Flags shops, portals, rooms and rare finds.',
  },
  handsoff: {
    name: 'Hands-off',
    line: 'Keeps running: pauses only below 15% health, flags bosses, the quest, portals, rooms and rare finds, and lets the AI take level-ups and shops.',
  },
} as const;

export const ALERTS_SCREEN = {
  responses: { pause: 'Pause', flag: 'Flag', off: 'Off' },
  notYet: 'Not in worlds yet',
  below: 'Below',
  hp: '{n}% HP',
  custom: 'Custom: your own mix.',
  presetsLabel: 'Alert presets',
  /** The Alerts section of Options. */
  section: 'Alerts',
  master: 'Wait for my calls',
  masterLine: 'Off: no live world pauses or flags its card, whatever its own alerts say.',
  on: 'On',
  off: 'Off',
  defaults: 'New world defaults',
  /** {pause} and {flag} are the response names, shown in bold. */
  defaultsLine: 'What to do when a live world calls you. {pause} stops it until you decide. {flag} lights up its card and it keeps going. Each new hero copies these, and you can change a world’s own on its Habits screen.',
} as const;
