/* Sightline UI: SVG board, time-budget planner, and the round replay. All rules live in engine.js / rules.js. */
(function () {
  'use strict';
  var S = window.Sightline;
  var HERO = '#4cc4ff', FOE = '#e0455a', GOLD = '#ffd35a', LEN = 14;
  var ARROW = ['→', '↘', '↙', '←', '↖', '↗'];
  var $ = function (id) { return document.getElementById(id); };
  var svg = $('board');

  var G, moveMode, anim, msg, build, SLIDE = 8;   // SLIDE: a step is drawn gliding over this many ticks (it lands on its first)

  function newRun() {
    build = build || S.RULES.defaultBuild;
    G = S.newGame(null, (Math.random() * 4294967296) >>> 0, build);
    moveMode = null; anim = null;
    say('Tap a lit hex in the back half to place your hero, then <b>Start</b>.');
    render();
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
    var v = { hero: unit(G.hero), enemy: unit(G.enemy), attacks: [], floats: [], blasts: [], tick: null, p: 0, heroHp: G.hero.hp, foeHp: G.enemy.hp };
    if (!anim) return v;
    var res = anim.res, F = res.frames, tm = G.rules.roundMs / res.ticks, e = performance.now() - anim.t0;
    var i = Math.min(F.length - 1, Math.floor(e / tm)), f = F[i], u = Math.min(1, (e - i * tm) / tm);
    v.tick = i; v.act = f.act; v.p = Math.min(e, F.length * tm) / G.rules.roundMs;
    ['hero', 'enemy'].forEach(function (id) {
      var a = S.toPixel(f.end[id].q, f.end[id].r);                 // a step lands on its first tick; draw it gliding in
      for (var j = i; j >= 0 && j > i - SLIDE; j--) {
        var m = F[j].moves.filter(function (x) { return x.id === id && !x.blocked; })[0];
        if (!m) continue;
        var from = S.toPixel(F[j].start[id].q, F[j].start[id].r), to = S.toPixel(F[j].end[id].q, F[j].end[id].r);
        var k = Math.min(1, (e - j * tm) / (SLIDE * tm)); k = k * k * (3 - 2 * k);
        a = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }; break;
      }
      v[id] = { x: a.x, y: a.y, facing: u > .1 ? f.end[id].facing : f.start[id].facing, alive: u < .5 ? f.start[id].alive : f.end[id].alive };
    });
    v.heroHp = u >= .5 ? f.end.hero.hp : f.start.hero.hp; v.foeHp = u >= .5 ? f.end.enemy.hp : f.start.enemy.hp;
    v.cones = [];
    f.attacks.forEach(function (a) {
      var col = a.by === 'hero' ? HERO : FOE;
      v.cones.push({ o: { x: a.ox, y: a.oy }, aim: a.aim, width: a.width, col: col });
      if (a.type === 'beam') v.attacks.push({ o: { x: a.ox, y: a.oy }, angle: a.angle, len: a.hit ? a.len : LEN, col: col, type: a.windup ? 'windup' : a.type });
    });
    // Shots flash briefly. A shot's number rises after its tick; a beam shows its total once, on its last tick.
    var back = Math.ceil(900 / tm);
    for (var j2 = Math.max(0, i - back); j2 <= i; j2++) {
      var age = e - (j2 + .5) * tm;
      if (age < 0) continue;
      F[j2].attacks.forEach(function (a) {
        if (a.type === 'bolt' && age < 420) v.blasts.push({ hexes: a.blast, col: a.by === 'hero' ? HERO : FOE });
        if ((a.type === 'shot' || a.type === 'bolt') && age < 260 + tm / 2) v.attacks.push({ o: { x: a.ox, y: a.oy }, angle: a.angle, len: a.type === 'bolt' ? a.len : a.hit ? a.len : LEN, col: a.by === 'hero' ? HERO : FOE, type: 'shot' });
        if ((a.type === 'shot' || a.type === 'bolt') && age < 260 && j2 !== i) v.cones.push({ o: { x: a.ox, y: a.oy }, aim: a.aim, width: a.width, col: a.by === 'hero' ? HERO : FOE });
        if (age > 900 || (a.type === 'beam' && !a.last) || a.windup) return;
        var tid = a.hit || a.target, tp = v[tid], rise = age / 900 * 1.1, dmg = a.damage, hit = !!a.hit, behind = a.behind;
        if (a.type === 'beam') {                                   // sum the whole beam
          dmg = 0; hit = false; behind = false;
          for (var k2 = 0; k2 <= j2; k2++) F[k2].attacks.forEach(function (b) {
            if (b.by === a.by && b.act === a.act && b.hit && !b.windup) { dmg += b.damage; hit = true; behind = behind || b.behind; }
          });
        }
        if (hit) v.floats.push({ x: tp.x, y: tp.y - .9 - rise, text: '-' + fmt(dmg) + (behind ? ' back x2' : ''), col: GOLD, cls: '' });
        else v.floats.push({ x: tp.x, y: tp.y - .9 - rise, text: 'miss', col: '', cls: 'miss' });
      });
    }
    return v;
  }
  function unit(u) { var p = S.toPixel(u.q, u.r); return { x: p.x, y: p.y, facing: u.facing, alive: u.alive }; }

  /* ---------- render ---------- */
  function render() {
    var v = view(), out = '', R = G.rules, planning = G.phase === 'plan' && !anim, placing = G.phase === 'place';
    var legal = {};
    if (placing) S.allHexes(R).forEach(function (h) { if (S.canPlace(G, h.q, h.r)) legal[h.q + ',' + h.r] = true; });
    else if (planning && moveMode && S.remaining(G) >= S.cost(R, 'hero', moveMode)) S.legalMoves(G, moveMode).forEach(function (m) { legal[m.q + ',' + m.r] = true; });
    S.allHexes(R).forEach(function (h) {
      var c = S.toPixel(h.q, h.r), k = h.q + ',' + h.r;
      out += '<polygon class="cell' + (legal[k] ? ' legal' + (moveMode || placing ? ' hot' : '') : '') + '" points="' + hexPoints(c, .98) + '"/>';
    });
    if (planning || placing) {
      if (placing) { /* just the units and the enemy's aim */ }
      // The planned path as ghost hexes, and the cone of every planned attack.
      var proj = S.projection(G);
      G.plan.forEach(function (a, i) {
        if (S.isMove(R, a.type)) {
          var c = S.toPixel(proj[i].q, proj[i].r);
          out += '<polygon class="ghost-hex" points="' + hexPoints(c, .8) + '"/><text class="slot-n" x="' + c.x.toFixed(3) + '" y="' + (c.y + .62).toFixed(3) + '">' + (i + 1) + '</text>';
        } else {
          var cn = S.previewCone(G, i), o = S.toPixel(cn.q, cn.r), lab = polar(o, cn.angle, 1.05);
          out += coneSvg(o, cn.angle, cn.width, HERO, .14, cn.range ? cn.range * 1.73 : 0) +
            '<text class="slot-n" x="' + lab.x.toFixed(3) + '" y="' + lab.y.toFixed(3) + '">' + (i + 1) + '</text>';
        }
      });
      // Of the enemy's plan the player sees only who it is aiming at.
      var hp = S.toPixel(G.hero.q, G.hero.r), ep = S.toPixel(G.enemy.q, G.enemy.r);
      out += '<line x1="' + ep.x.toFixed(3) + '" y1="' + ep.y.toFixed(3) + '" x2="' + hp.x.toFixed(3) + '" y2="' + hp.y.toFixed(3) +
        '" stroke="' + FOE + '" stroke-width=".05" stroke-dasharray=".12 .16" opacity=".45"/>' +
        '<circle class="target-ring" cx="' + hp.x.toFixed(3) + '" cy="' + hp.y.toFixed(3) + '" r=".82"/>';
    } else if (v.cones) {
      v.cones.forEach(function (c) { out += coneSvg(c.o, c.aim, c.width, c.col, .12); });
    }
    out += unitSvg(v.enemy, FOE, 'E') + unitSvg(v.hero, HERO, 'H');
    v.blasts.forEach(function (b) {
      b.hexes.forEach(function (h) { if (S.inBoard(R, h.q, h.r)) out += '<polygon class="blast" points="' + hexPoints(S.toPixel(h.q, h.r), .85) + '" fill="' + b.col + '"/>'; });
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

    $('round').textContent = placing ? 'Place your hero' : G.phase === 'plan' ? 'Round ' + G.round : G.phase === 'won' ? 'Victory' : 'Defeat';
    bar('foe', v.foeHp, G.enemy.maxHp, 'Enemy'); bar('hero', v.heroHp, G.hero.maxHp, 'You');
    var tl = '', T = S.ticksPerRound(R);
    if (placing) {
      tl = '<div class="place-hint">Pick a build, then choose your starting hex</div><div class="builds">';
      Object.keys(R.builds).forEach(function (k) {
        var b = R.builds[k], h = Object.assign({}, R.hero, { dex: b.dex, int: b.int, set: b.set }), rr = Object.assign({}, R, { hero: h });
        tl += '<button type="button" class="build' + (k === build ? ' on' : '') + '" data-build="' + k + '"><b>' + b.name + '</b>' +
          '<span>Dex ' + b.dex + ' · Int ' + b.int + '</span><span>' + b.blurb + '</span>' +
          '<small>' + b.set.map(function (t) { return R.moves[t].short + ' ' + S.cost(rr, 'hero', t); }).join(' · ') + '</small></button>';
      });
      tl += '</div>';
    }
    else {
      var pct = function (x) { return (100 * x / T).toFixed(3) + '%'; };
      var blk = function (st, cost, n, txt, cls) {
        return '<div class="blk ' + (cls || '') + '" style="left:' + pct(st) + ';width:calc(' + pct(cost) + ' - 2px);margin-left:1px"><span class="n">' + n + '</span><span class="what">' + txt + '</span></div>';
      };
      var lane = function (id, label) {
        var plan = id === 'hero' ? G.plan : G.enemyPlan, sch = S.schedule(R, id, plan), s = '<div class="lane ' + id + '"><span class="lane-name">' + label + '</span>';
        if (id === 'enemy' && !anim) s += blk(0, T, '', '→ you', 'hidden');   // before the round: only its target, not its moves or timing
        else {
          sch.forEach(function (x) {
            var a = x.act, txt = R.moves[a.type].short;
            s += blk(x.start, x.cost, x.cost, txt, v.act && v.act[id] === x.i ? 'now' : '');
          });
          var at = sch.length ? sch[sch.length - 1].start + sch[sch.length - 1].cost : 0;
          if (at < T) s += blk(at, T - at, T - at, id === 'hero' && !sch.length ? 'Add actions' : 'Wait', 'wait');
        }
        return s + '</div>';
      };
      var left = S.remaining(G);
      tl = '<div class="budget"><span>Round time <b>' + (T - left) + '</b> / ' + T + '</span><span>' + (left ? 'Wait ' + left : 'Full') + '</span></div>' +
        lane('hero', 'You') + lane('enemy', 'Foe') + (anim ? '<div class="playhead" style="left:calc(34px + (100% - 34px) * ' + v.p.toFixed(4) + ')"></div>' : '');
    }
    $('slots').innerHTML = tl;
    var mv = '';
    S.moveSet(R, 'hero').forEach(function (k) {
      var d = R.moves[k], why = planning ? S.whyNot(G, k) : null;
      mv += '<button type="button" data-move="' + k + '" class="' + d.kind + (moveMode === k ? ' on' : '') + '"' + (!planning || why ? ' disabled' : '') + '>' + d.name +
        '<small>' + (why ? why : S.cost(R, 'hero', k) + ' ticks') + '</small></button>';
    });
    $('moves').innerHTML = mv; $('moves').classList.toggle('placing', placing);
    $('a-undo').disabled = !planning || !G.plan.length; $('a-clear').disabled = !planning || !G.plan.length;
    $('slots').classList.toggle('placing', placing);
    $('go').disabled = !!anim;
    $('go').textContent = placing ? 'Start' : G.phase === 'plan' ? 'Go' : 'New game';
  }
  function bar(id, hp, max, name) {
    $(id + '-hp').style.width = (100 * hp / max) + '%';
    $(id + '-hp-text').textContent = name + ' ' + (Math.round(hp * 10) / 10) + '/' + max;
  }

  /* ---------- planning ---------- */
  function planSay() {
    var left = S.remaining(G);
    say(left ? 'Add actions to fill the round: <b>' + left + '</b> ticks left (unused time is Wait). Then <b>Go</b>.' : 'Round full. Tap <b>Go</b>, or <b>Undo</b> to change it.');
  }
  function addAction(a) {
    if (!S.addAction(G, a)) return;
    moveMode = null; planSay(); render();
  }
  $('moves').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-move]');
    if (!b || anim || G.phase !== 'plan') return;
    var k = b.getAttribute('data-move'), d = G.rules.moves[k];
    if (d.effect === 'move') {
      moveMode = moveMode === k ? null : k;
      if (moveMode) say('Tap a lit hex for ' + d.name + ' (' + S.cost(G.rules, 'hero', k) + ' ticks).'); else planSay();
      render();
    } else addAction({ type: k, target: 'enemy' });
  });
  $('a-undo').addEventListener('click', function () { moveMode = null; S.undo(G); planSay(); render(); });
  $('a-clear').addEventListener('click', function () { moveMode = null; S.clearPlan(G); planSay(); render(); });
  svg.addEventListener('pointerup', function (e) {
    if (anim || (G.phase !== 'plan' && G.phase !== 'place')) return;
    var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    var l = p.matrixTransform(svg.getScreenCTM().inverse()), h = S.hexFromPixel(l.x, l.y);
    if (G.phase === 'place') { if (S.placeHero(G, h.q, h.r)) { say('Starting at that hex. Tap another to move, or <b>Start</b>.'); render(); } return; }
    var m = moveMode && S.legalMoves(G, moveMode).filter(function (x) { return x.q === h.q && x.r === h.r; })[0];
    if (m) addAction({ type: moveMode, by: m.by });
  });
  $('slots').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-build]');
    if (!b || anim || G.phase !== 'place') return;
    build = b.getAttribute('data-build'); S.setBuild(G, build); render();
  });
  $('restart').addEventListener('click', newRun);

  /* ---------- the round ---------- */
  $('go').addEventListener('click', function () {
    if (anim) return;
    if (G.phase === 'place') {
      S.startPlanning(G); moveMode = null;
      say('The enemy has you in its sights. Fill the round (' + G.rules.roundTicks + ' ticks) with your moves, then tap <b>Go</b>.');
      render(); return;
    }
    if (G.phase !== 'plan') { newRun(); return; }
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
      else say('Round ' + G.round + '. The enemy has you in its sights. Fill the round, then <b>Go</b>.');
      render(); return;
    }
    render();
    requestAnimationFrame(tick);
  }

  newRun();
})();
