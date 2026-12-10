/**
 * Hunger status on the play screen (Phil 2026-12-10: "make hunger status more clear"): a satiety
 * chip in the top bar, colour by how close to starving, and a warning (log line + toast) when
 * satiety drops below each line. Numbers come from the engine (BALANCE.hunger); words from
 * copy/hunger-text.ts.
 */
import { BALANCE } from '../engine/balance.ts';
import type { Game } from '../engine/game.ts';
import { MAX_SATIETY } from '../rules/rules.ts';
import { hungerChip, hungerWarning } from '../copy/hunger-text.ts';
import { ICON } from './icons.ts';
import { esc } from './hud.ts';

/** Below this, natural healing stops (the engine's regenAbove line). */
export const HUNGER_LOW = Math.round(MAX_SATIETY * BALANCE.hunger.regenAbove);
/** Below this, close to starving (about 100 turns of food left at the normal rate). */
export const HUNGER_NEAR = Math.round(MAX_SATIETY / 5);

export type HungerLevel = 'fed' | 'low' | 'near' | 'starving';

export function hungerLevel(satiety: number): HungerLevel {
  return satiety <= 0 ? 'starving' : satiety < HUNGER_NEAR ? 'near' : satiety < HUNGER_LOW ? 'low' : 'fed';
}

/** The top bar's satiety chip: icon, number, and a fill line under it. Empty without Hunger. */
export function hungerChipHTML(game: Game): string {
  if (!game.has('hunger')) return '';
  const sat = game.run.player.satiety;
  const n = Math.max(0, Math.floor(sat));
  const lvl = hungerLevel(sat);
  const pct = Math.max(0, Math.min(100, (n / MAX_SATIETY) * 100)).toFixed(0);
  const label = hungerChip(n, MAX_SATIETY, HUNGER_LOW);
  return `<span data-cmd="stats" role="button" tabindex="0" class="tb-food ${lvl}" style="--fill:${pct}%" title="${esc(label)}" aria-label="${esc(label)}">${ICON.food}<span class="tb-food-n">${n}</span></span>`;
}

/**
 * After a turn: if satiety just fell below a line, warn once (log line and toast). Eating back
 * above a line re-arms it. `before`: satiety before the turn.
 */
export function warnHunger(game: Game, before: number) {
  if (!game.has('hunger') || game.run.over) return;
  const now = game.run.player.satiety;
  const n = Math.max(0, Math.floor(now));
  if (before >= HUNGER_NEAR && now < HUNGER_NEAR && now > 0) game.log(hungerWarning('near', n), 'bad', true);
  else if (before >= HUNGER_LOW && now < HUNGER_LOW && now >= HUNGER_NEAR) game.log(hungerWarning('low', n), 'info', true);
}
