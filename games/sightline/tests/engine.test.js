const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/engine.js');
const BASE = require('../src/rules.js');

// Deterministic setup: perfect accuracy unless a test opts in, units placed where the test wants them, the enemy idle
// (an empty plan = Wait all round) unless a test gives it a plan.
function setup({ hero = [0, 3], enemy = [0, -3], accuracy = 0, rules = {} } = {}) {
  const r = JSON.parse(JSON.stringify(BASE));
  for (const a of Object.values(r.hero.attacks)) a.accuracy = accuracy;
  for (const a of Object.values(r.enemy.attacks)) a.accuracy = accuracy;
  Object.assign(r, rules);
  const s = E.newGame(r, 7);
  s.phase = 'plan';
  [s.hero.q, s.hero.r] = hero; [s.enemy.q, s.enemy.r] = enemy;
  s.hero.facing = E.angleToward(s.hero, s.enemy); s.enemy.facing = E.angleToward(s.enemy, s.hero);
  s.plan = []; s.enemyPlan = [];
  return s;
}
const plan = (s, ...acts) => acts.forEach((a, i) => assert.ok(E.addAction(s, a), `action ${i}`));
const MOVE = (dir) => ({ type: 'move', dir }), SHOT = { type: 'shot' }, BEAM = { type: 'beam' };
const EBEAM = { type: 'beam', target: 'hero' }, EMOVE = (dir) => ({ type: 'move', dir });

test('hex helpers', () => {
  assert.equal(E.dist({ q: 0, r: 0 }, { q: 2, r: -2 }), 2);
  assert.equal(E.dist({ q: -3, r: 3 }, { q: 3, r: -3 }), 6);
  assert.equal(E.dirBetween({ q: 0, r: 0 }, { q: 1, r: -1 }), 5);
  assert.equal(E.angDiff(0, 300), 60);
  assert.equal(E.angDiff(60, 240), 180);
  assert.equal(E.allHexes(BASE).length, 37);
  assert.deepEqual(E.hexFromPixel(E.toPixel(2, -1).x, E.toPixel(2, -1).y), { q: 2, r: -1 });
});

test('new game: one hero, one enemy, an empty plan, facing each other', () => {
  const s = E.newGame(BASE, 1);
  assert.equal(s.phase, 'place');
  assert.deepEqual(s.plan, []);
  assert.ok(s.enemyPlan.length > 0);
  assert.equal(s.enemyTarget, 'hero');
  assert.ok(E.angDiff(s.hero.facing, E.angleToward(s.hero, s.enemy)) < 1e-9 && E.angDiff(s.enemy.facing, E.angleToward(s.enemy, s.hero)) < 1e-9);
});

/* ---- the time budget ---- */
test('costs: a 60-tick round; move 20, shot 10, beam 30 (a third, a sixth, a half)', () => {
  assert.equal(E.ticksPerRound(BASE), 60);
  assert.deepEqual(BASE.costs, { move: 20, shot: 10, beam: 30 });
  assert.equal(E.cost(BASE, 'hero', 'move'), 20);
  assert.equal(E.cost(BASE, 'hero', 'shot'), 10);
  assert.equal(E.cost(BASE, 'enemy', 'beam'), 30);
  assert.equal(BASE.roundMs / BASE.roundTicks, 50);                 // 3 seconds of replay as before
  const r = JSON.parse(JSON.stringify(BASE)); r.hero.costs = { shot: 5 };   // a unit can override one cost
  assert.equal(E.cost(r, 'hero', 'shot'), 5);
  assert.equal(E.cost(r, 'hero', 'beam'), 30);
});

/* ---- stats and builds ---- */
const withStats = (dex, int) => { const r = JSON.parse(JSON.stringify(BASE)); r.hero.dex = dex; r.hero.int = int; return r; };
test('stat-adjusted costs: dexterity shortens physical actions, intelligence shortens spells', () => {
  assert.deepEqual(BASE.kinds, { move: 'physical', shot: 'physical', beam: 'spell' });
  const r = withStats(16, 6);                                       // factor 0.7 for dex 16, 1.2 for int 6
  assert.deepEqual(['move', 'shot', 'beam'].map((t) => E.cost(r, 'hero', t)), [14, 7, 36]);
  const m = withStats(6, 16);
  assert.deepEqual(['move', 'shot', 'beam'].map((t) => E.cost(m, 'hero', t)), [24, 12, 21]);
  assert.deepEqual(['move', 'shot', 'beam'].map((t) => E.cost(BASE, 'enemy', t)), [20, 10, 30]);   // enemy: fixed stat line
});
test('cost floor: never below half the base cost', () => {
  const r = withStats(40, 40);
  assert.deepEqual(['move', 'shot', 'beam'].map((t) => E.cost(r, 'hero', t)), [10, 5, 15]);
  assert.equal(E.cost(withStats(10, 10), 'hero', 'move'), 20);
});
test('choosing a build before placement sets stats and the plan budget uses the new costs', () => {
  const s = E.newGame(BASE, 3);
  assert.ok(E.setBuild(s, 'mage'));
  assert.equal(s.rules.hero.int, 16); assert.equal(E.cost(s.rules, 'hero', 'beam'), 21);
  assert.ok(E.setBuild(s, 'ranger'));
  assert.equal(E.cost(s.rules, 'hero', 'move'), 14);
  assert.ok(!E.setBuild(s, 'bard'));
  E.startPlanning(s);
  assert.ok(!E.setBuild(s, 'mage'));                                // locked once planning starts
  assert.ok(E.addAction(s, { type: 'move', dir: 4 }));
  assert.equal(E.remaining(s), 60 - 14);
  assert.deepEqual(E.schedule(s.rules, 'hero', s.plan).map((x) => x.cost), [14]);
  assert.equal(E.newGame(BASE, 3, 'mage').rules.hero.dex, 6);
  assert.equal(BASE.hero.beam, undefined);
});

test('planning fills a budget: actions are added in order and use up time', () => {
  const s = setup();
  assert.equal(E.remaining(s), 60);
  plan(s, MOVE(4), SHOT, BEAM);                                     // 20 + 10 + 30
  assert.equal(E.used(s.rules, 'hero', s.plan), 60);
  assert.equal(E.remaining(s), 0);
  assert.deepEqual(E.schedule(s.rules, 'hero', s.plan).map((x) => [x.start, x.cost]), [[0, 20], [20, 10], [30, 30]]);
});

test('an action that would overflow the round cannot be added', () => {
  const s = setup();
  plan(s, BEAM, BEAM);                                              // 60 used
  assert.ok(!E.canAdd(s, SHOT) && !E.addAction(s, SHOT) && !E.addAction(s, BEAM) && !E.addAction(s, MOVE(4)));
  assert.equal(s.plan.length, 2);
  const t = setup();
  plan(t, BEAM, MOVE(4));                                           // 50 used, 10 left
  assert.ok(!E.canAdd(t, BEAM) && !E.canAdd(t, MOVE(4)));
  assert.ok(E.canAdd(t, SHOT));
  plan(t, SHOT);
  assert.equal(E.remaining(t), 0);
  assert.ok(!E.canAdd(t, SHOT));
});

test('planning: steps go to neighbours, the projection follows, undo and removal revalidate later steps', () => {
  const s = setup();
  assert.equal(E.legalMoves(s).length, 3);                          // a bottom-edge hex has three neighbours
  assert.ok(!E.addAction(s, MOVE(1)));                              // off the board
  plan(s, MOVE(4), MOVE(1), SHOT);
  assert.deepEqual(E.projection(s), [{ q: 0, r: 2 }, { q: 0, r: 3 }, { q: 0, r: 3 }]);
  assert.deepEqual(E.legalMoves(s).length, 3);
  assert.ok(!E.canAdd(s, { type: 'lob' }) && !E.canAdd(s, MOVE(7)));
  E.removeAction(s, 0);                                             // the south step is now off the board: dropped
  assert.deepEqual(s.plan, [{ type: "shot", target: "enemy" }]);
  assert.ok(E.undo(s));
  assert.deepEqual(s.plan, []);
  assert.ok(!E.undo(s));
  plan(s, SHOT, SHOT);
  assert.ok(E.clearPlan(s));
  assert.equal(E.remaining(s), 60);
});

test('cannot plan a step onto the enemy, or plan before the round starts', () => {
  const s = setup({ hero: [0, -2], enemy: [0, -3] });
  assert.ok(!E.legalMoves(s).some((m) => m.q === 0 && m.r === -3));
  const p = E.newGame(BASE, 1);                                     // still placing
  assert.ok(!E.canAdd(p, SHOT));
});

test('Wait: unused time at the end leaves the hero standing still', () => {
  const s = setup({ hero: [0, 0], enemy: [0, -3] });
  plan(s, MOVE(0));                                                 // 20 used, 40 of Wait
  const res = E.resolveRound(s);
  assert.equal(res.frames.length, 60);
  assert.deepEqual(res.frames.map((f) => f.act.hero).filter((a, i) => i >= 20), Array(40).fill(-1));
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [1, 0]);
  assert.ok(res.frames.slice(1).every((f) => f.moves.length === 0 && f.attacks.length === 0));
  const empty = E.resolveRound(setup());                            // nothing planned: all Wait, nothing happens
  assert.equal(empty.frames.length, 60);
  assert.equal(empty.state.hero.hp, BASE.hero.hp);
});

test('nothing carries over: the next round starts with an empty plan and a full budget', () => {
  const s = setup();
  plan(s, SHOT, SHOT);
  const next = E.resolveRound(s).state;
  assert.equal(next.round, 2);
  assert.deepEqual(next.plan, []);
  assert.equal(E.remaining(next), 60);
  assert.equal(E.used(next.rules, 'enemy', next.enemyPlan) <= 60, true);
});

/* ---- resolution ---- */
test('actions take effect at their start tick: a move lands at its start, a shot fires at its start', () => {
  const s = setup({ hero: [0, 0], enemy: [0, -3] });
  plan(s, SHOT, MOVE(0), SHOT, MOVE(0));                            // starts 0, 10, 30, 40
  const res = E.resolveRound(s);
  assert.deepEqual(res.frames.filter((f) => f.moves.some((m) => m.id === 'hero')).map((f) => f.tick), [10, 40]);
  assert.deepEqual(res.frames.filter((f) => f.attacks.length).map((f) => f.tick), [0, 30]);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [2, 0]);
});

test('a beam covers its whole span (30 ticks), damage split across them', () => {
  const s = setup();
  plan(s, SHOT, BEAM);                                              // the beam runs ticks 10..39
  const res = E.resolveRound(s);
  const beamTicks = res.frames.filter((f) => f.attacks.some((a) => a.type === 'beam')).map((f) => f.tick);
  assert.deepEqual(beamTicks, Array.from({ length: 30 }, (_, i) => 10 + i));
  assert.equal(res.frames[39].attacks[0].last, true);
  assert.equal(res.frames[38].attacks[0].last, false);
  const beamHits = res.frames.reduce((n, f) => n + f.attacks.filter((a) => a.type === 'beam' && a.hit === 'enemy').length, 0);
  assert.equal(beamHits, 30);
  const mult = res.frames[10].attacks[0].behind ? 2 : 1;            // nobody faces away, so none
  assert.equal(mult, 1);
  assert.ok(Math.abs((BASE.enemy.hp - res.state.enemy.hp) - (BASE.hero.attacks.shot.damage + BASE.hero.attacks.beam.damage)) < 1e-4);
  assert.ok(BASE.hero.attacks.beam.accuracy < BASE.hero.attacks.shot.accuracy);   // narrower than a shot
});

test('timing between the two lanes: both sides run on the same ticks', () => {
  const s = setup({ hero: [0, 3], enemy: [0, -3] });
  plan(s, MOVE(3), SHOT, SHOT);                                     // hero: move @0, shot @20, shot @30
  s.enemyPlan = [EBEAM, EMOVE(0)];                                  // enemy: beam 0..29, move @30
  const res = E.resolveRound(s);
  assert.deepEqual(res.frames.map((f) => f.act.hero).filter((a, i) => [0, 19, 20, 29, 30, 39, 40].includes(i)), [0, 0, 1, 1, 2, 2, -1]);
  assert.deepEqual(res.frames.map((f) => f.act.enemy).filter((a, i) => [0, 29, 30, 49, 50, 59].includes(i)), [0, 0, 1, 1, -1, -1]);
  assert.deepEqual(res.frames.filter((f) => f.moves.some((m) => m.id === 'enemy')).map((f) => f.tick), [30]);
  assert.deepEqual(res.frames.filter((f) => f.attacks.some((a) => a.by === 'hero')).map((f) => f.tick), [20, 30]);
  assert.equal(res.frames.filter((f) => f.attacks.some((a) => a.by === 'enemy')).length, 30);
});

test('within a tick, moves resolve before attacks: stepping out of the line dodges', () => {
  const s = setup();
  s.enemyPlan = [EBEAM];
  plan(s, MOVE(3));                                                 // sidestep west on tick 0, with the beam's first tick
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [-1, 3]);
  assert.equal(res.frames[0].attacks[0].hit, null);                 // aim locked at (0,3), but the hero left it
  const t = setup(); t.enemyPlan = [EBEAM];                         // standing still takes the hit
  assert.equal(E.resolveRound(t).frames[0].attacks[0].hit, 'hero');
});

test('a shot is dodged only by a step on its own tick; a step before it is seen and followed', () => {
  const rules = JSON.parse(JSON.stringify(BASE)); rules.enemy.attacks.shot = { damage: 3, accuracy: 0, range: null };
  const s = setup({ rules }); s.enemyPlan = [{ type: 'shot', target: 'hero' }, { type: 'shot', target: 'hero' }];   // fires at 0 and 10
  plan(s, MOVE(3));                                                 // steps at tick 0, beating the first shot
  const f = E.resolveRound(s).frames;
  assert.equal(f[0].attacks[0].hit, null);
  assert.equal(f[10].attacks[0].hit, 'hero');                       // aimed at the hero's new hex
});

test('a hero step partway through dodges the rest of a beam locked on its old spot, and the next action re-aims', () => {
  const s = setup(); s.enemyPlan = [EBEAM, EBEAM];                  // beams 0..29 and 30..59
  plan(s, SHOT, SHOT, MOVE(3));                                     // the hero steps aside at tick 20
  const f = E.resolveRound(s).frames, hit = (t) => f[t].attacks.find((a) => a.by === 'enemy').hit;
  assert.equal(hit(19), 'hero'); assert.equal(hit(20), null); assert.equal(hit(29), null);
  assert.equal(hit(30), 'hero');                                    // the second beam re-aims at the new hex
});

test('a hero and an enemy act at the same time: both can hit in one tick', () => {
  const s = setup();
  s.enemyPlan = [EBEAM];
  plan(s, SHOT);
  const res = E.resolveRound(s);
  assert.ok(res.state.hero.hp < BASE.hero.hp && res.state.enemy.hp < BASE.enemy.hp);
  assert.ok(res.frames[0].attacks.length === 2);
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

test('range limits an attack; unlimited by default', () => {
  const s = setup();
  s.rules.hero.attacks.shot.range = 5;
  plan(s, SHOT);
  assert.equal(E.resolveRound(s).frames[0].attacks[0].hit, null);   // 6 hexes away
  s.rules.hero.attacks.shot.range = 6;
  assert.equal(E.resolveRound(s).frames[0].attacks[0].hit, 'enemy');
  assert.equal(BASE.hero.attacks.shot.range, null);
});

test('attacks track the target between actions: each re-aims where the target stood when it started', () => {
  const s = setup();
  s.enemyPlan = [EMOVE(0), EMOVE(0), EMOVE(0)];
  plan(s, SHOT, SHOT, SHOT, SHOT, SHOT, SHOT);
  const res = E.resolveRound(s);
  res.frames.filter((f) => f.attacks.length).forEach((f) => {
    const a = f.attacks[0];
    assert.ok(E.angDiff(a.angle, E.angleToward(f.start.hero, f.start.enemy)) < 1e-6);
  });
  const angles = res.frames.filter((f) => f.attacks.length).map((f) => f.attacks[0].angle);
  assert.notEqual(angles[0], angles[5]);
});

test('accuracy cone: the angle is within the cone, drawn once per action, and replays from the seed', () => {
  const s = setup({ accuracy: 30 });
  plan(s, BEAM, BEAM);
  const a = E.resolveRound(s), b = E.resolveRound(s);
  assert.deepEqual(a.frames.map((f) => f.attacks[0].angle), b.frames.map((f) => f.attacks[0].angle));
  assert.equal(new Set(a.frames.map((f) => f.attacks[0].angle)).size, 2, 'one angle per beam');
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
  assert.ok(E.angDiff(res.frames[20].end.hero.facing, E.angleToward(res.frames[20].end.hero, res.frames[20].end.enemy)) < 1e-6);
});

test('retreating turns your back: the enemy beam on a moving-away hero is a back hit', () => {
  const s = setup({ hero: [0, 0], enemy: [0, -2] });
  s.enemyPlan = [{ type: 'move', dir: 3 }, EBEAM];                  // beam from tick 20
  plan(s, MOVE(1));                                                  // south-east: facing 60 degrees
  s.enemy.q = 0; s.enemy.r = -2;
  const res = E.resolveRound(s);
  assert.equal(res.frames[20].attacks[0].by, 'enemy');
  assert.equal(res.frames[20].attacks[0].behind, true);
});

test('blocked moves: two units stepping into one hex both stay put', () => {
  const s = setup({ hero: [0, 1], enemy: [0, -1] });
  s.enemyPlan = [EMOVE(1)];
  s.plan = [MOVE(4)];
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r, res.state.enemy.q, res.state.enemy.r], [0, 1, 0, -1]);
  assert.ok(res.frames[0].moves.every((m) => m.blocked));
});

test('blocked moves: cannot step onto a unit that stays, or swap places', () => {
  const a = setup({ hero: [0, 1], enemy: [0, 0] });
  a.plan = [MOVE(4)];
  assert.deepEqual([E.resolveRound(a).state.hero.q, E.resolveRound(a).state.hero.r], [0, 1]);
  const b = setup({ hero: [0, 1], enemy: [0, 0] });
  b.plan = [MOVE(4)]; b.enemyPlan = [EMOVE(1)];
  const r = E.resolveRound(b).state;
  assert.deepEqual([r.hero.r, r.enemy.r], [1, 0]);
});

test('the hero keeps its position between rounds', () => {
  const s = setup();
  plan(s, MOVE(4), MOVE(4), MOVE(4));
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [0, 0]);
  assert.equal(res.state.phase, 'plan');
  assert.equal(E.projection(res.state).length, 0);
  assert.deepEqual(E.posBefore(res.state, 0), { q: 0, r: 0 });
});

test('resolveRound does not touch its input', () => {
  const s = setup(); plan(s, BEAM, BEAM);
  const copy = JSON.stringify(s);
  E.resolveRound(s);
  assert.equal(JSON.stringify(s), copy);
});

test('win when the enemy dies (round stops there); lose when the hero dies; no round limit', () => {
  const w = setup(); w.enemy.hp = 2; plan(w, SHOT, SHOT);
  const win = E.resolveRound(w);
  assert.equal(win.state.phase, 'won'); assert.equal(win.frames.length, 1);
  const l = setup(); l.hero.hp = 3; l.enemyPlan = [EBEAM];
  const loss = E.resolveRound(l);
  assert.equal(loss.state.phase, 'lost'); assert.equal(loss.state.hero.alive, false);
  assert.ok(loss.frames.length < 30);
  const long = setup(); long.round = 99;
  assert.equal(E.resolveRound(long).state.phase, 'plan');
});

/* ---- enemy ---- */
test('enemy AI: plans with the same budget and costs, hidden from the state beyond its target', () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = E.newGame(BASE, seed);
    assert.ok(s.enemyPlan.every((a) => a.type === 'beam' || (a.type === 'move' && a.dir >= 0 && a.dir < 6)));
    const u = E.used(s.rules, 'enemy', s.enemyPlan);
    assert.ok(u > 0 && u <= BASE.roundTicks, `seed ${seed} uses ${u}`);
    assert.equal(s.enemyTarget, 'hero');
    assert.ok(s.enemyPlan.filter((a) => a.type === 'move').length <= BASE.enemy.ai.maxSteps);
  }
});

test('enemy AI: close steps toward the hero then beams; flank heads for the hero\'s side; beam stays put', () => {
  const rules = (w) => { const r = JSON.parse(JSON.stringify(BASE)); r.enemy.ai.far = r.enemy.ai.near = w; r.enemy.ai.maxSteps = 3; return r; };
  const close = E.newGame(rules({ close: 1, flank: 0, beam: 0 }), 3);
  assert.deepEqual(close.enemyPlan.map((a) => a.type), ['move', 'move', 'move']);   // 3 steps use the whole round
  const stay = E.newGame(rules({ close: 0, flank: 0, beam: 1 }), 3);
  assert.deepEqual(stay.enemyPlan.map((a) => a.type), ['beam', 'beam']);
  const flank = E.newGame(rules({ close: 0, flank: 1, beam: 0 }), 3);
  let p = { q: flank.enemy.q, r: flank.enemy.r };
  flank.enemyPlan.forEach((a) => { if (a.type === 'move') p = E.neighbor(p, a.dir); });
  assert.ok(E.dist(p, flank.hero) < E.dist(flank.enemy, flank.hero));
  const near = E.newGame(rules({ close: 1, flank: 0, beam: 0 }), 3);   // adjacent: it just beams
  near.enemy.q = 0; near.enemy.r = 2; E.planEnemy(near);
  assert.deepEqual(near.enemyPlan.map((a) => a.type), ['beam', 'beam']);
  const one = JSON.parse(JSON.stringify(BASE)); one.enemy.ai.far = one.enemy.ai.near = { close: 1, flank: 0, beam: 0 };
  assert.deepEqual(E.newGame(one, 3).enemyPlan.map((a) => a.type), ['move', 'beam']);   // default: one step, then a beam
});

test('a full game against the AI always ends one way or the other', () => {
  for (let seed = 1; seed <= 20; seed++) {
    let s = E.newGame(BASE, seed), rounds = 0;
    E.startPlanning(s);
    while (s.phase === 'plan' && rounds++ < 60) { while (E.addAction(s, SHOT)); s = E.resolveRound(s).state; }
    assert.ok(s.phase === 'won' || s.phase === 'lost', `seed ${seed} finished`);
  }
});

test('placing the hero: back half only, not on the enemy; planning starts once placed', () => {
  const s = E.newGame(BASE, 4);
  assert.equal(s.phase, 'place');
  assert.ok(!E.canAdd(s, BEAM));                          // cannot plan before starting
  assert.ok(E.canPlace(s, 0, 3) && E.canPlace(s, -2, 1) && E.canPlace(s, 2, 1));
  assert.ok(!E.canPlace(s, 0, 0) && !E.canPlace(s, 0, -2) && !E.canPlace(s, 3, 3) && !E.canPlace(s, 9, 9));
  assert.equal(E.allHexes(BASE).filter((h) => E.canPlace(s, h.q, h.r)).length, 15);
  assert.ok(!E.placeHero(s, 0, -1));
  assert.ok(E.placeHero(s, -2, 2));
  assert.deepEqual([s.hero.q, s.hero.r], [-2, 2]);
  assert.ok(E.angDiff(s.hero.facing, E.angleToward(s.hero, s.enemy)) < 1e-9);
  assert.ok(E.startPlanning(s));
  assert.equal(s.phase, 'plan');
  assert.ok(!E.placeHero(s, 0, 3) && !E.startPlanning(s));
  assert.ok(E.canAdd(s, BEAM));
  assert.equal(E.resolveRound(s).state.round, 2);
});

test('balance: each build wins roughly 55-70% with its best plan, and the other plan is clearly worse', () => {
  const rate = (build, kind) => {
    let wins = 0, n = 300;
    for (let seed = 1; seed <= n; seed++) {
      let s = E.newGame(BASE, seed, build);
      E.startPlanning(s);
      for (let rounds = 0; s.phase === 'plan' && rounds < 60; rounds++) { while (E.addAction(s, { type: kind })); s = E.resolveRound(s).state; }
      if (s.phase === 'won') wins++;
    }
    return wins / n;
  };
  const r = [rate('ranger', 'shot'), rate('ranger', 'beam')], m = [rate('mage', 'beam'), rate('mage', 'shot')];
  console.log(`ranger shots ${r[0]}, beam ${r[1]}; mage beam ${m[0]}, shots ${m[1]} (npm run balance for more)`);
  assert.ok(r[0] >= 0.5 && r[0] <= 0.72 && m[0] >= 0.5 && m[0] <= 0.72);
  assert.ok(r[1] < r[0] - 0.2 && m[1] < m[0] - 0.1);
});
