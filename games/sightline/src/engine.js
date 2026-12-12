/* Sightline engine: pure rules, no DOM. State is plain JSON (it carries its own rules). */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined' && module.exports;
  var DEFAULT_RULES = isNode ? require('./rules.js') : root.Sightline.RULES;

  var DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function mod6(n) { return ((n % 6) + 6) % 6; }
  function angDiff(a, b) { var d = mod6(a - b); return Math.min(d, 6 - d); }
  function key(q, r) { return q + ',' + r; }
  function inBoard(rules, q, r) { return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= rules.radius; }
  function dist(a, b) {
    var dq = a.q - b.q, dr = a.r - b.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }
  function toPixel(q, r) { return { x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r }; }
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

  function newGame(rules) {
    rules = clone(rules || DEFAULT_RULES);
    var m = rules.monster;
    return {
      rules: rules,
      phase: 'setup',            // setup | aim | playing | won | lost
      round: 0,
      result: null,
      heroes: rules.heroes.map(function (h) {
        return {
          id: h.id, name: h.name, element: h.element, turns: h.turns, window: h.window,
          hp: h.hp, maxHp: h.hp, alive: true, placed: false,
          q: null, r: null, facing: 5, facing0: 5,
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
    h.q = q; h.r = r; h.placed = true;
    if (first) h.facing = h.facing0 = 4; // straight up the board; aiming costs turns
    return true;
  }
  function allPlaced(s) { return s.heroes.every(function (h) { return h.placed; }); }
  function start(s) {
    if (s.phase !== 'setup' || !allPlaced(s)) return false;
    s.phase = 'aim'; s.round = 1;
    s.heroes.forEach(function (h) { h.facing0 = h.facing; });
    return true;
  }

  /* ---- aiming ---- */
  function turnsUsed(s, h) { return s.phase === 'aim' ? angDiff(h.facing, h.facing0) : 0; }
  function turnsLeft(s, h) { return h.turns - turnsUsed(s, h); }
  function setFacing(s, id, dir) {
    var h = hero(s, id);
    if (!h || !h.alive || !h.placed) return false;
    dir = mod6(dir);
    if (s.phase === 'setup') { h.facing = h.facing0 = dir; return true; }
    if (s.phase !== 'aim' || angDiff(dir, h.facing0) > h.turns) return false;
    h.facing = dir;
    return true;
  }
  function rotate(s, id, delta) { var h = hero(s, id); return !!h && setFacing(s, id, h.facing + delta); }

  /* ---- beams ---- */
  // Follows a hero's beam from the hex in front of it. Cells carry the beam's element on arrival.
  function traceBeam(s, h) {
    var R = s.rules, m = s.monster, mir = R.mirror;
    var cur = { q: h.q, r: h.r }, dir = h.facing, el = h.element, seen = {};
    var out = { heroId: h.id, cells: [], hitMonster: false, hitDir: null, element: el };
    for (var i = 0; i < 40; i++) {
      cur = neighbor(cur, dir);
      if (!inBoard(R, cur.q, cur.r)) break;
      var k = key(cur.q, cur.r) + ':' + dir;
      if (seen[k]) break;
      seen[k] = true;
      var ally = heroAt(s, cur.q, cur.r);
      if (ally && ally.id !== h.id && (ally.element !== 'neutral' || R.pickupNeutral)) el = ally.element;
      out.cells.push({ q: cur.q, r: cur.r, el: el, dir: dir });
      if (m.hp > 0 && cur.q === m.q && cur.r === m.r) { out.hitMonster = true; out.hitDir = dir; break; }
      if (cur.q === mir.q && cur.r === mir.r) dir = mod6(dir + mir.turn);
    }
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
  function resolveRound(s) {
    var next = clone(s), R = next.rules, m = next.monster;
    var beams = {};
    live(next).forEach(function (h) { beams[h.id] = traceBeam(next, h); });
    var frames = [];
    for (var t = 0; t < R.ticksPerRound; t++) {
      var active = live(next).filter(function (h) { return t >= h.window[0] && t < h.window[1]; });
      var frame = { tick: t, beams: [], hits: [], crossings: [], monsterHp: m.hp };
      var cells = {};
      active.forEach(function (h) {
        var b = beams[h.id];
        frame.beams.push({ heroId: h.id, cells: b.cells, hitMonster: b.hitMonster });
        b.cells.forEach(function (c) {
          var k = key(c.q, c.r);
          cells[k] = cells[k] || { q: c.q, r: c.r, els: [], ids: [] };
          cells[k].els.push(c.el); cells[k].ids.push(h.id);
        });
      });
      active.forEach(function (h) {
        var b = beams[h.id];
        if (!b.hitMonster || m.hp <= 0) return;
        var behind = angDiff(b.hitDir, m.facing) <= R.behindArc;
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
      else { next.round++; next.phase = 'aim'; next.heroes.forEach(function (h) { h.facing0 = h.facing; }); }
    }
    return { frames: frames, monsterEvents: events, state: next };
  }

  var api = {
    DIRS: DIRS, clone: clone, mod6: mod6, angDiff: angDiff, dist: dist, inBoard: inBoard, key: key,
    toPixel: toPixel, dirToward: dirToward, neighbor: neighbor, dirBetween: dirBetween, allHexes: allHexes,
    newGame: newGame, hero: hero, live: live, heroAt: heroAt, isMirror: isMirror,
    canPlace: canPlace, place: place, allPlaced: allPlaced, start: start,
    turnsUsed: turnsUsed, turnsLeft: turnsLeft, setFacing: setFacing, rotate: rotate,
    traceBeam: traceBeam, resolveRound: resolveRound,
  };
  if (isNode) module.exports = api;
  else { root.Sightline = root.Sightline || {}; Object.assign(root.Sightline, api); }
})(typeof window !== 'undefined' ? window : globalThis);
