const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/engine.js');
const BASE = require('../src/rules.js');

// A small deterministic setup: given rule tweaks, hero placements, and the monster.
function setup(over = {}, placements = {}) {
  const rules = JSON.parse(JSON.stringify(BASE));
  Object.assign(rules, over.rules || {});
  Object.assign(rules.monster, over.monster || {});
  const s = E.newGame(rules);
  for (const [id, [q, r, f]] of Object.entries(placements)) {
    assert.ok(E.place(s, id, q, r), `place ${id}`);
    if (f !== undefined) E.setFacing(s, id, f);
  }
  return s;
}
const mute = (s, ...ids) => ids.forEach((id) => { E.hero(s, id).window = [0, 0]; });
const go = (s) => { for (const h of s.heroes) if (!h.placed) E.place(s, h.id, -3 + s.heroes.indexOf(h), 3); assert.ok(E.start(s)); return s; };

test('hex helpers: distance and direction', () => {
  assert.equal(E.dist({ q: 0, r: 0 }, { q: 2, r: -2 }), 2);
  assert.equal(E.dist({ q: -3, r: 3 }, { q: 3, r: -3 }), 6);
  assert.equal(E.dirToward({ q: 0, r: 0 }, { q: 1, r: -1 }), 5);
  assert.equal(E.dirToward({ q: 0, r: 0 }, { q: 0, r: 1 }), 1);
  assert.equal(E.angDiff(0, 5), 1);
  assert.equal(E.angDiff(1, 4), 3);
});

test('placement only on back rows, not on each other', () => {
  const s = setup();
  assert.equal(E.canPlace(s, 'ember', 0, 0), false);
  assert.equal(E.canPlace(s, 'ember', 0, 2), true);
  E.place(s, 'ember', 0, 2);
  assert.equal(E.canPlace(s, 'rime', 0, 2), false);
  assert.equal(E.canPlace(s, 'rime', 5, 2), false); // off board
  assert.equal(E.start(s), false); // not all placed
});

test('facing turn budget is measured from the round start and refreshes', () => {
  const s = go(setup({}, { ember: [0, 2, 5] })); // ember has 1 turn
  assert.equal(E.turnsLeft(s, E.hero(s, 'ember')), 1);
  assert.ok(E.rotate(s, 'ember', 1));
  assert.equal(E.turnsLeft(s, E.hero(s, 'ember')), 0);
  assert.equal(E.rotate(s, 'ember', 1), false);
  assert.ok(E.rotate(s, 'ember', -1)); // undo is free
  assert.equal(E.turnsLeft(s, E.hero(s, 'ember')), 1);
  E.rotate(s, 'ember', 1);
  const next = E.resolveRound(s).state;
  assert.equal(next.round, 2);
  assert.equal(E.turnsLeft(next, E.hero(next, 'ember')), 1); // refreshed
});

test('mirror turns the beam by its rule', () => {
  // (0,2) facing NE -> (1,1) -> mirror (2,0) turn -1 -> NW -> (2,-1) -> (2,-2)
  const s = go(setup({ monster: { q: 2, r: -2 } }, { rime: [0, 2, 5] }));
  const b = E.traceBeam(s, E.hero(s, 'rime'));
  assert.deepEqual(b.cells.map((c) => [c.q, c.r]), [[1, 1], [2, 0], [2, -1], [2, -2]]);
  assert.ok(b.hitMonster);
});

test('beams pick up an ally element, neutral allies do not change it', () => {
  // ash (neutral) fires along row r=2 east->west? use column q=0 up: (0,3)->NW? place ash at (0,3) facing NW(4)
  const s = go(setup({ monster: { q: 0, r: -2 } }, { ash: [0, 3, 4], ember: [0, 2, 4] }));
  const b = E.traceBeam(s, E.hero(s, 'ash'));
  assert.equal(b.cells[0].el, 'fire'); // passes through ember
  assert.equal(b.element, 'fire');
  const s2 = go(setup({ monster: { q: 0, r: -2 } }, { rime: [0, 3, 4], ash: [0, 2, 4] }));
  assert.equal(E.traceBeam(s2, E.hero(s2, 'rime')).element, 'frost'); // ash is neutral
});

test('damage by element, doubled from behind', () => {
  // Monster facing away from the hero: facing 4 (NW), beam travels NW (4) => from behind.
  const front = go(setup({ monster: { q: 0, r: -1, facing: 1, hp: 100 } }, { ember: [0, 3, 4] }));
  const f = E.resolveRound(front).frames.flatMap((x) => x.hits);
  assert.deepEqual(f.map((h) => h.damage), [2, 2, 2]); // fire x3 ticks
  const back = go(setup({ monster: { q: 0, r: -1, facing: 4, hp: 100 } }, { ember: [0, 3, 4] }));
  const b = E.resolveRound(back).frames.flatMap((x) => x.hits);
  assert.deepEqual(b.map((h) => h.damage), [4, 4, 4]);
  assert.ok(b.every((h) => h.behind));
});

test('crossing: two beams on a hex in the same tick burst nearby monster; timing matters', () => {
  // ember (-2,2) NE: (-1,1),(0,0),(1,-1)... ; ash (0,3)? build a crossing at (0,0):
  // ash at (0,2) facing NW(4) goes (0,1),(0,0),(0,-1)... ember crosses at (0,0).
  const mk = (ashWindow) => {
    const s = setup({ monster: { q: 3, r: -3, hp: 100 } }, { ember: [-2, 2, 5], ash: [0, 2, 4] });
    E.hero(s, 'ash').window = ashWindow;
    mute(s, 'rime');
    return go(s);
  };
  const monsterAtCenter = (s) => { s.monster.q = 0; s.monster.r = -1; return s; };
  // both windows overlap -> crossings at (0,0)
  const s1 = monsterAtCenter(mk([0, 3]));
  const x = E.resolveRound(s1).frames.flatMap((f) => f.crossings).filter((c) => c.q === 0 && c.r === 0);
  assert.equal(x.length, 3);
  assert.ok(x.every((c) => c.bonus === BASE.crossing.bonus));
  // disjoint windows -> no crossing
  const s2 = monsterAtCenter(mk([4, 6]));
  const none = E.resolveRound(s2).frames.flatMap((f) => f.crossings);
  assert.equal(none.length, 0);
});

test('steam: fire crossing frost near the monster stuns it and it skips its action', () => {
  const s = setup({ monster: { q: 0, r: -1, facing: 1, hp: 100 } }, { ember: [-2, 2, 5], rime: [0, 2, 4] });
  E.hero(s, 'rime').window = [0, 3];
  go(s);
  const res = E.resolveRound(s);
  assert.ok(res.frames.some((f) => f.crossings.some((c) => c.steam && c.stun)));
  assert.deepEqual(res.monsterEvents, [{ type: 'stunned' }]);
  assert.equal(res.state.heroes.every((h) => h.hp === h.maxHp), true);
  assert.equal(res.state.monster.stunned, false); // stun is spent
});

test('monster turns to its last hitter, moves toward nearest hero, hits the hex in front', () => {
  // Monster at (0,-1) hit by ember (0,3) (beam up column q=0). Nearest hero ember at dist 4 -> moves to (0,0).
  const s0 = setup({ monster: { q: 0, r: -1, facing: 1, hp: 100 } }, { ember: [0, 3, 4], rime: [-3, 3, 5], ash: [-2, 3, 5] });
  mute(s0, 'rime', 'ash');
  const s = go(s0);
  const res = E.resolveRound(s);
  const m = res.state.monster;
  assert.equal(m.lastHitBy, 'ember');
  assert.deepEqual([m.q, m.r], [0, 0]);
  assert.equal(m.facing, E.dirToward({ q: 0, r: 0 }, { q: 0, r: 3 }));
  // Put a hero directly in front after the move: monster at (0,1) faces south-ish toward ember at (0,2)? attack.
  const s2 = go(setup({ monster: { q: 0, r: 0, facing: 1, hp: 100 } }, { ember: [-1, 2, 4], rime: [-3, 3, 5], ash: [-2, 3, 5] }));
  s2.monster.lastHitBy = 'ember';
  E.hero(s2, 'ember').window = [0, 0]; // no beams
  E.hero(s2, 'rime').window = [0, 0];
  E.hero(s2, 'ash').window = [0, 0];
  // ember at (-1,2): from (0,0) dist 2 -> moves to (-1,1)?? or (0,1); either way faces ember: front hex holds ember when adjacent in line.
  const r2 = E.resolveRound(s2);
  const att = r2.monsterEvents.find((e) => e.type === 'attack');
  assert.ok(att, 'monster attacked');
  assert.equal(att.heroId, 'ember');
  assert.equal(E.hero(r2.state, 'ember').hp, 0);
  assert.equal(E.hero(r2.state, 'ember').alive, false);
});

test('win when monster dies; lose when rounds run out or heroes die', () => {
  const w = go(setup({ monster: { q: 0, r: -1, facing: 1, hp: 3 } }, { ember: [0, 3, 4] }));
  assert.equal(E.resolveRound(w).state.phase, 'won');
  const l = go(setup({ monster: { q: 3, r: -3, hp: 100 } }, {}));
  let st = l;
  for (let i = 0; i < 3; i++) { assert.equal(st.phase, 'aim'); st = E.resolveRound(st).state; }
  assert.equal(st.phase, 'lost');
  assert.match(st.result, /rounds/);
});
