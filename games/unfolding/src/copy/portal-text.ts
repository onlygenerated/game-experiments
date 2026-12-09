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
