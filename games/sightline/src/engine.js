/* Sightline engine: pure rules, no DOM. State is plain JSON (it carries its own rules).
 *
 * A round: both sides have `slots` planned actions. Slot by slot (one second each, both sides at once):
 *   1. aim is fixed: each attacker points at its target where it stands at the start of the slot (plus a random
 *      angle inside the attack's accuracy cone, drawn once per slot);
 *   2. moves resolve;
 *   3. attacks resolve against where units now stand, so stepping out of the line dodges. A shot or beam hits the
 *      first unit it passes through; a hit on the back does double.
 */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined' && module.exports;
  var DEFAULT_RULES = isNode ? require('./rules.js') : root.Sightline.RULES;

  var DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  var SQ3 = Math.sqrt(3);

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function normDeg(a) { return ((a % 360) + 360) % 360; }
  function angDiff(a, b) { var d = normDeg(a - b); return Math.abs(d > 180 ? d - 360 : d); }
  function hexFromPixel(x, y) {
    var qf = (SQ3 / 3) * x - y / 3, rf = (2 / 3) * y, sf = -qf - rf;
    var q = Math.round(qf), r = Math.round(rf), t = Math.round(sf);
    var dq = Math.abs(q - qf), dr = Math.abs(r - rf), dt = Math.abs(t - sf);
    if (dq > dr && dq > dt) q = -r - t; else if (dr > dt) r = -q - t;
    return { q: q + 0, r: r + 0 };
  }
  // Seeded RNG (mulberry32); the state lives in s.rng so a run replays.
  function nextRand(s) {
    var a = (s.rng = (s.rng + 0x6D2B79F5) | 0);
    a = Math.imul(a ^ (a >>> 15), a | 1);
    a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  }
  function inBoard(rules, q, r) { return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= rules.radius; }
  function dist(a, b) {
    var dq = a.q - b.q, dr = a.r - b.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }
  function toPixel(q, r) { return { x: SQ3 * (q + r / 2), y: 1.5 * r }; }
  function angleToward(a, b) {
    var pa = toPixel(a.q, a.r), pb = toPixel(b.q, b.r);
    return normDeg(Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180 / Math.PI);
  }
  function neighbor(h, d) { return { q: h.q + DIRS[d][0], r: h.r + DIRS[d][1] }; }
  function dirBetween(a, b) {
    for (var d = 0; d < 6; d++) if (a.q + DIRS[d][0] === b.q && a.r + DIRS[d][1] === b.r) return d;
    return -1;
  }
  function same(a, b) { return a.q === b.q && a.r === b.r; }
  function allHexes(rules) {
    var out = [];
    for (var r = -rules.radius; r <= rules.radius; r++)
      for (var q = -rules.radius; q <= rules.radius; q++)
        if (inBoard(rules, q, r)) out.push({ q: q, r: r });
    return out;
  }

  /* ---- state ---- */
  function makeUnit(id, def) {
    return { id: id, name: def.name, q: def.q, r: def.r, hp: def.hp, maxHp: def.hp, alive: true, facing: 0 };
  }
  function units(s) { return [s.hero, s.enemy]; }
  function other(s, u) { return u.id === 'hero' ? s.enemy : s.hero; }
  function emptyPlan(R) { var a = []; for (var i = 0; i < R.slots; i++) a.push(null); return a; }

  function newGame(rules, seed) {
    rules = clone(rules || DEFAULT_RULES);
    var s = {
      rules: rules,
      rng: (seed === undefined ? rules.seed || 1 : seed) >>> 0,
      phase: 'plan',               // plan | won | lost
      round: 1,
      result: null,
      hero: makeUnit('hero', rules.hero),
      enemy: makeUnit('enemy', rules.enemy),
      plan: emptyPlan(rules),      // the hero's slots: null | {type:'move',dir} | {type:'shot'|'beam', target:'enemy'}
      enemyTarget: 'hero',         // what the player is shown of the enemy's plan
      enemyPlan: null,             // hidden: same shape as plan
    };
    s.hero.facing = angleToward(s.hero, s.enemy);
    s.enemy.facing = angleToward(s.enemy, s.hero);
    planEnemy(s);
    return s;
  }

  /* ---- the hero's plan ---- */
  // Where the hero expects to stand after each slot of its plan (blocked steps are only found out in the round).
  function projection(s, plan) {
    var p = { q: s.hero.q, r: s.hero.r }, out = [];
    for (var i = 0; i < s.rules.slots; i++) {
      var a = (plan || s.plan)[i];
      if (a && a.type === 'move') {
        var n = neighbor(p, a.dir);
        if (inBoard(s.rules, n.q, n.r) && !same(n, s.enemy)) p = n;
      }
      out.push({ q: p.q, r: p.r });
    }
    return out;
  }
  // Where the hero stands at the start of `slot` according to the plan.
  function posBefore(s, slot) { return slot === 0 ? { q: s.hero.q, r: s.hero.r } : projection(s)[slot - 1]; }
  function legalMoves(s, slot) {
    var p = posBefore(s, slot), out = [];
    for (var d = 0; d < 6; d++) {
      var n = neighbor(p, d);
      if (inBoard(s.rules, n.q, n.r) && !same(n, s.enemy)) out.push({ dir: d, q: n.q, r: n.r });
    }
    return out;
  }
  function canPlan(s, slot, action) {
    if (s.phase !== 'plan' || !(slot >= 0 && slot < s.rules.slots) || slot !== Math.floor(slot)) return false;
    if (action === null || action === undefined) return true;
    if (action.type === 'move') return legalMoves(s, slot).some(function (m) { return m.dir === action.dir; });
    return !!s.rules.hero.attacks[action.type] && (action.target === undefined || action.target === 'enemy');
  }
  function setSlot(s, slot, action) {
    if (!canPlan(s, slot, action)) return false;
    s.plan[slot] = action ? (action.type === 'move' ? { type: 'move', dir: action.dir } : { type: action.type, target: 'enemy' }) : null;
    for (var i = slot + 1; i < s.rules.slots; i++) {      // a changed step can leave a later step off the board
      var a = s.plan[i];
      if (a && a.type === 'move' && !legalMoves(s, i).some(function (m) { return m.dir === a.dir; })) s.plan[i] = null;
    }
    return true;
  }
  // The cone the hero's attack in `slot` is drawn from, aimed at the enemy where it stands now.
  function previewCone(s, slot) {
    var a = s.plan[slot];
    if (!a || a.type === 'move') return null;
    var p = posBefore(s, slot), def = s.rules.hero.attacks[a.type];
    return { type: a.type, q: p.q, r: p.r, angle: angleToward(p, s.enemy), width: def.accuracy, range: def.range };
  }

  /* ---- enemy AI ---- */
  function stepToward(s, from, goal, avoid) {
    var best = null, bd = dist(from, goal);
    for (var d = 0; d < 6; d++) {
      var n = neighbor(from, d);
      if (!inBoard(s.rules, n.q, n.r) || same(n, avoid)) continue;
      var nd = dist(n, goal);
      if (nd < bd) { bd = nd; best = { dir: d, q: n.q, r: n.r }; }
    }
    return best;
  }
  function planEnemy(s) {
    var R = s.rules, ai = R.enemy.ai, e = { q: s.enemy.q, r: s.enemy.r }, h = s.hero;
    var w = dist(e, h) > ai.farFrom ? ai.far : ai.near;
    var roll = nextRand(s) * (w.close + w.flank + w.beam), mode = roll < w.close ? 'close' : roll < w.close + w.flank ? 'flank' : 'beam';
    var goal = h;
    if (mode === 'flank') {                  // the hex beside the hero that is furthest round from where it faces
      var bestA = -1;
      for (var d = 0; d < 6; d++) {
        var n = neighbor(h, d);
        if (!inBoard(R, n.q, n.r)) continue;
        var a = angDiff(angleToward(h, n), h.facing);
        if (a > bestA) { bestA = a; goal = n; }
      }
    }
    var plan = [];
    for (var i = 0; i < R.slots; i++) {
      var step = null;
      if (mode === 'close' && dist(e, h) > 1) step = stepToward(s, e, h, h);
      else if (mode === 'flank' && !same(e, goal)) step = stepToward(s, e, goal, h);
      if (step) { plan.push({ type: 'move', dir: step.dir }); e = { q: step.q, r: step.r }; }
      else plan.push({ type: 'beam', target: 'hero' });
    }
    s.enemyPlan = plan;
    s.enemyMode = mode;
    return plan;
  }

  /* ---- rays ---- */
  // First living unit (other than `from`) that a ray from `from` along `ang` passes through, or null.
  function castRay(s, from, ang, range) {
    var o = toPixel(from.q, from.r), rad = ang * Math.PI / 180, dx = Math.cos(rad), dy = Math.sin(rad), best = null;
    units(s).forEach(function (u) {
      if (u === from || !u.alive) return;
      var c = toPixel(u.q, u.r), vx = c.x - o.x, vy = c.y - o.y, t = vx * dx + vy * dy;
      if (t <= 0 || Math.abs(vx * dy - vy * dx) > s.rules.unitRadius) return;
      if (range !== null && range !== undefined && t / SQ3 > range + 1e-9) return;
      if (!best || t < best.t) best = { unit: u, t: t };
    });
    return best;
  }

  /* ---- a round ---- */
  function resolveMoves(s, acts, moves) {
    var R = s.rules, tent = {};
    units(s).forEach(function (u) {
      var a = acts[u.id];
      if (!u.alive || !a || a.type !== 'move') return;
      var to = neighbor(u, a.dir);
      tent[u.id] = { to: to, ok: inBoard(R, to.q, to.r) };
      u.facing = a.dir * 60;
    });
    for (var pass = 0; pass < 3; pass++) {              // each pass judges everyone from the same snapshot
      var fail = [];
      units(s).forEach(function (u) {
        var t = tent[u.id];
        if (!t || !t.ok) return;
        var o = other(s, u), ot = tent[o.id], oEnd = (ot && ot.ok) ? ot.to : o;
        if (same(t.to, oEnd) || (same(t.to, o) && ot && ot.ok && same(ot.to, u))) fail.push(u.id);
      });
      fail.forEach(function (id) { tent[id].ok = false; });
    }
    units(s).forEach(function (u) {
      var t = tent[u.id];
      if (!t) return;
      var from = { q: u.q, r: u.r };
      if (t.ok) { u.q = t.to.q; u.r = t.to.r; }
      moves.push({ id: u.id, from: from, to: { q: u.q, r: u.r }, blocked: !t.ok });
    });
  }

  // Pure: returns { frames, state } without touching `s`. One frame per slot played (the round stops early when
  // someone falls). Offsets are drawn up front, so a round's randomness does not depend on how it unfolds.
  function resolveRound(s) {
    var next = clone(s), R = next.rules, N = R.slots, frames = [], offs = { hero: [], enemy: [] };
    for (var t = 0; t < N; t++) { offs.hero.push(nextRand(next) * 2 - 1); offs.enemy.push(nextRand(next) * 2 - 1); }
    var plans = { hero: next.plan, enemy: next.enemyPlan };
    for (t = 0; t < N; t++) {
      var f = { slot: t, start: snap(next), moves: [], attacks: [] };
      var acts = { hero: plans.hero[t], enemy: plans.enemy[t] };
      var base = {};                                    // aim is fixed from where everyone stands now
      units(next).forEach(function (u) { base[u.id] = angleToward(u, other(next, u)); });
      resolveMoves(next, acts, f.moves);
      var dealt = [];
      units(next).forEach(function (u) {
        var a = acts[u.id];
        if (!u.alive || !a || a.type === 'move') return;
        var def = R[u.id].attacks[a.type], ang = normDeg(base[u.id] + offs[u.id][t] * def.accuracy / 2);
        var foe = other(next, u), hit = castRay(next, u, ang, def.range), o = toPixel(u.q, u.r);
        var rec = { by: u.id, type: a.type, ox: o.x, oy: o.y, angle: ang, aim: base[u.id], width: def.accuracy,
                    range: def.range, target: foe.id, hit: null, damage: 0, behind: false };
        if (hit) {
          var behind = angDiff(ang, hit.unit.facing) <= R.behindDeg + 1e-9;
          rec.hit = hit.unit.id; rec.behind = behind; rec.len = hit.t;
          rec.damage = def.damage * (behind ? R.behindMultiplier : 1);
          dealt.push({ unit: hit.unit, damage: rec.damage });
        }
        f.attacks.push(rec);
      });
      dealt.forEach(function (d) { d.unit.hp = Math.max(0, d.unit.hp - d.damage); d.unit.alive = d.unit.hp > 0; });
      units(next).forEach(function (u) {                // attackers end up facing their target
        var a = acts[u.id];
        if (u.alive && a && a.type !== 'move') u.facing = angleToward(u, other(next, u));
      });
      f.end = snap(next);
      frames.push(f);
      if (!next.hero.alive || !next.enemy.alive) break;
    }
    if (!next.hero.alive) { next.phase = 'lost'; next.result = next.enemy.alive ? 'The hero falls.' : 'Both fall together.'; }
    else if (!next.enemy.alive) { next.phase = 'won'; next.result = 'The enemy falls.'; }
    else { next.round++; next.plan = emptyPlan(R); planEnemy(next); }
    return { frames: frames, state: next };
  }
  function snap(s) {
    var o = {};
    units(s).forEach(function (u) { o[u.id] = { q: u.q, r: u.r, facing: u.facing, hp: u.hp, alive: u.alive }; });
    return o;
  }

  var api = {
    DIRS: DIRS, clone: clone, normDeg: normDeg, angDiff: angDiff, hexFromPixel: hexFromPixel, nextRand: nextRand,
    dist: dist, inBoard: inBoard, toPixel: toPixel, angleToward: angleToward, neighbor: neighbor, dirBetween: dirBetween,
    allHexes: allHexes, newGame: newGame, projection: projection, posBefore: posBefore, legalMoves: legalMoves,
    canPlan: canPlan, setSlot: setSlot, previewCone: previewCone, planEnemy: planEnemy, castRay: castRay,
    resolveRound: resolveRound,
  };
  if (isNode) module.exports = api;
  else { root.Sightline = root.Sightline || {}; Object.assign(root.Sightline, api); }
})(typeof window !== 'undefined' ? window : globalThis);
