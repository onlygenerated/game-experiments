/**
 * Mechanics, words, story and UI stay apart, so a UI thread and a mechanics thread can work
 * in parallel without touching the same files (see the README's Layout).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = new URL('..', import.meta.url).pathname;
const files = (dir: string): string[] =>
  readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));

describe('layers', () => {
  for (const dir of ['engine', 'rules', 'copy', 'story']) {
    it(`${dir}/ never imports from ui/`, () => {
      const bad = files(dir).filter((f) => /from '(\.\.\/)+ui\//.test(readFileSync(join(SRC, f), 'utf8')));
      expect(bad).toEqual([]);
    });
  }
  it('copy/ never imports from story/ (story may use copy helpers, not the reverse)', () => {
    const bad = files('copy').filter((f) => /from '(\.\.\/)+story\//.test(readFileSync(join(SRC, f), 'utf8')));
    expect(bad).toEqual([]);
  });
});
