/* Sightline tick clock: the alternative turn system (pure rules, no DOM; adds to the engine's API).
 *
 * Every unit has its own clock, starting at 0. The unit with the lowest clock acts next (ties: higher Dex, then heroes before enemies,
 * then list order). It picks ONE action from its move set; the action happens at once, and its tick cost (the same cost the classic
 * rounds use, shortened by Dex or Int) is added to the unit's clock. Only one unit moves at a time, so there are no collisions.
 *   - A Guard lasts until the guarding unit's clock comes up again (it takes less damage from anything that lands before then).
 *   - A beam with a wind-up (the enemy's) costs only its wind-up ticks; the line is locked and shown. It fires the moment that unit's
 *     clock comes up again (nothing else to choose), damage all at once, and then costs the rest of the beam's ticks. In between, the
 *     others act and can step off the line.
 *   - Wait (rules.tick.waitCost ticks) is for a unit with nothing useful to do.
 *   - The battle is lost when the next unit to act is at rules.tick.cap ticks or more with enemies still standing.
 * tickAct returns the animation frames for the action (the UI plays them); the state is changed straight away.
 */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined' && module.exports;
  var E = isNode ? require('./engine.js') : root.Sightline;
  var DEFAULT_RULES = isNode ? require('./rules.js') : root.Sightline.RULES;
  var SQ3 = Math.sqrt(3), FRAMES = 10;

  function tk(s) { return s.rules.tick || {}; }
  function cap(s) { return tk(s).cap || 600; }
  function waitCost(s) { return tk(s).waitCost || 10; }

  // The rules for a tick-clock game: the classic rules with the tick-specific balance numbers in place.
  function tickRules(rules) {
    var r = E.clone(rules || DEFAULT_RULES), t = r.tick || {};
    r.costScale = 1;                                 // the tick clock keeps the base costs (classic rounds double them)
    if (t.scale) r.random.scale = E.clone(t.scale);
    if (t.enemyHpPerHero) r.enemyHpPerHero = t.enemyHpPerHero;
    if (t.monsterHp) r.random.monsterHp = t.monsterHp;
    return r;
  }
  // Switch a game (already in the 'plan' phase) to the tick clock: clocks at 0, no planned rounds.
  function startTick(s) {
    s.turnMode = 'tick'; s.time = 0;
    s.units.forEach(function (u) { u.clock = 0; u.plan = []; u.wind = null; u.guardUntil = 0; u.spent = 0; u.acts = 0; });
    return s;
  }

  /* ---- whose turn ---- */
  function before(R, a, b, ca, cb) {
    if (ca !== cb) return ca < cb;
    var da = R[a.id].dex || 0, db = R[b.id].dex || 0;
    if (da !== db) return da > db;
    if (a.side !== b.side) return a.side === 'hero';
    return false;                                   // equal: the earlier in the list stays first
  }
  function actor(s) {
    var best = null;
    s.units.forEach(function (u) { if (u.alive && (!best || before(s.rules, u, best, u.clock, best.clock))) best = u; });
    return best;
  }
  // The tick the next action happens at.
  function now(s) { var u = actor(s); return u ? u.clock : s.time; }
  // The next `n` units to act: [{ id, at, fire }]. The first is exact; the rest guess that each unit's next action costs what
  // its actions have averaged (a unit that has wound up a beam is known to fire next).
  function order(s, n) {
    var R = s.rules, sim = s.units.filter(function (u) { return u.alive; }).map(function (u) {
      var avg = u.acts ? u.spent / u.acts : (E.cost(R, u.id, 'step') || waitCost(s));
      return { u: u, clock: u.clock, avg: avg, wind: u.wind ? u.wind.recover : 0 };
    }), out = [];
    for (var i = 0; i < (n || 6) && sim.length; i++) {
      var b = sim[0];
      sim.forEach(function (x) { if (x !== b && before(R, x.u, b.u, x.clock, b.clock)) b = x; });
      out.push({ id: b.u.id, at: Math.round(b.clock), fire: !!b.wind });
      b.clock += b.wind || b.avg; b.wind = 0;
    }
    return out;
  }

  /* ---- what the acting unit can do ---- */
  function blocks(s, u) { return s.units.filter(function (v) { return v.alive && v !== u; }).map(function (v) { return { q: v.q, r: v.r }; }); }
  // Why `type` cannot be chosen by the acting unit right now, or null.
  function whyNot(s, type) {
    var R = s.rules, u = actor(s), d = R.moves[type];
    if (s.phase !== 'plan' || !u) return 'Not playing';
    if (type === 'wait') return null;
    if (u.wind) return type === 'fire' ? null : 'Must fire';
    if (!d || E.moveSet(R, u.id).indexOf(type) < 0) return 'Not in your move set';
    if (d.effect === 'move') return E.destinations(R, u, d, blocks(s, u)).length ? null : 'Nowhere to go';
    if (E.aims(R, type) && d.range !== null && d.range !== undefined) {
      var t = E.pickTarget(s, type, u.id);
      if (!t) return 'No target';
      var n = E.dist(u, t);
      if (n > d.range) return 'Out of range (' + n + ' > ' + d.range + ')';
    }
    return null;
  }

  /* ---- the computer's choice (enemies; heroes in Random Watch and in the simulator) ---- */
  function chooseFoe(s, u, ai) {
    var fs = s.units.filter(function (v) { return v.alive && v.side !== u.side; });
    if (fs.length <= 1) return fs[0] || null;
    if (ai.spread && E.nextRand(s) < ai.spread) return fs[Math.floor(E.nextRand(s) * fs.length)];
    return E.nearestFoe(s, u);
  }
  function attackFits(s, u, type, at, t) {
    var d = s.rules.moves[type];
    return !(d.range !== null && d.range !== undefined && E.dist(at, t) > d.range);
  }
  function usable(s, u, type, at, t) {                // in range, no ally in a sweep, and (shots and beams) no ally in the line
    var e = s.rules.moves[type].effect;
    return attackFits(s, u, type, at, t) && ((e !== 'shot' && e !== 'beam') || E.lineClear(s, u, at, t));
  }
  // The movement (from the unit's own set) that gets it nearest `goal` per tick spent, not stopping short of `want` hexes from it.
  function approach(s, u, goal, want) {
    var R = s.rules, d0 = E.dist(u, goal), best = null, bl = blocks(s, u);
    E.moveSet(R, u.id).forEach(function (type) {
      var d = R.moves[type]; if (d.effect !== 'move') return;
      var c = E.cost(R, u.id, type);
      E.destinations(R, u, d, bl).forEach(function (m) {
        var nd = E.dist(m, goal), gain = d0 - nd;
        if (gain < 1) return;
        var sc = c / gain - 4 * gain + Math.max(0, want - nd) * 8;
        if (!best || sc < best.sc) best = { type: type, by: m.by, sc: sc };
      });
    });
    return best && { type: best.type, by: best.by };
  }
  function choose(s, u) {
    var R = s.rules, ai = R[u.id].ai || {}, set = E.moveSet(R, u.id);
    if (u.wind) return { type: 'fire' };
    var h = chooseFoe(s, u, ai);
    if (!h) return { type: 'wait' };
    var d = E.dist(u, h), w = d > (ai.farFrom || 3) ? ai.far : ai.near, stand = ai.stand || 1;
    w = w || { close: 1, flank: 0, beam: 1 };
    var roll = E.nextRand(s) * (w.close + w.flank + w.beam), mode = roll < w.close ? 'close' : roll < w.close + w.flank ? 'flank' : 'beam';
    var cands = (ai.pref || (d <= 1 ? [ai.melee, ai.ranged] : [ai.ranged, ai.melee])).filter(function (t) { return t && set.indexOf(t) >= 0 && E.aims(R, t); });
    function attack() { return E.pickAttack(s, u, cands, u, h, function (c) { return usable(s, u, c, u, h); }); }
    function flank() {                                 // the hex beside the foe furthest round from where it faces
      var goal = null, bestA = -1;
      for (var k = 0; k < 6; k++) {
        var n = E.neighbor(h, k);
        if (!E.inBoard(R, n.q, n.r) || s.units.some(function (v) { return v.alive && v.q === n.q && v.r === n.r; })) continue;
        var a = E.angDiff(E.angleToward(h, n), h.facing);
        if (a > bestA) { bestA = a; goal = n; }
      }
      return goal && approach(s, u, goal, 0);
    }
    function sidestep() {                              // an ally is in the way: the cheapest move to a hex with a clear line
      var best = null, bl = blocks(s, u);
      set.forEach(function (type) {
        var def = R.moves[type]; if (def.effect !== 'move') return;
        var c = E.cost(R, u.id, type);
        E.destinations(R, u, def, bl).forEach(function (m) {
          if (!cands.some(function (t) { return usable(s, u, t, m, h); })) return;
          var sc = c + Math.abs(E.dist(m, h) - stand);
          if (!best || sc < best.sc) best = { type: type, by: m.by, sc: sc };
        });
      });
      return best && { type: best.type, by: best.by };
    }
    var a = mode === 'beam' ? (attack() || approach(s, u, h, stand)) : mode === 'flank' ? (flank() || attack() || approach(s, u, h, stand)) : (approach(s, u, h, stand) || attack());
    if (!a) a = sidestep();
    if (!a && ai.filler && set.indexOf(ai.filler) >= 0 && d <= 1) a = { type: ai.filler };
    return a || { type: 'wait' };
  }

  /* ---- an action ---- */
  function snapAll(s) {
    var o = {};
    s.units.forEach(function (u) { o[u.id] = { q: u.q, r: u.r, facing: u.facing, hp: u.hp, alive: u.alive }; });
    return o;
  }
  function hurt(unit, dmg) { unit.hp = Math.max(0, Math.round((unit.hp - dmg) * 1e6) / 1e6); unit.alive = unit.hp > 0; if (!unit.alive) unit.wind = null; }
  // The attack of `type` by u along `ang` (the angle already drawn from the cone), at the target foe. Damage lands now.
  function strikeFrom(s, u, type, foe, ang, aim, baseD) {
    var R = s.rules, md = R.moves[type], o = E.toPixel(u.q, u.r), t0 = u.clock, guard = R.moves.guard || { reduce: 0.5 };
    var rec = { by: u.id, move: type, type: md.effect, ox: o.x, oy: o.y, angle: ang, aim: aim, width: md.cone, range: md.range, target: foe.id,
                hit: null, hits: [], damage: 0, behind: false, act: 0, last: true, windup: false };
    function strike(unit, travel) {
      var behind = E.angDiff(travel, unit.facing) <= R.behindDeg + 1e-9, guarded = unit.guardUntil > t0;
      var dmg = md.damage * (R[u.id].damageMult || 1) * (behind ? R.behindMultiplier : 1) * (guarded ? 1 - guard.reduce : 1);
      hurt(unit, dmg); rec.hits.push(unit.id);
      return { behind: behind, damage: dmg };
    }
    function note(v, r2) { if (!rec.hit || v.id === foe.id) { rec.hit = v.id; rec.behind = r2.behind; rec.damage = r2.damage; } }
    if (md.effect === 'sweep') {
      var d0 = (Math.round(ang / 60) % 6 + 6) % 6, hexes = [(d0 + 5) % 6, d0, (d0 + 1) % 6].map(function (d) { return E.neighbor(u, d); });
      rec.blast = hexes; rec.len = SQ3;
      s.units.slice().forEach(function (v) {
        if (v === u || !v.alive || v.side === u.side || !hexes.some(function (hx) { return hx.q === v.q && hx.r === v.r; })) return;
        note(v, strike(v, E.angleToward(u, v)));
      });
    } else if (md.effect === 'bolt') {
      var reach = md.range === null ? baseD : Math.min(baseD, md.range * SQ3), rad = ang * Math.PI / 180;
      var cx = Math.cos(rad), cy = Math.sin(rad), P = { x: o.x + cx * reach, y: o.y + cy * reach };
      var h1 = E.hexFromPixel(P.x, P.y), around = E.ring(R, h1);
      rec.len = reach; rec.impact = h1; rec.blast = [h1].concat(around); rec.splash = around;
      s.units.slice().forEach(function (v) {
        if (v === u || !v.alive || v.side === u.side) return;
        if (v.q === h1.q && v.r === h1.r) note(v, strike(v, ang));
        else if (md.splash && around.some(function (hx) { return hx.q === v.q && hx.r === v.r; })) {
          hurt(v, md.splash * (R[u.id].damageMult || 1) * (v.guardUntil > t0 ? 1 - guard.reduce : 1)); rec.hits.push(v.id);
        }
      });
    } else if (md.effect === 'beam' && md.pierce) {
      rec.dmg = {}; rec.pierce = true; rec.len = null;
      E.castAll(s, u, ang, md.range, null, u.side).forEach(function (x) { var r2 = strike(x.unit, ang); rec.dmg[x.unit.id] = r2.damage; note(x.unit, r2); });
    } else {
      var hit = E.castRay(s, u, ang, md.range, null, u.side);
      if (hit) { var r1 = strike(hit.unit, ang); rec.hit = hit.unit.id; rec.behind = r1.behind; rec.len = hit.t; rec.damage = r1.damage; }
    }
    return rec;
  }
  function fail(why) { return { ok: false, why: why }; }
  // The acting unit does `a` ({ type, by | dir, target }). A unit with a beam wound up can only fire it.
  function act(s, a) {
    if (s.turnMode !== 'tick' || s.phase !== 'plan') return fail('Not playing');
    var R = s.rules, u = actor(s), type = u.wind ? 'fire' : a.type, before0 = snapAll(s), moves = [], attacks = [], guard = {}, c, d;
    if (type === 'wait') c = waitCost(s);
    else if (type === 'fire') {
      var wd = u.wind, foe = E.byId(s, wd.target);
      attacks.push(strikeFrom(s, u, wd.type, foe, wd.angle, wd.aim, E.dist(u, foe) * SQ3));
      c = wd.recover; u.wind = null; if (foe) u.facing = E.angleToward(u, foe);
    } else {
      d = R.moves[type];
      if (!d || E.moveSet(R, u.id).indexOf(type) < 0) return fail('Not in the move set');
      c = E.cost(R, u.id, type);
      if (d.effect === 'move') {
        var by = a.by && typeof a.by.q === 'number' ? a.by : (typeof a.dir === 'number' ? { q: E.DIRS[a.dir][0] * (d.reach || 1), r: E.DIRS[a.dir][1] * (d.reach || 1) } : null);
        var ok = by && E.destinations(R, u, d, blocks(s, u)).some(function (m) { return m.by.q === by.q && m.by.r === by.r; });
        if (!ok) return fail('Cannot go there');
        var from = { q: u.q, r: u.r }, to = { q: u.q + by.q, r: u.r + by.r };
        u.facing = E.angleToward(from, to); u.q = to.q; u.r = to.r;
        moves.push({ id: u.id, move: type, from: from, to: to, blocked: false });
      } else if (d.effect === 'guard') {
        u.guardUntil = u.clock + c; guard[u.id] = true;
      } else if (E.aims(R, type)) {
        var t = a.target !== undefined && E.byId(s, a.target);
        if (!t || !t.alive || t.side === u.side) t = E.pickTarget(s, type, u.id);
        if (!t) return fail('No target');
        if (d.range !== null && d.range !== undefined && E.dist(u, t) > d.range) return fail('Out of range');
        var aim = E.angleToward(u, t), ang = E.normDeg(aim + (E.nextRand(s) * 2 - 1) * d.cone / 2);
        if (d.effect === 'beam' && d.windup) {          // wound up: the line is locked now, fired when this unit's clock comes up again
          var wu = E.windupTicks(R, u.id, type);
          u.wind = { type: type, target: t.id, angle: ang, aim: aim, recover: c - wu }; c = wu;
        } else attacks.push(strikeFrom(s, u, type, t, ang, aim, E.dist(u, t) * SQ3));
        u.facing = aim;
      }
    }
    u.clock += c; u.spent += c; u.acts++;
    var after = snapAll(s), frames = [];
    for (var i = 0; i < FRAMES; i++) {
      var f = { tick: i, act: {}, start: i === 0 ? before0 : after, end: after, moves: i === 0 ? moves : [], attacks: [], guard: guard };
      attacks.forEach(function (r) {
        if (r.type !== 'beam') { if (i === 0) f.attacks.push(r); return; }
        if (i < 4) f.attacks.push(Object.assign({}, r, { damage: i === 0 ? r.damage : 0, dmg: i === 0 ? r.dmg : undefined, last: i === 3 }));   // a beam stays on for a few frames; its number shows at the end
      });
      frames.push(f);
    }
    if (!E.sideAlive(s, 'hero')) { s.phase = 'lost'; s.result = E.heroes(s).length > 1 ? 'The squad falls.' : 'The hero falls.'; }
    else if (!E.sideAlive(s, 'enemy')) { s.phase = 'won'; s.result = E.enemies(s).length > 1 ? 'Both enemies fall.' : 'The enemy falls.'; }
    else if (now(s) >= cap(s)) { s.phase = 'lost'; s.result = 'Out of time: the enemies still stand after ' + cap(s) + ' ticks.'; }
    s.time = now(s);
    return { ok: true, id: u.id, type: type, cost: c, frames: frames, ticks: FRAMES, state: s };
  }

  var api = { tickRules: tickRules, startTick: startTick, tickActor: actor, tickNow: now, tickOrder: order, tickWhyNot: whyNot, tickChoose: choose, tickAct: act, tickCap: cap, tickWaitCost: waitCost };
  if (isNode) Object.assign(E, api); else Object.assign(root.Sightline, api);
})(typeof window !== 'undefined' ? window : globalThis);
