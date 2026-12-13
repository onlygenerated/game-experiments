/* Sightline UI: SVG board, time-budget planner, and the round replay. All rules live in engine.js / rules.js. */
(function () {
  'use strict';
  var S = window.Sightline;
  var HERO = '#4cc4ff', FOE = '#e0455a', GOLD = '#ffd35a', LEN = 16, SQ3 = Math.sqrt(3);
  var ARROW = ['→', '↘', '↙', '←', '↖', '↗'];
  var $ = function (id) { return document.getElementById(id); };
  var svg = $('board');

  var G, moveMode, anim, msg, squad, SLIDE = 8;   // SLIDE: a step is drawn gliding over this many ticks (it lands on its first)
  // mode: null (the menu), 'default' (pick a squad, place it, play), 'random' (a random battle you play) or 'random watch' (the computer plays both sides).
  var mode = null, app = $('app');
  // Random Watch: the computer's plans are revealed one action at a time (STEP ms apart, shorter at higher speed).
  var STEP = 1000, watch = { paused: false, speed: 1, timer: null, next: null, steps: [], i: 0, rev: {}, actor: null, pick: null };
  var isWatch = function () { return mode === 'watch'; };
  // Turn system: 'classic' (everyone plans a 60-tick round, played together) or 'tick' (the tick clock: one unit acts at a time, lowest clock first).
  // The menu toggle sets tickSys; a game keeps the system it began with (tick).
  var tickSys = false, tc = false, turnWait = false;   // turnWait: it is a hero's turn and the player must choose
  try { tickSys = localStorage.getItem('sightline.turns') === 'tick'; } catch (e) {}
  
  function seed() { return (Math.random() * 4294967296) >>> 0; }
  // The board's viewBox grows and shrinks with the room (radius 3 gives the original -6.3 -5.7 12.6 11.4).
  function fitBoard() {
    var R = G.rules.radius, hw = SQ3 * (R + .5) + .24, hh = 1.5 * R + 1.2;
    svg.setAttribute('viewBox', (-hw).toFixed(2) + ' ' + (-hh).toFixed(2) + ' ' + (2 * hw).toFixed(2) + ' ' + (2 * hh).toFixed(2));
  }
  function begin(m) {
    stopWatch(); mode = m; moveMode = null; anim = null; tc = tickSys; turnWait = false;
    var rules = tc ? S.tickRules() : null;
    if (m === 'default') {
      squad = squad || ['fighter', 'ranger', 'mage'];
      G = S.newGame(rules, seed(), squad);
      say('Pick your squad, tap a lit hex to place each hero, then <b>Start</b>.');
    } else {
      G = S.newRandomGame(rules, seed());
      if (tc) S.startTick(G);
      var rd = G.random;
      say('<b>' + rd.heroes + ' hero' + (rd.heroes > 1 ? 'es' : '') + ' v ' + rd.monsters + ' monster' + (rd.monsters > 1 ? 's' : '') + '</b>, room ' + (2 * rd.radius + 1) + ' wide. ' +
        (m === 'watch' ? 'The computer plays both sides.' : tc ? 'Tick clock: the lowest clock acts next.' : 'Plan each hero, then <b>Go</b>.'));
    }
    fitBoard(); app.classList.remove('in-menu'); app.dataset.mode = m;
    if (tc) { if (m !== 'default') tickNext(); }
    else if (m === 'watch') watchRound(); else if (m === 'random') planSay();
    render();
  }
  function showMenu() { stopWatch(); anim = null; mode = null; app.classList.add('in-menu'); app.dataset.mode = ''; }
  function newRun() { begin(mode || 'default'); }
  function heroes() { return S.heroes(G); }
  function letter(u) {
    if (u.side === 'hero') return u.build ? u.build.charAt(0).toUpperCase() : 'H';
    return u.build === 'stalker' ? 'S' : u.build === 'gunner' ? 'G' : (u.id === 'enemy' ? 'E' : 'G');
  }
  // Short lane label: build initial and the unit's number (R1, M2, F3 for heroes; S1, G2 for a random pack); the default fight's enemies are E and G.
  function tag(u) {
    if (u.side === 'hero') return letter(u) + (heroes().indexOf(u) + 1);
    return u.build ? letter(u) + (S.enemies(G).indexOf(u) + 1) : letter(u);
  }
  function say(html) { msg = html; $('msg').innerHTML = html; }

  /* ---------- geometry ---------- */
  function hexPoints(c, s) {
    var pts = [];
    for (var i = 0; i < 6; i++) {
      var a = (60 * i - 30) * Math.PI / 180;
      pts.push((c.x + s * Math.cos(a)).toFixed(3) + ',' + (c.y + s * Math.sin(a)).toFixed(3));
    }
    return pts.join(' ');
  }
  function polar(c, deg, r) { var a = deg * Math.PI / 180; return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }; }
  function pt(p) { return p.x.toFixed(3) + ',' + p.y.toFixed(3); }
  // Accuracy cone across the whole play area, with a dashed dead-centre line.
  function coneSvg(o, angle, width, col, alpha, len) {
    var LEN = len || 14, half = Math.max(width / 2, 0.4), a = polar(o, angle - half, LEN), b = polar(o, angle + half, LEN), m = polar(o, angle, LEN);
    return '<polygon class="cone" points="' + pt(o) + ' ' + pt(a) + ' ' + pt(b) + '" fill="' + col + '" opacity="' + alpha + '"/>' +
      '<polyline class="cone-edge" points="' + pt(a) + ' ' + pt(o) + ' ' + pt(b) + '" stroke="' + col + '" stroke-width=".04" opacity="' + (alpha * 3) + '"/>' +
      '<line class="aim-line" x1="' + o.x.toFixed(3) + '" y1="' + o.y.toFixed(3) + '" x2="' + m.x.toFixed(3) + '" y2="' + m.y.toFixed(3) +
      '" stroke="' + col + '" stroke-width=".05" stroke-dasharray=".2 .2" opacity="' + (alpha * 3) + '"/>';
  }
  function unitSvg(u, col, letter) {
    var c = { x: u.x, y: u.y }, tip = polar(c, u.facing, .95), l = polar(c, u.facing - 22, .62), r = polar(c, u.facing + 22, .62);
    return '<g opacity="' + (u.alive ? 1 : .3) + '"><polygon points="' + pt(tip) + ' ' + pt(l) + ' ' + pt(r) + '" fill="' + col + '"/>' +
      '<circle cx="' + c.x.toFixed(3) + '" cy="' + c.y.toFixed(3) + '" r=".55" fill="' + col + '" stroke="#11131a" stroke-width=".06"/>' +
      '<text class="unit-letter" x="' + c.x.toFixed(3) + '" y="' + (c.y + .03).toFixed(3) + '">' + letter + '</text></g>';
  }

  /* ---------- what to draw ---------- */
  function fmt(n) { return String(Math.round(n * 10) / 10); }
  function view() {
    var v = { u: {}, attacks: [], floats: [], blasts: [], shields: [], tick: null, p: 0 };
    G.units.forEach(function (u) { v.u[u.id] = unit(u); v.u[u.id].hp = u.hp; });
    if (!anim) return v;
    var res = anim.res, F = res.frames, ms = anim.ms || G.rules.roundMs, tm = ms / res.ticks, e = anim.e;
    var i = Math.min(F.length - 1, Math.floor(e / tm)), f = F[i], u = Math.min(1, (e - i * tm) / tm);
    v.tick = i; v.act = f.act; v.p = Math.min(e, F.length * tm) / ms;
    G.units.forEach(function (un) {
      var id = un.id, a = S.toPixel(f.end[id].q, f.end[id].r);                 // a step lands on its first tick; draw it gliding in
      for (var j = i; j >= 0 && j > i - SLIDE; j--) {
        var m = F[j].moves.filter(function (x) { return x.id === id && !x.blocked; })[0];
        if (!m) continue;
        var from = S.toPixel(F[j].start[id].q, F[j].start[id].r), to = S.toPixel(F[j].end[id].q, F[j].end[id].r);
        var k = Math.min(1, (e - j * tm) / (SLIDE * tm)); k = k * k * (3 - 2 * k);
        a = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }; break;
      }
      v.u[id] = { x: a.x, y: a.y, facing: u > .1 ? f.end[id].facing : f.start[id].facing, alive: u < .5 ? f.start[id].alive : f.end[id].alive,
                  hp: u >= .5 ? f.end[id].hp : f.start[id].hp };
      if (f.guard && f.guard[id]) v.shields.push(id);
    });
    v.cones = [];
    f.attacks.forEach(function (a) {
      var col = a.by.indexOf('hero') === 0 ? HERO : FOE;
      v.cones.push({ o: { x: a.ox, y: a.oy }, aim: a.aim, width: a.width, col: col });
      if (a.type === 'beam') v.attacks.push({ o: { x: a.ox, y: a.oy }, angle: a.angle, len: a.hit && !a.pierce ? a.len : LEN, col: col, type: a.windup ? 'windup' : a.type });
    });
    // Shots flash briefly. A shot's number rises after its tick; a beam shows its total once, on its last tick.
    var back = Math.ceil(900 / tm);
    for (var j2 = Math.max(0, i - back); j2 <= i; j2++) {
      var age = e - (j2 + .5) * tm;
      if (age < 0) continue;
      F[j2].attacks.forEach(function (a) {
        var col = a.by.indexOf('hero') === 0 ? HERO : FOE, flash = a.type === 'shot' || a.type === 'bolt' || a.type === 'sweep';
        if ((a.type === 'bolt' || a.type === 'sweep') && age < 420) v.blasts.push({ hexes: a.blast, col: col, ring: a.splash });
        if ((a.type === 'shot' || a.type === 'bolt') && age < 260 + tm / 2) v.attacks.push({ o: { x: a.ox, y: a.oy }, angle: a.angle, len: a.type === 'bolt' ? a.len : a.hit ? a.len : LEN, col: col, type: 'shot' });
        if (flash && age < 260 && j2 !== i && a.type !== 'sweep') v.cones.push({ o: { x: a.ox, y: a.oy }, aim: a.aim, width: a.width, col: col });
        if (age > 900 || (a.type === 'beam' && !a.last) || a.windup) return;
        var hits = a.hits && a.hits.length ? a.hits : [a.hit || a.target], rise = age / 900 * 1.1;
        hits.forEach(function (tid) {
          var tp = v.u[tid], dmg = a.damage, hit = !!a.hit, behind = a.behind;
          if (a.hits && a.hits.length) hit = true;
          if (a.type === 'beam') {                                   // sum the whole beam
            dmg = 0; hit = false; behind = false;
            for (var k2 = 0; k2 <= j2; k2++) F[k2].attacks.forEach(function (b) {
              if (b.by !== a.by || b.act !== a.act || b.windup) return;
              if (b.dmg) { if (b.dmg[tid]) { dmg += b.dmg[tid]; hit = true; } } else if (b.hit === tid) { dmg += b.damage; hit = true; behind = behind || b.behind; }
            });
          } else if (a.hits && a.hits.length > 1) dmg = null;          // several hit: each shows its own tick's number below
          if (hit && dmg === null) dmg = ((F[j2].end[tid] && F[j2].start[tid]) ? F[j2].start[tid].hp - F[j2].end[tid].hp : 0);
          if (hit) v.floats.push({ x: tp.x, y: tp.y - .9 - rise, text: '-' + fmt(dmg) + (behind && a.hits.length <= 1 ? ' back x2' : ''), col: GOLD, cls: '' });
          else v.floats.push({ x: tp.x, y: tp.y - .9 - rise, text: 'miss', col: '', cls: 'miss' });
        });
      });
    }
    return v;
  }
  function unit(u) { var p = S.toPixel(u.q, u.r); return { x: p.x, y: p.y, facing: u.facing, alive: u.alive }; }

  /* ---------- render ---------- */
  function render() {
    var v = view(), out = '', R = G.rules, planning = G.phase === 'plan' && !anim, placing = G.phase === 'place';
    var me = S.active(G), legal = {};
    if (placing) S.allHexes(R).forEach(function (h) { if (S.canPlace(G, h.q, h.r)) legal[h.q + ',' + h.r] = true; });
    else if (planning && moveMode && (tc ? turnWait : S.remaining(G) >= S.cost(R, me.id, moveMode))) S.legalMoves(G, moveMode).forEach(function (m) { legal[m.q + ',' + m.r] = true; });
    S.allHexes(R).forEach(function (h) {
      var c = S.toPixel(h.q, h.r), k = h.q + ',' + h.r;
      out += '<polygon class="cell' + (legal[k] ? ' legal' + (moveMode || placing ? ' hot' : '') : '') + '" points="' + hexPoints(c, .98) + '"/>';
    });
    // The planned path of a unit as ghost hexes, and the cone of each planned attack (the first `n` actions only).
    function ghosts(u, n, col, cls) {
      var proj = S.projection(G, null, u.id), g = '';
      u.plan.slice(0, n).forEach(function (a, i) {
        if (S.isMove(R, a.type)) {
          var c = S.toPixel(proj[i].q, proj[i].r);
          g += '<polygon class="ghost-hex ' + cls + '" points="' + hexPoints(c, .8) + '"/><text class="slot-n ' + cls + '" x="' + c.x.toFixed(3) + '" y="' + (c.y + .62).toFixed(3) + '">' + (i + 1) + '</text>';
        } else {
          var cn = S.previewCone(G, i, u.id);
          if (!cn) return;
          var o = S.toPixel(cn.q, cn.r), lab = polar(o, cn.angle, 1.05);
          if (cn.effect === 'sweep') { var d0 = (Math.round(cn.angle / 60) % 6 + 6) % 6; [d0 + 5, d0, d0 + 1].forEach(function (d) { var h = S.neighbor(cn, d % 6); if (S.inBoard(R, h.q, h.r)) g += '<polygon class="blast" points="' + hexPoints(S.toPixel(h.q, h.r), .85) + '" fill="' + col + '"/>'; }); }
          else g += coneSvg(o, cn.angle, cn.width, col, .14, cn.range ? cn.range * 1.73 : 0);
          g += '<text class="slot-n ' + cls + '" x="' + lab.x.toFixed(3) + '" y="' + lab.y.toFixed(3) + '">' + (i + 1) + '</text>';
        }
      });
      return g;
    }
    if (tc) {
      if (v.cones) v.cones.forEach(function (c) { out += coneSvg(c.o, c.aim, c.width, c.col, .12); });
    } else if (planning && isWatch()) {
      var au = watch.actor && S.byId(G, watch.actor);          // Random Watch: what the unit being planned has chosen so far
      if (au) out += ghosts(au, watch.rev[au.id], au.side === 'hero' ? HERO : FOE, au.side === 'hero' ? '' : 'foe');
    } else if (planning) {
      out += ghosts(me, me.plan.length, HERO, '');
      S.heroes(G).forEach(function (h) {          // where the other heroes will end up: later heroes plan around these
        if (h === me || !h.alive || !h.plan.some(function (a) { return S.isMove(R, a.type); })) return;
        var e = S.projection(G, null, h.id), end = e[e.length - 1], c = S.toPixel(end.q, end.r);
        out += '<polygon class="ghost-hex ally" points="' + hexPoints(c, .8) + '"/>';
      });
      // Of the enemies' plans the player sees only who each is aiming at; the foe the next attack aims at has a ring.
      S.enemies(G).forEach(function (en) {
        if (!en.alive) return;
        var tgt = S.byId(G, (en.plan.filter(function (a) { return a.target; })[0] || {}).target);
        if (!tgt) return;
        var hp = S.toPixel(tgt.q, tgt.r), ep = S.toPixel(en.q, en.r);
        out += '<line x1="' + ep.x.toFixed(3) + '" y1="' + ep.y.toFixed(3) + '" x2="' + hp.x.toFixed(3) + '" y2="' + hp.y.toFixed(3) +
          '" stroke="' + FOE + '" stroke-width=".05" stroke-dasharray=".12 .16" opacity=".45"/>' +
          '<circle class="target-ring" cx="' + hp.x.toFixed(3) + '" cy="' + hp.y.toFixed(3) + '" r=".82"/>';
      });
    } else if (v.cones) {
      v.cones.forEach(function (c) { out += coneSvg(c.o, c.aim, c.width, c.col, .12); });
    }
    var tf = (tc ? turnWait : planning && !isWatch()) && S.pickTarget(G, 'strike', tc ? me.id : undefined), ringU = (isWatch() || tc) ? (watch.actor && S.byId(G, watch.actor)) : me;          // the foe the next attack will aim at
    if (tc && G.phase === 'plan') G.units.forEach(function (u) {      // a beam wound up: its locked line, shown until it fires
      if (!u.alive || !u.wind || !v.u[u.id]) return;
      var hit = S.castRay(G, u, u.wind.angle, null, null, u.side), a0 = v.u[u.id], e0 = polar(a0, u.wind.angle, hit ? hit.t : LEN);
      out += '<line class="windup" x1="' + a0.x.toFixed(3) + '" y1="' + a0.y.toFixed(3) + '" x2="' + e0.x.toFixed(3) + '" y2="' + e0.y.toFixed(3) + '" stroke="' + FOE + '"/>';
    });
    if (tc && G.phase === 'plan') G.units.forEach(function (u) { if (u.alive && u.guardUntil > S.tickNow(G) && v.shields.indexOf(u.id) < 0) v.shields.push(u.id); });
    G.units.forEach(function (u) {
      if (!v.u[u.id]) return;
      out += unitSvg(v.u[u.id], u.side === 'hero' ? HERO : FOE, letter(u));
      if ((planning || placing) && u === ringU) { var p = v.u[u.id]; out += '<circle class="sel-ring" cx="' + p.x.toFixed(3) + '" cy="' + p.y.toFixed(3) + '" r=".72"/>'; }
      if (tf && u === tf && u.alive) { var q = v.u[u.id]; out += '<circle class="sel-ring" style="stroke:' + FOE + '" cx="' + q.x.toFixed(3) + '" cy="' + q.y.toFixed(3) + '" r=".74" stroke-dasharray=".12 .1"/>'; }
    });
    v.shields.forEach(function (id) { var p = v.u[id]; out += '<circle class="shield" cx="' + p.x.toFixed(3) + '" cy="' + p.y.toFixed(3) + '" r=".78"/>'; });
    v.blasts.forEach(function (b) {
      (b.hexes || []).forEach(function (h) { if (S.inBoard(R, h.q, h.r)) out += '<polygon class="blast' + (b.ring && b.ring.indexOf(h) >= 0 ? ' splash' : '') + '" points="' + hexPoints(S.toPixel(h.q, h.r), .85) + '" fill="' + b.col + '"/>'; });
    });
    v.attacks.forEach(function (a) {
      var e = polar(a.o, a.angle, a.len);
      if (a.type === 'windup') { out += '<line class="windup" x1="' + a.o.x.toFixed(3) + '" y1="' + a.o.y.toFixed(3) + '" x2="' + e.x.toFixed(3) + '" y2="' + e.y.toFixed(3) + '" stroke="' + a.col + '"/>'; return; }
      out += '<line class="beam live ' + (a.type === 'shot' ? 'bolt' : '') + '" x1="' + a.o.x.toFixed(3) + '" y1="' + a.o.y.toFixed(3) + '" x2="' + e.x.toFixed(3) + '" y2="' + e.y.toFixed(3) +
        '" stroke="' + a.col + '" style="color:' + a.col + '"/>';
    });
    v.floats.forEach(function (f) {
      out += '<text class="float ' + f.cls + '" x="' + f.x.toFixed(3) + '" y="' + f.y.toFixed(3) + '" fill="' + (f.col || '') + '">' + f.text + '</text>';
    });
    svg.innerHTML = out;

    $('round').textContent = placing ? 'Build your squad' : G.phase === 'plan' && tc ? 'Tick ' + S.tickNow(G) + ' / ' + S.tickCap(G) : G.phase === 'plan' ? 'Round ' + G.round + ' / ' + (R.maxRounds || '∞') : G.phase === 'won' ? 'Victory' : 'Defeat';
    // Random battles show each unit's start stats on its bar: Dexterity, Intelligence and the damage multiplier.
    var label = function (u) { var r = R[u.id]; return mode === 'default' ? tag(u) + (u.side === 'enemy' ? ' ' + u.name : '') : tag(u) + ' D' + r.dex + ' I' + r.int + ' ×' + (r.damageMult || 1).toFixed(1); };
    var hb = '', fb = '';
    heroes().forEach(function (u) { hb += bar('me', v.u[u.id] ? v.u[u.id].hp : u.hp, u.maxHp, label(u), (isWatch() || tc) ? u === ringU : u === me && (planning || placing), v.u[u.id] && v.u[u.id].alive === false); });
    S.enemies(G).forEach(function (u) { fb += bar('foe', v.u[u.id] ? v.u[u.id].hp : u.hp, u.maxHp, label(u), (isWatch() || tc) ? (u === ringU || u === tf) : u === tf, v.u[u.id] && v.u[u.id].alive === false); });
    $('bars').innerHTML = '<div class="col">' + fb + '</div><div class="col">' + hb + '</div>';
    var tl = '', T = S.ticksPerRound(R);
    if (placing) {
      tl = '<div class="squad">';
      heroes().forEach(function (u, i) {
        var b = R.builds[u.build];
        tl += '<button type="button" class="slotcard' + (u === me ? ' on' : '') + '" data-slot="' + u.id + '"><b>' + (i + 1) + ' ' + b.name + '</b><small>hp ' + u.maxHp + ' · Dex ' + b.dex + ' · Int ' + b.int + '</small></button>';
      });
      if (heroes().length < R.maxSquad) tl += '<button type="button" class="slotcard add" data-add="1">+ Add hero</button>';
      tl += '</div><div class="builds">';
      Object.keys(R.builds).forEach(function (k) {
        var b = R.builds[k], on = me.build === k;
        tl += '<button type="button" class="build sm' + (on ? ' on' : '') + '" data-build="' + k + '"><b>' + b.name + '</b><small>' + b.blurb + '</small><small>' +
          b.set.map(function (t) { return R.moves[t].short + ' ' + S.cost(Object.assign({}, R, { _p: 1, hero: Object.assign({}, R.hero, { dex: b.dex, int: b.int, set: b.set }) }), 'hero', t); }).join(' · ') + '</small></button>';
      });
      tl += '</div>' + (heroes().length > 1 ? '<button type="button" class="build sm rm" data-remove="1"><b>Remove ' + tag(me) + '</b></button>' : '');
    }
    else if (tc) {
      var ord = G.phase === 'plan' ? S.tickOrder(G, 6) : [], t0 = ord.length ? ord[0].at : 0;
      tl = '<div class="budget"><span>Turn order, lowest clock first</span><span>Tick <b>' + t0 + '</b> / ' + S.tickCap(G) + '</span></div><div class="order">';
      ord.forEach(function (o, i) {
        var u = S.byId(G, o.id);
        tl += '<div class="chip ' + (u.side === 'hero' ? 'hero' : 'foe') + (i === 0 ? ' now' : '') + (o.fire ? ' fire' : '') + '"><b>' + tag(u) + '</b><small>' + (i === 0 ? 'now' : '+' + (o.at - t0) + '~') + '</small><small>' + (o.fire ? 'fires' : '@' + o.at) + '</small></div>';
      });
      tl += '</div>';
    }
    else {
      var pct = function (x) { return (100 * x / T).toFixed(3) + '%'; };
      var blk = function (st, cost, n, txt, cls) {
        return '<div class="blk ' + (cls || '') + '" style="left:' + pct(st) + ';width:calc(' + pct(cost) + ' - 2px);margin-left:1px"><span class="n">' + n + '</span><span class="what">' + txt + '</span></div>';
      };
      var lane = function (u) {
        var id = u.id, isHero = u.side === 'hero', watching = isWatch() && !anim, plan = watching ? u.plan.slice(0, watch.rev[id] || 0) : u.plan, sch = S.schedule(R, id, plan);
        var s = '<div class="lane ' + (isHero ? 'hero' : 'enemy') + ((isWatch() ? u === ringU : u === me && isHero) ? ' sel' : '') + (!u.alive ? ' dead' : '') + '" data-lane="' + id + '"><span class="lane-name">' + tag(u) + '</span>';
        if (!isHero && !anim && !isWatch()) {                                  // before the round: only who it is aiming at, not its moves or timing
          var tg = S.byId(G, (plan.filter(function (a) { return a.target; })[0] || {}).target);
          s += blk(0, T, '', u.alive ? '→ ' + (tg ? tag(tg) : '…') : 'down', 'hidden');
        } else {
          sch.forEach(function (x) {
            var a = x.act, txt = R.moves[a.type].short;
            s += blk(x.start, x.cost, x.cost, txt, (v.act && v.act[id] === x.i ? 'now' : '') + (watching && watch.actor === id && x.i === sch.length - 1 ? ' pick' : ''));
          });
          var at = sch.length ? sch[sch.length - 1].start + sch[sch.length - 1].cost : 0;
          if (at < T) s += blk(at, T - at, T - at, watching ? (plan.length < u.plan.length || !u.alive ? '' : 'Wait') : isHero && !sch.length ? 'Add actions' : 'Wait', 'wait');
        }
        return s + '</div>';
      };
      var left = S.remaining(G);
      tl = '<div class="budget"><span>' + tag(me) + ' time <b>' + (T - left) + '</b> / ' + T + '</span><span>' + (left ? 'Wait ' + left : 'Full') + '</span></div>';
      if (isWatch()) tl = '<div class="budget"><span>' + (G.phase !== 'plan' ? 'Battle over' : watch.actor ? 'Planning <b>' + tag(S.byId(G, watch.actor)) + '</b>' : 'The computer plans') + '</span><span>' + (G.phase !== 'plan' ? '' : watch.paused ? 'Paused' : watch.speed + '×') + '</span></div>';
      heroes().forEach(function (u) { tl += lane(u); });
      S.enemies(G).forEach(function (u) { tl += lane(u); });
      if (anim) tl += '<div class="playhead" style="left:calc(34px + (100% - 34px) * ' + v.p.toFixed(4) + ')"></div>';
    }
    $('slots').innerHTML = tl;
    var mv = '';
    var shown = (isWatch() || tc) ? (ringU || me) : me;                // Random Watch: the buttons of whoever is being planned, the chosen one lit
    S.moveSet(R, shown.id).forEach(function (k) {
      var d = R.moves[k], why = tc ? (turnWait ? S.tickWhyNot(G, k) : null) : planning && !isWatch() ? S.whyNot(G, k) : null, lit = (isWatch() || tc) && !anim && !turnWait && watch.pick === k;
      mv += '<button type="button" data-move="' + k + '" class="' + d.kind + (moveMode === k ? ' on' : '') + (lit ? ' pick' : '') + '"' + (tc ? (!turnWait || why ? ' disabled' : '') : (!planning || why || isWatch() ? ' disabled' : '')) + '>' + d.name +
        '<small>' + (why ? why : S.cost(R, shown.id, k) + ' ticks') + '</small></button>';
    });
    if (tc && G.phase === 'plan' && shown) {
      var wl = (isWatch() || tc) && !anim && !turnWait && watch.pick === 'wait';
      mv += '<button type="button" data-move="wait" class="' + (wl ? 'pick' : '') + '"' + (turnWait ? '' : ' disabled') + '>Wait<small>' + S.tickWaitCost(G) + ' ticks</small></button>';
    }
    $('moves').innerHTML = mv; $('moves').classList.toggle('placing', placing);
    $('a-undo').disabled = !planning || !me.plan.length; $('a-clear').disabled = !planning || !me.plan.length;
    $('slots').classList.toggle('placing', placing);
    var ended = G.phase === 'won' || G.phase === 'lost';
    app.classList.toggle('tickplay', tc && G.phase === 'plan'); app.classList.toggle('ended', ended); app.classList.toggle('watching', isWatch() && !ended);
    $('go').disabled = !!anim;
    $('go').textContent = placing ? 'Start' : G.phase === 'plan' ? 'Go' : mode === 'default' ? 'New game' : 'Play again';
    $('w-pause').textContent = watch.paused ? 'Resume' : 'Pause'; $('w-speed').textContent = 'Speed ' + watch.speed + '×';
    $('w-pause').classList.toggle('on', watch.paused);
  }
  function bar(kind, hp, max, name, sel, dead) {
    return '<div class="bar ' + kind + (sel ? ' sel' : '') + (dead ? ' dead' : '') + '"><div class="fill" style="width:' + (100 * hp / max) + '%"></div><span>' + name + ' ' + (Math.round(hp * 10) / 10) + '/' + max + '</span></div>';
  }

  /* ---------- planning ---------- */
  function planSay() {
    var me = S.active(G), left = S.remaining(G);
    var rest = heroes().filter(function (u) { return u.alive && u !== me && S.remaining(G, u.id) > 0; }).map(function (u) { return tag(u) + ' ' + S.remaining(G, u.id); });
    say((left ? '<b>' + tag(me) + '</b>: ' + left + ' ticks left (unused time is Wait).' : '<b>' + tag(me) + '</b> is full.') +
      (rest.length ? ' Time left: ' + rest.join(', ') + '. Tap a lane or hero to switch.' : ' Tap <b>Go</b> when ready.'));
  }
  function addAction(a) {
    if (!S.addAction(G, a)) return;
    moveMode = null; planSay(); render();
  }
  $('moves').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-move]');
    if (!b || anim || isWatch() || G.phase !== 'plan' || (tc && !turnWait)) return;
    var k = b.getAttribute('data-move'), d = G.rules.moves[k], me = S.active(G);
    if (tc) {
      if (!turnWait) return;
      if (k === 'wait' || d.effect !== 'move') { tickDo({ type: k }); return; }
    }
    if (d.effect === 'move') {
      moveMode = moveMode === k ? null : k;
      if (moveMode) say('Tap a lit hex for ' + d.name + ' (' + S.cost(G.rules, me.id, k) + ' ticks).'); else planSay();
      render();
    } else addAction({ type: k });
  });
  $('a-undo').addEventListener('click', function () { moveMode = null; S.undo(G); planSay(); render(); });
  $('a-clear').addEventListener('click', function () { moveMode = null; S.clearPlan(G); planSay(); render(); });
  function selectHero(id) {
    if (!S.setActive(G, id)) return false;
    moveMode = null; if (G.phase === 'plan') planSay(); render(); return true;
  }
  svg.addEventListener('pointerup', function (e) {
    if (anim || isWatch() || (G.phase !== 'plan' && G.phase !== 'place') || (tc && G.phase === 'plan' && !turnWait)) return;
    var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    var l = p.matrixTransform(svg.getScreenCTM().inverse()), h = S.hexFromPixel(l.x, l.y);
    var there = G.units.filter(function (u) { return u.alive && u.q === h.q && u.r === h.r; })[0];
    if (G.phase === 'place') {
      if (there && there.side === 'hero') { selectHero(there.id); return; }
      if (S.placeHero(G, h.q, h.r)) { say('Placed. Tap a hero to select it, a lit hex to move it, or <b>Start</b>.'); render(); } return;
    }
    var m = moveMode && S.legalMoves(G, moveMode).filter(function (x) { return x.q === h.q && x.r === h.r; })[0];
    if (m) { if (tc) tickDo({ type: moveMode, by: m.by }); else addAction({ type: moveMode, by: m.by }); return; }
    if (there && there.side === 'hero') { if (!tc) selectHero(there.id); return; }
    if (there && there.side === 'enemy') { G.target = there.id; say('Next attack aims at <b>' + tag(there) + '</b> (when it is in range).'); render(); }
  });
  $('slots').addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null;
    if (!t || anim || isWatch()) return;
    var b;
    if (G.phase === 'place') {
      if ((b = t.closest('[data-slot]'))) { selectHero(b.getAttribute('data-slot')); return; }
      if (t.closest('[data-add]')) { squad = heroes().map(function (u) { return u.build; }).concat([S.RULES.defaultBuild]); S.setSquad(G, squad); S.setActive(G, G.units.filter(function (u) { return u.side === 'hero'; }).pop().id); render(); return; }
      if (t.closest('[data-remove]')) {
        var idx = heroes().indexOf(S.active(G)); squad = heroes().map(function (u) { return u.build; }); squad.splice(idx, 1);
        S.setSquad(G, squad); S.setActive(G, 'hero'); render(); return;
      }
      if ((b = t.closest('[data-build]'))) {
        var i = heroes().indexOf(S.active(G)); squad = heroes().map(function (u) { return u.build; }); squad[i] = b.getAttribute('data-build');
        S.setSquad(G, squad); render();
      }
      return;
    }
    if (G.phase === 'plan' && (b = t.closest('[data-lane]'))) { var u = S.byId(G, b.getAttribute('data-lane')); if (u && u.side === 'hero') selectHero(u.id); }
  });
  $('restart').addEventListener('click', newRun);
  $('to-menu').addEventListener('click', showMenu);
  $('to-menu2').addEventListener('click', showMenu);
  function syncTurns() {
    [].forEach.call(document.querySelectorAll('[data-turns]'), function (b) { b.classList.toggle('on', (b.getAttribute('data-turns') === 'tick') === tickSys); });
    $('turns-note').textContent = tickSys ? 'Tick clock: every unit has its own clock, the lowest acts next, one action at a time. Costs go on the clock.' : 'Classic rounds: everyone plans a 60-tick round, then it plays out together.';
  }
  $('turns').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-turns]');
    if (!b) return;
    tickSys = b.getAttribute('data-turns') === 'tick';
    try { localStorage.setItem('sightline.turns', tickSys ? 'tick' : 'classic'); } catch (x) {}
    syncTurns();
  });
  syncTurns();
  $('menu').addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.mode[data-mode]'); if (b) begin(b.getAttribute('data-mode')); });

  /* ---------- the round ---------- */
  $('go').addEventListener('click', function () {
    if (anim) return;
    if (G.phase === 'place') {
      S.startPlanning(G); moveMode = null;
      if (tc) { S.startTick(G); tickNext(); return; }
      S.setActive(G, 'hero');
      say('The enemies have you in their sights. Fill each hero\'s round (' + G.rules.roundTicks + ' ticks): tap a lane to switch hero, then <b>Go</b>.');
      render(); return;
    }
    if (G.phase !== 'plan') { if (mode === 'default') squad = heroes().map(function (u) { return u.build; }); newRun(); return; }
    startRound();
  });
  function startRound() {
    var res = S.resolveRound(G);
    anim = { res: res, e: 0, last: performance.now(), total: res.frames.length * G.rules.roundMs / res.ticks + 500 };
    watch.actor = null; watch.pick = null;
    say('Round ' + G.round + '…');
    tick();
  }
  function tick() {
    if (!anim) return;
    var now = performance.now(), dt = now - anim.last; anim.last = now;
    if (!(isWatch() && watch.paused)) anim.e += dt * (isWatch() ? watch.speed : 1);
    if (anim.e >= anim.total) {
      G = anim.res.state; anim = null; moveMode = null;
      if (tc && G.phase === 'plan') { render(); tickNext(); return; }
      if (G.phase === 'won') say('<b>Victory.</b> ' + G.result + (mode === 'default' ? ' Tap New game to go again.' : ''));
      else if (G.phase === 'lost') say('<b>Defeat.</b> ' + G.result + (mode === 'default' ? ' Tap New game to go again.' : ''));
      else if (isWatch()) { render(); after(STEP, watchRound); return; }
      else { say('Round ' + G.round + '. Fill each hero\'s round, then <b>Go</b>.'); planSay(); }
      render(); return;
    }
    render();
    requestAnimationFrame(tick);
  }

  /* ---------- Random Watch: the computer plans every unit, one action at a time ---------- */
  // Run fn after `ms` (shorter at higher speed). While paused the timer still fires but holds fn until Resume.
  function after(ms, fn) { clearTimeout(watch.timer); watch.next = fn; watch.timer = setTimeout(fire, ms / watch.speed); }
  function fire() { watch.timer = null; if (watch.paused || !watch.next) return; var f = watch.next; watch.next = null; f(); }
  function stopWatch() { clearTimeout(watch.timer); watch.timer = null; watch.next = null; watch.steps = []; watch.rev = {}; watch.actor = null; watch.pick = null; watch.paused = false; }
  function watchRound() {
    if (!isWatch() || G.phase !== 'plan') return;
    S.planSide(G, 'hero');                               // the monsters' plans were made when the round began
    watch.steps = []; watch.rev = {}; watch.i = 0; watch.actor = null; watch.pick = null;
    G.units.forEach(function (u) { watch.rev[u.id] = 0; });
    heroes().concat(S.enemies(G)).forEach(function (u) { if (u.alive) u.plan.forEach(function (a, i) { watch.steps.push({ id: u.id, i: i }); }); });
    say('<b>Round ' + G.round + '.</b> The computer plans every unit, one action at a time.');
    render(); after(STEP, watchStep);
  }
  function watchStep() {
    if (!isWatch() || anim) return;
    if (watch.i >= watch.steps.length) {
      watch.actor = null; watch.pick = null; say('Plans are set. <b>Round ' + G.round + '</b> plays…'); render(); after(STEP, startRound); return;
    }
    var st = watch.steps[watch.i++], u = S.byId(G, st.id), a = u.plan[st.i];
    watch.rev[u.id] = st.i + 1; watch.actor = u.id; watch.pick = a.type;
    if (u.side === 'hero') S.setActive(G, u.id);
    say(describe(u, a));
    render(); after(STEP, watchStep);
  }
  // "R1 Ranger picks Dash ↘ (21 ticks)", "S1 Stalker picks Claw → R1 (10 ticks)".
  function describe(u, a) {
    var R = G.rules, who = '<b>' + tag(u) + ' ' + u.name + '</b>';
    if (a.type === 'fire') return who + ' <b>fires</b> its locked beam <span class="dim">(' + u.wind.recover + ' ticks to recover)</span>';
    if (a.type === 'wait') return who + ' <b>waits</b> <span class="dim">(' + S.tickWaitCost(G) + ' ticks)</span>';
    var d = R.moves[a.type], txt = '<b>' + d.name + '</b>';
    if (d.effect === 'move') {
      for (var k = 0; k < 6; k++) if (d.straight && S.DIRS[k][0] * d.reach === a.by.q && S.DIRS[k][1] * d.reach === a.by.r) txt += ' ' + ARROW[k];
      if (!d.straight) txt += ' ' + (Math.max(Math.abs(a.by.q), Math.abs(a.by.r), Math.abs(a.by.q + a.by.r))) + ' hex' + (S.dist({ q: 0, r: 0 }, a.by) > 1 ? 'es' : '');
    } else if (a.target) { var t = S.byId(G, a.target); txt += ' → <b>' + (t ? tag(t) : '?') + '</b>'; }
    return who + ' picks ' + txt + ' <span class="dim">(' + (tc && d.windup ? S.windupTicks(R, u.id, a.type) + ' ticks of wind-up, then it fires' : S.cost(R, u.id, a.type) + ' ticks') + ')</span>';
  }
  /* ---------- the tick clock: one unit acts at a time ---------- */
  function tickNext() {
    if (!tc || anim || G.phase !== 'plan') return;
    var u = S.tickActor(G); watch.actor = u.id; watch.pick = null; moveMode = null;
    if (u.side === 'hero') S.setActive(G, u.id);
    if (u.side === 'hero' && !isWatch()) {
      turnWait = true;
      say('<b>' + tag(u) + ' ' + u.name + '</b>, tick ' + u.clock + ': pick an action. Its ticks go on this hero\'s clock; tap an enemy to aim at it.');
      render(); return;
    }
    turnWait = false;
    var a = S.tickChoose(G, u);
    watch.pick = a.type === 'fire' ? u.wind.type : a.type;
    say(describe(u, a)); render();
    after(isWatch() ? STEP : 700, function () { tickDo(a); });
  }
  function tickDo(a) {
    var who = S.tickActor(G), r = S.tickAct(G, a);
    if (!r.ok) { say('<b>' + r.why + '</b>'); render(); return; }
    turnWait = false; moveMode = null;
    if (who.side === 'hero' && !isWatch()) watch.pick = null;
    anim = { res: r, e: 0, last: performance.now(), ms: 600, total: 1100 };
    tick();
  }
  $('w-pause').addEventListener('click', function () {
    watch.paused = !watch.paused;
    if (!watch.paused && watch.next && !watch.timer) watch.timer = setTimeout(fire, 400 / watch.speed);
    render();
  });
  $('w-speed').addEventListener('click', function () { watch.speed = watch.speed === 1 ? 2 : watch.speed === 2 ? 4 : 1; render(); });

  showMenu();
})();
