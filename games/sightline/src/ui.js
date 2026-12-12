/* Sightline UI: SVG board, time-budget planner, and the round replay. All rules live in engine.js / rules.js. */
(function () {
  'use strict';
  var S = window.Sightline;
  var HERO = '#4cc4ff', FOE = '#e0455a', GOLD = '#ffd35a', LEN = 14;
  var ARROW = ['→', '↘', '↙', '←', '↖', '↗'];
  var $ = function (id) { return document.getElementById(id); };
  var svg = $('board');

  var G, moveMode, anim, msg, squad, SLIDE = 8;   // SLIDE: a step is drawn gliding over this many ticks (it lands on its first)

  function newRun() {
    squad = squad || ['fighter', 'ranger', 'mage'];
    G = S.newGame(null, (Math.random() * 4294967296) >>> 0, squad);
    moveMode = null; anim = null;
    say('Pick your squad, tap a lit hex to place each hero, then <b>Start</b>.');
    render();
  }
  function heroes() { return S.heroes(G); }
  function letter(u) { return u.side === 'hero' ? (u.build ? u.build.charAt(0).toUpperCase() : 'H') : (u.id === 'enemy' ? 'E' : 'G'); }
  // Short lane label: build initial and the hero's number (R1, M2, F3); enemies E and G.
  function tag(u) { return u.side === 'hero' ? letter(u) + (heroes().indexOf(u) + 1) : letter(u); }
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
    var res = anim.res, F = res.frames, tm = G.rules.roundMs / res.ticks, e = performance.now() - anim.t0;
    var i = Math.min(F.length - 1, Math.floor(e / tm)), f = F[i], u = Math.min(1, (e - i * tm) / tm);
    v.tick = i; v.act = f.act; v.p = Math.min(e, F.length * tm) / G.rules.roundMs;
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
      if (a.type === 'beam') v.attacks.push({ o: { x: a.ox, y: a.oy }, angle: a.angle, len: a.hit ? a.len : LEN, col: col, type: a.windup ? 'windup' : a.type });
    });
    // Shots flash briefly. A shot's number rises after its tick; a beam shows its total once, on its last tick.
    var back = Math.ceil(900 / tm);
    for (var j2 = Math.max(0, i - back); j2 <= i; j2++) {
      var age = e - (j2 + .5) * tm;
      if (age < 0) continue;
      F[j2].attacks.forEach(function (a) {
        var col = a.by.indexOf('hero') === 0 ? HERO : FOE, flash = a.type === 'shot' || a.type === 'bolt' || a.type === 'sweep';
        if ((a.type === 'bolt' || a.type === 'sweep') && age < 420) v.blasts.push({ hexes: a.blast, col: col });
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
              if (b.by === a.by && b.act === a.act && b.hit === tid && !b.windup) { dmg += b.damage; hit = true; behind = behind || b.behind; }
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
    else if (planning && moveMode && S.remaining(G) >= S.cost(R, me.id, moveMode)) S.legalMoves(G, moveMode).forEach(function (m) { legal[m.q + ',' + m.r] = true; });
    S.allHexes(R).forEach(function (h) {
      var c = S.toPixel(h.q, h.r), k = h.q + ',' + h.r;
      out += '<polygon class="cell' + (legal[k] ? ' legal' + (moveMode || placing ? ' hot' : '') : '') + '" points="' + hexPoints(c, .98) + '"/>';
    });
    if (planning) {
      // The active hero's planned path as ghost hexes, and the cone of each of its planned attacks.
      var proj = S.projection(G);
      me.plan.forEach(function (a, i) {
        if (S.isMove(R, a.type)) {
          var c = S.toPixel(proj[i].q, proj[i].r);
          out += '<polygon class="ghost-hex" points="' + hexPoints(c, .8) + '"/><text class="slot-n" x="' + c.x.toFixed(3) + '" y="' + (c.y + .62).toFixed(3) + '">' + (i + 1) + '</text>';
        } else {
          var cn = S.previewCone(G, i);
          if (!cn) return;
          var o = S.toPixel(cn.q, cn.r), lab = polar(o, cn.angle, 1.05);
          if (cn.effect === 'sweep') { var d0 = (Math.round(cn.angle / 60) % 6 + 6) % 6; [d0 + 5, d0, d0 + 1].forEach(function (d) { var h = S.neighbor(cn, d % 6); if (S.inBoard(R, h.q, h.r)) out += '<polygon class="blast" points="' + hexPoints(S.toPixel(h.q, h.r), .85) + '" fill="' + HERO + '"/>'; }); }
          else out += coneSvg(o, cn.angle, cn.width, HERO, .14, cn.range ? cn.range * 1.73 : 0);
          out += '<text class="slot-n" x="' + lab.x.toFixed(3) + '" y="' + lab.y.toFixed(3) + '">' + (i + 1) + '</text>';
        }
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
    var tf = planning && S.pickTarget(G, 'strike');          // the foe the next attack will aim at
    G.units.forEach(function (u) {
      if (!v.u[u.id]) return;
      out += unitSvg(v.u[u.id], u.side === 'hero' ? HERO : FOE, letter(u));
      if ((planning || placing) && u === me) { var p = v.u[u.id]; out += '<circle class="sel-ring" cx="' + p.x.toFixed(3) + '" cy="' + p.y.toFixed(3) + '" r=".72"/>'; }
      if (tf && u === tf && u.alive) { var q = v.u[u.id]; out += '<circle class="sel-ring" style="stroke:' + FOE + '" cx="' + q.x.toFixed(3) + '" cy="' + q.y.toFixed(3) + '" r=".74" stroke-dasharray=".12 .1"/>'; }
    });
    v.shields.forEach(function (id) { var p = v.u[id]; out += '<circle class="shield" cx="' + p.x.toFixed(3) + '" cy="' + p.y.toFixed(3) + '" r=".78"/>'; });
    v.blasts.forEach(function (b) {
      (b.hexes || []).forEach(function (h) { if (S.inBoard(R, h.q, h.r)) out += '<polygon class="blast" points="' + hexPoints(S.toPixel(h.q, h.r), .85) + '" fill="' + b.col + '"/>'; });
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

    $('round').textContent = placing ? 'Build your squad' : G.phase === 'plan' ? 'Round ' + G.round + ' / ' + (R.maxRounds || '∞') : G.phase === 'won' ? 'Victory' : 'Defeat';
    var hb = '', fb = '';
    heroes().forEach(function (u) { hb += bar('me', v.u[u.id] ? v.u[u.id].hp : u.hp, u.maxHp, tag(u), u === me && (planning || placing), v.u[u.id] && v.u[u.id].alive === false); });
    S.enemies(G).forEach(function (u) { fb += bar('foe', v.u[u.id] ? v.u[u.id].hp : u.hp, u.maxHp, tag(u) + ' ' + u.name, u === tf, v.u[u.id] && v.u[u.id].alive === false); });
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
    else {
      var pct = function (x) { return (100 * x / T).toFixed(3) + '%'; };
      var blk = function (st, cost, n, txt, cls) {
        return '<div class="blk ' + (cls || '') + '" style="left:' + pct(st) + ';width:calc(' + pct(cost) + ' - 2px);margin-left:1px"><span class="n">' + n + '</span><span class="what">' + txt + '</span></div>';
      };
      var lane = function (u) {
        var id = u.id, isHero = u.side === 'hero', plan = u.plan, sch = S.schedule(R, id, plan);
        var s = '<div class="lane ' + (isHero ? 'hero' : 'enemy') + (u === me && isHero ? ' sel' : '') + (!u.alive ? ' dead' : '') + '" data-lane="' + id + '"><span class="lane-name">' + tag(u) + '</span>';
        if (!isHero && !anim) {                                  // before the round: only who it is aiming at, not its moves or timing
          var tg = S.byId(G, (plan.filter(function (a) { return a.target; })[0] || {}).target);
          s += blk(0, T, '', u.alive ? '→ ' + (tg ? tag(tg) : '…') : 'down', 'hidden');
        } else {
          sch.forEach(function (x) {
            var a = x.act, txt = R.moves[a.type].short;
            s += blk(x.start, x.cost, x.cost, txt, v.act && v.act[id] === x.i ? 'now' : '');
          });
          var at = sch.length ? sch[sch.length - 1].start + sch[sch.length - 1].cost : 0;
          if (at < T) s += blk(at, T - at, T - at, isHero && !sch.length ? 'Add actions' : 'Wait', 'wait');
        }
        return s + '</div>';
      };
      var left = S.remaining(G);
      tl = '<div class="budget"><span>' + tag(me) + ' time <b>' + (T - left) + '</b> / ' + T + '</span><span>' + (left ? 'Wait ' + left : 'Full') + '</span></div>';
      heroes().forEach(function (u) { tl += lane(u); });
      S.enemies(G).forEach(function (u) { tl += lane(u); });
      if (anim) tl += '<div class="playhead" style="left:calc(34px + (100% - 34px) * ' + v.p.toFixed(4) + ')"></div>';
    }
    $('slots').innerHTML = tl;
    var mv = '';
    S.moveSet(R, me.id).forEach(function (k) {
      var d = R.moves[k], why = planning ? S.whyNot(G, k) : null;
      mv += '<button type="button" data-move="' + k + '" class="' + d.kind + (moveMode === k ? ' on' : '') + '"' + (!planning || why ? ' disabled' : '') + '>' + d.name +
        '<small>' + (why ? why : S.cost(R, me.id, k) + ' ticks') + '</small></button>';
    });
    $('moves').innerHTML = mv; $('moves').classList.toggle('placing', placing);
    $('a-undo').disabled = !planning || !me.plan.length; $('a-clear').disabled = !planning || !me.plan.length;
    $('slots').classList.toggle('placing', placing);
    $('go').disabled = !!anim;
    $('go').textContent = placing ? 'Start' : G.phase === 'plan' ? 'Go' : 'New game';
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
    if (!b || anim || G.phase !== 'plan') return;
    var k = b.getAttribute('data-move'), d = G.rules.moves[k], me = S.active(G);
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
    if (anim || (G.phase !== 'plan' && G.phase !== 'place')) return;
    var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    var l = p.matrixTransform(svg.getScreenCTM().inverse()), h = S.hexFromPixel(l.x, l.y);
    var there = G.units.filter(function (u) { return u.alive && u.q === h.q && u.r === h.r; })[0];
    if (G.phase === 'place') {
      if (there && there.side === 'hero') { selectHero(there.id); return; }
      if (S.placeHero(G, h.q, h.r)) { say('Placed. Tap a hero to select it, a lit hex to move it, or <b>Start</b>.'); render(); } return;
    }
    var m = moveMode && S.legalMoves(G, moveMode).filter(function (x) { return x.q === h.q && x.r === h.r; })[0];
    if (m) { addAction({ type: moveMode, by: m.by }); return; }
    if (there && there.side === 'hero') { selectHero(there.id); return; }
    if (there && there.side === 'enemy') { G.target = there.id; say('Next attack aims at <b>' + tag(there) + '</b> (when it is in range).'); render(); }
  });
  $('slots').addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null;
    if (!t || anim) return;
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

  /* ---------- the round ---------- */
  $('go').addEventListener('click', function () {
    if (anim) return;
    if (G.phase === 'place') {
      S.startPlanning(G); moveMode = null; S.setActive(G, 'hero');
      say('The enemies have you in their sights. Fill each hero\'s round (' + G.rules.roundTicks + ' ticks): tap a lane to switch hero, then <b>Go</b>.');
      render(); return;
    }
    if (G.phase !== 'plan') { squad = heroes().map(function (u) { return u.build; }); newRun(); return; }
    var res = S.resolveRound(G);
    anim = { res: res, t0: performance.now(), total: res.frames.length * G.rules.roundMs / res.ticks + 500 };
    say('Round ' + G.round + '…');
    tick();
  });
  function tick() {
    if (!anim) return;
    if (performance.now() - anim.t0 >= anim.total) {
      G = anim.res.state; anim = null; moveMode = null;
      if (G.phase === 'won') say('<b>Victory.</b> ' + G.result + ' Tap New game to go again.');
      else if (G.phase === 'lost') say('<b>Defeat.</b> ' + G.result + ' Tap New game to go again.');
      else { say('Round ' + G.round + '. Fill each hero\'s round, then <b>Go</b>.'); planSay(); }
      render(); return;
    }
    render();
    requestAnimationFrame(tick);
  }

  newRun();
})();
