const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/engine.js');
require('../src/tick.js');
const REAL = require('../src/rules.js');
// Most tests were written against the base costs (step 12, quick shot 10, beam 30...). Classic rounds now double every cost
// (rules.costScale), so the fixtures run with a scale of 1; the doubling and the balance are tested against REAL.
const BASE = JSON.parse(JSON.stringify(REAL)); BASE.costScale = 1;

// Deterministic setup: perfect accuracy unless a test opts in, units placed where the test wants them, the enemy idle
// (an empty plan = Wait all round) unless a test gives it a plan. The test hero knows every hero move.
const ALL = ['step', 'dash', 'quickShot', 'aimedShot', 'beam', 'blink', 'fireBolt'];
function setup({ hero = [0, 3], enemy = [0, -3], accuracy = 0, rules = {} } = {}) {
  const r = JSON.parse(JSON.stringify(BASE));
  for (const m of Object.values(r.moves)) if (m.cone !== undefined) m.cone = accuracy;
  r.hero.set = ALL.slice();
  r.moves.step.base = 20; r.moves.blink.base = 20;               // fixture keeps the round old numbers (a third of the round); real costs are tested separately
  Object.assign(r, rules);
  const s = E.newGame(r, 7);
  s.phase = 'plan';
  [s.hero.q, s.hero.r] = hero; [s.enemy.q, s.enemy.r] = enemy;
  s.hero.facing = E.angleToward(s.hero, s.enemy); s.enemy.facing = E.angleToward(s.enemy, s.hero);
  s.plan = []; s.enemyPlan = [];
  return s;
}
const plan = (s, ...acts) => acts.forEach((a, i) => assert.ok(E.addAction(s, a), `action ${i}`));
const MOVE = (dir) => ({ type: 'step', dir }), DASH = (dir) => ({ type: 'dash', dir }), BLINK = (q, r) => ({ type: 'blink', by: { q, r } });
const SHOT = { type: 'quickShot' }, AIMED = { type: 'aimedShot' }, BEAM = { type: 'beam' }, BOLT = { type: 'fireBolt' };
const EBEAM = { type: 'foeBeam', target: 'hero' }, EMOVE = (dir) => ({ type: 'step', dir }), ECLAW = { type: 'claw', target: 'hero' };
const enemyAct = (a) => (a.dir === undefined ? a : { type: a.type, by: { q: E.DIRS[a.dir][0] * (BASE.moves[a.type].reach || 1), r: E.DIRS[a.dir][1] * (BASE.moves[a.type].reach || 1) } });
const ePlan = (s, ...acts) => { s.enemyPlan = acts.map(enemyAct); };
const hp = (s, id) => s.rules[id].hp;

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

/* ---- move sets ---- */
test('move sets load from rules: every build and the enemy name moves that exist, each with a cost kind', () => {
  const sets = [...Object.values(BASE.builds).map((b) => b.set), BASE.enemy.set, BASE.enemy2.set, BASE.hero.set];
  for (const set of sets) for (const m of set) {
    const d = BASE.moves[m];
    assert.ok(d, `move ${m} is defined`);
    assert.ok(d.base > 0 && d.name && ['physical', 'spell'].includes(d.kind) && ['move', 'shot', 'beam', 'bolt', 'sweep', 'guard'].includes(d.effect), m);
    if (d.effect !== 'move' && d.effect !== 'guard') assert.ok(d.damage > 0 && d.cone >= 0 && (d.range === null || d.range > 0), m);
  }
  assert.deepEqual(BASE.builds.ranger.set, ['step', 'dash', 'quickShot', 'aimedShot']);
  assert.deepEqual(BASE.builds.mage.set, ['step', 'beam', 'blink', 'fireBolt']);
  assert.deepEqual(BASE.enemy.set, ['step', 'lunge', 'claw', 'foeBeam']);
  const g = E.newGame(BASE, 3, 'mage');
  assert.deepEqual(E.moveSet(g.rules, 'hero'), ['step', 'beam', 'blink', 'fireBolt']);
  assert.deepEqual(E.moveSet(E.newGame(BASE, 3, 'ranger').rules, 'hero'), ['step', 'dash', 'quickShot', 'aimedShot']);
  assert.deepEqual(E.moveSet(g.rules, 'enemy'), ['step', 'lunge', 'claw', 'foeBeam']);
  assert.equal(BASE.hero.attacks, undefined); assert.equal(BASE.costs, undefined);
});

test('a hero can only plan moves from its own set', () => {
  const m = E.newGame(BASE, 3, 'mage'); E.startPlanning(m);
  assert.ok(!E.canAdd(m, SHOT) && !E.canAdd(m, AIMED) && !E.canAdd(m, DASH(4)));
  assert.equal(E.whyNot(m, 'quickShot'), 'Not in your move set');
  assert.ok(E.canAdd(m, BEAM) && E.canAdd(m, MOVE(4)) && E.canAdd(m, BLINK(0, -2)));
  const r = E.newGame(BASE, 3, 'ranger'); E.startPlanning(r);
  assert.ok(!E.canAdd(r, BEAM) && !E.canAdd(r, BLINK(0, -2)) && !E.canAdd(r, BOLT));
  assert.ok(E.canAdd(r, SHOT) && E.canAdd(r, AIMED) && E.canAdd(r, DASH(4)));
});

/* ---- the time budget ---- */
test('costs: a 60-tick round; step 12, quick shot 10, beam 30 at base stats', () => {
  assert.equal(E.ticksPerRound(BASE), 60);
  assert.deepEqual(['step', 'quickShot', 'beam'].map((t) => E.baseCost(BASE, 'hero', t)), [12, 10, 30]);
  assert.equal(E.cost(BASE, 'hero', 'step'), 12);
  assert.equal(E.cost(BASE, 'hero', 'quickShot'), 10);
  assert.equal(E.cost(BASE, 'enemy', 'foeBeam'), 25);
  assert.equal(BASE.roundMs / BASE.roundTicks, 50);                 // 3 seconds of replay as before
  const r = JSON.parse(JSON.stringify(BASE)); r.hero.costs = { quickShot: 5 };   // a unit can override one cost
  assert.equal(E.cost(r, 'hero', 'quickShot'), 5);
  assert.equal(E.cost(r, 'hero', 'beam'), 30);
});
test('per hex, Step is the cheapest way to move: Dash and Blink cost extra for speed or for jumping', () => {
  for (const [dex, int] of [[10, 10], [16, 6], [6, 16]]) {
    const r = withStats(dex, int), st = E.cost(r, 'hero', 'step'), da = E.cost(r, 'hero', 'dash'), bl = E.cost(r, 'hero', 'blink');
    assert.ok(da > 1.5 * st, `dex ${dex}: step ${st}, dash ${da}`);        // two hexes cost more than two Steps per hex... of one Step each
    assert.ok(da / 2 > st, `dex ${dex}: dash per hex ${da / 2} vs step ${st}`);
    assert.ok(bl / 2 > st * 0.5 && bl > st, `blink ${bl} vs step ${st}`);
  }
});

/* ---- stats and builds ---- */
function withStats(dex, int) { const r = JSON.parse(JSON.stringify(BASE)); r.hero.dex = dex; r.hero.int = int; r.hero.set = ALL.slice(); return r; }
test('stat-adjusted costs: dexterity shortens physical moves, intelligence shortens spells', () => {
  assert.equal(BASE.moves.step.kind, 'physical'); assert.equal(BASE.moves.beam.kind, 'spell'); assert.equal(BASE.moves.blink.kind, 'spell');
  const ts = ['step', 'dash', 'quickShot', 'aimedShot', 'beam', 'blink', 'fireBolt'];
  const r = withStats(16, 6);                                       // factor 0.7 for dex 16, 1.2 for int 6
  assert.deepEqual(ts.map((t) => E.cost(r, 'hero', t)), [8, 21, 7, 18, 36, 36, 36]);
  const m = withStats(6, 16);
  assert.deepEqual(ts.map((t) => E.cost(m, 'hero', t)), [14, 36, 12, 30, 21, 21, 21]);
  assert.deepEqual(ts.map((t) => E.cost(BASE, 'enemy', t)), [12, 30, 10, 25, 30, 30, 30]);   // enemy: fixed stat line
});
test('cost floor: never below half the base cost', () => {
  const r = withStats(40, 40);
  assert.deepEqual(['step', 'dash', 'quickShot', 'beam'].map((t) => E.cost(r, 'hero', t)), [6, 15, 5, 15]);
  assert.equal(E.cost(withStats(10, 10), 'hero', 'step'), 12);
});
test('choosing a build before placement sets stats and the move set, and the plan budget uses the new costs', () => {
  const s = E.newGame(BASE, 3);
  assert.ok(E.setBuild(s, 'mage'));
  assert.equal(s.rules.hero.int, 16); assert.equal(E.cost(s.rules, 'hero', 'beam'), 21);
  assert.deepEqual(s.rules.hero.set, BASE.builds.mage.set);
  assert.ok(E.setBuild(s, 'ranger'));
  assert.equal(E.cost(s.rules, 'hero', 'step'), 8);
  assert.deepEqual(s.rules.hero.set, BASE.builds.ranger.set);
  assert.ok(!E.setBuild(s, 'bard'));
  E.startPlanning(s);
  assert.ok(!E.setBuild(s, 'mage'));                                // locked once planning starts
  assert.ok(E.addAction(s, MOVE(4)));
  assert.equal(E.remaining(s), 60 - 8);
  assert.deepEqual(E.schedule(s.rules, 'hero', s.plan).map((x) => x.cost), [8]);
  assert.equal(E.newGame(BASE, 3, 'mage').rules.hero.dex, 6);
  assert.deepEqual(BASE.hero.set, ['step', 'dash', 'quickShot', 'aimedShot']);   // the shared rules are not changed by a game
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
  assert.equal(E.whyNot(s, 'quickShot'), 'Needs 10, 0 left');
  assert.equal(s.plan.length, 2);
  const t = setup();
  plan(t, BEAM, MOVE(4));                                           // 50 used, 10 left
  assert.ok(!E.canAdd(t, BEAM) && !E.canAdd(t, MOVE(4)) && !E.canAdd(t, DASH(4)));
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
  assert.ok(!E.canAdd(s, { type: 'lob' }) && !E.canAdd(s, MOVE(7)) && !E.canAdd(s, { type: 'step' }));
  E.removeAction(s, 0);                                             // the south step is now off the board: dropped
  assert.deepEqual(s.plan, [{ type: 'quickShot', target: 'enemy' }]);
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

/* ---- Dash and Blink ---- */
test('Dash goes exactly 2 hexes in a straight line, in one action, and cannot pass through or land on the enemy', () => {
  const s = setup({ hero: [0, 0], enemy: [0, -3] });
  const d = E.legalMoves(s, 'dash');
  assert.equal(d.length, 6);
  assert.ok(d.every((m) => E.dist({ q: 0, r: 0 }, m) === 2 && m.dir !== undefined));
  assert.ok(!E.addAction(s, { type: 'dash', by: { q: 1, r: 1 } }));  // 2 hexes away but not in a straight line
  plan(s, DASH(0));
  assert.deepEqual(E.projection(s), [{ q: 2, r: 0 }]);
  const near = setup({ hero: [0, 0], enemy: [0, -1] });             // enemy in the way (dir 4 is the north-west line)
  assert.ok(!E.canAdd(near, DASH(4)));                              // would land past it
  const mid = setup({ hero: [0, 0], enemy: [0, -2] });
  assert.ok(!E.canAdd(mid, DASH(4)) && E.canAdd(mid, DASH(0)));     // lands on it
  const edge = setup({ hero: [0, 3], enemy: [0, -3] });
  assert.ok(!E.canAdd(edge, DASH(1)) && E.canAdd(edge, DASH(4)));   // off the board
});
test('Dash moves 2 hexes on its first tick and takes the cost of one action', () => {
  const s = setup({ hero: [0, 0], enemy: [0, -3] });
  plan(s, DASH(0), SHOT);
  assert.deepEqual(E.schedule(s.rules, 'hero', s.plan).map((x) => [x.start, x.cost]), [[0, 30], [30, 10]]);
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [2, 0]);
  assert.deepEqual(res.frames.filter((f) => f.moves.some((m) => m.id === 'hero')).map((f) => f.tick), [0]);
  assert.equal(res.frames[0].moves[0].move, 'dash');
  assert.equal(res.frames[0].end.hero.facing, 0);
});
test('Dash is blocked in the round if the enemy steps or stands in the way; the hero stays put', () => {
  const s = setup({ hero: [0, 0], enemy: [1, 0] });
  s.plan = [{ type: 'dash', by: { q: 2, r: 0 } }];                   // the enemy stands in the middle (plans are made before)
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [0, 0]);
  assert.ok(res.frames[0].moves[0].blocked);
});
test('Blink teleports up to 2 hexes, over the enemy if need be, and is a spell (Intelligence shortens it)', () => {
  const s = setup({ hero: [0, 0], enemy: [1, 0] });
  const b = E.legalMoves(s, 'blink');
  assert.equal(b.length, 17);                                       // the 18 hexes within 2, minus the enemy's
  assert.ok(b.some((m) => m.q === 2 && m.r === 0) && !b.some((m) => m.q === 1 && m.r === 0) && !b.some((m) => m.q === 3));
  assert.ok(!E.canAdd(s, BLINK(3, 0)) && !E.canAdd(s, BLINK(0, 0)));
  plan(s, BLINK(2, 0), SHOT);                                       // over the enemy to the far side
  assert.deepEqual(E.projection(s)[0], { q: 2, r: 0 });
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [2, 0]);
  assert.equal(res.frames[0].moves[0].blocked, false);
  assert.equal(res.frames[0].moves[0].move, 'blink');
  assert.ok(E.cost(withStats(6, 16), 'hero', 'blink') < E.cost(withStats(16, 6), 'hero', 'blink'));   // a spell: Int shortens it
  const edge = setup({ hero: [0, 3], enemy: [0, -3] });
  assert.ok(E.canAdd(edge, BLINK(0, -2)) && E.canAdd(edge, BLINK(-1, -1)) && !E.canAdd(edge, BLINK(0, 1)));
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

/* ---- range ---- */
test('range: an attack whose target is out of range cannot be added, and the button says why', () => {
  const s = setup({ hero: [0, 3], enemy: [0, -3] });                // 6 hexes apart, Fire Bolt reaches 4
  assert.equal(BASE.moves.fireBolt.range, 4);
  assert.ok(!E.canAdd(s, BOLT) && !E.addAction(s, BOLT));
  assert.equal(E.whyNot(s, 'fireBolt'), 'Out of range (6 > 4)');
  assert.equal(E.whyNot(s, 'beam'), null);                          // unlimited range
  assert.ok(E.canAdd(s, BLINK(0, -2)));
  plan(s, BLINK(0, -2));                                            // now 4 away from where the hero will stand
  assert.equal(E.whyNot(s, 'fireBolt'), null);
  assert.ok(E.addAction(s, BOLT));
  E.removeAction(s, 0);                                             // drop the Blink: the bolt is out of range again and goes too
  assert.deepEqual(s.plan, []);
  const close = setup({ hero: [0, 0], enemy: [0, -3] });
  assert.ok(E.canAdd(close, BOLT));
  const edge = setup({ hero: [0, 0], enemy: [0, -4] }); edge.rules.radius = 4;
  assert.equal(E.whyNot(edge, 'fireBolt'), null);                   // exactly at its range is fine
});

test('range limits an attack in the round too; unlimited by default', () => {
  const s = setup();
  s.rules.moves.quickShot.range = 5;
  s.plan = [{ type: 'quickShot', target: 'enemy' }];                // forced: planning it would be refused
  assert.equal(E.resolveRound(s).frames[0].attacks[0].hit, null);   // 6 hexes away
  s.rules.moves.quickShot.range = 6;
  assert.equal(E.resolveRound(s).frames[0].attacks[0].hit, 'enemy');
  assert.equal(BASE.moves.quickShot.range, null);
});

/* ---- Fire Bolt ---- */
test('Fire Bolt lands where the target stood, 6 there, and splashes 2 on enemies in the six hexes round it', () => {
  assert.equal(BASE.moves.fireBolt.damage, 6); assert.equal(BASE.moves.fireBolt.splash, 2);
  const s = setup({ hero: [0, 3], enemy: [0, -1] });                // 4 apart, in a straight line (dir 4)
  plan(s, BOLT);
  const res = E.resolveRound(s), a = res.frames[0].attacks.find((x) => x.by === 'hero');
  assert.equal(a.type, 'bolt'); assert.equal(a.move, 'fireBolt');
  assert.equal(a.blast.length, 7); assert.deepEqual(a.blast[0], { q: 0, r: -1 });   // the impact hex and its ring (all on the board here)
  assert.equal(res.frames.filter((f) => f.attacks.length).length, 1);   // a bolt is thrown once, on its first tick
  assert.equal(a.hit, 'enemy');
  assert.equal(res.state.enemy.hp, hp(s, 'enemy') - BASE.moves.fireBolt.damage);
  // The target steps back one hex on the same tick: the bolt lands where it stood, and the splash gets it (2, no back bonus).
  const back = setup({ hero: [0, 3], enemy: [0, -1] });
  plan(back, BOLT); ePlan(back, MOVE(4));
  const r2 = E.resolveRound(back);
  assert.deepEqual([r2.frames[0].end.enemy.q, r2.frames[0].end.enemy.r], [0, -2]);
  assert.equal(r2.frames[0].attacks[0].hit, null);
  assert.equal(r2.state.enemy.hp, hp(back, 'enemy') - BASE.moves.fireBolt.splash);
  // Stepping two back is clear of the ring.
  const far = setup({ hero: [0, 3], enemy: [0, -1] });
  plan(far, BOLT); ePlan(far, { type: 'dash', by: { q: 0, r: -2 } });
  far.rules.moves.dash.reach = 2;
  assert.equal(E.resolveRound(far).state.enemy.hp, hp(far, 'enemy'));
});
test('Fire Bolt splash hits only enemies (no friendly fire), a guard halves it, and the splash ring is reported', () => {
  const s = setup({ hero: [0, 3], enemy: [0, -1] });
  s.units.push(Object.assign({}, s.units.find((u) => u.id === 'hero'), { id: 'hero2', q: 1, r: -1, plan: [] }));   // an ally beside the impact hex
  const ally = s.units.find((u) => u.id === 'hero2'); ally.hp = 10;
  plan(s, BOLT);
  const a = E.resolveRound(s).frames[0].attacks.find((x) => x.by === 'hero');
  assert.ok(a.splash.some((h) => h.q === 1 && h.r === -1));
  assert.ok(!a.hits.includes('hero2'));
});
test('Fire Bolt flies over units in between, falls short at its range, and splashes a neighbour of the impact hex', () => {
  const s = setup({ hero: [0, 3], enemy: [0, -3] });                // too far to plan, but a plan can be forced
  s.plan = [{ type: 'fireBolt', target: 'enemy' }];
  const a = E.resolveRound(s).frames[0].attacks[0];
  assert.deepEqual(a.impact, { q: 0, r: -1 });                      // 4 hexes out and no further
  assert.equal(a.hit, null);
  const t = setup({ hero: [0, 3], enemy: [0, -2] });                // the bolt's impact is the hex in front of the enemy
  t.plan = [{ type: 'fireBolt', target: 'enemy' }];
  t.rules.moves.fireBolt.range = 3;
  const res = E.resolveRound(t), b = res.frames[0].attacks[0];
  assert.deepEqual(b.impact, { q: 0, r: 0 });
  assert.equal(b.hit, null);                                        // the enemy is two behind the impact: outside the ring
  assert.equal(res.state.enemy.hp, hp(t, 'enemy'));
  const u = setup({ hero: [0, 3], enemy: [0, -1] });                // impact next to the enemy: only the splash lands
  u.plan = [{ type: 'fireBolt', target: 'enemy' }]; u.rules.moves.fireBolt.range = 3;
  const r3 = E.resolveRound(u);
  assert.deepEqual(r3.frames[0].attacks[0].impact, { q: 0, r: 0 });
  assert.equal(r3.state.enemy.hp, hp(u, 'enemy') - BASE.moves.fireBolt.splash);
});

/* ---- the piercing hero Beam ---- */
test('the hero Beam pierces: every enemy on its locked line takes its full damage over the span, to the room edge', () => {
  assert.equal(BASE.moves.beam.pierce, true); assert.ok(!BASE.moves.foeBeam.pierce);
  const s = setup({ hero: [0, 3], enemy: [0, -1] });
  const e2 = Object.assign({}, s.units.find((u) => u.id === 'enemy'), { id: 'enemy2', q: 0, r: -3, plan: [] });
  s.units.push(e2);
  const ally = Object.assign({}, s.units.find((u) => u.id === 'hero'), { id: 'hero2', q: 0, r: 1, plan: [] }); s.units.push(ally);   // in the line: passed through
  plan(s, BEAM);
  const res = E.resolveRound(s), beams = res.frames.flatMap((f) => f.attacks.filter((a) => a.type === 'beam'));
  assert.ok(beams.every((a) => a.pierce && a.len === null));
  const dealt = (id) => hp(s, 'enemy') - res.state.units.find((u) => u.id === id).hp;
  assert.ok(Math.abs(dealt('enemy') - BASE.moves.beam.damage) < 1e-4);
  assert.ok(Math.abs(dealt('enemy2') - BASE.moves.beam.damage) < 1e-4);
  assert.equal(res.state.units.find((u) => u.id === 'hero2').hp, ally.hp);
});
test('the computer lines up enemies for a Beam and clusters them for Fire Bolt splash', () => {
  const s = setup({ hero: [0, 3], enemy: [0, -1] });
  const en = s.units.find((u) => u.id === 'enemy'), h = s.units.find((u) => u.id === 'hero');
  const e2 = Object.assign({}, en, { id: 'enemy2', q: 0, r: -3 }); s.units.push(e2);
  const ok = () => true;
  assert.equal(E.pickAttack(s, h, ['fireBolt', 'beam'], h, en, ok).type, 'beam');        // two in a column: the beam gets both
  e2.q = 3; e2.r = -3;                                                                    // off the line and out of splash
  assert.equal(E.pickAttack(s, h, ['fireBolt', 'beam'], h, en, ok).type, 'fireBolt');     // one foe: the first preference
  e2.q = 1; e2.r = -1;                                                                    // next to the first: in its splash, and no beam line through both
  const p = E.pickAttack(s, h, ['beam', 'fireBolt'], h, en, ok);
  assert.equal(p.type, 'fireBolt');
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

test('a hero beam covers its whole span (30 ticks), damage split across them', () => {
  const s = setup();
  plan(s, SHOT, BEAM);                                              // the beam runs ticks 10..39
  const res = E.resolveRound(s);
  const beamTicks = res.frames.filter((f) => f.attacks.some((a) => a.type === 'beam')).map((f) => f.tick);
  assert.deepEqual(beamTicks, Array.from({ length: 30 }, (_, i) => 10 + i));
  assert.equal(res.frames[39].attacks[0].last, true);
  assert.equal(res.frames[38].attacks[0].last, false);
  const beamHits = res.frames.reduce((n, f) => n + f.attacks.filter((a) => a.type === 'beam' && a.hit === 'enemy').length, 0);
  assert.equal(beamHits, 30);
  assert.ok(res.frames[10].attacks[0].windup === false);            // the hero's beam has no wind-up
  assert.ok(Math.abs((hp(s, 'enemy') - res.state.enemy.hp) - (BASE.moves.quickShot.damage + BASE.moves.beam.damage)) < 1e-4);
  assert.ok(BASE.moves.beam.cone < BASE.moves.quickShot.cone);      // narrower than a quick shot
});

test('timing between the two lanes: both sides run on the same ticks', () => {
  const s = setup({ hero: [0, 3], enemy: [0, -3] });
  plan(s, MOVE(3), SHOT, SHOT);                                     // hero: step @0, shot @20, shot @30
  ePlan(s, EBEAM, EMOVE(0));                                        // enemy: beam 0..24, step @25
  const res = E.resolveRound(s);
  assert.deepEqual(res.frames.map((f) => f.act.hero).filter((a, i) => [0, 19, 20, 29, 30, 39, 40].includes(i)), [0, 0, 1, 1, 2, 2, -1]);
  assert.deepEqual(res.frames.map((f) => f.act.enemy).filter((a, i) => [0, 24, 25, 44, 45, 59].includes(i)), [0, 0, 1, 1, -1, -1]);
  assert.deepEqual(res.frames.filter((f) => f.moves.some((m) => m.id === 'enemy')).map((f) => f.tick), [25]);
  assert.deepEqual(res.frames.filter((f) => f.attacks.some((a) => a.by === 'hero')).map((f) => f.tick), [20, 30]);
  assert.equal(res.frames.filter((f) => f.attacks.some((a) => a.by === 'enemy')).length, 25);
});

test('within a tick, moves resolve before attacks: stepping out of the line dodges a shot', () => {
  const rules = JSON.parse(JSON.stringify(BASE));
  const s = setup({ rules }); s.rules.moves.claw.range = null;
  s.rules.moves.claw.damage = 3;
  ePlan(s, { type: 'claw', target: 'hero' });                       // a claw with unlimited range stands in for a plain shot
  plan(s, MOVE(3));                                                 // sidestep west on tick 0
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r], [-1, 3]);
  assert.equal(res.frames[0].attacks[0].hit, null);                 // aim locked at (0,3), but the hero left it
  const t = setup(); t.rules.moves.claw.range = null; ePlan(t, ECLAW);   // standing still takes the hit
  assert.equal(E.resolveRound(t).frames[0].attacks[0].hit, 'hero');
});

test('a shot is dodged only by a step on its own tick; a step before it is seen and followed', () => {
  const s = setup(); s.rules.moves.claw.range = null;
  ePlan(s, ECLAW, ECLAW);                                           // fires at 0 and 10
  plan(s, MOVE(3));                                                 // steps at tick 0, beating the first shot
  const f = E.resolveRound(s).frames;
  assert.equal(f[0].attacks[0].hit, null);
  assert.equal(f[10].attacks[0].hit, 'hero');                       // aimed at the hero's new hex
});

test('a hero and an enemy act at the same time: both can hit in one tick', () => {
  const s = setup({ hero: [0, 2], enemy: [0, 1] });
  ePlan(s, ECLAW);
  plan(s, SHOT);
  const res = E.resolveRound(s);
  assert.ok(res.state.hero.hp < hp(s, 'hero') && res.state.enemy.hp < hp(s, 'enemy'));
  assert.ok(res.frames[0].attacks.length === 2);
});

test('a shot hits the first unit on its line', () => {
  const s = setup();
  plan(s, SHOT);
  const res = E.resolveRound(s), a = res.frames[0].attacks[0];
  assert.equal(a.hit, 'enemy');
  assert.equal(res.state.enemy.hp, hp(s, 'enemy') - BASE.moves.quickShot.damage * (a.behind ? 2 : 1));
  assert.equal(E.castRay(s, s.hero, 0, null), null);                // pointing away: nothing
  assert.equal(E.castRay(s, s.hero, E.angleToward(s.hero, s.enemy), null).unit, s.enemy);
});

test('Aimed Shot is a narrow cone and hits hard; Quick Shot is cheap and light', () => {
  const q = BASE.moves.quickShot, a = BASE.moves.aimedShot;
  assert.ok(a.cone < q.cone && a.damage > q.damage && a.base > q.base);
  const s = setup(); plan(s, AIMED);
  assert.equal(E.resolveRound(s).state.enemy.hp, hp(s, 'enemy') - a.damage);
});

test('attacks track the target between actions: each re-aims where the target stood when it started', () => {
  const s = setup();
  ePlan(s, EMOVE(0), EMOVE(0), EMOVE(0));
  plan(s, SHOT, SHOT, SHOT, SHOT, SHOT, SHOT);
  const res = E.resolveRound(s);
  res.frames.filter((f) => f.attacks.some((a) => a.by === 'hero')).forEach((f) => {
    const a = f.attacks.find((x) => x.by === 'hero');
    assert.ok(E.angDiff(a.angle, E.angleToward(f.start.hero, f.start.enemy)) < 1e-6);
  });
  const angles = res.frames.filter((f) => f.attacks.length).map((f) => f.attacks.find((x) => x.by === 'hero').angle);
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
  assert.equal(E.resolveRound(front).state.enemy.hp, hp(front, 'enemy') - 2);
  const back = setup({ hero: [0, 2], enemy: [0, 0] });
  back.enemy.facing = 240;                                           // looking away, the shot travels the way it faces
  plan(back, SHOT);
  const res = E.resolveRound(back);
  assert.equal(res.frames[0].attacks[0].behind, true);
  assert.equal(res.state.enemy.hp, hp(back, 'enemy') - 4);
});

test('units face their move direction, and their target after attacking', () => {
  const s = setup();
  plan(s, MOVE(3), SHOT);
  const res = E.resolveRound(s);
  assert.equal(res.frames[0].end.hero.facing, 180);
  assert.ok(E.angDiff(res.frames[20].end.hero.facing, E.angleToward(res.frames[20].end.hero, res.frames[20].end.enemy)) < 1e-6);
});

test('blocked moves: two units stepping into one hex both stay put', () => {
  const s = setup({ hero: [0, 1], enemy: [0, -1] });
  ePlan(s, EMOVE(1));
  s.plan = [{ type: 'step', by: { q: 0, r: -1 } }];
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.hero.q, res.state.hero.r, res.state.enemy.q, res.state.enemy.r], [0, 1, 0, -1]);
  assert.ok(res.frames[0].moves.every((m) => m.blocked));
});

test('blocked moves: cannot step onto a unit that stays, or swap places', () => {
  const a = setup({ hero: [0, 1], enemy: [0, 0] });
  a.plan = [{ type: 'step', by: { q: 0, r: -1 } }];
  assert.deepEqual([E.resolveRound(a).state.hero.q, E.resolveRound(a).state.hero.r], [0, 1]);
  const b = setup({ hero: [0, 1], enemy: [0, 0] });
  b.plan = [{ type: 'step', by: { q: 0, r: -1 } }]; ePlan(b, EMOVE(1));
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
  const l = setup({ hero: [0, 2], enemy: [0, 1] }); l.hero.hp = 3; ePlan(l, ECLAW);
  const loss = E.resolveRound(l);
  assert.equal(loss.state.phase, 'lost'); assert.equal(loss.state.hero.alive, false);
  assert.ok(loss.frames.length < 30);
  const long = setup(); long.round = 99; long.rules.maxRounds = null;
  assert.equal(E.resolveRound(long).state.phase, 'plan');
});

/* ---- the enemy's wind-up beam ---- */
test('the enemy beam: 10 ticks of wind-up then a short firing span, with damage under half the hero\'s health', () => {
  const b = BASE.moves.foeBeam;
  assert.equal(b.windup, 10);
  assert.equal(E.windupTicks(BASE, 'enemy', 'foeBeam'), 10);
  assert.equal(E.cost(BASE, 'enemy', 'foeBeam') - 10, 15);          // 15 ticks of firing
  assert.ok(b.damage <= BASE.hero.hp / 2, 'a whole landed beam takes no more than half the hero\'s hp');
});
test('the enemy beam shows its line and locks its aim during the wind-up, then fires along that line for the rest', () => {
  const s = setup(); ePlan(s, EBEAM);
  const f = E.resolveRound(s).frames, mine = (t) => f[t].attacks.find((a) => a.by === 'enemy');
  for (let t = 0; t < 25; t++) assert.ok(mine(t), `tick ${t} draws the line`);
  for (let t = 0; t < 10; t++) { assert.equal(mine(t).windup, true); assert.equal(mine(t).hit, null); assert.equal(mine(t).damage, 0); }
  for (let t = 10; t < 25; t++) { assert.equal(mine(t).windup, false); assert.equal(mine(t).hit, 'hero'); }
  assert.equal(new Set([0, 9, 10, 24].map((t) => mine(t).angle)).size, 1, 'one locked line from the first tick to the last');
  assert.equal(mine(24).last, true);
  const res = E.resolveRound(s);
  assert.ok(Math.abs((hp(s, 'hero') - res.state.hero.hp) - BASE.moves.foeBeam.damage) < 1e-4, 'a full beam deals its damage over the 15 firing ticks');
});
test('a hero stepping off the line during the wind-up takes no beam damage', () => {
  // The step lands on tick 10, the first firing tick, and moves resolve before attacks; so does a step at tick 0.
  for (const first of [[MOVE(3)], [SHOT, MOVE(3)]]) {
    const s = setup(); ePlan(s, EBEAM, EBEAM);
    plan(s, ...first);
    const res = E.resolveRound(s), f = res.frames;
    const firing = f.slice(0, 25).map((fr) => fr.attacks.find((a) => a.by === 'enemy'));
    assert.ok(firing.every((a) => a.hit === null), `first beam never hits (${first.length} actions)`);
    assert.equal(res.frames.slice(0, 25).reduce((n, fr) => n + (fr.end.hero.hp < fr.start.hero.hp ? 1 : 0), 0), 0);
  }
  const s = setup(); ePlan(s, EBEAM);
  plan(s, SHOT, MOVE(3));                                           // move lands on tick 10 and the hero is gone from tick 10 on
  assert.equal(E.resolveRound(s).state.hero.hp, hp(s, 'hero'));
});
test('a hero who is still on the line when it fires is hit, and a late step only dodges the rest', () => {
  const s = setup(); ePlan(s, EBEAM);
  plan(s, SHOT, SHOT, MOVE(3));                                     // steps aside on tick 20: five firing ticks left
  const res = E.resolveRound(s), per = BASE.moves.foeBeam.damage / 15;
  assert.ok(Math.abs((hp(s, 'hero') - res.state.hero.hp) - per * 10) < 1e-4);   // ticks 10..19 landed
});
test('the second beam re-aims at where the hero stands when it starts, with its own wind-up', () => {
  const s = setup(); ePlan(s, EBEAM, EBEAM);
  plan(s, MOVE(3));                                                 // hero leaves on tick 0 and stays away
  const res = E.resolveRound(s), f = res.frames;
  const at = (t) => f[t].attacks.find((a) => a.by === 'enemy');
  assert.equal(at(25).windup, true);                                // the second wind-up starts at 25
  assert.ok(E.angDiff(at(25).angle, E.angleToward(f[25].start.enemy, f[25].start.hero)) < 1e-6);
  assert.equal(at(35).hit, 'hero');                                 // it follows the hero's new hex
  assert.ok(Math.abs(res.state.hero.hp - (hp(s, 'hero') - BASE.moves.foeBeam.damage)) < 1e-4);
});

test('Claw only hits an adjacent hex', () => {
  const near = setup({ hero: [0, 2], enemy: [0, 1] }); ePlan(near, ECLAW);
  const r = E.resolveRound(near);
  assert.equal(r.frames[0].attacks[0].hit, 'hero');
  assert.equal(r.state.hero.hp, hp(near, 'hero') - BASE.moves.claw.damage);
  const two = setup({ hero: [0, 3], enemy: [0, 1] }); ePlan(two, ECLAW);
  assert.equal(E.resolveRound(two).frames[0].attacks[0].hit, null);
  assert.equal(BASE.moves.claw.range, 1);
});
test('Lunge: the enemy goes 2 hexes in one action', () => {
  const s = setup({ hero: [0, 3], enemy: [0, -3] });
  ePlan(s, { type: 'lunge', dir: 1 });
  const res = E.resolveRound(s);
  assert.deepEqual([res.state.enemy.q, res.state.enemy.r], [0, -1]);
  assert.equal(res.frames[0].moves.find((m) => m.id === 'enemy').move, 'lunge');
});

/* ---- enemy ---- */
test('enemy AI: plans only from its own set with the same budget, hidden from the state beyond its target', () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = E.newGame(BASE, seed);
    assert.ok(s.enemyPlan.every((a) => BASE.enemy.set.includes(a.type)), `seed ${seed}: ${JSON.stringify(s.enemyPlan)}`);
    assert.ok(s.enemyPlan.every((a) => a.type === 'claw' || a.type === 'foeBeam' ? a.target === 'hero' : !!a.by));
    const u = E.used(s.rules, 'enemy', s.enemyPlan);
    assert.ok(u > 0 && u <= BASE.roundTicks, `seed ${seed} uses ${u}`);
    assert.equal(s.enemyTarget, 'hero');
    assert.ok(s.enemyPlan.filter((a) => E.isMove(s.rules, a.type)).length <= BASE.enemy.ai.maxMoves);
  }
});

test('enemy AI: close lunges when far then beams; claws when it ends next to the hero; flank heads for the hero\'s side; beam stays put', () => {
  const rules = (w) => { const r = JSON.parse(JSON.stringify(BASE)); r.enemy.ai.far = r.enemy.ai.near = w; return r; };
  const close = E.newGame(rules({ close: 1, flank: 0, beam: 0 }), 3);       // 6 hexes apart: a lunge, then a beam in the 30 left
  assert.deepEqual(close.enemyPlan.map((a) => a.type), ['lunge', 'foeBeam']);
  const stay = E.newGame(rules({ close: 0, flank: 0, beam: 1 }), 3);
  assert.deepEqual(stay.enemyPlan.map((a) => a.type), ['foeBeam', 'foeBeam']);
  const flank = E.newGame(rules({ close: 0, flank: 1, beam: 0 }), 3);
  let p = { q: flank.enemy.q, r: flank.enemy.r };
  flank.enemyPlan.forEach((a) => { if (E.isMove(flank.rules, a.type)) p = { q: p.q + a.by.q, r: p.r + a.by.r }; });
  assert.ok(E.dist(p, flank.hero) < E.dist(flank.enemy, flank.hero));
  const next = E.newGame(rules({ close: 1, flank: 0, beam: 0 }), 3);       // adjacent: it claws
  next.enemy.q = 0; next.enemy.r = 2; E.planEnemy(next);
  assert.deepEqual(next.enemyPlan.map((a) => a.type), Array(6).fill('claw'));
  const two = E.newGame(rules({ close: 1, flank: 0, beam: 0 }), 3);       // two apart: a step brings it beside the hero, then claws
  two.enemy.q = 0; two.enemy.r = 1; E.planEnemy(two);
  assert.deepEqual(two.enemyPlan.map((a) => a.type), ['step', 'claw', 'claw', 'claw', 'claw']);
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
  assert.ok(!E.canAdd(s, SHOT));                          // cannot plan before starting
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
  assert.ok(E.canAdd(s, SHOT));
  assert.equal(E.resolveRound(s).state.round, 2);
});


/* ---- squads: up to 3 heroes against 2 enemies on one clock ---- */
// A squad game in the plan phase with perfect accuracy, units where the test wants them and every plan empty.
function squadGame(keys, pos = {}, accuracy = 0) {
  const r = JSON.parse(JSON.stringify(BASE));
  for (const m of Object.values(r.moves)) if (m.cone !== undefined) m.cone = accuracy;
  const s = E.newGame(r, 11, keys);
  s.phase = 'plan';
  for (const u of s.units) { if (pos[u.id]) { u.q = pos[u.id][0]; u.r = pos[u.id][1]; } u.plan = []; }
  s.units.forEach((u) => { const f = E.nearestFoe(s, u); if (f) u.facing = E.angleToward(u, f); });
  return s;
}
const act = (s, id, ...acts) => { assert.ok(E.setActive(s, id)); plan(s, ...acts); };

test('a squad game has up to 3 heroes (any mix, repeats allowed) against 2 enemies, each with its own hp and move set', () => {
  const s = E.newGame(BASE, 5, ['fighter', 'ranger', 'mage']);
  assert.deepEqual(s.units.map((u) => u.id), ['hero', 'hero2', 'hero3', 'enemy', 'enemy2']);
  assert.deepEqual(E.heroes(s).map((u) => u.build), ['fighter', 'ranger', 'mage']);
  assert.deepEqual(E.heroes(s).map((u) => u.maxHp), [32, 16, 12]);
  assert.ok(E.heroes(s).every((u) => u.r >= BASE.hero.startMinR), 'heroes start in the back half');
  assert.deepEqual(E.enemies(s).map((u) => u.maxHp), [3 * BASE.enemyHpPerHero, 3 * BASE.enemyHpPerHero]);     // enemyHpPerHero for each hero in the squad
  assert.deepEqual(E.moveSet(s.rules, 'hero2'), BASE.builds.ranger.set);
  assert.deepEqual(E.moveSet(s.rules, 'enemy2'), BASE.enemy2.set);
  assert.equal(E.newGame(BASE, 5, ['ranger', 'ranger', 'ranger', 'ranger']).units.filter((u) => u.side === 'hero').length, 3);   // capped at 3
  assert.deepEqual(E.enemies(E.newGame(BASE, 5, ['mage'])).map((u) => u.maxHp), [BASE.enemyHpPerHero, BASE.enemyHpPerHero]);
});
test('the squad can be changed and each hero placed in the back half before the round, never on another unit', () => {
  const s = E.newGame(BASE, 5, ['ranger']);
  assert.ok(E.setSquad(s, ['mage', 'fighter']));
  assert.deepEqual(E.heroes(s).map((u) => u.build), ['mage', 'fighter']);
  assert.equal(E.heroes(s)[1].maxHp, 32);
  assert.ok(E.placeHero(s, -1, 1, 'hero2') && s.units[1].q === -1 && s.units[1].r === 1);
  assert.ok(!E.placeHero(s, 0, 0, 'hero2'), 'front half is not allowed');
  assert.ok(!E.placeHero(s, -1, 1, 'hero') && !E.canPlace(s, -1, 1, 'hero'), 'not on top of another hero');
  assert.ok(!E.canPlace(s, 0, -3, 'hero'), 'not on an enemy');
  assert.ok(!E.setSquad(s, ['mage', 'bard']));
  E.startPlanning(s);
  assert.ok(!E.setSquad(s, ['mage']) && !E.placeHero(s, 1, 2, 'hero'));
});
test('each hero has its own plan and its own 60-tick budget; planning switches between heroes', () => {
  const s = squadGame(['fighter', 'ranger', 'mage'], { hero: [0, 3], hero2: [-3, 3], hero3: [-1, 2] });
  act(s, 'hero', MOVE(3), MOVE(3)); act(s, 'hero2', AIMED, AIMED, AIMED);
  assert.equal(E.remaining(s, 'hero'), 60 - 22); assert.equal(E.remaining(s, 'hero2'), 60 - 54);
  assert.equal(E.remaining(s, 'hero3'), 60);
  assert.equal(E.active(s).id, 'hero2');
  assert.equal(s.units[0].plan.length, 2); assert.equal(s.units[1].plan.length, 3);
  assert.ok(!E.canAdd(s, AIMED), 'hero2 has no time left');
  assert.ok(E.setActive(s, 'hero3') && E.canAdd(s, BEAM), 'but hero3 does');
  assert.ok(!E.setActive(s, 'enemy') && !E.setActive(s, 'nobody'));
});
test('everyone runs on the same clock: all heroes\' and enemies\' actions start on their own ticks', () => {
  const s = squadGame(['fighter', 'ranger', 'mage'], { hero: [-3, 3], hero2: [-1, 3], hero3: [1, 2], enemy: [0, -3], enemy2: [2, -3] });
  act(s, 'hero', { type: 'step', dir: 5 }); act(s, 'hero2', AIMED); act(s, 'hero3', BEAM);
  s.units.find((u) => u.id === 'enemy').plan = [];
  s.units.find((u) => u.id === 'enemy2').plan = [{ type: 'foeBeam', target: 'hero3' }];
  const f = E.resolveRound(s).frames;
  assert.deepEqual(f[0].act, { hero: 0, hero2: 0, hero3: 0, enemy: -1, enemy2: 0 });
  assert.equal(f[0].moves.length, 1); assert.equal(f[0].moves[0].id, 'hero');
  assert.equal(f[11].act.hero, -1, 'the fighter\'s step (11 ticks) is over and it Waits');
  assert.equal(f[17].act.hero2, 0); assert.equal(f[18].act.hero2, -1, 'the ranger\'s Aimed Shot takes 18');
  assert.equal(f[20].act.hero3, 0); assert.equal(f[21].act.hero3, -1, 'the mage\'s Beam takes 21');
  assert.equal(f[24].act.enemy2, 0); assert.equal(f[25].act.enemy2, -1, 'the Gunner\'s beam takes 25');
});
test('the enemy Beam keeps its wind-up for the second enemy: line shown, nothing hit, then it fires along the locked line', () => {
  const s = squadGame(['ranger'], { hero: [0, 3], enemy: [3, -3], enemy2: [0, -3] });
  s.units.find((u) => u.id === 'enemy').plan = [];
  s.units.find((u) => u.id === 'enemy2').plan = [{ type: 'foeBeam', target: 'hero' }];
  s.rules.moves.foeBeam.cone = 0;
  const f = E.resolveRound(s).frames, mine = (t) => f[t].attacks.find((a) => a.by === 'enemy2');
  for (let t = 0; t < 10; t++) assert.ok(mine(t).windup && mine(t).hit === null, `tick ${t} is wind-up`);
  for (let t = 10; t < 25; t++) assert.ok(!mine(t).windup && mine(t).hit === 'hero', `tick ${t} fires`);
});
test('Fighter: much more hp, close-range set only, no Dash, Blink or any jump', () => {
  const fb = BASE.builds.fighter;
  assert.ok(fb.hp >= 2 * BASE.builds.ranger.hp && fb.hp >= 2 * BASE.builds.mage.hp);
  assert.deepEqual(fb.set, ['step', 'strike', 'cleave', 'thrust', 'guard']);
  for (const t of fb.set) { const d = BASE.moves[t]; assert.ok(d.effect !== 'move' || (!d.jump && d.reach === 1), t); }
  assert.ok(fb.set.every((t) => !['dash', 'blink', 'lunge'].includes(t)));
  assert.ok(fb.dex > fb.int, 'physical stats lean');
  const s = squadGame(['fighter']);
  assert.ok(!E.canAdd(s, DASH(4)) && !E.canAdd(s, BLINK(0, -2)));
  assert.equal(E.whyNot(s, 'dash'), 'Not in your move set');
  assert.equal(E.legalMoves(s, 'step').length > 0, true);
  assert.ok(E.legalMoves(s, 'step').every((m) => E.dist({ q: 0, r: 3 }, m) === 1), 'a Step only moves one hex');
});
test('Fighter attacks are close range: Strike needs an adjacent foe, Thrust reaches 2, neither can be planned further off', () => {
  const s = squadGame(['fighter'], { hero: [0, 0], enemy: [0, -3], enemy2: [3, -3] });
  assert.match(E.whyNot(s, 'strike'), /Out of range/); assert.match(E.whyNot(s, 'thrust'), /Out of range/);
  s.units.find((u) => u.id === 'enemy').q = 1; s.units.find((u) => u.id === 'enemy').r = -2;   // two hexes away
  assert.equal(E.dist(s.hero, s.enemy), 2);
  assert.match(E.whyNot(s, 'strike'), /Out of range \(2 > 1\)/); assert.equal(E.whyNot(s, 'thrust'), null);
  assert.ok(!E.canAdd(s, { type: 'strike', target: 'enemy' }) && E.canAdd(s, { type: 'thrust', target: 'enemy' }));
  s.enemy.q = 0; s.enemy.r = -1;                                    // adjacent
  assert.equal(E.whyNot(s, 'strike'), null); assert.equal(E.whyNot(s, 'cleave'), null);
  // a landed Strike hits; a Thrust at 3 hexes cannot land even if forced into the plan
  const f = squadGame(['fighter'], { hero: [0, 0], enemy: [0, -3], enemy2: [3, -3] }); f.hero.plan = [{ type: 'thrust', target: 'enemy' }];
  assert.equal(E.resolveRound(f).state.enemy.hp, f.enemy.hp);
  const g = squadGame(['fighter'], { hero: [0, 0], enemy: [0, -2], enemy2: [3, -3] }); g.hero.plan = [{ type: 'thrust', target: 'enemy' }];
  assert.ok(Math.abs(E.resolveRound(g).state.enemy.hp - (g.enemy.hp - BASE.moves.thrust.damage)) < 1e-6, 'a Thrust at two hexes lands');
});
test('Cleave hits every foe in the three hexes in front (never an ally) and nothing behind or further off', () => {
  const s = squadGame(['fighter', 'ranger'], { hero: [0, 0], hero2: [-1, 0], enemy: [0, -1], enemy2: [1, -1] });
  // fighter at 0,0 aims at the enemy at 0,-1 (north-west... direction 4); the three hexes in front are dirs 3,4,5: (-1,0) (0,-1) (1,-1)
  s.units.find((u) => u.id === 'enemy').plan = []; s.units.find((u) => u.id === 'enemy2').plan = [];
  act(s, 'hero', { type: 'cleave', target: 'enemy' });
  const res = E.resolveRound(s), st = res.state, dmg = BASE.moves.cleave.damage;
  assert.ok(st.enemy.hp < s.enemy.hp && st.enemy2.hp < s.enemy2.hp, 'both enemies in front are hit');
  assert.equal(st.hero2.hp, s.hero2.hp, 'the ally in the arc is not hit');
  assert.equal(res.frames.find((f) => f.attacks.length).attacks[0].hits.length, 2);
  const behind = squadGame(['fighter'], { hero: [0, 0], enemy: [0, -1], enemy2: [0, 1] });   // the other enemy is behind
  behind.units.find((u) => u.id === 'enemy').plan = []; behind.units.find((u) => u.id === 'enemy2').plan = [];
  act(behind, 'hero', { type: 'cleave', target: 'enemy' });
  const b = E.resolveRound(behind).state;
  assert.ok(b.enemy.hp < behind.enemy.hp && b.enemy2.hp === behind.enemy2.hp, 'a unit behind the fighter is not hit');
  assert.ok(BASE.moves.cleave.base > BASE.moves.strike.base, 'Cleave is slower than Strike');
});
test('Guard takes reduced damage while it runs and nothing before or after', () => {
  const run = (guarded) => {
    const s = squadGame(['fighter'], { hero: [0, 3], enemy: [0, -3], enemy2: [3, -3] });
    s.units.find((u) => u.id === 'enemy2').plan = [];
    s.units.find((u) => u.id === 'enemy').plan = [{ type: 'foeBeam', target: 'hero' }];
    s.rules.moves.foeBeam.cone = 0; s.rules.moves.foeBeam.windup = 0;
    if (guarded) s.hero.plan = [{ type: 'guard' }, { type: 'guard' }, { type: 'guard' }];
    return E.resolveRound(s);
  };
  const open = run(false), g = run(true), reduce = BASE.moves.guard.reduce;
  const loss = (r) => 32 - r.state.hero.hp;
  assert.ok(loss(open) > 0);
  assert.ok(Math.abs(loss(g) - loss(open) * (1 - reduce)) < 1e-6, `guarded loss ${loss(g)} vs open ${loss(open)}`);
  assert.ok(g.frames[0].guard.hero, 'the replay says it is guarding');
  // a Guard that has ended no longer helps: one Guard (18 ticks) then Wait while the beam runs from tick 18
  const s = squadGame(['fighter'], { hero: [0, 3], enemy: [0, -3], enemy2: [3, -3] });
  s.units.find((u) => u.id === 'enemy2').plan = []; s.rules.moves.foeBeam.cone = 0; s.rules.moves.foeBeam.windup = 0;
  s.units.find((u) => u.id === 'enemy').plan = [{ type: 'foeBeam', target: 'hero' }];
  s.hero.plan = [{ type: 'guard' }];
  const gap = E.resolveRound(s);
  const hitsAt = gap.frames.filter((f) => f.attacks.some((a) => a.hit === 'hero')).length;
  assert.equal(hitsAt, 25, 'the beam hits every tick of its span');
  const guardTicks = E.cost(s.rules, 'hero', 'guard');
  assert.ok(guardTicks > 0 && guardTicks < 25);
  assert.ok(32 - gap.state.hero.hp > loss(g) && 32 - gap.state.hero.hp < loss(open), 'a Guard that covers only part of the beam helps only for that part');
});
test('no friendly fire: a shot passes through an ally in front and hits the enemy behind it', () => {
  const s = squadGame(['ranger', 'fighter'], { hero: [0, 3], hero2: [0, 1], enemy: [0, -3], enemy2: [3, -3] });
  s.units.find((u) => u.id === 'enemy').plan = []; s.units.find((u) => u.id === 'enemy2').plan = [];
  act(s, 'hero', { type: 'aimedShot', target: 'enemy' });
  const res = E.resolveRound(s);
  assert.equal(res.state.hero2.hp, s.hero2.hp, 'the fighter in the way is not hit');
  assert.ok(res.state.enemy.hp < s.enemy.hp, 'the enemy behind it is');
  assert.equal(res.frames.find((f) => f.attacks.length).attacks[0].hit, 'enemy');
  // the same for an enemy's beam through an enemy in front
  const t = squadGame(['ranger'], { hero: [0, 3], enemy: [0, -1], enemy2: [0, -3] });
  t.units.find((u) => u.id === 'enemy').plan = [];
  t.units.find((u) => u.id === 'enemy2').plan = [{ type: 'foeBeam', target: 'hero' }];
  t.rules.moves.foeBeam.cone = 0;
  const r2 = E.resolveRound(t).state;
  assert.equal(r2.enemy.hp, t.enemy.hp, 'the Gunner\'s beam leaves the Stalker in its line alone');
  assert.ok(r2.hero.hp < t.hero.hp);
  // a ray with allies ignored still stops at a foe
  assert.equal(E.castRay(s, s.hero, 0, null, null, 'hero'), null);
  assert.equal(E.castRay(s, s.hero, E.angleToward(s.hero, s.hero2), null).unit, s.hero2);
  assert.equal(E.castRay(s, s.hero, E.angleToward(s.hero, s.hero2), null, null, 'hero').unit, s.enemy);
});
test('no friendly fire: a Fire Bolt landing on or behind an ally leaves the ally unhurt', () => {
  const s = squadGame(['mage', 'fighter'], { hero: [0, 0], hero2: [0, -1], enemy: [0, -2], enemy2: [3, -3] });
  s.units.find((u) => u.id === 'enemy').plan = []; s.units.find((u) => u.id === 'enemy2').plan = [];
  s.rules.moves.fireBolt.cone = 0;
  act(s, 'hero', { type: 'fireBolt', target: 'enemy' });
  const st = E.resolveRound(s).state;
  assert.equal(st.hero2.hp, s.hero2.hp);
});
test('two heroes or a hero and an enemy stepping into one hex are both blocked; moving through an ally is blocked', () => {
  const s = squadGame(['fighter', 'ranger'], { hero: [-1, 2], hero2: [1, 2], enemy: [0, -3], enemy2: [3, -3] });
  act(s, 'hero', { type: 'step', dir: 0 });
  assert.ok(!E.setActive(s, 'hero2') || !E.canAdd(s, { type: 'step', dir: 3 }), 'planning refuses the second claim on 0,2');
  s.hero2.plan = [{ type: 'step', by: { q: -1, r: 0 } }];                                  // forced past planning: the round still blocks both
  const r = E.resolveRound(s);
  assert.deepEqual(r.frames[0].moves.map((m) => m.blocked), [true, true]);
  assert.deepEqual([r.state.hero.q, r.state.hero.r, r.state.hero2.q, r.state.hero2.r], [-1, 2, 1, 2]);
  const t = squadGame(['ranger', 'fighter'], { hero: [0, 3], hero2: [0, 2], enemy: [0, -3], enemy2: [3, -3] });
  assert.ok(!E.legalMoves(t, 'dash', 'hero').some((m) => m.q === 0 && m.r === 1), 'cannot dash through an ally');
  assert.ok(E.legalMoves(t, 'step', 'hero').some((m) => m.q === 0 && m.r === 2), 'an ally with no plan yet is open ground (a pending swap or chain)');
  act(t, 'hero2', { type: 'guard' });
  assert.ok(!E.legalMoves(t, 'step', 'hero').some((m) => m.q === 0 && m.r === 2), 'but not an ally that is staying');
});
test('win when both enemies are dead, not before; lose when every hero is dead; time runs out after rules.maxRounds', () => {
  const s = squadGame(['ranger', 'mage'], { hero: [0, 1], hero2: [-1, 1], enemy: [0, -1], enemy2: [3, -3] });
  s.units.forEach((u) => { if (u.side === 'enemy') u.plan = []; });
  s.enemy.hp = 1; act(s, 'hero', { type: 'quickShot', target: 'enemy' });
  let r = E.resolveRound(s);
  assert.equal(r.state.enemy.alive, false); assert.equal(r.state.phase, 'plan', 'one enemy left: the fight goes on');
  assert.equal(r.state.round, 2);
  const w = r.state; w.enemy2.hp = 1; w.enemy2.q = 0; w.enemy2.r = -3; E.setActive(w, 'hero'); w.units.forEach((u) => { if (u.side === 'enemy') u.plan = []; });
  plan(w, { type: 'aimedShot', target: 'enemy2' });
  r = E.resolveRound(w);
  assert.equal(r.state.phase, 'won');
  // all heroes dead
  const l = squadGame(['ranger', 'mage'], { hero: [0, 2], hero2: [0, 3], enemy: [0, 1], enemy2: [3, -3] });
  l.hero.hp = 1; l.hero2.hp = 1; l.units.forEach((u) => { u.plan = []; });
  l.enemy.plan = [{ type: 'claw', target: 'hero' }];
  const one = E.resolveRound(l).state;
  assert.equal(one.hero.alive, false); assert.equal(one.phase, 'plan', 'a hero left alive: not lost yet');
  assert.equal(E.active(one).id, 'hero2', 'planning moves on to a living hero');
  // time
  const t = squadGame(['ranger'], { hero: [0, 3], enemy: [0, -3], enemy2: [3, -3] }); t.rules.maxRounds = 3; t.round = 3; t.units.forEach((u) => { u.plan = []; });
  const out = E.resolveRound(t).state;
  assert.equal(out.phase, 'lost'); assert.match(out.result, /time/i);
  assert.equal(squadGame(['ranger']).rules.maxRounds, BASE.maxRounds);
});
test('each enemy picks its own target: the nearest hero (weakest on a tie), sometimes a random one; dead heroes are never targets', () => {
  const s = squadGame(['fighter', 'ranger', 'mage'], { hero: [-3, 3], hero2: [0, -1], hero3: [2, 1], enemy: [0, -3], enemy2: [2, -3] });
  s.rules.enemy.ai.spread = 0; s.rules.enemy2.ai.spread = 0;
  E.planEnemy(s);
  const target = (id) => s.units.find((u) => u.id === id).plan.filter((a) => a.target).map((a) => a.target);
  assert.ok(target('enemy').length && target('enemy').every((t) => t === 'hero2'), 'the Stalker goes for the ranger standing near');
  assert.ok(target('enemy2').every((t) => t === 'hero2'));
  s.hero2.alive = false; s.hero2.hp = 0; E.planEnemy(s);
  assert.ok(target('enemy').every((t) => t !== 'hero2'));
  // with spread, over many plans both other heroes get picked
  s.rules.enemy.ai.spread = 1; const seen = new Set();
  for (let i = 0; i < 40; i++) { E.planEnemy(s); target('enemy').forEach((t) => seen.add(t)); }
  assert.ok(seen.has('hero') && seen.has('hero3') && !seen.has('hero2'));
});
test('a squad round plays through in the engine without touching its input, and is repeatable from the seed', () => {
  const s = E.newGame(BASE, 99, ['fighter', 'ranger', 'mage']); E.startPlanning(s);
  E.heroes(s).forEach((u) => { E.setActive(s, u.id); E.addAction(s, { type: E.moveSet(s.rules, u.id)[1] }); });
  const copy = JSON.stringify(s), a = E.resolveRound(s), b = E.resolveRound(s);
  assert.equal(JSON.stringify(s), copy);
  assert.equal(JSON.stringify(a.state), JSON.stringify(b.state));
});
test('balance: the computer-played mixed squad (Fighter, Ranger, Mage) wins roughly 50-70% in classic rounds', () => {
  let wins = 0, n = 250;
  for (let seed = 1; seed <= n; seed++) {
    const s = E.newGame(REAL, seed, ['fighter', 'ranger', 'mage']); E.startPlanning(s);
    if (playAi(s).phase === 'won') wins++;
  }
  console.log(`mixed squad: heroes win ${(100 * wins / n).toFixed(1)}% of ${n} (npm run classic for 1000)`);
  assert.ok(wins / n >= 0.5 && wins / n <= 0.7, 'rate ' + wins / n);
});

/* ---- random battles ---- */
const RR = BASE.random;
const randomBattles = (n, opt) => Array.from({ length: n }, (_, i) => E.newRandomGame(BASE, i + 1, opt));
const playAi = (s) => { for (let r = 0; s.phase === 'plan' && r < 40; r++) { E.planSide(s, 'hero'); s = E.resolveRound(s).state; } return s; };
const sig = (s) => JSON.stringify(s.units.map((u) => [u.id, u.build, u.q, u.r, u.hp, s.rules[u.id].dex, s.rules[u.id].int, s.rules[u.id].damageMult, u.plan]));

test('random battle: 1 to 3 heroes (Ranger, Mage, Fighter) and 1 to 3 monsters (Stalker, Gunner), every count turns up', () => {
  const seen = new Set();
  for (const s of randomBattles(300)) {
    const hs = E.heroes(s), ms = E.enemies(s);
    assert.ok(hs.length >= 1 && hs.length <= 3 && ms.length >= 1 && ms.length <= 3);
    hs.forEach((h) => assert.ok(['ranger', 'mage', 'fighter'].includes(h.build)));
    ms.forEach((m) => assert.ok(['stalker', 'gunner'].includes(m.build)));
    assert.equal(s.phase, 'plan'); assert.equal(s.round, 1);
    seen.add(hs.length + 'v' + ms.length);
  }
  assert.ok(seen.has('1v1') && seen.has('3v3') && seen.has('2v1') && seen.has('3v2'), [...seen].join());
  const builds = new Set(randomBattles(60).flatMap((s) => s.units.map((u) => u.build)));
  ['ranger', 'mage', 'fighter', 'stalker', 'gunner'].forEach((b) => assert.ok(builds.has(b), b));
});

test('random battle: room width is the default plus or minus the spread, units stand on their own half, on the board and apart', () => {
  const widths = new Set(), half = Math.floor(RR.widthSpread / 2);
  for (const s of randomBattles(200)) {
    const R = s.rules.radius; widths.add(2 * R + 1);
    assert.ok(R >= Math.max(RR.minRadius, BASE.radius - half) && R <= BASE.radius + half, 'radius ' + R);
    const seenAt = new Set();
    s.units.forEach((u) => {
      assert.ok(E.inBoard(s.rules, u.q, u.r));
      assert.ok(u.side === 'hero' ? u.r > 0 : u.r < 0, u.id + ' on the wrong half');
      assert.ok(!seenAt.has(u.q + ',' + u.r)); seenAt.add(u.q + ',' + u.r);
      assert.ok(u.hp === u.maxHp && u.alive);
    });
  }
  assert.deepEqual([...widths].sort(), [5, 7, 9]);
  assert.equal(E.newRandomGame(BASE, 3, { radius: 4 }).rules.radius, 4);
});

test('random battle: start stats are random but inside the rules ranges around each type\'s defaults', () => {
  const hpSeen = new Set(), dexSeen = new Set();
  for (const s of randomBattles(150)) s.units.forEach((u) => {
    const r = s.rules[u.id], dflt = u.side === 'hero' ? BASE.builds[u.build] : { hp: RR.monsterHp, dex: BASE[RR.monsterTypes[u.build].from].dex, int: BASE[RR.monsterTypes[u.build].from].int };
    const sc = u.side === 'hero' ? { hp: 1, damage: 1 } : RR.scale[s.random.heroes + 'v' + s.random.monsters];
    assert.ok(Math.abs(r.dex - dflt.dex) <= RR.statSpread && r.dex >= 1, 'dex ' + r.dex);
    assert.ok(Math.abs(r.int - dflt.int) <= RR.statSpread && r.int >= 1, 'int ' + r.int);
    assert.ok(u.maxHp >= Math.floor(dflt.hp * sc.hp * (1 - RR.hpSpread)) - 1 && u.maxHp <= Math.ceil(dflt.hp * sc.hp * (1 + RR.hpSpread)) + 1, `hp ${u.maxHp} of ${dflt.hp}`);
    assert.ok(r.damageMult >= (1 - RR.damageSpread) * sc.damage - 0.01 && r.damageMult <= (1 + RR.damageSpread) * sc.damage + 0.01, 'damage ' + r.damageMult);
    hpSeen.add(u.build + u.maxHp); dexSeen.add(u.build + r.dex);
  });
  assert.ok(hpSeen.size > 20 && dexSeen.size > 10);
});

test('random battle: a pack bigger than the squad is made weaker (rules scale), and a lone hero faces less than the default pack', () => {
  for (const [key, sc] of Object.entries(RR.scale)) {
    const [h, m] = key.split('v').map(Number);
    if (m > h) { assert.ok(sc.hp < 1 && sc.damage < 1, key + ' should be weaker than the default'); }
  }
  assert.ok(RR.scale['1v2'].hp < RR.scale['2v2'].hp && RR.scale['2v3'].hp < RR.scale['3v3'].hp);
  const avg = (opt) => { let t = 0, n = 0; for (const s of randomBattles(80, opt)) E.enemies(s).forEach((u) => { t += u.maxHp; n++; }); return t / n; };
  assert.ok(avg({ heroes: 1, monsters: 3 }) < avg({ heroes: 3, monsters: 3 }) && avg({ heroes: 3, monsters: 3 }) < avg({ heroes: 3, monsters: 1 }));
  const dmg = (opt) => { let t = 0, n = 0; for (const s of randomBattles(80, opt)) E.enemies(s).forEach((u) => { t += s.rules[u.id].damageMult; n++; }); return t / n; };
  assert.ok(dmg({ heroes: 1, monsters: 3 }) < dmg({ heroes: 3, monsters: 3 }));
});

test('random battle: heroes usually match or outnumber the monsters', () => {
  let more = 0, n = 600;
  for (const s of randomBattles(n)) if (s.random.monsters > s.random.heroes) more++;
  assert.ok(more / n < 0.25, 'pack bigger in ' + more / n);
  assert.ok(more > 0);
});

test('random battle: the same seed builds and plays the same battle, a different seed another', () => {
  const a = E.newRandomGame(BASE, 42), b = E.newRandomGame(BASE, 42), c = E.newRandomGame(BASE, 43);
  assert.equal(sig(a), sig(b)); assert.notEqual(sig(a), sig(c));
  const x = playAi(E.newRandomGame(BASE, 9)), y = playAi(E.newRandomGame(BASE, 9));
  assert.equal(JSON.stringify(x), JSON.stringify(y));
  assert.ok(x.phase === 'won' || x.phase === 'lost');
});

test('hero AI: plans fit the round, use the hero\'s own moves, and attack foes (not allies)', () => {
  for (const s of randomBattles(60)) {
    E.planSide(s, 'hero');
    E.heroes(s).forEach((h) => {
      assert.ok(E.used(s.rules, h.id, h.plan) <= s.rules.roundTicks);
      h.plan.forEach((a) => { assert.ok(E.moveSet(s.rules, h.id).includes(a.type)); if (a.target) assert.equal(E.byId(s, a.target).side, 'enemy'); });
    });
  }
});

test('hero AI: a Fighter beside its foe strikes; a Ranger in sight of its foe shoots from where it stands', () => {
  const lone = (seed, build, at, foeAt) => {
    const s = E.newRandomGame(BASE, seed, { heroes: 1, monsters: 1 }), h = E.heroes(s)[0], m = E.enemies(s)[0];
    E.applyBuild(s.rules, build, 'hero'); h.build = build; h.hp = h.maxHp = s.rules.hero.hp;
    [h.q, h.r] = at; [m.q, m.r] = foeAt; E.planSide(s, 'hero');
    return h.plan;
  };
  for (let seed = 1; seed <= 10; seed++) {
    assert.ok(lone(seed, 'fighter', [0, 2], [0, 1]).some((a) => ['strike', 'cleave', 'thrust'].includes(a.type)));
    assert.ok(lone(seed, 'ranger', [0, 3], [0, -1]).some((a) => ['quickShot', 'aimedShot'].includes(a.type)));
  }
});

test('hero AI: shoots through an ally in its line of fire instead of sidestepping', () => {
  const s = E.newRandomGame(BASE, 11, { heroes: 2, monsters: 1 });
  const [a, b] = E.heroes(s), m = E.enemies(s)[0];
  E.applyBuild(s.rules, 'ranger', 'hero'); a.build = 'ranger'; s.rules.hero2.dex = 14;
  a.q = 0; a.r = 3; b.q = 0; b.r = 2; m.q = 0; m.r = -2;
  assert.equal(E.lineClear(s, a, a, m), true);                      // b is in the line, but shots pass through it
  E.planSide(s, 'hero');
  assert.ok(a.plan.some((x) => E.aims(s.rules, x.type)), 'it attacks from where it stands: ' + JSON.stringify(a.plan));
});

test('balance: the computer-played heroes win about half of random battles (45-65%), and no hero-count against monster-count is hopeless or a walkover', () => {
  const n = 400, cells = {}; let wins = 0;
  for (let seed = 1; seed <= n; seed++) {
    const s0 = E.newRandomGame(REAL, seed), k = s0.random.heroes + 'v' + s0.random.monsters, s = playAi(s0);
    (cells[k] = cells[k] || { n: 0, w: 0 }).n++; if (s.phase === 'won') { wins++; cells[k].w++; }
  }
  console.log(`random battles: heroes win ${(100 * wins / n).toFixed(1)}% of ${n} (npm run random for 1000)`);
  assert.ok(wins / n >= 0.45 && wins / n <= 0.65, 'overall ' + wins / n);
  for (const [k, c] of Object.entries(cells)) if (c.n >= 40) assert.ok(c.w / c.n >= 0.3 && c.w / c.n <= 0.8, `${k} ${c.w}/${c.n}`);
});

test('damageMult scales a unit\'s hits', () => {
  const s = setup({ hero: [0, 3], enemy: [0, 1], accuracy: 0 });
  s.rules.hero.damageMult = 2; s.rules.enemy.damageMult = 1;
  plan(s, SHOT);
  const before = s.enemy.hp, res = E.resolveRound(s);
  assert.equal(before - E.byId(res.state, 'enemy').hp, 2 * BASE.moves.quickShot.damage);
});

test('classic rounds double every move cost and the beam wind-up; the tick clock keeps the base costs', () => {
  const R = E.newGame(REAL, 1, 'ranger').rules;
  assert.equal(REAL.costScale, 2);
  const base = (id, type) => E.baseCost(Object.assign({}, R, { costScale: 1 }), id, type);
  for (const type of ['step', 'dash', 'quickShot', 'aimedShot']) assert.equal(E.baseCost(R, 'hero', type), 2 * base('hero', type));
  assert.equal(E.cost(R, 'hero', 'quickShot'), Math.round(20 * (1 - 0.05 * 6)));                // Dex 16: 30% off the doubled 20
  assert.equal(E.baseCost(R, 'enemy', 'foeBeam'), 50);
  assert.equal(E.windupTicks(R, 'enemy', 'foeBeam'), 20);                                       // 10 wind-up doubles; cost 50 at Int 10
  assert.equal(R.roundTicks, 60);                                                               // the round stays 60 ticks
  const T = E.tickRules(REAL);
  assert.equal(E.baseCost(T, 'enemy', 'foeBeam'), 25);
  assert.equal(E.windupTicks(T, 'enemy', 'foeBeam'), 10);
  assert.equal(E.cost(T, 'hero', 'step'), 12);
});


/* ---- classic planning: ghosts, swaps, chains and clashes ---- */
const E0 = { enemy: [0, -3], enemy2: [3, -3] };
test('planning: a hex an ally has claimed is blocked for the next hero; clearing the plan frees it', () => {
  const s = squadGame(['fighter', 'fighter'], { hero: [-1, 2], hero2: [1, 2], ...E0 });
  act(s, 'hero', { type: 'step', dir: 0 });                                     // hero claims 0,2
  E.setActive(s, 'hero2');
  assert.ok(!E.legalMoves(s, 'step').some((m) => m.q === 0 && m.r === 2));
  assert.ok(!E.canAdd(s, { type: 'step', dir: 3 }));
  E.setActive(s, 'hero'); E.clearPlan(s); E.setActive(s, 'hero2');
  assert.ok(E.canAdd(s, { type: 'step', dir: 3 }), 'the claim is gone');
});
test('planning: a hex an ally is leaving is a legal destination, and the move works in the round', () => {
  const s = squadGame(['fighter', 'fighter'], { hero: [0, 1], hero2: [1, 1], ...E0 });
  act(s, 'hero2', { type: 'step', dir: 0 });                                    // hero2 leaves 1,1
  act(s, 'hero', { type: 'step', dir: 0 });                                     // hero steps into it
  assert.deepEqual(E.projection(s, null, 'hero')[0], { q: 1, r: 1 });
  const r = E.resolveRound(s).state;
  assert.deepEqual([r.hero.q, r.hero.r, r.hero2.q, r.hero2.r], [1, 1, 2, 1]);
});
test('planning: if the ally changes its mind, the plan that leaned on its hex is cut back', () => {
  const s = squadGame(['fighter', 'fighter'], { hero: [0, 1], hero2: [1, 1], ...E0 });
  act(s, 'hero2', { type: 'step', dir: 0 });
  act(s, 'hero', { type: 'step', dir: 0 });
  E.setActive(s, 'hero2'); E.clearPlan(s);
  assert.equal(s.hero.plan.length, 1, 'an ally with no plan is open ground');
  plan(s, { type: 'guard' });                                                      // hero2 now stays put and guards
  assert.equal(s.hero.plan.length, 0);
});
test('allies can swap places', () => {
  const s = squadGame(['fighter', 'fighter'], { hero: [0, 1], hero2: [1, 1], ...E0 });
  act(s, 'hero', { type: 'step', dir: 0 });
  act(s, 'hero2', { type: 'step', dir: 3 });
  const r = E.resolveRound(s);
  assert.deepEqual(r.frames[0].moves.map((m) => m.blocked), [false, false]);
  assert.deepEqual([r.state.hero.q, r.state.hero2.q], [1, 0]);
});
test('three heroes in a line can all step forward together (planned front to back)', () => {
  const s = squadGame(['fighter', 'fighter', 'fighter'], { hero: [-1, 1], hero2: [0, 1], hero3: [1, 1], ...E0 });
  act(s, 'hero3', { type: 'step', dir: 0 });
  act(s, 'hero2', { type: 'step', dir: 0 });
  act(s, 'hero', { type: 'step', dir: 0 });
  const r = E.resolveRound(s).state;
  assert.deepEqual([r.hero.q, r.hero2.q, r.hero3.q], [0, 1, 2]);
  assert.ok(r.units.every((u, i, a) => a.every((v, j) => i === j || u.q !== v.q || u.r !== v.r)));
});
test('a hero and an enemy aiming at one hex both stop short and face each other', () => {
  const s = squadGame(['fighter'], { hero: [-2, 0], enemy: [2, 0], enemy2: [3, -3] });
  s.units.forEach((u) => { if (u.side === 'enemy') u.plan = []; });
  s.hero.plan = [{ type: 'dash', by: { q: 2, r: 0 } }];                         // dash to 0,0
  s.enemy.plan = [{ type: 'dash', by: { q: -2, r: 0 } }];                       // dash to 0,0
  const r = E.resolveRound(s);
  assert.deepEqual([r.state.hero.q, r.state.enemy.q], [-1, 1]);
  assert.ok(r.frames[0].moves.every((m) => m.clash && !m.blocked));
  const f = r.frames[0].end;
  assert.ok(E.angDiff(f.hero.facing, 0) < 1e-6 && E.angDiff(f.enemy.facing, 180) < 1e-6);
  const t = squadGame(['fighter'], { hero: [-1, 0], enemy: [1, 0], enemy2: [3, -3] });
  t.units.forEach((u) => { if (u.side === 'enemy') u.plan = []; });
  t.hero.plan = [{ type: 'step', by: { q: 1, r: 0 } }]; t.enemy.plan = [{ type: 'step', by: { q: -1, r: 0 } }];
  const rt = E.resolveRound(t).state;
  assert.deepEqual([rt.hero.q, rt.enemy.q], [-1, 1], 'one-hex steps stop where they stood');
});
test('final guard: no two units ever end a round on one hex', () => {
  const s = squadGame(['fighter', 'fighter'], { hero: [-1, 0], hero2: [1, 2], enemy: [1, 0], enemy2: [3, -3] });
  s.units.forEach((u) => { if (u.side === 'enemy') u.plan = []; });
  s.hero.plan = [{ type: 'step', by: { q: 1, r: 0 } }]; s.enemy.plan = [{ type: 'step', by: { q: -1, r: 0 } }];
  const r = E.resolveRound(s).state;
  const keys = r.units.filter((u) => u.alive).map((u) => u.q + ',' + u.r);
  assert.equal(new Set(keys).size, keys.length);
});
