/* Sightline engine: pure rules, no DOM. State is plain JSON (it carries its own rules).
 *
 * A round is rules.roundTicks ticks long for both sides. Each side fills it with an ordered list of moves from its own
 * move set (rules.moves, rules[unit].set), each with a tick cost; a move starts when the ones before it have finished, and
 * whatever time is left at the end is Wait (the unit stands still). Nothing carries over into the next round. Tick by tick,
 * both sides at once:
 *   1. aim is locked when a move starts: the attacker points at its target where it stands then (plus a random
 *      angle inside the move's cone, drawn once per action). A beam keeps that line for its whole span;
 *   2. movement resolves (a Step, Dash or Blink lands on its first tick; a shot fires on its first tick; a beam is on
 *      for every tick of its span);
 *   3. attacks resolve against where units now stand, so stepping out of the line dodges. A shot or beam hits the
 *      first unit it passes through; a bolt lands in a hex and also hits the hex behind it; a hit on the back does
 *      double. A beam's damage is split over its ticks.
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
  // Ticks at the start of a beam spent winding up (aim locked, line shown, no damage), scaled with the move's cost.
  function windupTicks(R, id, type) {
    var d = R.moves[type], w = d.windup || 0;
    if (!w) return 0;
    var c = cost(R, id, type);
    return Math.min(c - 1, Math.round(w * c / baseCost(R, id, type)));
  }
  function def(R, type) { return R.moves[type]; }
  // The moves a unit has, in the order its set lists them.
  function moveSet(R, id) { return (R[id].set || []).filter(function (m) { return R.moves[m]; }); }
  function isMove(R, type) { return !!R.moves[type] && R.moves[type].effect === 'move'; }
  // Tick cost of a move for a unit (a unit's own `costs` override a move's base), then shortened by the stat that goes
  // with the move's kind (see rules.statCost).
  function baseCost(R, id, type) {
    var d = R.moves[type];
    if (!d) return undefined;
    return (R[id].costs && R[id].costs[type] !== undefined) ? R[id].costs[type] : d.base;
  }
  function cost(R, id, type) {
    var b = baseCost(R, id, type);
    if (b === undefined) return undefined;
    var k = R.statCost, stat = R[id][R.statOf[R.moves[type].kind]];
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

  /* ---- movement moves ---- */
  // Where a movement move can take a unit standing at `from`, with `block` the hex of the other unit (or null):
  // [{ by: {q, r}, q, r, dir }] (dir only for moves along a hex direction). Straight, non-jump moves cannot pass through `block`.
  function destinations(R, from, d, block) {
    var out = [], i, k, h;
    function ok(q, r) { return inBoard(R, q, r) && !(block && block.q === q && block.r === r); }
    if (d.straight) {
      for (i = 0; i < 6; i++) for (k = d.exact ? d.reach : 1; k <= d.reach; k++) {
        var q = from.q + DIRS[i][0] * k, r = from.r + DIRS[i][1] * k, clear = ok(q, r);
        for (var j = 1; clear && j < k; j++) {
          var mq = from.q + DIRS[i][0] * j, mr = from.r + DIRS[i][1] * j;
          if (!inBoard(R, mq, mr) || (!d.jump && block && block.q === mq && block.r === mr)) clear = false;
        }
        if (clear) out.push({ by: { q: q - from.q, r: r - from.r }, q: q, r: r, dir: i });
      }
    } else {
      allHexes(R).forEach(function (hx) {
        var n = dist(from, hx);
        if (n < 1 || n > d.reach || (d.exact && n !== d.reach) || !ok(hx.q, hx.r)) return;
        out.push({ by: { q: hx.q - from.q, r: hx.r - from.r }, q: hx.q, r: hx.r });
      });
    }
    return out;
  }
  // The `by` offset an action asks for: explicit, or the hex direction (a straight move goes its full reach).
  function offsetOf(R, a) {
    if (a.by && typeof a.by.q === 'number' && typeof a.by.r === 'number') return { q: a.by.q, r: a.by.r };
    if (typeof a.dir === 'number' && a.dir >= 0 && a.dir < 6) { var k = R.moves[a.type].reach || 1; return { q: DIRS[a.dir][0] * k, r: DIRS[a.dir][1] * k }; }
    return null;
  }

  // Apply a hero build (stats from rules.builds) to a rules object; returns false for an unknown build.
  function applyBuild(rules, key) {
    var b = rules.builds && rules.builds[key];
    if (!b) return false;
    rules.hero.build = key; rules.hero.dex = b.dex; rules.hero.int = b.int; rules.hero.set = b.set.slice();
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
      plan: [],                    // the hero's actions in order: {type: a movement move, by:{q,r}} | {type: an attack, target:'enemy'}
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
  // Where the hero expects to stand after each action of its plan (blocked moves are only found out in the round).
  function projection(s, plan) {
    var p = { q: s.hero.q, r: s.hero.r }, out = [], R = s.rules;
    (plan || s.plan).forEach(function (a) {
      if (isMove(R, a.type)) {
        var by = a.by, hit = destinations(R, p, R.moves[a.type], s.enemy).filter(function (m) { return m.by.q === by.q && m.by.r === by.r; })[0];
        if (hit) p = { q: hit.q, r: hit.r };
      }
      out.push({ q: p.q, r: p.r });
    });
    return out;
  }
  // Where the hero stands before action `i` according to the plan (i = plan length: where it ends up).
  function posBefore(s, i) { return i === 0 ? { q: s.hero.q, r: s.hero.r } : projection(s)[i - 1]; }
  // Hexes open to the next movement move of this type added to the plan (default: Step).
  function legalMoves(s, type) {
    type = type || 'step';
    if (!isMove(s.rules, type)) return [];
    return destinations(s.rules, posBefore(s, s.plan.length), s.rules.moves[type], s.enemy);
  }
  // Why a move cannot be added right now, or null when it can (for a movement move: when there is time; the hex is chosen on tapping).
  function whyNot(s, type) {
    var R = s.rules, d = R.moves[type];
    if (s.phase !== 'plan') return 'Not planning';
    if (!d || moveSet(R, 'hero').indexOf(type) < 0) return 'Not in your move set';
    var c = cost(R, 'hero', type), left = remaining(s);
    if (c > left) return 'Needs ' + c + ', ' + left + ' left';
    if (d.effect === 'move') return legalMoves(s, type).length ? null : 'Nowhere to go';
    if (d.range !== null && d.range !== undefined) {
      var n = dist(posBefore(s, s.plan.length), s.enemy);
      if (n > d.range) return 'Out of range (' + n + ' > ' + d.range + ')';
    }
    return null;
  }
  // An action fits if its move is in the hero's set, the round has the time left for it, a movement lands somewhere legal
  // and an attack's target is in range of where the hero will stand.
  function canAdd(s, action) {
    if (!action || s.phase !== 'plan' || whyNot(s, action.type)) return false;
    var R = s.rules;
    if (isMove(R, action.type)) {
      var by = offsetOf(R, action);
      return !!by && legalMoves(s, action.type).some(function (m) { return m.by.q === by.q && m.by.r === by.r; });
    }
    return action.target === undefined || action.target === 'enemy';
  }
  function addAction(s, action) {
    if (!canAdd(s, action)) return false;
    s.plan.push(isMove(s.rules, action.type) ? { type: action.type, by: offsetOf(s.rules, action) } : { type: action.type, target: 'enemy' });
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
    if (!a || isMove(s.rules, a.type)) return null;
    var p = posBefore(s, i), d = s.rules.moves[a.type];
    return { type: a.type, effect: d.effect, q: p.q, r: p.r, angle: angleToward(p, s.enemy), width: d.cone, range: d.range };
  }

  /* ---- enemy AI ---- */
  // The movement move (from the enemy's own set, that fits in `left` ticks) that brings it closest to `goal`; ties go to the cheaper.
  function bestMove(s, from, goal, avoid, left) {
    var R = s.rules, best = null, bd = dist(from, goal);
    moveSet(R, 'enemy').forEach(function (type) {
      var d = R.moves[type], c = cost(R, 'enemy', type);
      if (d.effect !== 'move' || c > left) return;
      destinations(R, from, d, avoid).forEach(function (m) {
        var nd = dist(m, goal);
        if (nd < bd || (nd === bd && best && c < best.cost)) { bd = nd; best = { type: type, by: m.by, q: m.q, r: m.r, cost: c }; }
      });
    });
    return best;
  }
  function planEnemy(s) {
    var R = s.rules, ai = R.enemy.ai, e = { q: s.enemy.q, r: s.enemy.r }, h = s.hero, set = moveSet(R, 'enemy');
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
    var plan = [], left = R.roundTicks, moves = 0;
    while (moves < ai.maxMoves) {             // movement first, while there is time and somewhere to go
      var step = null;
      if (mode === 'close' && dist(e, h) > 1) step = bestMove(s, e, h, h, left);
      else if (mode === 'flank' && !same(e, goal)) step = bestMove(s, e, goal, h, left);
      if (!step) break;
      plan.push({ type: step.type, by: step.by }); e = { q: step.q, r: step.r }; left -= step.cost; moves++;
    }
    // then fill what is left with attacks from its set: the melee move beside the hero, the ranged one otherwise (unused time is Wait)
    var atk = dist(e, h) <= 1 ? ai.melee : ai.ranged;
    if (set.indexOf(atk) < 0 || R.moves[atk].effect === 'move') atk = set.filter(function (t) { return R.moves[t].effect !== 'move'; })[0];
    if (atk) while (left >= cost(R, 'enemy', atk)) { plan.push({ type: atk, target: 'hero' }); left -= cost(R, 'enemy', atk); }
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
      if (range !== null && range !== undefined && (t / SQ3 > range + 1e-9 || dist(from, u) > range)) return;
      if (!best || t < best.t) best = { unit: u, t: t };
    });
    return best;
  }

  /* ---- a round ---- */
  function resolveMoves(s, acts, moves) {
    var R = s.rules, tent = {};
    units(s).forEach(function (u) {
      var a = acts[u.id];
      if (!u.alive || !a || !isMove(R, a.type)) return;
      var d = R.moves[a.type], to = { q: u.q + a.by.q, r: u.r + a.by.r }, o = other(s, u);
      var okAll = inBoard(R, to.q, to.r);
      if (okAll && d.straight && !d.jump && d.reach > 1) {          // cannot run through a unit standing in the way
        var k = Math.max(Math.abs(a.by.q), Math.abs(a.by.r), Math.abs(a.by.q + a.by.r));
        for (var j = 1; j < k; j++) if (u.q + a.by.q / k * j === o.q && u.r + a.by.r / k * j === o.r) okAll = false;
      }
      tent[u.id] = { to: to, ok: okAll, move: a.type };
      u.facing = angleToward(u, to);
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
      moves.push({ id: u.id, move: t.move, from: from, to: { q: u.q, r: u.r }, blocked: !t.ok });
    });
  }

  // Pure: returns { frames, state, ticks } without touching `s`. One frame per tick played (the round stops early when
  // someone falls). Offsets are drawn up front, so a round's randomness does not depend on how it unfolds.
  function resolveRound(s) {
    var next = clone(s), R = next.rules, T = ticksPerRound(R), frames = [], offs = { hero: [], enemy: [] }, base = {}, baseD = {};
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
        acts[id] = e && (R.moves[e.act.type].effect === 'beam' || t === e.start) ? e.act : null;   // only a beam lasts past its first tick
      });
      units(next).forEach(function (u) {                // aim is locked on an action's first tick, from where everyone stands
        if (ent[u.id] && t === ent[u.id].start) {
          var foe0 = other(next, u), pa = toPixel(u.q, u.r), pb = toPixel(foe0.q, foe0.r);
          base[u.id] = angleToward(u, foe0); baseD[u.id] = Math.sqrt(Math.pow(pb.x - pa.x, 2) + Math.pow(pb.y - pa.y, 2));
        }
      });
      resolveMoves(next, acts, f.moves);
      var dealt = [];
      units(next).forEach(function (u) {
        var a = acts[u.id];
        if (!u.alive || !a || isMove(R, a.type)) return;
        var e = ent[u.id], md = R.moves[a.type], ang = normDeg(base[u.id] + offs[u.id][e.i] * md.cone / 2);
        var foe = other(next, u), o = toPixel(u.q, u.r);
        var rec = { by: u.id, move: a.type, type: md.effect, ox: o.x, oy: o.y, angle: ang, aim: base[u.id], width: md.cone,
                    range: md.range, target: foe.id, hit: null, damage: 0, behind: false, act: e.i, last: t === e.start + e.cost - 1 };
        var wind = md.effect === 'beam' ? windupTicks(R, u.id, a.type) : 0, winding = t < e.start + wind;
        rec.windup = winding;
        function strike(unit, travel) {
          var behind = angDiff(travel, unit.facing) <= R.behindDeg + 1e-9;
          var dmg = md.damage / (md.effect === 'beam' ? e.cost - wind : 1) * (behind ? R.behindMultiplier : 1);
          dealt.push({ unit: unit, damage: dmg });
          return { behind: behind, damage: dmg };
        }
        if (winding) {
          var pre = castRay(next, u, ang, md.range); rec.len = pre ? pre.t : null;   // the warning line only; nothing is hit
        } else if (md.effect === 'bolt') {
          // Thrown at where the target stood when the action started (no further than its range), then through the cone.
          var reach = md.range === null ? baseD[u.id] : Math.min(baseD[u.id], md.range * SQ3), rad = ang * Math.PI / 180;
          var cx = Math.cos(rad), cy = Math.sin(rad), P = { x: o.x + cx * reach, y: o.y + cy * reach };
          var h1 = hexFromPixel(P.x, P.y), h2 = hexFromPixel(P.x + cx * SQ3, P.y + cy * SQ3);
          rec.len = reach; rec.impact = h1; rec.blast = [h1, h2];
          [h1, h2].forEach(function (hx, k) {
            if (k === 1 && same(h1, h2)) return;
            units(next).forEach(function (v) {
              if (v === u || !v.alive || !same(v, hx)) return;
              var r2 = strike(v, ang);
              if (!rec.hit || v.id === foe.id) { rec.hit = v.id; rec.behind = r2.behind; rec.damage = r2.damage; }
            });
          });
        } else {
          var hit = castRay(next, u, ang, md.range);
          if (hit) { var r1 = strike(hit.unit, ang); rec.hit = hit.unit.id; rec.behind = r1.behind; rec.len = hit.t; rec.damage = r1.damage; }
        }
        f.attacks.push(rec);
      });
      dealt.forEach(function (d) { d.unit.hp = Math.max(0, Math.round((d.unit.hp - d.damage) * 1e6) / 1e6); d.unit.alive = d.unit.hp > 0; });
      units(next).forEach(function (u) {                // attackers end up facing their target
        var a = acts[u.id];
        if (u.alive && a && !isMove(R, a.type)) u.facing = angleToward(u, other(next, u));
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
    allHexes: allHexes, baseCost: baseCost, moveSet: moveSet, windupTicks: windupTicks, isMove: isMove, destinations: destinations, whyNot: whyNot, applyBuild: applyBuild, setBuild: setBuild, ticksPerRound: ticksPerRound, cost: cost, schedule: schedule, used: used, remaining: remaining,
    canPlace: canPlace, placeHero: placeHero, startPlanning: startPlanning, newGame: newGame, projection: projection,
    posBefore: posBefore, legalMoves: legalMoves, canAdd: canAdd, addAction: addAction, removeAction: removeAction,
    undo: undo, clearPlan: clearPlan, previewCone: previewCone, planEnemy: planEnemy, castRay: castRay,
    resolveRound: resolveRound,
  };
  if (isNode) module.exports = api;
  else { root.Sightline = root.Sightline || {}; Object.assign(root.Sightline, api); }
})(typeof window !== 'undefined' ? window : globalThis);
