import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../engine/balance.ts';
import { ARMORS, WEAPONS } from '../engine/content.ts';
import { Game } from '../engine/game.ts';
import type { RuleId, World } from '../engine/types.ts';
import { memoryKV, migrateWorld, newWorld, Store, WORLD_VERSION } from '../engine/world.ts';
import { eligible, frontier, repealable, RULE_ORDER, RULES } from '../rules/rules.ts';
import { BASE_TEXT, MEANS_ROLES, MEANS_THEMED_KEYS, ROLE_KEYS, THEMED_KEYS, type MessageKey } from '../copy/base.ts';
import { HARMS } from '../rules/harm.ts';
import { fill, lexiconFor, lexiconOf, placeholders, PREMISES, ROLLABLE } from '../copy/lexicon.ts';
import { OLD_STONE } from '../copy/old-stone.ts';
import type { PremiseId } from '../copy/premise.ts';

/** Call-site values a message may use: whatever its base or Old Stone template uses that isn't a built-in. */
const BUILTIN = new Set<string>([...ROLE_KEYS, 'ember', 'frost', 'foes_rat', 'foes_bat', 'foes_goblin', 'foes_slime']);
const isBuiltin = (ph: string) => BUILTIN.has(ph) || BUILTIN.has(ph[0].toLowerCase() + ph.slice(1));
function callVars(key: MessageKey): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of [BASE_TEXT[key], OLD_STONE.text[key] ?? '']) for (const ph of placeholders(t)) if (!isBuiltin(ph)) out[ph] = `<${ph}>`;
  return out;
}
const THEMED = (Object.keys(PREMISES) as PremiseId[]).filter((id) => id !== 'old-stone' && id !== 'plain');

describe('premise data', () => {
  for (const premise of Object.values(PREMISES)) {
    describe(premise.name, () => {
      const lex = lexiconOf(premise.id);

      it('says every message with nothing left unfilled, under every means of harm', () => {
        for (const harm of HARMS) {
          const L = lexiconOf(premise.id, [], false, harm);
          for (const key of Object.keys(BASE_TEXT) as MessageKey[]) {
            const out = L.t(key, callVars(key));
            expect(out, `${harm} ${key}`).not.toMatch(/\{\w+\}/);
            expect(out.trim(), `${harm} ${key}`).not.toBe('');
          }
          const m = L.means(harm);
          for (const s of [m.name, m.tagline, m.summary, m.upside, m.downside]) expect(s, `${harm} means`).not.toMatch(/\{\w+\}/);
        }
      });

      it('expresses every means of harm in its own words', () => {
        for (const harm of HARMS) {
          const m = premise.means[harm];
          expect(m.name.trim() && m.tagline.trim() && m.summary.trim(), harm).toBeTruthy();
          if (m.weapons) expect(m.weapons, harm).toHaveLength(WEAPONS.length);
          if (premise.id === 'plain' || premise.id === 'old-stone') continue;
          for (const r of MEANS_ROLES[harm]) expect(m.roles?.[r]?.trim(), `${harm} role ${r}`).toBeTruthy();
          for (const key of MEANS_THEMED_KEYS[harm]) {
            const template = m.text?.[key];
            expect(template?.trim(), `${harm} ${key}`).toBeTruthy();
            const allowed = new Set(Object.keys(callVars(key)));
            for (const ph of placeholders(template!)) expect(allowed.has(ph) || isBuiltin(ph), `${premise.id} ${harm} ${key} uses {${ph}}`).toBe(true);
          }
        }
      });

      it('writes its own signature lines, using only values the game passes', () => {
        if (premise.id === 'plain' || premise.id === 'old-stone') return;
        for (const key of THEMED_KEYS) {
          const template = premise.text[key];
          expect(template?.trim(), key).toBeTruthy();
          const allowed = new Set(Object.keys(callVars(key)));
          for (const ph of placeholders(template)) expect(allowed.has(ph) || isBuiltin(ph), `${premise.id} ${key} uses {${ph}}`).toBe(true);
        }
      });

      it('names every rule, with every text filled', () => {
        for (const id of RULE_ORDER) {
          const r = lex.rule(id);
          const all = [r.name, r.tagline, r.summary, r.upside, r.downside, r.variant.name, r.variant.text, r.earned ?? '', r.imposed ?? ''];
          for (const s of all) expect(s, `${premise.id} ${id}`).not.toMatch(/\{\w+\}/);
          expect(r.name.trim()).not.toBe('');
          if (RULES[id].imposed) expect(r.imposed, `${id} is imposed`).toBeTruthy();
        }
      });

      it('has a word for every role and a name for every generated thing', () => {
        for (const k of ROLE_KEYS) expect(premise.roles[k]?.trim(), k).toBeTruthy();
        expect(premise.items.weapons).toHaveLength(WEAPONS.length);
        expect(premise.items.armors).toHaveLength(ARMORS.length);
        expect(premise.items.foods).toHaveLength(BALANCE.food.kinds.length);
        for (const n of [...premise.items.weapons, ...premise.items.armors, ...premise.items.foods, premise.items.restorative, premise.items.currency]) {
          expect(n.trim()).not.toBe('');
        }
        for (const f of Object.values(premise.foes)) expect(f.plural.trim()).toBeTruthy();
        expect(premise.naming.heirs.length).toBeGreaterThan(0);
        expect(placeholders(premise.naming.world).sort()).toEqual(['adj', 'noun']);
      });

      it('gives foes and hazards distinct glyphs', () => {
        const foes = Object.values(premise.foes).map((f) => f.glyph);
        expect(new Set(foes).size).toBe(foes.length);
        // Foes must not look like the player, stairs, shrine, graves or items.
        for (const g of foes) expect('@<>Ω†!$)[%'.includes(g), g).toBe(false);
        expect(premise.elements.ember.glyph).not.toBe(premise.elements.frost.glyph);
      });

      it('decorates its floors with nothing that could be mistaken for a thing', () => {
        const T = premise.tiles;
        const taken = new Set([
          ...'@<>Ω†!$)[%/&◈',
          ...Object.values(premise.foes).map((f) => f.glyph),
          premise.elements.ember.glyph,
          premise.elements.frost.glyph,
          '∙', // a dormant hazard
          'z', '?', // stun and unaware markers
        ]);
        for (const d of T.decor) {
          expect(taken.has(d.glyph), `${premise.id} decor ${d.glyph}`).toBe(false);
          expect(d.glyph, `${premise.id} decor`).not.toMatch(/[A-Za-z0-9]/);
        }
        expect(taken.has(T.dot), `${premise.id} dot`).toBe(false);
        expect(T.density).toBeGreaterThanOrEqual(0);
        expect(T.density).toBeLessThan(0.2);
        for (const c of [T.void, T.floor, T.floorAlt ?? '#000000', T.dotColor, T.wall, T.wallEdge, T.accent, ...T.decor.map((d) => d.color)]) {
          expect(c).toMatch(/^#[0-9a-f]{6}$/i);
        }
      });
    });
  }

  it('fill leaves unknown placeholders visible, and capitalises on request', () => {
    expect(fill('{a} and {b}', { a: 1 })).toBe('1 and {b}');
    expect(fill('{Foes} meet {foes}', { foes: 'interns' })).toBe('Interns meet interns');
  });
});

describe('worlds look nothing alike', () => {
  /** Every noun a world shows: role words, foe and item names, rule and variant names. */
  function nouns(id: PremiseId): Set<string> {
    const p = PREMISES[id];
    const lex = lexiconOf(id);
    const out = [
      ...Object.values(p.roles),
      ...Object.values(p.foes).flatMap((f) => [f.name, f.plural]),
      p.items.restorative,
      p.items.currency,
      ...p.items.foods,
      ...p.items.weapons,
      ...p.items.armors,
      ...RULE_ORDER.flatMap((r) => [lex.rule(r).name, lex.rule(r).variant.name]),
      ...HARMS.flatMap((h) => [p.means[h].name, ...Object.values(p.means[h].roles ?? {}), ...(p.means[h].weapons ?? [])]),
      p.elements.ember.adj,
      p.elements.frost.adj,
    ];
    return new Set(out.map((s) => s.toLowerCase()));
  }
  const rollable = ROLLABLE;

  it('no two rollable worlds share a noun', () => {
    for (const a of rollable) {
      for (const b of rollable) {
        if (a >= b) continue;
        const shared = [...nouns(a)].filter((n) => nouns(b).has(n));
        expect(shared, `${a} and ${b}`).toEqual([]);
      }
    }
  });

  it('no Old Stone words leak into a themed world', () => {
    const signature = /\b(rats?|bats?|goblins?|slimes?|potions?|gold|dagger|sword|greatsword|maul|plate|chain mail|leather|ration|dried meat)\b/i;
    for (const id of THEMED) {
      const lex = lexiconOf(id);
      for (const key of Object.keys(BASE_TEXT) as MessageKey[]) expect(lex.t(key, callVars(key)), `${id} ${key}`).not.toMatch(signature);
      for (const r of RULE_ORDER) expect(JSON.stringify(lex.rule(r)), `${id} ${r}`).not.toMatch(signature);
    }
  });
});

describe('no player-visible text in the engine', () => {
  // Engine and rules files may hold ids, keys and comments, but never prose a
  // player could read: that belongs to a premise.
  const dirs = ['src/engine', 'src/rules'];
  const files = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`));

  it('has no sentence-like string literals', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const src = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      for (const m of src.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)) {
        const body = m[2];
        if (/^\s*import\b/.test(body) || body.includes('${')) continue;
        // Prose: two or more words of letters separated by spaces.
        if (/[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(body)) offenders.push(`${file}: ${body}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('world genome and the rule graph', () => {
  const original = { ...RULES.weight };
  const originalDur = { ...RULES.durability };
  afterEach(() => {
    Object.assign(RULES.weight, original);
    RULES.weight.group = original.group;
    Object.assign(RULES.durability, originalDur);
    RULES.durability.group = originalDur.group;
  });

  it('new worlds carry a genome', () => {
    const w = newWorld(5, { premise: 'old-stone' });
    expect(w.version).toBe(WORLD_VERSION);
    expect(w.genome).toEqual({
      premise: 'old-stone',
      intrusions: [],
      axioms: { harm: 'strike', space: 'rooms', time: 'turns', self: 'single', knowledge: 'plain' },
      pool: null,
    });
    expect(lexiconFor(w).premise).toBe(OLD_STONE);
  });

  it('exclusive groups: one member per world, and never repealed', () => {
    RULES.weight.group = 'test-family';
    RULES.durability.group = 'test-family';
    const active = new Set<RuleId>(['peril', 'things', 'arms', 'weight']);
    expect(eligible('durability', active)).toBe(false);
    expect(frontier(active)).not.toContain('durability');
    expect(repealable(active)).not.toContain('weight');
    expect(frontier(new Set<RuleId>(['peril', 'things', 'arms']))).toEqual(expect.arrayContaining(['weight', 'durability']));
  });

  it('a world can only discover rules in its pool', () => {
    const active = new Set<RuleId>(['peril', 'things', 'arms']);
    const pool: RuleId[] = ['halls', 'peril', 'things', 'arms', 'weight'];
    const f = frontier(active, { depth: 99, emergence: {}, pool });
    expect(f).toContain('weight');
    expect(f).not.toContain('durability');
    expect(f).not.toContain('growth');
  });

  it('imposed rules respect the pool too', () => {
    const world = newWorld(12);
    world.rules = ['peril', 'halls', 'growth'];
    world.emergence.bestiary = 2;
    world.genome.pool = RULE_ORDER.filter((r) => r !== 'bestiary');
    const g = Game.start(world);
    g.run.player.x = g.run.floor.stairs.x;
    g.run.player.y = g.run.floor.stairs.y;
    g.act({ type: 'descend' });
    expect(world.rules).not.toContain('bestiary');
  });

  it('v2 worlds gain a default genome and keep everything else', () => {
    const v2 = { ...newWorld(77, { premise: 'old-stone' }), version: 2 } as Partial<World>;
    delete v2.genome;
    const m = migrateWorld(v2 as World);
    expect(m.version).toBe(WORLD_VERSION);
    expect(m.genome.premise).toBe('old-stone');
    expect(m.rules).toEqual(v2.rules);
    expect(m.name).toBe(v2.name);
  });

  it('migrates worlds as they are read from storage', () => {
    const kv = memoryKV();
    const v2 = { ...newWorld(78, { premise: 'old-stone' }), version: 2 } as Partial<World>;
    delete v2.genome;
    kv.setItem('unfolding.worlds.v2', JSON.stringify([v2]));
    const [w] = new Store(kv).worlds();
    expect(w.genome.premise).toBe('old-stone');
    // And a run resumed in it still speaks The Old Stone.
    const g = Game.start(w);
    expect(g.lex.premise).toBe(OLD_STONE);
  });
});

describe('modifiers are numbers (DECISIONS 2026-12-08)', () => {
  it('rule and character text has no wordy multipliers', async () => {
    const { BASE_RULE_TEXT } = await import('../copy/base.ts');
    const { OLD_STONE } = await import('../copy/old-stone.ts');
    const { CHARACTER_WORDS } = await import('../copy/characters-text.ts');
    const text = JSON.stringify([BASE_RULE_TEXT, OLD_STONE.rules, CHARACTER_WORDS]);
    expect(text).not.toMatch(/half again|twice|double|triple|thrice|a quarter|a third|half as|half the|eats for two/i);
  });
});

describe('names that bring their own "the"', () => {
  const boss = { foe: 'the Rat King', n: 3, notes: '' };
  it('never reads "the the"', () => {
    expect(fill('You hit the {foe} for {n}{notes}.', boss)).toBe('You hit the Rat King for 3.');
    expect(fill('The {foe} hits you.', boss)).toBe('The Rat King hits you.');
    expect(fill('{A:foe} appears.', boss)).toBe('The Rat King appears.');
    expect(fill('Thorns: the {foe} takes {n} damage.', boss)).toBe('Thorns: the Rat King takes 3 damage.');
  });
  it('leaves ordinary names alone', () => {
    expect(fill('You hit the {foe}. {A:foe} waits.', { foe: 'rat' })).toBe('You hit the rat. A rat waits.');
    expect(fill('{Foe} is dead.', boss)).toBe('The Rat King is dead.');
  });
});

describe('boss names in ranged and enchant lines', async () => {
  const { rangedMessage } = await import('../copy/ranged-text.ts');
  const { enchantMessage } = await import('../copy/enchant-text.ts');
  it('never reads "the the"', () => {
    expect(rangedMessage('hit', { shot: 'arrow', foe: 'the Rat King', n: 4, notes: '' })).not.toMatch(/the the/i);
    expect(enchantMessage('thorns', { foe: 'the Rat King', n: 2 })).toBe('Thorns: the Rat King takes 2 damage.');
  });
});

describe('attack notes', () => {
  // Notes go mid-sentence ("You hit the rat for 6 — sneak attack."), so their own
  // punctuation would double up with the line's full stop ("sneak attack!.").
  it('never end in punctuation', () => {
    const files = ['src/copy', 'src/copy/premises'].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`));
    const bad = files.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/'attack\.note\.\w+': '([^']*[!?.])'/g)].map((m) => `${f}: ${m[1]}`));
    expect(bad).toEqual([]);
  });
  it('read cleanly in a hit line', () => {
    const L = lexiconOf('old-stone');
    const notes = L.t('attack.notes', { list: [L.t('attack.note.weak'), L.t('attack.note.sneak')].join(L.t('list.sep')) });
    expect(L.t('attack.hit', { foe: 'rat', n: 6, notes })).not.toMatch(/[!?.]{2}|!,/);
  });
});

describe('combo log lines (bet 022)', async () => {
  const { synergyStarts, SYNERGY_START_LINES } = await import('../copy/synergy-text.ts');
  const { SYNERGY_IDS } = await import('../engine/synergies.ts');
  it('vary with the turn, never say "synergy", and fill every slot', () => {
    const seen = new Set(SYNERGY_START_LINES.map((_, t) => synergyStarts('bloodlust', t)));
    expect(seen.size).toBe(SYNERGY_START_LINES.length);
    for (const id of SYNERGY_IDS) {
      for (let t = 0; t < SYNERGY_START_LINES.length; t++) {
        const line = synergyStarts(id, t);
        expect(line).not.toMatch(/synerg|\{|\}|\.\./i);
      }
    }
    expect(synergyStarts('bloodlust', 0)).toMatch(/^Might and Vampiric click into place\. Bloodlust: Vampiric heals/);
  });
});
