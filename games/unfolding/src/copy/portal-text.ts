/**
 * Words for portals (bet 005): a hero can step out of their world through its portal
 * and into another world that has no hero, to carry on that world's quest.
 * Behaviour lives in engine/portal.ts and engine/game.ts.
 */
export const PORTAL_MESSAGES = {
  near: 'A portal stands somewhere on this floor. Through it lie other worlds.',
  seen: 'A portal shimmers ahead: a way into another world.',
  here: 'You stand in the portal. Choose a world without a hero to step into.',
  none: 'The portal is quiet: every other world has its hero, or is won.',
  leave: 'You step through the portal, out of {world}.',
  arrive: '{name} steps out of a portal from {from}, into {world}.',
  arriveHelp: '{world} has no hero. Its quest is yours now.',
  causeLeft: 'crossed to {world}',
  /** The home screen's line for a world its hero walked out of. */
  leftLine: '{name} crossed to {world}. This world waits for a hero.',
} as const;

export type PortalMessage = keyof typeof PORTAL_MESSAGES;

/** A portal line with its blanks filled ({world}, {from}, {name}). */
export function portalMessage(id: PortalMessage, vars: Record<string, string> = {}): string {
  return PORTAL_MESSAGES[id].replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}

/** Words on the portal screen and on home (bet 005). */
export const PORTAL_SCREEN = {
  eyebrow: 'Portal · floor {n}',
  title: 'Step into another world?',
  lede: 'Worlds with no hero can take {name}. They keep everything they carry and arrive in that world’s portal; its quest becomes theirs. {world} will wait for a hero.',
  none: 'No other world can take a visitor right now. A world opens when its hero falls or leaves, or before anyone has set off in it.',
  cross: 'Step through',
  stay: 'Stay here',
  rowNobody: 'No hero yet',
  rowFell: '{name} fell on floor {n}',
  rowLeft: '{name} crossed to {world}',
  rowPortal: 'portal on floor {n}',
  statusLeft: 'Hero left',
  rowWaits: 'Waits for a hero from another world',
  homeWaits: 'Waits for a hero: one from another world can step in through a portal.',
  visiting: 'Visiting from {world}',
  look: 'A portal. Step in to cross into another world.',
  lookTitle: 'Portal',
} as const;

/** A portal-screen line with its blanks filled. */
export function portalScreen(id: keyof typeof PORTAL_SCREEN, vars: Record<string, string | number> = {}): string {
  return PORTAL_SCREEN[id].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}

/** The Portal alert (bet 005), on the Alerts screen and a live world's card. */
export const PORTAL_ALERT = {
  name: 'Portal',
  line: 'A portal comes into sight. Pause to choose yourself; otherwise the AI crosses when another world suits the hero better.',
  card: 'a portal',
};

/** A live world's card line when its AI hero crosses (bet 005). */
export function crossedLine(name: string, to: string): string {
  return `${name} stepped through the portal into ${to}.`;
}
