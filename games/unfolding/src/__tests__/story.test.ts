/** Bet 026: story intros pick their hints from the world's real values. */
import { describe, expect, it } from 'vitest';
import { storyOf } from '../rules/story.ts';
import { rollModel, SCALE_IDS, neutralModel, type WorldModel } from '../rules/world-model.ts';
import { leaningLines } from '../copy/leaning-text.ts';
import { SCALE_HINTS, storyText } from '../story/intros.ts';
import { CHARACTER_IDS, fitOf } from '../rules/characters.ts';

const withScales = (over: Partial<WorldModel['scales']>, flags: WorldModel['flags'] = []): WorldModel => {
  const m = neutralModel({ setting: 'crypt', family: 'rat', goal: 'bottom' });
  return { ...m, scales: { ...m.scales, ...over }, flags };
};

describe('story intros', () => {
  it('hints only at scales that really sit at that end', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const m = rollModel(seed);
      for (const h of storyOf(m, seed).hints) {
        if (h.kind === 'flag') {
          expect(m.flags).toContain(h.flag);
          continue;
        }
        const v = m.scales[h.scale];
        if (h.strength === 'strong') expect(h.end === 'high' ? v > 75 : v < 25).toBe(true);
        else expect(h.end === 'high' ? v >= 60 && v <= 75 : v <= 40 && v >= 25).toBe(true);
      }
    }
  });

  it('is the same story every time for the same world', () => {
    const m = rollModel(42);
    expect(storyOf(m, 42)).toEqual(storyOf(m, 42));
    expect(storyText(m, 42, null, 12)).toEqual(storyText(m, 42, null, 12));
  });

  it('tells every twist and at most three scales', () => {
    const m = withScales({ density: 95, light: 5, weapons: 90, armour: 88, food: 10 }, ['hunted', 'locked-stairs']);
    const s = storyOf(m, 7);
    expect(s.hints.filter((h) => h.kind === 'scale')).toHaveLength(3);
    expect(s.hints.filter((h) => h.kind === 'flag')).toHaveLength(2);
  });

  it('falls back to mild hints, then to a quiet line', () => {
    const mild = storyOf(withScales({ light: 35 }), 3);
    expect(mild.hints).toEqual([{ kind: 'scale', scale: 'light', end: 'low', strength: 'mild' }]);
    const quiet = storyText(withScales({}), 3, null, 12);
    expect(quiet.hints).toEqual([]);
    expect(quiet.lines.join(' ')).toMatch(/ordinary/);
  });

  it('a dark world says so, and the Rogue is the one who thrives with dark floors', () => {
    const m = withScales({ light: 8 });
    const t = storyText(m, 5, null, 12);
    expect(t.lines.join(' ')).toContain(SCALE_HINTS.light.low.slice(1));
    expect(leaningLines('lamplighter')[0]).toMatch(/dark floors/);
    expect(fitOf('lamplighter', { model: m }).verdict).toBe('good');
  });

  it('tells the setting, family and goal, with no placeholder left and no numbers past the goal floor', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const m = rollModel(seed);
      const t = storyText(m, seed, 'Gnawbone, the Rat King', 12);
      const all = [t.teller, ...t.lines].join(' ');
      expect(all).not.toMatch(/[{}]/);
      expect(all.replace(/12/g, '')).not.toMatch(/\d/);
    }
  });

  it('has words for every scale end and every character', () => {
    for (const s of SCALE_IDS) expect(SCALE_HINTS[s].high && SCALE_HINTS[s].low).toBeTruthy();
    for (const c of CHARACTER_IDS) expect(leaningLines(c).length).toBeGreaterThan(0);
  });
});
