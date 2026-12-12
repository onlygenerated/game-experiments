/* Sightline engine: pure rules, no DOM. State is plain JSON (it carries its own rules). */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined' && module.exports;
  var DEFAULT_RULES = isNode ? require('./rules.js') : root.Sightline.RULES;

  var DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function mod6(n) { return ((n % 6) + 6) % 6; }
  function normDeg(a) { return ((a % 360) + 360) % 360; }
  // Signed shortest turn from b to a, in (-180, 180].
  function angDelta(a, b) { var d = normDeg(a - b); return d > 180 ? d - 360 : d; }
  function angDiff(a, b) { return Math.abs(angDelta(a, b)); }
  function hexFromPixel(x, y) {
    var qf = (Math.sqrt(3) / 3) * x - y / 3, rf = (2 / 3) * y, sf = -qf - rf;
    var q = Math.round(qf), r = Math.round(rf), t = Math.round(sf);
    var dq = Math.abs(q - qf), dr = Math.abs(r - rf), dt = Math.abs(t - sf);
    if (dq > dr && dq > dt) q = -r - t; else if (dr > dt) r = -q - t;
    return { q: q + 0, r: r + 0 };
  }
  // Seeded RNG (mulberry32); the state lives in s.rng so a run can be replayed.
  function nextRand(s) {
    var a = (s.rng = (s.rng + 0x6D2B79F5) | 0);
    a = Math.imul(a ^ (a >>> 15), a | 1);
    a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  }
  function key(q, r) { return q + ',' + r; }
  function inBoard(rules, q, r) { return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= rules.radius; }
  function dist(a, b) {
    var dq = a.q - b.q, dr = a.r - b.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }
  function toPixel(q, r) { return { x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r }; }
  function angleToward(a, b) {
    var pa = toPixel(a.q, a.r), pb = toPixel(b.q, b.r);
    return normDeg(Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180 / Math.PI);
  }
  function dirToward(a, b) {
    var pa = toPixel(a.q, a.r), pb = toPixel(b.q, b.r);
    return mod6(Math.round(Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180 / Math.PI / 60));
  }
  function neighbor(h, d) { return { q: h.q + DIRS[d][0], r: h.r + DIRS[d][1] }; }
  function dirBetween(a, b) {
    for (var d = 0; d < 6; d++) if (a.q + DIRS[d][0] === b.q && a.r + DIRS[d][1] === b.r) return d;
    return -1;
  }

  function allHexes(rules) {
    var out = [];
    for (var r = -rules.radius; r <= rules.radius; r++)
      for (var q = -rules.radius; q <= rules.radius; q++)
        if (inBoard(rules, q, r)) out.push({ q: q, r: r });
    return out;
  }

  function newGame(rules, seed) {
    rules = clone(rules || DEFAULT_RULES);
    var m = rules.monster, aim = rules.startAim === undefined ? 270 : rules.startAim;
    return {
      rules: rules,
      rng: (seed === undefined ? rules.seed || 1 : seed) >>> 0,
      phase: 'setup',            // setup | aim | playing | won | lost
      round: 0,
      result: null,
      heroes: rules.heroes.map(function (h) {
        return {
          id: h.id, name: h.name, element: h.element, window: h.window,
          turnDeg: h.turnDeg, accuracy: h.accuracy, move: h.move === undefined ? 1 : h.move,
          hp: h.hp, maxHp: h.hp, alive: true, placed: false,
          q: null, r: null, facing: aim, facing0: aim, moved: false, q0: null, r0: null,
        };
      }),
      monster: { q: m.q, r: m.r, facing: m.facing, hp: m.hp, maxHp: m.hp, stunned: false, lastHitBy: null },
    };
  }

  function hero(s, id) { return s.heroes.filter(function (h) { return h.id === id; })[0]; }
  function live(s) { return s.heroes.filter(function (h) { return h.alive && h.placed; }); }
  function heroAt(s, q, r) {
    for (var i = 0; i < s.heroes.length; i++) {
      var h = s.heroes[i];
      if (h.alive && h.placed && h.q === q && h.r === r) return h;
    }
    return null;
  }
  function isMirror(s, q, r) { return s.rules.mirror.q === q && s.rules.mirror.r === r; }

  /* ---- setup ---- */
  function canPlace(s, id, q, r) {
    var R = s.rules;
    if (s.phase !== 'setup' || !inBoard(R, q, r) || R.backRows.indexOf(r) < 0 || isMirror(s, q, r)) return false;
    var other = heroAt(s, q, r);
    return !other || other.id === id;
  }
  function place(s, id, q, r) {
    if (!canPlace(s, id, q, r)) return false;
    var h = hero(s, id), first = !h.placed;
    h.q = q; h.r = r; h.placed = true; h.q0 = q; h.r0 = r;
    if (first) h.facing = h.facing0 = s.rules.startAim === undefined ? 270 : s.rules.startAim;
    return true;
  }
  function allPlaced(s) { return s.heroes.every(function (h) { return h.placed; }); }
  function start(s) {
    if (s.phase !== 'setup' || !allPlaced(s)) return false;
    s.phase = 'aim'; s.round = 1;
    s.heroes.forEach(newPause);
    return true;
  }
  // Start of a pause: the turn budget and the step both refresh.
  function newPause(h) { h.facing0 = h.facing; h.moved = false; h.q0 = h.q; h.r0 = h.r; }

  /* ---- aiming ---- */
  // Degrees of turn spent this pause, measured from the aim at the start of the pause (undo is free).
  function turnsUsed(s, h) { return s.phase === 'aim' ? angDiff(h.facing, h.facing0) : 0; }
  function turnsLeft(s, h) { return Math.max(0, h.turnDeg - turnsUsed(s, h)); }
  // Sets the aim angle. Past the budget it fails, or with opts.clamp it stops at the limit.
  function setFacing(s, id, deg, opts) {
    var h = hero(s, id);
    if (!h || !h.alive || !h.placed) return false;
    deg = normDeg(deg);
    if (s.phase === 'setup') { h.facing = h.facing0 = deg; return true; }
    if (s.phase !== 'aim') return false;
    var d = angDelta(deg, h.facing0);
    if (Math.abs(d) > h.turnDeg + 1e-9) {
      if (!(opts && opts.clamp)) return false;
      d = d > 0 ? h.turnDeg : -h.turnDeg;
    }
    h.facing = normDeg(h.facing0 + d);
    return true;
  }
  function rotate(s, id, delta, opts) { var h = hero(s, id); return !!h && setFacing(s, id, h.facing + delta, opts); }
  function aimAt(s, id, x, y, opts) {
    var h = hero(s, id);
    if (!h || !h.placed) return false;
    var c = toPixel(h.q, h.r);
    if (Math.abs(x - c.x) + Math.abs(y - c.y) < 0.05) return false;
    return setFacing(s, id, Math.atan2(y - c.y, x - c.x) * 180 / Math.PI, opts);
  }

  /* ---- moving ---- */
  function canMove(s, id, q, r) {
    var h = hero(s, id);
    if (s.phase !== 'aim' || !h || !h.alive || !h.placed || h.moved) return false;
    if (dist(h, { q: q, r: r }) !== 1 || !inBoard(s.rules, q, r) || isMirror(s, q, r)) return false;
    if (heroAt(s, q, r) || (s.monster.hp > 0 && s.monster.q === q && s.monster.r === r)) return false;
    return true;
  }
  function moveHero(s, id, q, r) {
    if (!canMove(s, id, q, r)) return false;
    var h = hero(s, id);
    h.q = q; h.r = r; h.moved = true;
    return true;
  }
  function undoMove(s, id) {
    var h = hero(s, id);
    if (s.phase !== 'aim' || !h || !h.moved || heroAt(s, h.q0, h.r0)) return false;
    h.q = h.q0; h.r = h.r0; h.moved = false;
    return true;
  }

  /* ---- beams ---- */
  // Follows a hero's beam as a straight ray in pixel space from the hero's centre, along
  // `angle` (default: the hero's aim), and lists every hex it passes through. The mirror turns it
  // where the ray passes nearest the mirror hex's centre. Cells carry the beam's element on arrival.
  var STEP = 0.05, MAX_LEN = 16;
  function traceBeam(s, h, angle) {
    var R = s.rules, m = s.monster, mir = R.mirror;
    var ang = normDeg(angle === undefined ? h.facing : angle), el = h.element;
    var pos = toPixel(h.q, h.r); pos.x += 1e-7; pos.y += 2e-7; // tiny bias so a ray along an edge picks a side and sticks
    var cur = { q: h.q, r: h.r }, mirrored = false;
    var out = { heroId: h.id, angle: ang, cells: [], pts: [{ x: pos.x - 1e-7, y: pos.y - 2e-7, el: el }], hitMonster: false, hitDir: null, element: el };
    for (var i = 0, n = Math.ceil(MAX_LEN / STEP); i < n; i++) {
      var rad = ang * Math.PI / 180, dx = Math.cos(rad), dy = Math.sin(rad);
      pos = { x: pos.x + dx * STEP, y: pos.y + dy * STEP };
      var hx = hexFromPixel(pos.x, pos.y);
      if (hx.q === cur.q && hx.r === cur.r) continue;
      if (!inBoard(R, hx.q, hx.r)) break;
      cur = hx;
      var ally = heroAt(s, cur.q, cur.r);
      if (ally && ally.id !== h.id && (ally.element !== 'neutral' || R.pickupNeutral)) el = ally.element;
      out.cells.push({ q: cur.q, r: cur.r, el: el, dir: ang, x: pos.x, y: pos.y });
      out.pts.push({ x: pos.x, y: pos.y, el: el });
      if (m.hp > 0 && cur.q === m.q && cur.r === m.r) { out.hitMonster = true; out.hitDir = ang; break; }
      if (!mirrored && cur.q === mir.q && cur.r === mir.r) {
        mirrored = true;
        var c = toPixel(mir.q, mir.r), tc = (c.x - pos.x) * dx + (c.y - pos.y) * dy;
        if (tc > 0) pos = { x: pos.x + dx * tc, y: pos.y + dy * tc };
        out.pts.push({ x: pos.x, y: pos.y, el: el });
        ang = normDeg(ang + mir.turn * 60);
      }
    }
    var last = out.pts[out.pts.length - 1];
    if (!out.hitMonster && (last.x !== pos.x || last.y !== pos.y)) out.pts.push({ x: pos.x, y: pos.y, el: el });
    out.element = el;
    return out;
  }

  /* ---- monster ---- */
  function nearestHero(s) {
    var best = null, m = s.monster;
    live(s).forEach(function (h) { if (!best || dist(h, m) < dist(best, m)) best = h; });
    return best;
  }
  function monsterAct(s) {
    var R = s.rules, m = s.monster, ev = [];
    if (m.stunned) { m.stunned = false; ev.push({ type: 'stunned' }); return ev; }
    var target = nearestHero(s);
    if (!target) return ev;
    var hitter = m.lastHitBy ? hero(s, m.lastHitBy) : null;
    var face = (hitter && hitter.alive) ? hitter : target;
    var f = dirToward(m, face);
    if (f !== m.facing) { m.facing = f; ev.push({ type: 'turn', to: f, toward: face.id }); }
    if (dist(m, target) > 1) {
      var best = null, bestD = dist(m, target);
      for (var d = 0; d < 6; d++) {
        var n = neighbor(m, d);
        if (!inBoard(R, n.q, n.r) || isMirror(s, n.q, n.r) || heroAt(s, n.q, n.r)) continue;
        var nd = dist(n, target);
        if (nd < bestD) { best = n; bestD = nd; }
      }
      if (best) { ev.push({ type: 'move', from: { q: m.q, r: m.r }, to: best }); m.q = best.q; m.r = best.r; }
    }
    var front = neighbor(m, m.facing), v = heroAt(s, front.q, front.r);
    if (v) {
      v.hp -= R.monster.damage;
      var dead = v.hp <= 0;
      if (dead) { v.hp = 0; v.alive = false; }
      ev.push({ type: 'attack', heroId: v.id, at: front, damage: R.monster.damage, killed: dead });
    }
    return ev;
  }

  /* ---- a round ---- */
  // Pure: returns { frames, monsterEvents, state } without touching `s`.
  // Each beam's real angle is its aim plus a random offset within the hero's accuracy cone, drawn
  // once per round (so the beam is steady across ticks). opts.noSpread fires dead-centre (previews).
  function resolveRound(s, opts) {
    var next = clone(s), R = next.rules, m = next.monster;
    var beams = {}, aims = {};
    live(next).forEach(function (h) {
      var off = (nextRand(next) * 2 - 1) * (h.accuracy || 0) / 2;
      if (opts && opts.noSpread) off = 0;
      aims[h.id] = normDeg(h.facing + off);
      beams[h.id] = traceBeam(next, h, aims[h.id]);
    });
    var frames = [];
    for (var t = 0; t < R.ticksPerRound; t++) {
      var active = live(next).filter(function (h) { return t >= h.window[0] && t < h.window[1]; });
      var frame = { tick: t, beams: [], hits: [], crossings: [], monsterHp: m.hp };
      var cells = {};
      active.forEach(function (h) {
        var b = beams[h.id];
        frame.beams.push({ heroId: h.id, cells: b.cells, pts: b.pts, angle: b.angle, hitMonster: b.hitMonster });
        b.cells.forEach(function (c) {
          var k = key(c.q, c.r);
          cells[k] = cells[k] || { q: c.q, r: c.r, els: [], ids: [] };
          cells[k].els.push(c.el); cells[k].ids.push(h.id);
        });
      });
      active.forEach(function (h) {
        var b = beams[h.id];
        if (!b.hitMonster || m.hp <= 0) return;
        var behind = angDiff(b.hitDir, m.facing * 60) <= R.behindArc * 60 + 1e-9;
        var el = b.cells[b.cells.length - 1].el;
        var dmg = R.damage[el] * (behind ? R.behindMultiplier : 1);
        m.hp -= dmg; m.lastHitBy = h.id;
        frame.hits.push({ heroId: h.id, damage: dmg, behind: behind, element: el });
      });
      Object.keys(cells).forEach(function (k) {
        var c = cells[k];
        if (c.ids.length < 2) return;
        var near = m.hp > 0 && dist(c, m) <= R.crossing.radius;
        var steam = c.els.indexOf('fire') >= 0 && c.els.indexOf('frost') >= 0;
        var x = { q: c.q, r: c.r, steam: steam, bonus: 0, stun: false };
        if (near) { x.bonus = R.crossing.bonus; m.hp -= x.bonus; }
        if (steam && m.hp > 0 && dist(c, m) <= R.steam.radius) { x.stun = true; m.stunned = true; }
        frame.crossings.push(x);
      });
      m.hp = Math.max(0, m.hp);
      frame.monsterHp = m.hp;
      frames.push(frame);
    }
    var events = [];
    if (m.hp <= 0) {
      next.phase = 'won'; next.result = 'The monster falls.';
    } else {
      events = monsterAct(next);
      if (!live(next).length) { next.phase = 'lost'; next.result = 'Every hero is down.'; }
      else if (next.round >= R.rounds) { next.phase = 'lost'; next.result = 'Out of rounds. The monster still stands.'; }
      else { next.round++; next.phase = 'aim'; next.heroes.forEach(newPause); }
    }
    return { frames: frames, monsterEvents: events, aims: aims, state: next };
  }

  var api = {
    DIRS: DIRS, clone: clone, mod6: mod6, normDeg: normDeg, angDelta: angDelta, angDiff: angDiff, angleToward: angleToward,
    hexFromPixel: hexFromPixel, nextRand: nextRand, dist: dist, inBoard: inBoard, key: key,
    toPixel: toPixel, dirToward: dirToward, neighbor: neighbor, dirBetween: dirBetween, allHexes: allHexes,
    newGame: newGame, hero: hero, live: live, heroAt: heroAt, isMirror: isMirror,
    canPlace: canPlace, place: place, allPlaced: allPlaced, start: start,
    turnsUsed: turnsUsed, turnsLeft: turnsLeft, setFacing: setFacing, rotate: rotate, aimAt: aimAt,
    canMove: canMove, moveHero: moveHero, undoMove: undoMove,
    traceBeam: traceBeam, resolveRound: resolveRound,
  };
  if (isNode) module.exports = api;
  else { root.Sightline = root.Sightline || {}; Object.assign(root.Sightline, api); }
})(typeof window !== 'undefined' ? window : globalThis);
