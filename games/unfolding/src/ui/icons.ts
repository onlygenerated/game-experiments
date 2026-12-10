/** Line icons for the action bar: 24×24, drawn in the button's text colour. */
const svg = (d: string) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export const ICON = {
  pin: svg('<path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/>'),
  pack: svg('<path d="M5.5 9h13l-1 11h-11z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/><path d="M9.5 13h5"/>'),
  stats: svg('<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c.8-4.2 3.6-6.5 7-6.5s6.2 2.3 7 6.5"/>'),
  stairs: svg('<path d="M3 20h5v-5h5v-5h5V5h3"/>'),
  wait: svg('<path d="M7 3h10M7 21h10"/><path d="M8 3v2.5c0 2 4 4.5 4 6.5s-4 4.5-4 6.5V21M16 3v2.5c0 2-4 4.5-4 6.5s4 4.5 4 6.5V21"/>'),
  pickup: svg('<path d="M12 3v11M7.5 9.5 12 14l4.5-4.5"/><path d="M4 17v3h16v-3"/>'),
  look: svg('<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  watch: svg('<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z"/>'),
  stop: svg('<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>'),
  world: svg('<path d="M4 5.5c2.7-1.3 5.3-1.3 8 .5 2.7-1.8 5.3-1.8 8-.5V19c-2.7-1.3-5.3-1.3-8 .5-2.7-1.8-5.3-1.8-8-.5z"/><path d="M12 6v13.5"/>'),
  // Hunger: a bowl (the top bar's satiety chip).
  food: svg('<path d="M3.5 11h17c0 4.7-3.8 8.5-8.5 8.5S3.5 15.7 3.5 11z"/><path d="M9 7.5c0-1.5 1-1.5 1-3M13 7.5c0-1.5 1-1.5 1-3"/>'),
  // Bet 020 buffs (chips on the play screen).
  might: svg('<path d="M14.5 4 20 4v5.5L9 20.5 3.5 15z"/><path d="M6 12.5l5.5 5.5M3 21l2.5-2.5"/>'),
  stoneskin: svg('<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z"/>'),
  regeneration: svg('<path d="M12 20.5S3.5 15.2 3.5 9.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 8.5 1.9c0 6-8.5 11.3-8.5 11.3z"/><path d="M12 10.5v6M9 13.5h6"/>'),
};
