/**
 * B-12 follow-on (PR 115 flashes each trade): once the AI walks away from a shop in a live world,
 * Home's card keeps a one-line summary of what it bought and sold ("Shop: bought Short bow ·
 * sold Rusty dagger") until the hero leaves that floor. Read from the actions the AI takes,
 * so the engine needs no new event. Words: copy/home-text.ts.
 */
import type { Action, Game } from '../engine/game.ts';
import { itemLabel } from '../engine/content.ts';
import { SHOP_SUMMARY } from '../copy/home-text.ts';

/** The trades of one visit, while the shop is open. */
export interface ShopTrip {
  bought: string[];
  sold: string[];
}

/** The summary of the last visit, shown while the hero is still on that floor. */
export interface ShopNote {
  text: string;
  depth: number;
}

export interface ShopMemo {
  trip?: ShopTrip;
  shopNote?: ShopNote;
}

/** Take one AI action through `act`, noting a buy or sell, and write the summary when the shop closes. */
export function shopStep(game: Game, a: Action, memo: ShopMemo, act: () => void): void {
  const run = game.run;
  const atShop = run.pending?.kind === 'shop';
  let label: string | null = null;
  let traded: () => boolean = () => false;
  if (atShop && a.type === 'buy') {
    const stock = run.floor.merchant?.stock;
    const it = stock?.find((i) => i.id === a.id);
    if (it) {
      label = itemLabel(it, game.ctx, game.lex);
      traded = () => !run.floor.merchant?.stock.includes(it);
    }
  } else if (atShop && a.type === 'sell') {
    const it = run.player.inventory.find((i) => i.id === a.id);
    if (it) {
      label = itemLabel(it, game.ctx, game.lex);
      traded = () => !run.player.inventory.includes(it);
    }
  }
  act();
  if (atShop) {
    memo.trip ??= { bought: [], sold: [] };
    if (label && traded()) (a.type === 'buy' ? memo.trip.bought : memo.trip.sold).push(label);
  }
  if (memo.trip && run.pending?.kind !== 'shop') {
    const { bought, sold } = memo.trip;
    if (bought.length || sold.length) memo.shopNote = { text: SHOP_SUMMARY.line(bought, sold), depth: run.depth };
    memo.trip = undefined;
  }
}

/** The summary to show now, if the hero is still on the shop's floor. */
export function shopNoteNow(game: Game, memo: ShopMemo): string | null {
  const n = memo.shopNote;
  if (!n) return null;
  if (n.depth !== game.run.depth || game.run.over) {
    memo.shopNote = undefined;
    return null;
  }
  return n.text;
}
