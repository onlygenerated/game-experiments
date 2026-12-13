/* Sightline engine: pure rules, no DOM. State is plain JSON (it carries its own rules).
 *
 * A round is rules.roundTicks ticks long for everyone (a squad of up to 3 heroes against up to 2 enemies on one shared clock). Each side fills it with an ordered list of moves from its own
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
  // Units live in s.units: heroes first (ids 'hero', 'hero2', 'hero3'), then enemies ('enemy', 'enemy2'). Each carries its own plan.
  // Each unit's definition (stats, move set, costs, ai) is rules[id]. s.hero / s.enemy / s.plan / s.enemyPlan are read/write
  // shortcuts to the first hero, the first enemy, the active hero's plan and the first enemy's plan (see link()).
  function makeUnit(id, def, side) {
    return { id: id, side: side, name: def.name, build: def.build || null, q: def.q, r: def.r, hp: def.hp, maxHp: def.hp, alive: true, facing: 0, plan: [] };
  }
  function units(s) { return s.units; }
  function byId(s, id) { for (var i = 0; i < s.units.length; i++) if (s.units[i].id === id) return s.units[i]; return null; }
  function heroes(s) { return s.units.filter(function (u) { return u.side === 'hero'; }); }
  function enemies(s) { return s.units.filter(function (u) { return u.side === 'enemy'; }); }
  function livingFoes(s, u) { return s.units.filter(function (v) { return v.alive && v.side !== u.side; }); }
  function sideAlive(s, side) { return s.units.some(function (u) { return u.side === side && u.alive; }); }
  // The nearest living foe (ties: lowest hp, then list order), or null.
  function nearestFoe(s, u, from) {
    var best = null, o = from || u;
    livingFoes(s, u).forEach(function (v) {
      var d = dist(o, v);
      if (!best || d < best.d || (d === best.d && v.hp < best.v.hp)) best = { v: v, d: d };
    });
    return best && best.v;
  }
  function other(s, u) { return nearestFoe(s, u) || livingFoes(s, u)[0] || s.units.filter(function (v) { return v.side !== u.side; })[0]; }
  function active(s) { return byId(s, s.active) || heroes(s)[0]; }
  // Install the shortcut properties (not part of the JSON state, so call again after cloning).
  function link(s) {
    function def(name, get, set) { Object.defineProperty(s, name, { configurable: true, enumerable: false, get: get, set: set }); }
    def('hero', function () { return byId(s, 'hero'); }, function (v) { s.units[s.units.indexOf(byId(s, 'hero'))] = v; });
    def('enemy', function () { return byId(s, 'enemy'); }, function (v) { s.units[s.units.indexOf(byId(s, 'enemy'))] = v; });
    ['hero2', 'hero3', 'enemy2', 'enemy3'].forEach(function (id) { def(id, function () { return byId(s, id); }, function (v) { s.units[s.units.indexOf(byId(s, id))] = v; }); });
    def('plan', function () { return active(s).plan; }, function (v) { active(s).plan = v; });
    def('enemyPlan', function () { return byId(s, 'enemy').plan; }, function (v) { byId(s, 'enemy').plan = v; });
    return s;
  }
  function ticksPerRound(R) { return R.roundTicks; }
  // Ticks at the start of a beam spent winding up (aim locked, line shown, no damage), scaled with the move's cost.
  function windupTicks(R, id, type) {
    var d = R.moves[type], w = d.windup || 0;
    if (!w) return 0;
    var c = cost(R, id, type);
    return Math.min(c - 1, Math.round(w * costScale(R) * c / baseCost(R, id, type)));
  }
  function def(R, type) { return R.moves[type]; }
  // The moves a unit has, in the order its set lists them.
  function moveSet(R, id) { return ((R[id] || {}).set || []).filter(function (m) { return R.moves[m]; }); }
  function isMove(R, type) { return !!R.moves[type] && R.moves[type].effect === 'move'; }
  // Does this move take a target (an attack) or not (a movement or a guard)?
  function aims(R, type) { var e = R.moves[type] && R.moves[type].effect; return e === 'shot' || e === 'beam' || e === 'bolt' || e === 'sweep'; }
  // Tick cost of a move for a unit (a unit's own `costs` override a move's base), then shortened by the stat that goes
  // with the move's kind (see rules.statCost).
  // rules.costScale (classic rounds: 2) multiplies every move's base cost (and a beam's wind-up); the tick clock sets it to 1.
  function costScale(R) { return R.costScale || 1; }
  function baseCost(R, id, type) {
    var d = R.moves[type];
    if (!d) return undefined;
    return ((R[id].costs && R[id].costs[type] !== undefined) ? R[id].costs[type] : d.base) * costScale(R);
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
  function remaining(s, id) { var u = id ? byId(s, id) : active(s); return s.rules.roundTicks - used(s.rules, u.id, u.plan); }

  /* ---- movement moves ---- */
  // Where a movement move can take a unit standing at `from`, with `block` the hex(es) of the other unit(s) (or null):
  // [{ by: {q, r}, q, r, dir }] (dir only for moves along a hex direction). Straight, non-jump moves cannot pass through a blocked hex.
  function destinations(R, from, d, block) {
    var out = [], i, bl = !block ? [] : Array.isArray(block) ? block : [block];
    function taken(q, r) { return bl.some(function (b) { return b.q === q && b.r === r; }); }
    function ok(q, r) { return inBoard(R, q, r) && !taken(q, r); }
    if (d.straight) {
      for (i = 0; i < 6; i++) for (var k = d.exact ? d.reach : 1; k <= d.reach; k++) {
        var q = from.q + DIRS[i][0] * k, r = from.r + DIRS[i][1] * k, clear = ok(q, r);
        for (var j = 1; clear && j < k; j++) {
          var mq = from.q + DIRS[i][0] * j, mr = from.r + DIRS[i][1] * j;
          if (!inBoard(R, mq, mr) || (!d.jump && taken(mq, mr))) clear = false;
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
  // Hexes of every living unit except `u` (what a movement of `u` cannot enter or pass through).
  function blocksFor(s, u) { return s.units.filter(function (v) { return v.alive && v !== u; }).map(function (v) { return { q: v.q, r: v.r }; }); }
  // Where a hero's plan ends if every move lands (plans are checked when they are made), and the tick its first move off its hex starts
  // (Infinity if it never leaves).
  function plannedEnd(s, v) {
    var R = s.rules, p = { q: v.q, r: v.r };
    (v.plan || []).forEach(function (a) { if (isMove(R, a.type) && a.by) { var n = { q: p.q + a.by.q, r: p.r + a.by.r }; if (inBoard(R, n.q, n.r)) p = n; } });
    return p;
  }
  function leaveTick(s, v) {
    var R = s.rules, at = 0, t = Infinity;
    (v.plan || []).forEach(function (a) {
      if (t === Infinity && isMove(R, a.type) && a.by && (a.by.q || a.by.r)) t = at;
      at += cost(R, v.id, a.type);
    });
    return t;
  }
  // What a hero planning a move that starts at tick `at` cannot enter: foes where they stand, allies where they will end up (their ghost),
  // and an ally's current hex unless that ally has left it by then. So a hex an ally is vacating is open, one an ally has claimed is not.
  // Straight moves of more than one hex may not run through an ally that has no plan yet (it may stay; only the destination is open).
  function planDest(s, u, from, d, at) {
    var bl = planBlocks(s, u, at), idle = s.units.filter(function (v) { return v.alive && v !== u && v.side === u.side && u.side === 'hero' && !(v.plan && v.plan.length); });
    return destinations(s.rules, from, d, bl).filter(function (m) {
      if (!d.straight || d.jump || !idle.length) return true;
      var k = Math.max(Math.abs(m.by.q), Math.abs(m.by.r), Math.abs(m.by.q + m.by.r));
      for (var j = 1; j < k; j++) { var px = from.q + m.by.q / k * j, py = from.r + m.by.r / k * j; if (idle.some(function (v) { return v.q === px && v.r === py; })) return false; }
      return true;
    });
  }
  function planBlocks(s, u, at) {
    var out = [];
    s.units.forEach(function (v) {
      if (!v.alive || v === u) return;
      if (v.side !== u.side || u.side !== 'hero') { out.push({ q: v.q, r: v.r }); return; }
      if (!v.plan || !v.plan.length) return;                     // an ally with no plan yet is open ground: that is how a swap or a chain is started
      out.push(plannedEnd(s, v));
      if (!(leaveTick(s, v) <= at)) out.push({ q: v.q, r: v.r });
    });
    return out;
  }

  // Apply a hero build (stats, move set and hp from rules.builds) to the definition of unit `id` (default the first hero).
  function applyBuild(rules, key, id) {
    var b = rules.builds && rules.builds[key];
    if (!b) return false;
    var h = rules[id || 'hero'];
    h.build = key; h.dex = b.dex; h.int = b.int; h.set = b.set.slice(); if (b.ai) h.ai = clone(b.ai); h.name = (id || 'hero') === 'hero' && !rules.squadMode ? 'Hero' : b.name;
    if (b.hp !== undefined) h.hp = b.hp; else h.hp = rules.baseHeroHp;
    return true;
  }
  function heroId(i) { return i === 0 ? 'hero' : 'hero' + (i + 1); }
  // A free back-half hex for hero number i, starting from its default start.
  function freeStart(s, i, u) {
    var R = s.rules, cand = [R.heroStarts[i] || R.heroStarts[0]].concat(R.heroStarts).map(function (c) { return { q: c[0], r: c[1] }; });
    allHexes(R).forEach(function (h) { if (h.r >= R.hero.startMinR) cand.push(h); });
    for (var k = 0; k < cand.length; k++) if (!s.units.some(function (v) { return v !== u && v.alive !== undefined && same(v, cand[k]); })) return cand[k];
    return cand[0];
  }
  // opt: undefined (the rules' hero as it is, one enemy), a build name (one hero, one enemy) or an array of build names (a squad
  // of up to rules.maxSquad against rules.roster).
  function newGame(rules, seed, opt) {
    rules = clone(rules || DEFAULT_RULES);
    if (rules.baseHeroHp === undefined) rules.baseHeroHp = rules.hero.hp;
    var squad = Array.isArray(opt), keys = squad ? opt.slice(0, rules.maxSquad || 3) : [typeof opt === 'string' ? opt : null];
    if (!keys.length) keys = [rules.defaultBuild];
    var roster = squad ? (rules.roster || ['enemy']).slice() : ['enemy'];
    if (squad) rules.squadMode = true;
    var s = {
      rules: rules,
      rng: (seed === undefined ? rules.seed || 1 : seed) >>> 0,
      phase: 'place',              // place (choose the squad and the start hexes) | plan | won | lost
      round: 1,
      result: null,
      units: [],
      active: 'hero',              // the hero whose plan the planning calls work on
      target: null,                // the foe the player's next attack aims at (null = the default)
      enemyTarget: 'hero',         // what the player is shown of the enemy plans (who each is aiming at)
    };
    link(s);
    keys.forEach(function (key, i) {
      var id = heroId(i);
      if (id !== 'hero') rules[id] = clone(rules.hero);
      if (key) applyBuild(rules, key, id);
      var p = rules.heroStarts[i] || rules.heroStarts[0], d = Object.assign({}, rules[id], i === 0 && !squad ? {} : { q: p[0], r: p[1] });
      s.units.push(makeUnit(id, d, 'hero'));
    });
    roster.forEach(function (id) {
      var d = rules[id];
      if (squad && rules.enemyHpPerHero) d.hp = rules.enemyHpPerHero * keys.length;
      if (squad && rules.enemyStarts && rules.enemyStarts[id]) { d.q = rules.enemyStarts[id][0]; d.r = rules.enemyStarts[id][1]; }
      s.units.push(makeUnit(id, d, 'enemy'));
    });
    faceFoes(s);
    planEnemy(s);
    return s;
  }
  /* ---- a random battle (Random Play, Random Watch) ---- */
  // Builds a whole battle from a seed: a random squad and pack, random start stats, a room of random width, everyone placed on
  // their own half, ready to plan (no squad pick or placing). Every number is in rules.random. opt: { heroes, monsters, radius }
  // pins the counts or the room (for tests and tools). The same seed always builds (and plays) the same battle.
  function newRandomGame(rules, seed, opt) {
    rules = clone(rules || DEFAULT_RULES); opt = opt || {};
    var RR = rules.random, s = { rng: (seed === undefined ? rules.seed || 1 : seed) >>> 0 };
    function rnd() { return nextRand(s); }
    function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
    function spread(x) { return (rnd() * 2 - 1) * x; }
    function pickOf(list) { return list[Math.floor(rnd() * list.length)]; }
    if (rules.baseHeroHp === undefined) rules.baseHeroHp = rules.hero.hp;
    rules.squadMode = true;
    // the room: the default radius, plus or minus half the width spread
    var half = Math.floor((RR.widthSpread || 0) / 2);
    rules.radius = opt.radius || Math.max(RR.minRadius, rules.radius + ri(-half, half));
    // how many of each: the pack is only bigger than the squad now and then
    var nH = opt.heroes || ri(RR.heroes[0], RR.heroes[1]), nM = opt.monsters || ri(RR.monsters[0], RR.monsters[1]);
    if (!opt.monsters && nM > nH && rnd() >= RR.monsterMoreChance) nM = nH;
    var sc = RR.scale[nH + 'v' + nM] || { hp: 1, damage: 1 };
    var R = rules.radius, near = Math.ceil(R / 2), cells = allHexes(rules), taken = [];
    function place(sign) {                 // a free hex on that side: rows near..R (heroes, r > 0) or -R..-near (monsters, r < 0)
      var free = cells.filter(function (h) { return h.r * sign >= near && !taken.some(function (t) { return same(t, h); }); });
      var hx = pickOf(free); taken.push(hx); return hx;
    }
    var tmpl = {};
    Object.keys(RR.monsterTypes).forEach(function (k) { tmpl[k] = clone(rules[RR.monsterTypes[k].from]); });
    s.rules = rules; s.phase = 'plan'; s.round = 1; s.result = null; s.units = []; s.active = 'hero'; s.target = null; s.enemyTarget = 'hero';
    s.random = { heroes: nH, monsters: nM, radius: R };
    link(s);
    function stat(x) { return Math.max(1, x + ri(-RR.statSpread, RR.statSpread)); }
    for (var i = 0; i < nH; i++) {
      var id = heroId(i), key = pickOf(Object.keys(rules.builds));
      rules[id] = clone(rules.hero); applyBuild(rules, key, id);
      var h = rules[id], p = place(1);
      h.hp = Math.max(1, Math.round(h.hp * (1 + spread(RR.hpSpread)))); h.dex = stat(h.dex); h.int = stat(h.int);
      h.damageMult = Math.round((1 + spread(RR.damageSpread)) * 100) / 100; h.q = p.q; h.r = p.r;
      s.units.push(makeUnit(id, h, 'hero'));
    }
    var types = Object.keys(RR.monsterTypes), roster = [];
    for (var j = 0; j < nM; j++) {
      var mid = j === 0 ? 'enemy' : 'enemy' + (j + 1), type = pickOf(types), m = rules[mid] = clone(tmpl[type]), q = place(-1);
      m.build = type; m.name = RR.monsterTypes[type].name;
      m.hp = Math.max(1, Math.round(RR.monsterHp * (1 + spread(RR.hpSpread)) * sc.hp)); m.dex = stat(m.dex); m.int = stat(m.int);
      m.damageMult = Math.round((1 + spread(RR.damageSpread)) * sc.damage * 100) / 100; m.q = q.q; m.r = q.r;
      s.units.push(makeUnit(mid, m, 'enemy')); roster.push(mid);
    }
    if (nM < 2) delete rules.enemy2; if (nM < 3) delete rules.enemy3;
    rules.roster = roster;
    faceFoes(s);
    planEnemy(s);
    return s;
  }
  function faceFoes(s) { s.units.forEach(function (u) { var f = nearestFoe(s, u); if (f) u.facing = angleToward(u, f); }); }

  /* ---- choosing the squad and placing it (before round 1) ---- */
  // Replace the squad with heroes of these builds (1 to rules.maxSquad), keeping the hexes of those that stay.
  function setSquad(s, keys) {
    if (s.phase !== 'place' || !keys || !keys.length) return false;
    var R = s.rules; keys = keys.slice(0, R.maxSquad || 3);
    if (!keys.every(function (k) { return R.builds[k]; })) return false;
    var old = heroes(s), foes = enemies(s);
    s.units = old.slice(0, keys.length);
    keys.forEach(function (key, i) {
      var id = heroId(i), u = s.units[i];
      if (!R[id]) R[id] = clone(R.hero);
      applyBuild(R, key, id);
      if (!u) { u = makeUnit(id, Object.assign({}, R[id], { q: 0, r: 0 }), 'hero'); s.units.push(u); var p = freeStart(s, i, u); u.q = p.q; u.r = p.r; }
      u.name = R[id].name; u.build = key; u.hp = u.maxHp = R[id].hp; u.alive = true; u.plan = [];
    });
    for (var i = keys.length; i < 3; i++) delete R[heroId(i)];
    s.units = s.units.concat(foes);
    if (R.enemyHpPerHero && R.squadMode) enemies(s).forEach(function (u) { u.hp = u.maxHp = R[u.id].hp = R.enemyHpPerHero * keys.length; });
    if (!byId(s, s.active)) s.active = 'hero';
    faceFoes(s);
    return true;
  }
  // Pick the first hero's build before placing (changes its stats and so every cost).
  function setBuild(s, key) { return s.phase === 'place' && setSquad(s, [key].concat(heroes(s).slice(1).map(function (u) { return u.build || s.rules.defaultBuild; }))); }
  function canPlace(s, q, r, id) {
    var u = id ? byId(s, id) : active(s);
    return s.phase === 'place' && inBoard(s.rules, q, r) && r >= s.rules.hero.startMinR && !s.units.some(function (v) { return v !== u && v.alive && same(v, { q: q, r: r }); });
  }
  function placeHero(s, q, r, id) {
    if (!canPlace(s, q, r, id)) return false;
    var u = id ? byId(s, id) : active(s);
    u.q = q; u.r = r; faceFoes(s);
    return true;
  }
  function startPlanning(s) {
    if (s.phase !== 'place') return false;
    s.phase = 'plan'; faceFoes(s); planEnemy(s);
    return true;
  }
  function setActive(s, id) { var u = byId(s, id); if (!u || u.side !== 'hero' || !u.alive) return false; s.active = id; return true; }

  /* ---- a hero's plan (the active hero unless an id is given) ---- */
  // Where the hero expects to stand after each action of its plan (blocked moves are only found out in the round).
  function projection(s, plan, id) {
    var u = id ? byId(s, id) : active(s), p = { q: u.q, r: u.r }, out = [], R = s.rules, at = 0;
    (plan || u.plan).forEach(function (a) {
      var t0 = at;
      at += cost(R, u.id, a.type);
      if (isMove(R, a.type)) {
        var by = a.by, hit = planDest(s, u, p, R.moves[a.type], t0).filter(function (m) { return m.by.q === by.q && m.by.r === by.r; })[0];
        if (hit) p = { q: hit.q, r: hit.r };
      }
      out.push({ q: p.q, r: p.r });
    });
    return out;
  }
  // Where the hero stands before action `i` according to the plan (i = plan length: where it ends up).
  function posBefore(s, i, id) { var u = id ? byId(s, id) : active(s); return i === 0 ? { q: u.q, r: u.r } : projection(s, null, u.id)[i - 1]; }
  // Hexes open to the next movement move of this type added to the plan (default: Step).
  function legalMoves(s, type, id) {
    type = type || 'step';
    var u = id ? byId(s, id) : active(s);
    if (!isMove(s.rules, type)) return [];
    return planDest(s, u, posBefore(s, u.plan.length, u.id), s.rules.moves[type], used(s.rules, u.id, u.plan));
  }
  // The foe an attack of this type would aim at from where the hero will stand: the chosen target if it is alive and in range,
  // else the nearest living foe in range, else the nearest.
  function pickTarget(s, type, id) {
    var u = id ? byId(s, id) : active(s), R = s.rules, d = R.moves[type], from = posBefore(s, u.plan.length, u.id), foes = livingFoes(s, u);
    function inRange(v) { return d.range === null || d.range === undefined || dist(from, v) <= d.range; }
    var chosen = s.target && byId(s, s.target);
    if (chosen && chosen.alive && chosen.side !== u.side && inRange(chosen)) return chosen;
    var best = null;
    foes.forEach(function (v) { if (inRange(v) && (!best || dist(from, v) < dist(from, best))) best = v; });
    return best || nearestFoe(s, u, from);
  }
  // Why a move cannot be added right now, or null when it can (for a movement move: when there is time; the hex is chosen on tapping).
  function whyNot(s, type, target) {
    var R = s.rules, d = R.moves[type], u = active(s);
    if (s.phase !== 'plan') return 'Not planning';
    if (!d || moveSet(R, u.id).indexOf(type) < 0) return 'Not in your move set';
    var c = cost(R, u.id, type), left = remaining(s);
    if (c > left) return 'Needs ' + c + ', ' + left + ' left';
    if (d.effect === 'move') return legalMoves(s, type).length ? null : 'Nowhere to go';
    if (aims(R, type) && d.range !== null && d.range !== undefined) {
      var from = posBefore(s, u.plan.length, u.id), t = target ? byId(s, target) : pickTarget(s, type);
      if (!t) return 'No target';
      var n = dist(from, t);
      if (n > d.range) return 'Out of range (' + n + ' > ' + d.range + ')';
    }
    return null;
  }
  // An action fits if its move is in the hero's set, the round has the time left for it, a movement lands somewhere legal
  // and an attack's target (a living foe) is in range of where the hero will stand.
  function canAdd(s, action) {
    if (!action || s.phase !== 'plan' || whyNot(s, action.type, action.target && action.target !== 'enemy' ? action.target : action.target === 'enemy' && byId(s, 'enemy') && byId(s, 'enemy').alive ? 'enemy' : undefined)) return false;
    var R = s.rules;
    if (isMove(R, action.type)) {
      var by = offsetOf(R, action);
      return !!by && legalMoves(s, action.type).some(function (m) { return m.by.q === by.q && m.by.r === by.r; });
    }
    if (aims(R, action.type) && action.target !== undefined) { var t = byId(s, action.target); return !!t && t.alive && t.side !== active(s).side; }
    return true;
  }
  var settling = false;
  function addAction(s, action) {
    if (!addOne(s, action)) return false;
    if (!settling) revalidateAllies(s);
    return true;
  }
  function addOne(s, action) {
    if (!canAdd(s, action)) return false;
    var R = s.rules, u = active(s);
    if (isMove(R, action.type)) u.plan.push({ type: action.type, by: offsetOf(R, action) });
    else if (aims(R, action.type)) { var t = action.target !== undefined ? byId(s, action.target) : pickTarget(s, action.type); u.plan.push({ type: action.type, target: t.id }); }
    else u.plan.push({ type: action.type });
    return true;
  }
  // Drop action `i`; later steps that no longer fit the board are dropped too.
  function removeAction(s, i) {
    var u = active(s);
    if (s.phase !== 'plan' || !(i >= 0 && i < u.plan.length)) return false;
    var rest = u.plan.slice(i + 1);
    u.plan.length = i;
    rest.forEach(function (a) { addOne(s, a); });
    revalidateAllies(s);
    return true;
  }
  // After a plan shrinks or changes, another hero's plan may lean on a hex that is no longer free (it was vacated or claimed by the plan
  // that changed). Each such plan is cut back to the last action that still fits.
  function revalidateAllies(s) {
    var keep = s.active, n = heroes(s).length + 1, changed = true;
    if (settling) return;
    settling = true;
    while (changed && n-- > 0) {
      changed = false;
      heroes(s).forEach(function (v) {
        if (!v.alive || v.id === keep || !v.plan.length) return;
        var old = v.plan.slice(); v.plan = []; s.active = v.id;
        for (var i = 0; i < old.length; i++) if (!addOne(s, old[i])) break;
        if (v.plan.length !== old.length) changed = true;
      });
      s.active = keep;
    }
    settling = false;
  }
  function undo(s) { return removeAction(s, active(s).plan.length - 1); }
  function clearPlan(s) { if (s.phase !== 'plan') return false; active(s).plan = []; revalidateAllies(s); return true; }
  // The cone the hero's attack number `i` is drawn from, aimed at its target where it stands now.
  function previewCone(s, i, id) {
    var u = id ? byId(s, id) : active(s), a = u.plan[i];
    if (!a || !aims(s.rules, a.type)) return null;
    var p = posBefore(s, i, u.id), d = s.rules.moves[a.type], t = byId(s, a.target) || nearestFoe(s, u, p);
    return { type: a.type, effect: d.effect, q: p.q, r: p.r, angle: angleToward(p, t), width: d.cone, range: d.range, target: t.id };
  }

  /* ---- enemy AI ---- */
  // The movement move (from the unit's own set, that fits in `left` ticks) that brings it closest to `goal`; ties go to the cheaper.
  // `want` (optional): the distance it would like to end at; a move is then judged by how near it lands to that, not by how close it gets.
  function bestMove(s, id, from, goal, avoid, left, want) {
    var R = s.rules, best = null, bd = dist(from, goal), start = bd, bs = want === undefined ? bd : Math.abs(bd - want);
    moveSet(R, id).forEach(function (type) {
      var d = R.moves[type], c = cost(R, id, type);
      if (d.effect !== 'move' || c > left) return;
      destinations(R, from, d, avoid).forEach(function (m) {
        var nd = dist(m, goal);
        if (want === undefined) { if (nd < bd || (nd === bd && best && c < best.cost)) { bd = nd; best = { type: type, by: m.by, q: m.q, r: m.r, cost: c }; } return; }
        var sc = Math.abs(nd - want);
        if (nd < start && (sc < bs || (sc === bs && best && c < best.cost))) { bs = sc; best = { type: type, by: m.by, q: m.q, r: m.r, cost: c }; }
      });
    });
    return best;
  }
  // Which foe a unit goes for: the nearest (ties: the weakest); now and then a random one, so it does not always gang up.
  function chooseFoe(s, u, ai) {
    var fs = livingFoes(s, u);
    if (fs.length <= 1) return fs[0] || s.units.filter(function (v) { return v.side !== u.side; })[0];
    if (ai.spread && nextRand(s) < ai.spread) return fs[Math.floor(nextRand(s) * fs.length)];
    return nearestFoe(s, u);
  }
  // Is the line from `pos` to `t` free to shoot along? Shots and beams pass through the unit's own side, so this is always true unless
  // something is odd (kept so the AI's sidestep logic stays; it never triggers now).
  function lineClear(s, u, pos, t) {
    var hit = castRay(s, { q: pos.q, r: pos.r }, angleToward(pos, t), null, u, u.side);
    return !hit || hit.unit === t || hit.unit.side !== u.side;
  }
  // Can attack `type` be used from `at` on `t`: in range? (No friendly fire: allies are never hit.)
  function attackFits(s, u, type, at, t) {
    var R = s.rules, d = R.moves[type];
    if (d.range !== null && d.range !== undefined && dist(at, t) > d.range) return false;
    return true;
  }
  // One unit's plan toward foe `h` in `mode` ('close' in, 'flank' round the side, or 'beam' = attack from where it stands).
  // The unit's rules[id].ai: farFrom, maxMoves, far/near mode weights, and either melee + ranged (the simple enemy: the melee move
  // beside the foe, the ranged one otherwise) or pref (attacks in order of preference, each only where in range with a clear line)
  // with stand (the distance it moves to), reserve (ticks kept for attacking) and filler.
  function buildPlan(s, u, h, mode, ai) {
    var R = s.rules, e = { q: u.q, r: u.r }, set = moveSet(R, u.id), goal = h, avoid = blocksFor(s, u), plan = [], left = R.roundTicks, moves = 0;
    var stand = ai.stand || 1, keep = ai.reserve || 0;
    if (mode === 'flank') {                  // the hex beside the foe that is furthest round from where it faces
      var bestA = -1;
      for (var d = 0; d < 6; d++) {
        var n = neighbor(h, d);
        if (!inBoard(R, n.q, n.r)) continue;
        var a = angDiff(angleToward(h, n), h.facing);
        if (a > bestA) { bestA = a; goal = n; }
      }
    }
    function go(step) { plan.push({ type: step.type, by: step.by }); e = { q: step.q, r: step.r }; left -= step.cost; moves++; }
    while (moves < ai.maxMoves) {             // movement first, while there is time and somewhere to go
      var step = null;
      if (mode === 'close' && dist(e, h) > stand) step = bestMove(s, u.id, e, h, avoid, left - keep, ai.stand);
      else if (mode === 'flank' && !same(e, goal)) step = bestMove(s, u.id, e, goal, avoid, left - keep);
      if (!step) break;
      go(step);
    }
    if (ai.pref && !lineClear(s, u, e, h)) {  // an ally is in the way: take the cheapest sidestep to a hex with a clear line
      var side = null;
      set.forEach(function (type) {
        var d = R.moves[type], c = cost(R, u.id, type);
        if (d.effect !== 'move' || c > left - keep) return;
        destinations(R, e, d, avoid).forEach(function (m) {
          if (!lineClear(s, u, m, h) || !ai.pref.some(function (t) { return set.indexOf(t) >= 0 && attackFits(s, u, t, m, h); })) return;
          var sc = c + Math.abs(dist(m, h) - stand);
          if (!side || sc < side.sc) side = { type: type, by: m.by, q: m.q, r: m.r, cost: c, sc: sc };
        });
      });
      if (side) go(side);
    }
    // then fill what is left with attacks from its set (unused time is Wait)
    if (ai.pref) {
      for (var guard = 0; guard < 60; guard++) {
        var pick = pickAttack(s, u, ai.pref, e, h, function (t) { return set.indexOf(t) >= 0 && cost(R, u.id, t) <= left && attackFits(s, u, t, e, h) && lineClear(s, u, e, h); });
        if (!pick) break;
        plan.push(pick); left -= cost(R, u.id, pick.type);
      }
      if (ai.filler && set.indexOf(ai.filler) >= 0 && left >= cost(R, u.id, ai.filler) && plan.some(function (a) { return a.target; })) plan.push({ type: ai.filler });
    } else {
      var atk = dist(e, h) <= 1 ? ai.melee : ai.ranged;
      if (set.indexOf(atk) < 0 || !aims(R, atk)) atk = set.filter(function (t) { return aims(R, t); })[0];
      if (atk) while (left >= cost(R, u.id, atk)) { plan.push({ type: atk, target: h.id }); left -= cost(R, u.id, atk); }
    }
    return plan;
  }
  function planOne(s, u) {
    var R = s.rules, ai = R[u.id].ai, e = { q: u.q, r: u.r }, h = chooseFoe(s, u, ai);
    var w = dist(e, h) > ai.farFrom ? ai.far : ai.near;
    var roll = nextRand(s) * (w.close + w.flank + w.beam), mode = roll < w.close ? 'close' : roll < w.close + w.flank ? 'flank' : 'beam';
    var plan = buildPlan(s, u, h, mode, ai);
    if (mode !== 'close' && ai.pref && !plan.some(function (a) { return a.target; })) { mode = 'close'; plan = buildPlan(s, u, h, mode, ai); }   // nothing in reach: move in instead
    u.plan = plan; u.mode = mode;
    return plan;
  }
  // Every living unit of a side plans its round, in order (each sees the others where they stand now). Heroes are only planned
  // this way when the computer plays them.
  function planSide(s, side) {
    s.units.forEach(function (u) { if (u.side !== side) return; if (!u.alive) u.plan = []; else planOne(s, u); });
  }
  function planEnemy(s) {
    var first = null;
    enemies(s).forEach(function (u) { if (!u.alive) { u.plan = []; return; } var p = planOne(s, u); if (!first) first = p; });
    var e1 = byId(s, 'enemy'); if (e1) { s.enemyMode = e1.mode; first = e1.plan; }
    return first;
  }

  /* ---- rays ---- */
  // First living unit (other than `from`) that a ray from `from` along `ang` passes through, or null. Units of side `pass` (the
  // shooter's own, so no friendly fire) are passed through; with no `pass` every unit stops the ray.
  function castRay(s, from, ang, range, skip, pass) {
    var o = toPixel(from.q, from.r), rad = ang * Math.PI / 180, dx = Math.cos(rad), dy = Math.sin(rad), best = null;
    units(s).forEach(function (u) {
      if (u === from || u === skip || !u.alive || (pass && u.side === pass)) return;
      var c = toPixel(u.q, u.r), vx = c.x - o.x, vy = c.y - o.y, t = vx * dx + vy * dy;
      if (t <= 0 || Math.abs(vx * dy - vy * dx) > s.rules.unitRadius) return;
      if (range !== null && range !== undefined && (t / SQ3 > range + 1e-9 || dist(from, u) > range)) return;
      if (!best || t < best.t) best = { unit: u, t: t };
    });
    return best;
  }

  // Every living unit a ray passes through (units of side `pass` are skipped), nearest first: [{ unit, t }].
  function castAll(s, from, ang, range, skip, pass) {
    var o = toPixel(from.q, from.r), rad = ang * Math.PI / 180, dx = Math.cos(rad), dy = Math.sin(rad), out = [];
    units(s).forEach(function (u) {
      if (u === from || u === skip || !u.alive || (pass && u.side === pass)) return;
      var c = toPixel(u.q, u.r), vx = c.x - o.x, vy = c.y - o.y, t = vx * dx + vy * dy;
      if (t <= 0 || Math.abs(vx * dy - vy * dx) > s.rules.unitRadius) return;
      if (range !== null && range !== undefined && (t / SQ3 > range + 1e-9 || dist(from, u) > range)) return;
      out.push({ unit: u, t: t });
    });
    return out.sort(function (a, b) { return a.t - b.t; });
  }
  // The six hexes round `h` that are on the board.
  function ring(R, h) { var out = []; for (var d = 0; d < 6; d++) { var n = neighbor(h, d); if (inBoard(R, n.q, n.r)) out.push(n); } return out; }
  // How good attack `type` from hex `from` aimed at foe `t` is, as damage-weighted foes caught: a piercing beam counts every foe on the line,
  // a splashing bolt counts the foe at the impact hex fully and each foe next to it for its splash share. Used by the computer's choice of target.
  function aimValue(s, u, type, from, t) {
    var R = s.rules, d = R.moves[type], foes = livingFoes(s, u);
    if (d.effect === 'beam' && d.pierce) {
      var o = toPixel(from.q, from.r), p = toPixel(t.q, t.r), len = Math.sqrt(Math.pow(p.x - o.x, 2) + Math.pow(p.y - o.y, 2)) || 1, dx = (p.x - o.x) / len, dy = (p.y - o.y) / len, n = 0;
      foes.forEach(function (v) { var c = toPixel(v.q, v.r), vx = c.x - o.x, vy = c.y - o.y; if (vx * dx + vy * dy > 0 && Math.abs(vx * dy - vy * dx) <= R.unitRadius) n++; });
      return n;
    }
    if (d.effect === 'bolt' && d.splash) {
      var v = 0;
      foes.forEach(function (f) { if (same(f, t)) v += 1; else if (dist(f, t) === 1) v += d.splash / d.damage; });
      return v;
    }
    return 1;
  }
  // The foe to aim `type` at from `from`: `h` unless another foe in range gives a clearly better line-up (more foes on a beam's line,
  // more caught in a bolt's splash).
  function aimAt(s, u, type, from, h) {
    var R = s.rules, d = R.moves[type];
    if (!(d.pierce || d.splash)) return h;
    var best = h, bv = aimValue(s, u, type, from, h);
    livingFoes(s, u).forEach(function (f) {
      if (f === h || !attackFits(s, u, type, from, f)) return;
      var v = aimValue(s, u, type, from, f);
      if (v > bv + 1e-9) { best = f; bv = v; }
    });
    return best;
  }

  // From the attacks `cands` (in order of preference) that `ok` allows, the one the computer uses on `h` from `from`: the first, unless it is
  // a piercing or splashing attack and another of those would do clearly more damage (a beam with several foes on its line, a bolt that
  // catches several in its splash). Returns { type, target } or null.
  function pickAttack(s, u, cands, from, h, ok) {
    var R = s.rules, fit = cands.filter(function (c) { return ok(c); });
    if (!fit.length) return null;
    var best = null;
    fit.forEach(function (c, i) {
      var d = R.moves[c], t = aimAt(s, u, c, from, h), v = (d.pierce || d.splash) ? d.damage * aimValue(s, u, c, from, t) : 0;
      if (i === 0 || (v > 0 && v > best.v + 1e-9 && best.v > 0)) best = { type: c, target: t, v: v };
    });
    return { type: best.type, target: best.target.id };
  }

  /* ---- a round ---- */
  function resolveMoves(s, acts, moves) {
    var R = s.rules, tent = {};
    units(s).forEach(function (u) {
      var a = acts[u.id];
      if (!u.alive || !a || !isMove(R, a.type)) return;
      var d = R.moves[a.type], to = { q: u.q + a.by.q, r: u.r + a.by.r };
      var okAll = inBoard(R, to.q, to.r);
      if (okAll && d.straight && !d.jump && d.reach > 1) {          // cannot run through a unit standing in the way
        var k = Math.max(Math.abs(a.by.q), Math.abs(a.by.r), Math.abs(a.by.q + a.by.r));
        for (var j = 1; j < k; j++) {
          var px = u.q + a.by.q / k * j, py = u.r + a.by.r / k * j;
          if (units(s).some(function (v) { return v !== u && v.alive && v.q === px && v.r === py; })) okAll = false;
        }
      }
      tent[u.id] = { to: to, ok: okAll, move: a.type };
      u.facing = angleToward(u, to);
    });
    // Each pass judges everyone from the same snapshot. Two movers of the same side aiming at one hex are both blocked; a hero and an enemy
    // aiming at one hex both stop one hex short on their own path (they end facing each other). Allies may swap or follow each other
    // into a vacated hex, since the end positions are judged together.
    var fought = {};
    function shortOf(u, t) {
      var a = acts[u.id], d = R.moves[a.type], k = Math.max(Math.abs(a.by.q), Math.abs(a.by.r), Math.abs(a.by.q + a.by.r));
      if (!d.straight || k < 2) return { q: u.q, r: u.r };
      return { q: u.q + a.by.q / k * (k - 1), r: u.r + a.by.r / k * (k - 1) };
    }
    for (var pass = 0; pass < units(s).length * 2 + 2; pass++) {
      var fail = [], head = [];
      units(s).forEach(function (u) {
        var t = tent[u.id];
        if (!t || !t.ok) return;
        var verdict = null;
        units(s).forEach(function (o) {
          if (o === u || !o.alive || verdict === 'fail') return;
          var ot = tent[o.id], moving = !!(ot && ot.ok), oEnd = moving ? ot.to : o, foes = o.side !== u.side;
          if (same(t.to, oEnd)) verdict = foes && moving && !fought[u.id] ? (verdict || 'head') : 'fail';
          else if (same(t.to, o) && moving && same(ot.to, u) && foes) verdict = 'fail';     // a hero and an enemy cannot trade places
        });
        if (verdict === 'fail') fail.push(u.id); else if (verdict === 'head') head.push(u.id);
      });
      if (!fail.length && !head.length) break;
      fail.forEach(function (id) { tent[id].ok = false; });
      head.forEach(function (id) {
        var u = byId(s, id), t = tent[id], sh = shortOf(u, t);
        fought[id] = true;
        if (same(sh, u)) t.ok = false; else t.to = sh;
        t.clash = true;
      });
    }
    // Final guard: whatever is left, no two units end on one hex. The later mover is stopped where it started.
    for (var g = 0; g < units(s).length + 1; g++) {
      var seen = {}, bad = null;
      units(s).forEach(function (u) {
        if (!u.alive || bad) return;
        var t = tent[u.id], p = t && t.ok ? t.to : u, key = p.q + ',' + p.r;
        if (seen[key]) { bad = (t && t.ok) ? u : seen[key]; if (!(tent[bad.id] && tent[bad.id].ok)) bad = null; }
        else seen[key] = u;
      });
      if (!bad) break;
      tent[bad.id].ok = false; tent[bad.id].clash = true;
    }
    units(s).forEach(function (u) {
      var t = tent[u.id];
      if (!t) return;
      var from = { q: u.q, r: u.r };
      if (t.ok) { u.q = t.to.q; u.r = t.to.r; }
      moves.push({ id: u.id, move: t.move, from: from, to: { q: u.q, r: u.r }, blocked: !t.ok, clash: !!t.clash });
    });
    units(s).forEach(function (u) {                    // units that met head on end facing each other
      var t = tent[u.id];
      if (!t || !t.clash || !u.alive) return;
      var foe = nearestFoe(s, u);
      if (foe && dist(u, foe) === 1) u.facing = angleToward(u, foe);
    });
  }

  // Pure: returns { frames, state, ticks } without touching `s`. One frame per tick played (the round stops early when
  // a side is wiped out). Offsets are drawn up front, so a round's randomness does not depend on how it unfolds.
  function resolveRound(s) {
    var next = link(clone(s)), R = next.rules, T = ticksPerRound(R), frames = [], offs = {}, base = {}, baseD = {}, tgt = {};
    var sched = {}, ids = next.units.map(function (u) { return u.id; });
    ids.forEach(function (id) {
      var u = byId(next, id);
      sched[id] = schedule(R, id, u.plan); offs[id] = [];
      u.plan.forEach(function () { offs[id].push(nextRand(next) * 2 - 1); });
    });
    for (var t = 0; t < T; t++) {
      var f = { tick: t, act: {}, start: snap(next), moves: [], attacks: [], guard: {} };
      var acts = {}, ent = {};
      units(next).forEach(function (u) {
        var e = !u.alive ? null : sched[u.id].filter(function (x) { return t >= x.start && t < x.start + x.cost; })[0] || null;
        ent[u.id] = e; f.act[u.id] = e ? e.i : -1;          // -1 = Wait
        acts[u.id] = e && (R.moves[e.act.type].effect === 'beam' || t === e.start) ? e.act : null;   // only a beam lasts past its first tick
        if (e && R.moves[e.act.type].effect === 'guard') f.guard[u.id] = true;
      });
      units(next).forEach(function (u) {                // aim is locked on an action's first tick, from where everyone stands
        var e = ent[u.id];
        if (e && t === e.start && aims(R, e.act.type)) {
          var want = e.act.target && byId(next, e.act.target), foe0 = want && want.alive && want.side !== u.side ? want : nearestFoe(next, u);
          if (!foe0) return;
          var pa = toPixel(u.q, u.r), pb = toPixel(foe0.q, foe0.r);
          tgt[u.id] = foe0.id; base[u.id] = angleToward(u, foe0); baseD[u.id] = Math.sqrt(Math.pow(pb.x - pa.x, 2) + Math.pow(pb.y - pa.y, 2));
        }
      });
      resolveMoves(next, acts, f.moves);
      var dealt = [];
      units(next).forEach(function (u) {
        var a = acts[u.id];
        if (!u.alive || !a || isMove(R, a.type) || !aims(R, a.type) || base[u.id] === undefined) return;
        var e = ent[u.id], md = R.moves[a.type], ang = normDeg(base[u.id] + offs[u.id][e.i] * md.cone / 2);
        var foe = byId(next, tgt[u.id]), o = toPixel(u.q, u.r);
        var rec = { by: u.id, move: a.type, type: md.effect, ox: o.x, oy: o.y, angle: ang, aim: base[u.id], width: md.cone,
                    range: md.range, target: foe.id, hit: null, hits: [], damage: 0, behind: false, act: e.i, last: t === e.start + e.cost - 1 };
        var wind = md.effect === 'beam' ? windupTicks(R, u.id, a.type) : 0, winding = t < e.start + wind;
        rec.windup = winding;
        function strike(unit, travel) {
          var behind = angDiff(travel, unit.facing) <= R.behindDeg + 1e-9;
          var guarded = ent[unit.id] && R.moves[ent[unit.id].act.type].effect === 'guard';
          var dmg = md.damage * (R[u.id].damageMult || 1) / (md.effect === 'beam' ? e.cost - wind : 1) * (behind ? R.behindMultiplier : 1) * (guarded ? 1 - R.moves[ent[unit.id].act.type].reduce : 1);
          dealt.push({ unit: unit, damage: dmg });
          rec.hits.push(unit.id);
          return { behind: behind, damage: dmg, guarded: !!guarded };
        }
        if (winding) {
          var pre = castRay(next, u, ang, md.range, null, u.side); rec.len = pre ? pre.t : null;   // the warning line only; nothing is hit
        } else if (md.effect === 'sweep') {
          // Every unit in the three hexes in front of the attacker: the one in line with the (cone-drawn) aim and its two neighbours.
          var d0 = (Math.round(ang / 60) % 6 + 6) % 6, hexes = [(d0 + 5) % 6, d0, (d0 + 1) % 6].map(function (d) { return neighbor(u, d); });
          rec.blast = hexes; rec.len = SQ3;
          units(next).forEach(function (v) {
            if (v === u || !v.alive || v.side === u.side || !hexes.some(function (hx) { return same(hx, v); })) return;
            var r2 = strike(v, angleToward(u, v));
            if (!rec.hit || v.id === foe.id) { rec.hit = v.id; rec.behind = r2.behind; rec.damage = r2.damage; }
          });
        } else if (md.effect === 'bolt') {
          // Thrown at where the target stood when the action started (no further than its range), then through the cone. The impact hex takes
          // the full damage; enemies in the six hexes round it take the splash.
          var reach = md.range === null ? baseD[u.id] : Math.min(baseD[u.id], md.range * SQ3), rad = ang * Math.PI / 180;
          var cx = Math.cos(rad), cy = Math.sin(rad), P = { x: o.x + cx * reach, y: o.y + cy * reach };
          var h1 = hexFromPixel(P.x, P.y), around = ring(R, h1);
          rec.len = reach; rec.impact = h1; rec.blast = [h1].concat(around); rec.splash = around;
          units(next).forEach(function (v) {
            if (v === u || !v.alive || v.side === u.side) return;
            if (same(v, h1)) { var r2 = strike(v, ang); if (!rec.hit || v.id === foe.id) { rec.hit = v.id; rec.behind = r2.behind; rec.damage = r2.damage; } }
            else if (md.splash && around.some(function (hx) { return same(hx, v); })) {
              var sd = md.splash * (R[u.id].damageMult || 1) * (ent[v.id] && R.moves[ent[v.id].act.type].effect === 'guard' ? 1 - R.moves[ent[v.id].act.type].reduce : 1);
              dealt.push({ unit: v, damage: sd }); rec.hits.push(v.id);
            }
          });
        } else if (md.effect === 'beam' && md.pierce) {
          // Passes through every enemy on the line, out to the room's edge (allies are skipped).
          var all = castAll(next, u, ang, md.range, null, u.side); rec.dmg = {}; rec.pierce = true; rec.len = null;
          all.forEach(function (x) {
            var r2 = strike(x.unit, ang); rec.dmg[x.unit.id] = r2.damage;
            if (!rec.hit || x.unit.id === foe.id) { rec.hit = x.unit.id; rec.behind = r2.behind; rec.damage = r2.damage; }
          });
        } else {
          var hit = castRay(next, u, ang, md.range, null, u.side);
          if (hit) { var r1 = strike(hit.unit, ang); rec.hit = hit.unit.id; rec.behind = r1.behind; rec.len = hit.t; rec.damage = r1.damage; }
        }
        f.attacks.push(rec);
      });
      dealt.forEach(function (d) { d.unit.hp = Math.max(0, Math.round((d.unit.hp - d.damage) * 1e6) / 1e6); d.unit.alive = d.unit.hp > 0; });
      units(next).forEach(function (u) {                // attackers end up facing their target
        var a = acts[u.id];
        if (u.alive && a && aims(R, a.type) && tgt[u.id]) { var v = byId(next, tgt[u.id]); if (v) u.facing = angleToward(u, v); }
      });
      f.end = snap(next);
      frames.push(f);
      if (!sideAlive(next, 'hero') || !sideAlive(next, 'enemy')) break;
    }
    var many = heroes(next).length > 1;
    if (!sideAlive(next, 'hero')) { next.phase = 'lost'; next.result = sideAlive(next, 'enemy') ? (many ? 'The squad falls.' : 'The hero falls.') : 'Both fall together.'; }
    else if (!sideAlive(next, 'enemy')) { next.phase = 'won'; next.result = enemies(next).length > 1 ? 'Both enemies fall.' : 'The enemy falls.'; }
    else if (R.maxRounds && next.round >= R.maxRounds) { next.phase = 'lost'; next.result = 'Out of time: the enemies still stand.'; }
    else {
      next.round++;
      heroes(next).forEach(function (u) { u.plan = []; });
      if (!active(next).alive) next.active = heroes(next).filter(function (u) { return u.alive; })[0].id;
      planEnemy(next);
    }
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
    allHexes: allHexes, baseCost: baseCost, moveSet: moveSet, windupTicks: windupTicks, isMove: isMove, destinations: destinations, whyNot: whyNot, applyBuild: applyBuild, setBuild: setBuild, setSquad: setSquad, setActive: setActive, byId: byId, heroes: heroes, enemies: enemies, active: active, link: link, aims: aims, pickTarget: pickTarget, nearestFoe: nearestFoe, sideAlive: sideAlive, ticksPerRound: ticksPerRound, costScale: costScale, cost: cost, schedule: schedule, used: used, remaining: remaining,
    canPlace: canPlace, newRandomGame: newRandomGame, planSide: planSide, lineClear: lineClear, pickAttack: pickAttack, castAll: castAll, ring: ring, aimAt: aimAt, placeHero: placeHero, startPlanning: startPlanning, newGame: newGame, projection: projection,
    posBefore: posBefore, legalMoves: legalMoves, canAdd: canAdd, addAction: addAction, removeAction: removeAction,
    undo: undo, clearPlan: clearPlan, previewCone: previewCone, planEnemy: planEnemy, castRay: castRay,
    resolveRound: resolveRound,
  };
  if (isNode) module.exports = api;
  else { root.Sightline = root.Sightline || {}; Object.assign(root.Sightline, api); }
})(typeof window !== 'undefined' ? window : globalThis);
