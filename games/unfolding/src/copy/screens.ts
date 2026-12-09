/**
 * Words on the end-of-run screens (win and death). The UI lays them out;
 * every sentence lives here so the Copy stream can reword without touching
 * src/ui (copy report, 2026-12-09).
 */

/** "slain by a rat on floor 4" → "Slain by a rat on floor 4." */
export function causeSentence(cause: string | null | undefined): string {
  const c = (cause ?? 'lost').trim();
  return `${c.charAt(0).toUpperCase()}${c.slice(1)}${/[.!?]$/.test(c) ? '' : '.'}`;
}

export const SCREEN_WORDS = {
  /** Death screen. */
  deadTitle: '{name} is dead',
  lastMoments: 'Last moments · floor {n}',
  replay: '↺ Replay',
  oneHeroEnds: 'Every world has one hero, so {world}’s story ends here.',
  backHome: 'Back to your worlds',
  /** Win screen, Reach the bottom. */
  wonBottomTitle: '♛ {name} reached the bottom',
  wonBottomLine: 'Floor {n}, the deepest in {world}. The world is won.',
  wonQuestLine: 'The goal was to {goal}. It is done, and the world is won.',
  wonEnds: '{name} won {world}. Every world has one hero, so its story ends here.',
  /** Stat labels on both screens. */
  stat: { floor: 'Floor', turns: 'Turns', kills: 'Kills', level: 'Level' },
} as const;

/** Fill {name}-style slots. */
export function screenLine(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
