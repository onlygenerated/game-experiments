/** Words for Home's pin button (pinned worlds sit live at the top, paused until you Resume). */
export const PIN_WORDS = {
  pin: 'Pin to the top',
  unpin: 'Unpin',
  full: (n: number) => `${n} worlds are pinned; unpin one first`,
};

/** "Short bow and Dart ×2": names in the order traded, repeats counted. */
function tally(names: string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  const parts = [...counts].map(([n, k]) => (k > 1 ? `${n} ×${k}` : n));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
}

/** B-12 follow-on: what the AI did at a shop, on Home's live card once it walks away. */
export const SHOP_SUMMARY = {
  line: (bought: string[], sold: string[]) =>
    `Shop: ${[bought.length ? `bought ${tally(bought)}` : '', sold.length ? `sold ${tally(sold)}` : ''].filter(Boolean).join(' · ')}`,
};
