/**
 * Who the log talks about. When the player plays, lines say "you"; when the
 * AI plays, the same lines name the character instead (Phil, 2026-12-09):
 * "You hit the rat for 3." becomes "Sable hits the rat for 3."
 *
 * Every log template is written in the second person; this turns a finished
 * line into the third person. A "you" followed by one of SUBJECT_VERBS is the
 * subject and its verb is conjugated; any other "you" is an object and becomes
 * the name; "your" becomes "Name’s". copy.test.ts checks that every line the
 * classic lexicon can log converts with no "you" left over.
 */

/** Verbs that follow "you" as its subject in log lines, in their base form. */
export const SUBJECT_VERBS = new Set([
  'act', 'are', 'buy', 'can', 'can’t', 'carry', 'catch', 'cleave', 'climb', 'consume', 'descend',
  'die', 'don', 'don’t', 'drink', 'drop', 'eat', 'gather', 'get', 'go', 'have', 'hear', 'hit',
  'hold', 'lose', 'miss', 'pick', 'put', 'reach', 'read', 'recover', 'sell', 'sense', 'see', 'shove',
  'spot', 'step', 'stop', 'strike', 'take', 'use', 'wake', 'wear', 'were', 'wield', 'leave', 'land', 'stay',
]);

const IRREGULAR: Record<string, string> = {
  are: 'is',
  were: 'was',
  have: 'has',
  can: 'can',
  'can’t': 'can’t',
  'don’t': 'doesn’t',
};

/** "hit" → "hits", "miss" → "misses", "carry" → "carries", "are" → "is". */
export function conjugate(verb: string): string {
  const lower = verb.toLowerCase();
  if (lower in IRREGULAR) return IRREGULAR[lower];
  if (/(s|sh|ch|x|z|o)$/.test(lower)) return `${verb}es`;
  if (/[^aeiou]y$/.test(lower)) return `${verb.slice(0, -1)}ies`;
  return `${verb}s`;
}

/** A second-person log line, retold about the named character. */
export function thirdPerson(text: string, name: string): string {
  const apostrophe = (s: string) => s.replace(/'/g, '’');
  let subject = false;
  return text
    .replace(/\b[Yy]ou(?:’re|'re)\b/g, `${name} is`)
    .replace(/\b[Yy]ou\s+([A-Za-z’']+)/g, (_whole, word: string) => {
      const w = apostrophe(word);
      if (!SUBJECT_VERBS.has(w.toLowerCase())) return `${name} ${word}`;
      subject = true;
      return `${name} ${conjugate(w)}`;
    })
    // "You drink it and recover 5 HP": the second verb has the same subject.
    .replace(/\band ([a-z’']+)/g, (whole, word: string) => (subject && SUBJECT_VERBS.has(apostrophe(word)) ? `and ${conjugate(word)}` : whole))
    .replace(/\b[Yy]our\b/g, `${name}’s`)
    .replace(/\b[Yy]ou\b/g, name);
}
