/**
 * Filling {placeholders} in a line of text. Its own module so every text file
 * in src/copy can use it without importing the lexicon (which imports them).
 */

export type Vars = Record<string, string | number>;

const capFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "a" or "an" for a word (English: by its first letter). */
export const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

/**
 * Replace {name} placeholders. {Name} capitalises {name}'s value when only the
 * lower-case form is given; {a:name} and {A:name} put "a"/"an" in front of it.
 * An unknown placeholder is left visible, and the premise tests catch it.
 */
export function fill(template: string, vars: Vars = {}): string {
  const value = (k: string): string | undefined => {
    if (k in vars) return String(vars[k]);
    const lower = k[0].toLowerCase() + k.slice(1);
    if (lower !== k && lower in vars) return capFirst(String(vars[lower]));
    return undefined;
  };
  // A name that brings its own "the" (bosses: "the Rat King") swallows the
  // template's article, so "You hit the {foe}" never reads "the the Rat King".
  return template.replace(/(\b[Tt]he )?\{(?:(a|A):)?(\w+)\}/g, (whole, the: string | undefined, art: string | undefined, k: string) => {
    const v = value(k);
    if (v === undefined) return whole;
    if (/^the /i.test(v) && (the || art)) return (the ?? '').startsWith('T') || art === 'A' ? capFirst(v) : v;
    const out = art ? `${art === 'A' ? capFirst(article(v)) : article(v)} ${v}` : v;
    return `${the ?? ''}${out}`;
  });
}
