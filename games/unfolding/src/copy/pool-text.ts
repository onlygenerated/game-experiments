/**
 * I-36 / bet 028: words for the board of offered worlds on home and the World step.
 * The offer's own prose (who offers it, what they say) is in src/story/intros.ts.
 */
export const POOL_WORDS = {
  /** Home section heading. */
  title: 'Worlds on offer',
  /** Beside the heading: the party's level the offers centre on. */
  party: (n: number) => `Your heroes: level ${n}`,
  /** The number on each offer card and on the World step. */
  difficulty: 'Difficulty',
  /** On the World step, under the descriptors. */
  difficultyLine: (n: number) => `Difficulty ${n}: suits a level-${n} hero. Foes start ${n - 1} ${n - 1 === 1 ? 'floor' : 'floors'} stronger.`,
  /** On a taken world: its row, page and top bar. */
  chip: (n: number) => `Difficulty ${n}`,
  easiest: 'Difficulty 1: suits a new hero.',
  /** Under the board. */
  foot: 'Win a world to get 2 new offers; any other ending brings 1.',
  /** World step buttons for a world on offer. */
  back: '‹ Back to offers',
  take: 'Take this world',
  /** B-15: Take is off while every hero is busy and building is still locked. */
  takeBusy: 'Every hero is busy. Free one first: forget a world, or win one to unlock building heroes.',
  /** Card button label for screen readers. */
  look: (teller: string, n: number) => `Hear ${teller}'s offer, difficulty ${n}`,
};
