const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/engine.js');
const BASE = require('../src/rules.js');

// Deterministic setup: perfect accuracy unless a test opts in, units placed where the test wants them.
function setup({ hero = [0, 3], enemy = [0, -3], accuracy = 0, rules = {} } = {}) {
  const r = JSON.parse(JSON.stringify(BASE));
  for (const a of Object.values(r.hero.attacks)) a.accuracy = accuracy;
  for (const a of Object.values(r.enemy.attacks)) a.accuracy = accuracy;
  Object.assign(r, rules);
  const s = E.newGame(r, 7);
  [s.hero.q, s.hero.r] = hero; [s.enemy.q, s.enemy.r] = enemy;
  s.hero.facing = E.angleToward(s.hero, s.enemy); s.enemy.facing = E.angleToward(s.enemy, s.hero);
  s.enemyPlan = [null, null, null];                       // the enemy idles unless a test says otherwise
  return s;
}
const plan = (s, ...acts) => acts.forEach((a, i) => assert.ok(E.setSlot(s, i, a), `slot ${i}`));
const MOVE = (dir) => ({ type: 'move', dir }), SHOT = { type: 'shot' }, BEAM = { type: 'beam' };

test('hex helpers', () => {
  assert.equal(E.dist({ q: 0, r: 0 }, { q: 2, r: -2 }), 2);
  assert.equal(E.dist({ q: -3, r: 3 }, { q: 3, r: -3 }), 6);
  assert.equal(E.dirBetween({ q: 0, r: 0 }, { q: 1, r: -1 }), 5);
  assert.equal(E.angDiff(0, 300), 60);
  assert.equal(E.angDiff(60, 240), 180);
  assert.equal(E.allHexes(BASE).length, 37);
  assert.deepEqual(E.hexFromPixel(E.toPixel(2, -1).x, E.toPixel(2, -1).y), { q: 2, r: -1 });
});

test('new game: one hero, one enemy, three empty slots, facing each other', () => {
  const s = E.newGame(BASE, 1);
  assert.equal(s.phase, 'plan');
  assert.deepEqual(s.plan, [null, null, null]);
  assert.equal(s.enemyPlan.length, 3);
  assert.equal(s.enemyTarget, 'hero');
  assert.ok(E.angDiff(s.hero.facing, E.angleToward(s.hero, s.enemy)) < 1e-9 && E.angDiff(s.enemy.facing, E.angleToward(s.enemy, s.hero)) < 1e-9);
});

test('planning: moves step to neighbours, projection follows, edits revalidate later steps', () => {
  const s = setup();
  assert.equal(E.legalMoves(s, 0).length, 3);                       // a bottom-edge hex has three neighbours
  assert.ok(!E.setSlot(s, 0, MOVE(1)));                             // off the board
  plan(s, MOVE(4), MOVE(1), BEAM);
  assert.deepEqual(E.projection(s), [{ q: 0, r: 2 }, { q: 0, r: 3 }, { q: 0, r: 3 }]);
  E.setSlot(s, 0, MOVE(3));                                         // (-1,3): the planned south step is now off the board
  assert.equal(s.plan[1], null);
  assert.ok(!E.canPlan(s, 3, BEAM) && !E.canPlan(s, 0, { type: 'lob' }));
  E.setSlot(s, 0, null);
  assert.equal(s.plan[0], null);
});

test('cannot plan a step onto the enemy', () => {
  const s = setup({ hero: [0, -2], enemy: [0, -3] });
  assert.ok(!E.legalMoves(s, 0).some((m) => m.q === 0 && m.r === -3));
});

test('a shot hits the first unit on its line', () => {
  const s = setup();
  plan(s, SHOT);
  const res = E.resolveRound(s), a = res.frames[0].attacks[0];
  assert.equal(a.hit, 'enemy');
  assert.equal(res.state.enemy.hp, BASE.enemy.hp - BASE.hero.attacks.shot.damage * (a.behind ? 2 : 1));
  assert.equal(E.castRay(s, s.hero, 0, null), null);                // pointing away: nothing
  assert.equal(E.castRay(s, s.hero, E.angleToward(s.hero, s.enemy), null).unit, s.enemy);
});

test('a beam hits once per slot it is on, for as many slots in a row as planned', () => {
  const s = setup();
  plan(s, BEAM, BEAM, BEAM);
  const res = E.resolveRound(s);
  assert.equal(res.frames.length, 3);
  assert.ok(res.frames.every((f) => f.attacks[0].hit === 'enemy'));
  assert.equal(res.state.enemy.hp, BASE.enemy.hp - 3 * BASE.hero.attacks.beam.damage * (res.frames[0].attacks[0].behind ? 2 : 1));
});

test('range limits an attack; unlimited by default', () => {
  const s = setup({ rules: {} });
  s.rules.hero.attacks.shot.range = 5;
  plan(s, SHOT);
  assert.equal(E.resolveRound(s).frames[0].attacks[0].hit, null);   // 6 hexes away
  s.rules.hero.attacks.shot.range = 6;
  assert.equal(E.resolveRound(s).frames[0].attacks[0].hit, 'enemy');
  assert.equal(BASE.hero.attacks.shot.range, null);
});

test('moves resolve before attacks: stepping out of the line dodges', () => {
  const s = setup();
  s.enemyPlan = [{ type: 'beam', target: 'hero' }, null, null];
  plan(s, MOVE(3));                                                  // sidestep west, off the enemy's line
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [-1, 3]);
  assert.equal(res.frames[0].attacks[0].hit, null);
  assert.equal(res.state.hero.hp, BASE.hero.hp);
  // standing still takes the hit
  const t = setup(); t.enemyPlan = [{ type: 'beam', target: 'hero' }, null, null];
  assert.equal(E.resolveRound(t).frames[0].attacks[0].hit, 'hero');
});

test('hero and enemy act at the same time: both can hit in one slot', () => {
  const s = setup();
  s.enemyPlan = [{ type: 'beam', target: 'hero' }, null, null];
  plan(s, SHOT);
  const res = E.resolveRound(s);
  assert.ok(res.state.hero.hp < BASE.hero.hp && res.state.enemy.hp < BASE.enemy.hp);
});

test('attacks track the target between slots: each slot aims where the target stood at its start', () => {
  const s = setup();
  s.enemyPlan = [{ type: 'move', dir: 0 }, { type: 'move', dir: 0 }, { type: 'move', dir: 0 }];
  plan(s, BEAM, BEAM, BEAM);
  const res = E.resolveRound(s);
  res.frames.forEach((f) => {
    const a = f.attacks[0], from = f.start.hero, foe = f.start.enemy;
    assert.ok(E.angDiff(a.angle, E.angleToward(from, foe)) < 1e-6);
  });
  assert.notEqual(res.frames[0].attacks[0].angle, res.frames[2].attacks[0].angle);
});

test('accuracy cone: the angle is within the cone, drawn once per slot, and replays from the seed', () => {
  const s = setup({ accuracy: 30 });
  plan(s, BEAM, BEAM, BEAM);
  const a = E.resolveRound(s), b = E.resolveRound(s);
  assert.deepEqual(a.frames.map((f) => f.attacks[0].angle), b.frames.map((f) => f.attacks[0].angle));
  const seen = new Set();
  for (let seed = 1; seed < 60; seed++) {
    const t = E.clone(s); t.rng = seed;
    for (const f of E.resolveRound(t).frames) {
      const at = f.attacks[0];
      assert.ok(E.angDiff(at.angle, at.aim) <= 15 + 1e-9);
      seen.add(Math.round(E.angDiff(at.angle, at.aim)));
    }
  }
  assert.ok(seen.size > 5, 'offsets vary');
  assert.ok(new Set(a.frames.map((f) => f.attacks[0].angle)).size > 1, 'each slot is drawn separately');
});

test('a wide cone misses sometimes at long range, a narrow one does not', () => {
  const hits = (acc) => {
    let n = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const s = setup({ accuracy: acc }); s.rng = seed; plan(s, SHOT);
      if (E.resolveRound(s).frames[0].attacks[0].hit) n++;
    }
    return n;
  };
  assert.equal(hits(0), 80);
  assert.equal(hits(6), 80);
  assert.ok(hits(60) < 60);
});

test('hits from behind do double damage', () => {
  const front = setup({ hero: [0, 2], enemy: [0, 0] });
  front.enemy.facing = 60;                                           // looking back down at the hero
  plan(front, SHOT);
  assert.equal(E.resolveRound(front).state.enemy.hp, BASE.enemy.hp - 2);
  const back = setup({ hero: [0, 2], enemy: [0, 0] });
  back.enemy.facing = 240;                                           // looking away, the shot travels the way it faces
  plan(back, SHOT);
  const res = E.resolveRound(back);
  assert.equal(res.frames[0].attacks[0].behind, true);
  assert.equal(res.state.enemy.hp, BASE.enemy.hp - 4);
});

test('units face their move direction, and their target after attacking', () => {
  const s = setup();
  plan(s, MOVE(3), SHOT);
  const res = E.resolveRound(s);
  assert.equal(res.frames[0].end.hero.facing, 180);
  assert.ok(E.angDiff(res.frames[1].end.hero.facing, E.angleToward(res.frames[1].end.hero, res.frames[1].end.enemy)) < 1e-6);
});

test('retreating turns your back: the enemy beam on a moving-away hero is a back hit', () => {
  const s = setup({ hero: [0, 0], enemy: [0, -2] });
  s.enemyPlan = [null, { type: 'beam', target: 'hero' }, null];
  plan(s, MOVE(1), null);                                            // step south-east... slot 1 idle, facing 60 deg
  s.enemy.q = 0; s.enemy.r = -2;
  const res = E.resolveRound(s);
  assert.equal(res.frames[1].attacks[0].by, 'enemy');
  // the enemy's beam travels roughly south; the hero faces 60 deg (south-east), within 60 of it
  assert.equal(res.frames[1].attacks[0].behind, true);
});

test('blocked moves: two units stepping into one hex both stay put', () => {
  const s = setup({ hero: [0, 1], enemy: [0, -1] });
  s.enemyPlan = [{ type: 'move', dir: 1 }, null, null];
  s.plan[0] = MOVE(4);
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r, res.state.enemy.q, res.state.enemy.r], [0, 1, 0, -1]);
  assert.ok(res.frames[0].moves.every((m) => m.blocked));
});

test('blocked moves: cannot step onto a unit that stays, or swap places', () => {
  const a = setup({ hero: [0, 1], enemy: [0, 0] });
  a.plan[0] = MOVE(4);
  assert.deepEqual([E.resolveRound(a).state.hero.q, E.resolveRound(a).state.hero.r], [0, 1]);
  const b = setup({ hero: [0, 1], enemy: [0, 0] });
  b.plan[0] = MOVE(4); b.enemyPlan = [{ type: 'move', dir: 1 }, null, null];
  const r = E.resolveRound(b).state;
  assert.deepEqual([r.hero.r, r.enemy.r], [1, 0]);
});

test('the hero keeps its position between rounds, and the next round starts fresh', () => {
  const s = setup();
  plan(s, MOVE(4), MOVE(4), MOVE(4));
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [0, 0]);
  assert.equal(res.state.round, 2);
  assert.equal(res.state.phase, 'plan');
  assert.deepEqual(res.state.plan, [null, null, null]);
  assert.equal(E.projection(res.state)[0].r, 0);
});

test('resolveRound does not touch its input', () => {
  const s = setup(); plan(s, BEAM, BEAM, BEAM);
  const copy = JSON.stringify(s);
  E.resolveRound(s);
  assert.equal(JSON.stringify(s), copy);
});

test('win when the enemy dies (round stops there); lose when the hero dies; no round limit', () => {
  const w = setup(); w.enemy.hp = 2; plan(w, SHOT, SHOT, SHOT);
  const win = E.resolveRound(w);
  assert.equal(win.state.phase, 'won'); assert.equal(win.frames.length, 1);
  const l = setup(); l.hero.hp = 3; l.enemyPlan = [{ type: 'beam', target: 'hero' }, null, null];
  const loss = E.resolveRound(l);
  assert.equal(loss.state.phase, 'lost'); assert.equal(loss.state.hero.alive, false);
  const long = setup(); long.round = 99;
  assert.equal(E.resolveRound(long).state.phase, 'plan');
});

test('enemy AI: three slots of moves and beams, hidden from the state beyond its target', () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = E.newGame(BASE, seed);
    assert.equal(s.enemyPlan.length, 3);
    assert.ok(s.enemyPlan.every((a) => a.type === 'beam' || (a.type === 'move' && a.dir >= 0 && a.dir < 6)));
    assert.equal(s.enemyTarget, 'hero');
  }
});

test('enemy AI: close moves toward the hero then beams; flank heads for the hero\'s side; beam stays put', () => {
  const rules = (w) => { const r = JSON.parse(JSON.stringify(BASE)); r.enemy.ai.far = r.enemy.ai.near = w; return r; };
  const close = E.newGame(rules({ close: 1, flank: 0, beam: 0 }), 3);
  assert.ok(close.enemyPlan.every((a) => a.type === 'move'));
  const stay = E.newGame(rules({ close: 0, flank: 0, beam: 1 }), 3);
  assert.ok(stay.enemyPlan.every((a) => a.type === 'beam'));
  const flank = E.newGame(rules({ close: 0, flank: 1, beam: 0 }), 3);
  const end = E.clone(flank); end.hero = flank.hero;
  let p = { q: flank.enemy.q, r: flank.enemy.r };
  flank.enemyPlan.forEach((a) => { if (a.type === 'move') p = E.neighbor(p, a.dir); });
  assert.ok(E.dist(p, flank.hero) < E.dist(flank.enemy, flank.hero));
  // adjacent enemy that closes just beams
  const near = E.newGame(rules({ close: 1, flank: 0, beam: 0 }), 3);
  near.enemy.q = 0; near.enemy.r = 2; E.planEnemy(near);
  assert.ok(near.enemyPlan.every((a) => a.type === 'beam'));
});

test('a full game against the AI always ends one way or the other', () => {
  for (let seed = 1; seed <= 20; seed++) {
    let s = E.newGame(BASE, seed), rounds = 0;
    while (s.phase === 'plan' && rounds++ < 60) { E.setSlot(s, 0, SHOT); E.setSlot(s, 1, BEAM); E.setSlot(s, 2, BEAM); s = E.resolveRound(s).state; }
    assert.ok(s.phase === 'won' || s.phase === 'lost', `seed ${seed} finished`);
  }
});
