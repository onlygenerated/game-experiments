/* Sightline engine: pure rules, no DOM. State is plain JSON (it carries its own rules).
 *
 * A round is rules.roundTicks ticks long for both sides. Each side fills it with an ordered list of actions, each with
 * a tick cost (rules.costs); an action starts when the ones before it have finished, and whatever time is left at the
 * end is Wait (the unit stands still). Nothing carries over into the next round. Tick by tick, both sides at once:
 *   1. aim is locked when an action starts: the attacker points at its target where it stands then (plus a random
 *      angle inside the attack's accuracy cone, drawn once per action). A beam keeps that line for its whole span;
 *   2. moves resolve (a move and a shot take effect on their first tick; a beam is on for every tick of its span);
 *   3. attacks resolve against where units now stand, so stepping out of the line dodges. A shot or beam hits the
 *      first unit it passes through; a hit on the back does double. A beam's damage is split over its ticks.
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
  function ticksPerRound(R) { return R.roundTicks; }
  // Tick cost of an action type for a unit (a unit's own `costs` override the shared ones).
  // The base cost is then shortened by the stat that goes with the action's kind (see rules.statCost).
  function baseCost(R, id, type) { var c = (R[id].costs && R[id].costs[type] !== undefined) ? R[id].costs : R.costs; return c[type]; }
  function cost(R, id, type) {
    var b = baseCost(R, id, type);
    if (b === undefined) return undefined;
    var k = R.statCost, stat = R[id][R.statOf[R.kinds[type]]];
    if (stat === undefined) return b;
    return Math.max(1, Math.round(Math.max(b * k.floor, b * (1 - k.perPoint * (stat - k.baseStat)))));
  }
  // A plan laid out on the clock: [{ i, start, cost, act }]. Time after the last action is Wait.
  function schedule(R, id, plan) {
    var out = [], at = 0;
    (plan || []).forEach(function (a, i) { var c = cost(R, id, a.type); out.push({ i: i, start: at, cost: c, act: a }); at += c; });
    return out;
  }
  function used(R, id, plan) { var n = 0; (plan || []).forEach(function (a) { n += cost(R, id, a.type); }); return n; }
  function remaining(s) { return s.rules.roundTicks - used(s.rules, 'hero', s.plan); }

  // Apply a hero build (stats from rules.builds) to a rules object; returns false for an unknown build.
  function applyBuild(rules, key) {
    var b = rules.builds && rules.builds[key];
    if (!b) return false;
    rules.hero.build = key; rules.hero.dex = b.dex; rules.hero.int = b.int;
    return true;
  }
  function newGame(rules, seed, build) {
    rules = clone(rules || DEFAULT_RULES);
    if (build) applyBuild(rules, build);
    var s = {
      rules: rules,
      rng: (seed === undefined ? rules.seed || 1 : seed) >>> 0,
      phase: 'place',              // place (choose the hero's start hex) | plan | won | lost
      round: 1,
      result: null,
      hero: makeUnit('hero', rules.hero),
      enemy: makeUnit('enemy', rules.enemy),
      plan: [],                    // the hero's actions in order: {type:'move',dir} | {type:'shot'|'beam', target:'enemy'}
      enemyTarget: 'hero',         // what the player is shown of the enemy's plan
      enemyPlan: null,             // hidden: same shape as plan, filling the same round
    };
    s.hero.facing = angleToward(s.hero, s.enemy);
    s.enemy.facing = angleToward(s.enemy, s.hero);
    planEnemy(s);
    return s;
  }

  /* ---- placing the hero (before round 1) ---- */
  function canPlace(s, q, r) {
    return s.phase === 'place' && inBoard(s.rules, q, r) && r >= s.rules.hero.startMinR && !same({ q: q, r: r }, s.enemy);
  }
  function placeHero(s, q, r) {
    if (!canPlace(s, q, r)) return false;
    s.hero.q = q; s.hero.r = r; s.hero.facing = angleToward(s.hero, s.enemy);
    return true;
  }
  // Pick the hero build before placing (changes the hero's stats and so every cost).
  function setBuild(s, key) { return s.phase === 'place' && applyBuild(s.rules, key); }
  function startPlanning(s) {
    if (s.phase !== 'place') return false;
    s.phase = 'plan'; s.enemy.facing = angleToward(s.enemy, s.hero); planEnemy(s);
    return true;
  }

  /* ---- the hero's plan ---- */
  // Where the hero expects to stand after each action of its plan (blocked steps are only found out in the round).
  function projection(s, plan) {
    var p = { q: s.hero.q, r: s.hero.r }, out = [];
    (plan || s.plan).forEach(function (a) {
      if (a.type === 'move') {
        var n = neighbor(p, a.dir);
        if (inBoard(s.rules, n.q, n.r) && !same(n, s.enemy)) p = n;
      }
      out.push({ q: p.q, r: p.r });
    });
    return out;
  }
  // Where the hero stands before action `i` according to the plan (i = plan length: where it ends up).
  function posBefore(s, i) { return i === 0 ? { q: s.hero.q, r: s.hero.r } : projection(s)[i - 1]; }
  // Steps open to the next move added to the plan.
  function legalMoves(s) {
    var p = posBefore(s, s.plan.length), out = [];
    for (var d = 0; d < 6; d++) {
      var n = neighbor(p, d);
      if (inBoard(s.rules, n.q, n.r) && !same(n, s.enemy)) out.push({ dir: d, q: n.q, r: n.r });
    }
    return out;
  }
  // An action fits if the round has the time left for it (an overflowing action cannot be added).
  function canAdd(s, action) {
    if (s.phase !== 'plan' || !action || cost(s.rules, 'hero', action.type) === undefined) return false;
    if (action.type !== 'move' && !s.rules.hero.attacks[action.type]) return false;
    if (action.type === 'move' && !legalMoves(s).some(function (m) { return m.dir === action.dir; })) return false;
    if (action.type !== 'move' && action.target !== undefined && action.target !== 'enemy') return false;
    return cost(s.rules, 'hero', action.type) <= remaining(s);
  }
  function addAction(s, action) {
    if (!canAdd(s, action)) return false;
    s.plan.push(action.type === 'move' ? { type: 'move', dir: action.dir } : { type: action.type, target: 'enemy' });
    return true;
  }
  // Drop action `i`; later steps that no longer fit the board are dropped too.
  function removeAction(s, i) {
    if (s.phase !== 'plan' || !(i >= 0 && i < s.plan.length)) return false;
    var rest = s.plan.slice(i + 1);
    s.plan.length = i;
    rest.forEach(function (a) { addAction(s, a); });
    return true;
  }
  function undo(s) { return removeAction(s, s.plan.length - 1); }
  function clearPlan(s) { if (s.phase !== 'plan') return false; s.plan = []; return true; }
  // The cone the hero's attack number `i` is drawn from, aimed at the enemy where it stands now.
  function previewCone(s, i) {
    var a = s.plan[i];
    if (!a || a.type === 'move') return null;
    var p = posBefore(s, i), def = s.rules.hero.attacks[a.type];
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
    var plan = [], left = R.roundTicks, mc = cost(R, 'enemy', 'move');
    for (;;) {                                // steps first, while there is time and somewhere to go
      var step = null;
      if (left < mc || plan.length >= ai.maxSteps) break;
      if (mode === 'close' && dist(e, h) > 1) step = stepToward(s, e, h, h);
      else if (mode === 'flank' && !same(e, goal)) step = stepToward(s, e, goal, h);
      if (!step) break;
      plan.push({ type: 'move', dir: step.dir }); e = { q: step.q, r: step.r }; left -= mc;
    }
    ['beam', 'shot'].forEach(function (type) {  // then fill what is left with attacks (anything unused is Wait)
      if (!R.enemy.attacks[type]) return;
      while (left >= cost(R, 'enemy', type)) { plan.push({ type: type, target: 'hero' }); left -= cost(R, 'enemy', type); }
    });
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

  // Pure: returns { frames, state, ticks } without touching `s`. One frame per tick played (the round stops early when
  // someone falls). Offsets are drawn up front, so a round's randomness does not depend on how it unfolds.
  function resolveRound(s) {
    var next = clone(s), R = next.rules, T = ticksPerRound(R), frames = [], offs = { hero: [], enemy: [] }, base = {};
    var plans = { hero: next.plan, enemy: next.enemyPlan }, sched = {};
    ['hero', 'enemy'].forEach(function (id) {
      sched[id] = schedule(R, id, plans[id]);
      plans[id].forEach(function () { offs[id].push(nextRand(next) * 2 - 1); });
    });
    for (var t = 0; t < T; t++) {
      var f = { tick: t, act: {}, start: snap(next), moves: [], attacks: [] };
      var acts = {}, ent = {};
      ['hero', 'enemy'].forEach(function (id) {
        var e = sched[id].filter(function (x) { return t >= x.start && t < x.start + x.cost; })[0] || null;
        ent[id] = e; f.act[id] = e ? e.i : -1;          // -1 = Wait
        acts[id] = e && (e.act.type === 'beam' || t === e.start) ? e.act : null;   // only a beam lasts past its first tick
      });
      units(next).forEach(function (u) {                // aim is locked on an action's first tick, from where everyone stands
        if (ent[u.id] && t === ent[u.id].start) base[u.id] = angleToward(u, other(next, u));
      });
      resolveMoves(next, acts, f.moves);
      var dealt = [];
      units(next).forEach(function (u) {
        var a = acts[u.id];
        if (!u.alive || !a || a.type === 'move') return;
        var e = ent[u.id], def = R[u.id].attacks[a.type], ang = normDeg(base[u.id] + offs[u.id][e.i] * def.accuracy / 2);
        var foe = other(next, u), hit = castRay(next, u, ang, def.range), o = toPixel(u.q, u.r);
        var rec = { by: u.id, type: a.type, ox: o.x, oy: o.y, angle: ang, aim: base[u.id], width: def.accuracy,
                    range: def.range, target: foe.id, hit: null, damage: 0, behind: false, act: e.i, last: t === e.start + e.cost - 1 };
        if (hit) {
          var behind = angDiff(ang, hit.unit.facing) <= R.behindDeg + 1e-9;
          rec.hit = hit.unit.id; rec.behind = behind; rec.len = hit.t;
          rec.damage = def.damage / (a.type === 'beam' ? e.cost : 1) * (behind ? R.behindMultiplier : 1);
          dealt.push({ unit: hit.unit, damage: rec.damage });
        }
        f.attacks.push(rec);
      });
      dealt.forEach(function (d) { d.unit.hp = Math.max(0, Math.round((d.unit.hp - d.damage) * 1e6) / 1e6); d.unit.alive = d.unit.hp > 0; });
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
    else { next.round++; next.plan = []; planEnemy(next); }
    return { frames: frames, state: next, ticks: T };
  }
  function snap(s) {
    var o = {};
    units(s).forEach(function (u) { o[u.id] = { q: u.q, r: u.r, facing: u.facing, hp: u.hp, alive: u.alive }; });
    return o;
  }

  var api = {
    DIRS: DIRS, clone: clone, normDeg: normDeg, angDiff: angDiff, hexFromPixel: hexFromPixel, nextRand: nextRand,
    dist: dist, inBoard: inBoard, toPixel: toPixel, angleToward: angleToward, neighbor: neighbor, dirBetween: dirBetween,
    allHexes: allHexes, baseCost: baseCost, applyBuild: applyBuild, setBuild: setBuild, ticksPerRound: ticksPerRound, cost: cost, schedule: schedule, used: used, remaining: remaining,
    canPlace: canPlace, placeHero: placeHero, startPlanning: startPlanning, newGame: newGame, projection: projection,
    posBefore: posBefore, legalMoves: legalMoves, canAdd: canAdd, addAction: addAction, removeAction: removeAction,
    undo: undo, clearPlan: clearPlan, previewCone: previewCone, planEnemy: planEnemy, castRay: castRay,
    resolveRound: resolveRound,
  };
  if (isNode) module.exports = api;
  else { root.Sightline = root.Sightline || {}; Object.assign(root.Sightline, api); }
})(typeof window !== 'undefined' ? window : globalThis);
