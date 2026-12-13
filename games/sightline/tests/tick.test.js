const test = require('node:test');
const assert = require('node:assert');
const E = require('../src/engine.js');
const BASE = JSON.parse(JSON.stringify(require('../src/rules.js'))); BASE.costScale = 1;   // as tickRules does: the tick clock uses the base costs
require('../src/tick.js');

// A one-hero, one-enemy tick game with perfect accuracy, units placed where the test wants them.
function setup({ hero = [0, 3], enemy = [0, -3], set, rules = {} } = {}) {
  const r = JSON.parse(JSON.stringify(BASE));
  for (const m of Object.values(r.moves)) if (m.cone !== undefined) m.cone = 0;
  r.hero.set = set || ['step', 'dash', 'quickShot', 'aimedShot', 'beam', 'blink', 'fireBolt', 'guard'];
  Object.assign(r, rules);
  const s = E.newGame(r, 7);
  s.phase = 'plan';
  [s.hero.q, s.hero.r] = hero; [s.enemy.q, s.enemy.r] = enemy;
  s.hero.facing = E.angleToward(s.hero, s.enemy); s.enemy.facing = E.angleToward(s.enemy, s.hero);
  return E.startTick(s);
}
const act = (s, a) => { const r = E.tickAct(s, a); assert.ok(r.ok, r.why); return r; };

test('every unit starts at clock 0; ties go to higher Dex, then heroes before enemies', () => {
  const s = setup();
  assert.deepEqual(s.units.map((u) => u.clock), [0, 0]);
  assert.equal(E.tickActor(s).id, 'hero');                         // same Dex: the hero first
  s.rules.enemy.dex = 12; assert.equal(E.tickActor(s).id, 'enemy'); // higher Dex first
  s.rules.enemy.dex = 10; s.rules.hero.dex = 8; assert.equal(E.tickActor(s).id, 'enemy');
});

test('the action\'s tick cost (with Dex and Int) goes on the actor\'s clock, then the lowest clock acts', () => {
  const s = setup();
  s.rules.hero.dex = 16;                                           // Step 12 -> 8
  const r = act(s, { type: 'step', dir: 5 });
  assert.equal(r.cost, 8); assert.equal(s.hero.clock, 8);
  assert.equal(E.tickActor(s).id, 'enemy');                        // enemy still at 0
  act(s, { type: 'wait' });
  assert.equal(s.enemy.clock, E.tickWaitCost(s));
  assert.equal(E.tickActor(s).id, 'hero');                         // 8 < 10: the quick hero acts again before the enemy
});

test('a cheap action lets a unit act again before one that took a heavy action', () => {
  const s = setup({ hero: [0, 0], enemy: [3, -3] });
  act(s, { type: 'quickShot', target: 'enemy' });                  // 10 ticks
  s.enemy.clock = 25;                                              // the enemy has just used something heavy
  act(s, { type: 'step', dir: 0 });                                // hero 10 -> 22
  assert.equal(E.tickActor(s).id, 'hero');
});

test('moves land at once and cannot go onto another unit (no collisions)', () => {
  const s = setup({ hero: [0, 2], enemy: [0, 1] });
  const bad = E.tickAct(s, { type: 'step', dir: 5 });              // (1,1)? dir 5 = (1,-1): free
  assert.ok(bad.ok);
  const s2 = setup({ hero: [0, 2], enemy: [0, 1] });
  const r = E.tickAct(s2, { type: 'step', dir: 4 });               // dir 4 = (0,-1): the enemy stands there
  assert.equal(r.ok, false); assert.equal(s2.hero.clock, 0);       // refused: nothing happens, no ticks spent
  assert.equal(E.tickWhyNot(s2, 'step'), null);                    // but another direction is open
});

test('an attack hits straight away and the damage is applied at once', () => {
  const s = setup({ hero: [0, 3], enemy: [0, 0] });
  const hp0 = s.enemy.hp, r = act(s, { type: 'aimedShot', target: 'enemy' });
  assert.ok(s.enemy.hp < hp0);
  assert.equal(r.frames.length, r.ticks);
  assert.equal(r.frames[0].attacks[0].hit, 'enemy');
  assert.equal(r.frames[0].start.enemy.hp, hp0); assert.equal(r.frames[0].end.enemy.hp, s.enemy.hp);
});

test('turn order: the next units by clock, first is the actor, updating as clocks change', () => {
  const s = setup();
  let o = E.tickOrder(s, 6);
  assert.equal(o.length, 6); assert.equal(o[0].id, 'hero'); assert.equal(o[0].at, 0); assert.equal(o[1].id, 'enemy');
  act(s, { type: 'aimedShot', target: 'enemy' });                  // a heavy action: the enemy now goes first
  o = E.tickOrder(s, 6);
  assert.equal(o[0].id, 'enemy'); assert.ok(o.some((x) => x.id === 'hero'));
  assert.ok(o.every((x, i) => i === 0 || x.at >= o[i - 1].at));
  act(s, { type: 'wait' });
  assert.equal(E.tickOrder(s, 3).length, 3);
  assert.equal(E.tickOrder(s, 6)[0].at, E.tickNow(s));
});

test('enemy beam: wind-up ticks go on its clock with the line locked; it fires when its clock comes up and can be sidestepped', () => {
  const s = setup({ hero: [0, 2], enemy: [0, -1] });
  s.hero.hp = s.hero.maxHp = 40;
  s.enemy.hp = 40;
  s.hero.clock = 5; s.enemy.clock = 0;
  const wind = E.windupTicks(s.rules, 'enemy', 'foeBeam');
  assert.equal(wind, 10);
  const r = act(s, { type: 'foeBeam', target: 'hero' });
  assert.equal(s.enemy.clock, wind);
  assert.ok(s.enemy.wind && s.enemy.wind.target === 'hero');
  assert.equal(r.frames[0].attacks.length, 0);                     // nothing hit yet
  assert.equal(s.hero.hp, 40);
  // the hero acts (clock 5 < 10) and steps off the line
  assert.equal(E.tickActor(s).id, 'hero');
  act(s, { type: 'step', dir: 0 });
  assert.equal(E.tickActor(s).id, 'enemy');
  assert.equal(E.tickWhyNot(s, 'claw'), 'Must fire');
  const f = act(s, { type: 'claw' });                              // whatever it is asked, a wound-up unit fires
  assert.equal(f.type, 'fire');
  assert.equal(s.hero.hp, 40);                                     // dodged
  assert.equal(s.enemy.wind, null);
  assert.equal(s.enemy.clock, 25);                                 // 10 wind-up + 15 recovery = the beam's 25
});

test('enemy beam hits a hero that stays in line, for at most half a hero\'s hp, all at once', () => {
  const s = setup({ hero: [0, 2], enemy: [0, -1] });
  act(s, { type: 'wait' });                                        // hero: clock 10
  act(s, { type: 'foeBeam', target: 'hero' });                     // enemy: 10 wind-up; tie at 10 -> hero first
  assert.equal(E.tickActor(s).id, 'hero');
  act(s, { type: 'wait' });                                        // the hero stays put
  const r = act(s, { type: 'wait' });
  assert.equal(r.type, 'fire');
  const lost = s.hero.maxHp - s.hero.hp;
  assert.ok(lost > 0 && lost <= s.hero.maxHp / 2, 'lost ' + lost);
  assert.equal(r.frames[0].attacks[0].hit, 'hero');
});

test('a wind-up is lost when its owner dies', () => {
  const s = setup({ hero: [0, 2], enemy: [0, 1] });
  act(s, { type: 'wait' });
  act(s, { type: 'foeBeam', target: 'hero' });
  assert.ok(s.enemy.wind);
  s.enemy.hp = 0.5;
  act(s, { type: 'quickShot', target: 'enemy' });
  assert.equal(s.enemy.alive, false); assert.equal(s.enemy.wind, null);
  assert.equal(s.phase, 'won');
});

test('guard halves damage until the guarding unit\'s clock comes up again', () => {
  // the enemy claws the hero from the next hex, once with the hero guarding and once waiting
  function run(guard) {
    const s = setup({ hero: [0, 0], enemy: [0, -1] });
    s.hero.hp = s.hero.maxHp = 100; s.hero.facing = 90; s.enemy.facing = 90;
    s.rules.moves.claw.cone = 0;
    if (guard) act(s, { type: 'guard' }); else act(s, { type: 'wait' });
    const before = s.hero.hp;
    act(s, { type: 'claw', target: 'hero' });
    return before - s.hero.hp;
  }
  const plain = run(false), guarded = run(true);
  assert.ok(plain > 0);
  assert.ok(Math.abs(guarded - plain / 2) < 1e-6, plain + ' vs ' + guarded);
});

test('the battle is lost when the next unit to act has reached the tick cap', () => {
  const s = setup();
  s.rules.tick.cap = 100;
  for (let i = 0; i < 100 && s.phase === 'plan'; i++) act(s, { type: 'wait' });
  assert.equal(s.phase, 'lost'); assert.match(s.result, /Out of time/);
  assert.ok(E.tickNow(s) >= 100 && E.tickNow(s) < 100 + 2 * E.tickWaitCost(s));
  assert.equal(BASE.tick.cap, 600);                                 // and the real cap is 600
});

test('winning and losing end the game', () => {
  let s = setup({ hero: [0, 0], enemy: [0, -1] });
  s.enemy.hp = 1; act(s, { type: 'aimedShot', target: 'enemy' });
  assert.equal(s.phase, 'won');
  assert.equal(E.tickWhyNot(s, 'step'), 'Not playing');
  assert.equal(E.tickAct(s, { type: 'wait' }).ok, false);
  s = setup({ hero: [0, 0], enemy: [0, -1] });
  s.hero.hp = 0.1; s.hero.clock = 50;
  act(s, { type: 'claw', target: 'hero' });
  assert.equal(s.phase, 'lost');
});

test('the classic game is untouched: no clocks, rounds still play', () => {
  const s = E.newGame(null, 3, ['ranger']); E.startPlanning(s);
  assert.equal(s.turnMode, undefined); assert.equal(s.hero.clock, undefined);
  assert.equal(E.resolveRound(s).state.round, 2);
  assert.equal(E.tickAct(s, { type: 'wait' }).ok, false);
});

test('tick rules replace the classic balance numbers but keep the move sets and costs', () => {
  const R = E.tickRules();
  assert.deepEqual(R.random.scale, BASE.tick.scale);
  assert.equal(R.enemyHpPerHero, BASE.tick.enemyHpPerHero);
  assert.deepEqual(R.moves, BASE.moves);
  const s = E.newGame(R, 1, ['fighter', 'ranger', 'mage']);
  assert.equal(s.enemy.hp, BASE.tick.enemyHpPerHero * 3);
});

function play(s) { E.startTick(s); let n = 0; while (s.phase === 'plan' && n++ < 5000) E.tickAct(s, E.tickChoose(s, E.tickActor(s))); return s; }

test('the computer plays whole battles in tick mode, deterministically, always ending', () => {
  const a = play(E.newRandomGame(E.tickRules(), 12)), b = play(E.newRandomGame(E.tickRules(), 12));
  assert.ok(a.phase === 'won' || a.phase === 'lost');
  assert.equal(a.phase, b.phase); assert.equal(E.tickNow(a), E.tickNow(b)); assert.deepEqual(a.units.map((u) => u.hp), b.units.map((u) => u.hp));
});

test('balance: computer-played heroes win roughly 55-65% (default mixed squad and random battles)', () => {
  const R = E.tickRules(), N = 400;
  let dw = 0, rw = 0;
  for (let seed = 1; seed <= N; seed++) {
    const d = E.newGame(R, seed, ['fighter', 'ranger', 'mage']); E.startPlanning(d); dw += play(d).phase === 'won';
    rw += play(E.newRandomGame(R, seed)).phase === 'won';
  }
  assert.ok(dw / N > 0.5 && dw / N < 0.75, 'default ' + dw / N);
  assert.ok(rw / N > 0.5 && rw / N < 0.72, 'random ' + rw / N);
});
