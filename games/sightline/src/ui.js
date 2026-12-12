/* Sightline UI: SVG board, slot planner, and the round replay. All rules live in engine.js / rules.js. */
(function () {
  'use strict';
  var S = window.Sightline;
  var HERO = '#4cc4ff', FOE = '#e0455a', GOLD = '#ffd35a', LEN = 14;
  var ARROW = ['→', '↘', '↙', '←', '↖', '↗'];
  var $ = function (id) { return document.getElementById(id); };
  var svg = $('board');

  var G, sel, moveMode, anim, msg;

  function newRun() {
    G = S.newGame(null, (Math.random() * 4294967296) >>> 0);
    sel = 0; moveMode = false; anim = null;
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
  function coneSvg(o, angle, width, col, alpha) {
    var half = Math.max(width / 2, 0.4), a = polar(o, angle - half, LEN), b = polar(o, angle + half, LEN), m = polar(o, angle, LEN);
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
    var v = { hero: unit(G.hero), enemy: unit(G.enemy), attacks: [], floats: [], tick: null, p: 0, heroHp: G.hero.hp, foeHp: G.enemy.hp };
    if (!anim) return v;
    var res = anim.res, F = res.frames, tm = G.rules.roundMs / res.ticks, e = performance.now() - anim.t0;
    var i = Math.min(F.length - 1, Math.floor(e / tm)), f = F[i], u = Math.min(1, (e - i * tm) / tm), k = Math.min(1, u / .6); k = k * k * (3 - 2 * k);
    v.tick = i; v.slot = f.slot; v.p = Math.min(e, F.length * tm) / G.rules.roundMs;
    ['hero', 'enemy'].forEach(function (id) {
      var a = S.toPixel(f.start[id].q, f.start[id].r), b = S.toPixel(f.end[id].q, f.end[id].r);
      v[id] = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, facing: u > .1 ? f.end[id].facing : f.start[id].facing,
                alive: u < .5 ? f.start[id].alive : f.end[id].alive };
    });
    v.heroHp = u >= .5 ? f.end.hero.hp : f.start.hero.hp; v.foeHp = u >= .5 ? f.end.enemy.hp : f.start.enemy.hp;
    f.attacks.forEach(function (a) {
      var col = a.by === 'hero' ? HERO : FOE;
      v.cones = (v.cones || []).concat([{ o: { x: a.ox, y: a.oy }, aim: a.aim, width: a.width, col: col }]);
      if (a.type === 'beam') v.attacks.push({ o: { x: a.ox, y: a.oy }, angle: a.angle, len: a.hit ? a.len : LEN, col: col, type: a.type });
    });
    // Shots flash briefly, and damage numbers rise for a moment after the tick they landed in.
    for (var j = Math.max(0, i - 5); j <= i; j++) {
      var age = e - (j + .5) * tm;
      if (age < 0) continue;
      F[j].attacks.forEach(function (a) {
        if (a.type === 'shot' && age < 260 + tm / 2) v.attacks.push({ o: { x: a.ox, y: a.oy }, angle: a.angle, len: a.hit ? a.len : LEN, col: a.by === 'hero' ? HERO : FOE, type: 'shot' });
        if (age > 900) return;
        var tid = a.hit || a.target, tp = v[tid], rise = age / 900 * 1.1;
        if (a.hit) v.floats.push({ x: tp.x, y: tp.y - .9 - rise, text: '-' + fmt(a.damage) + (a.behind ? ' back x2' : ''), col: GOLD, cls: '' });
        else if (a.type === 'shot' || j === i) v.floats.push({ x: tp.x, y: tp.y - .9 - rise, text: 'miss', col: '', cls: 'miss' });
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
    else if (planning && sel !== null) S.legalMoves(G, sel).forEach(function (m) { legal[m.q + ',' + m.r] = true; });
    S.allHexes(R).forEach(function (h) {
      var c = S.toPixel(h.q, h.r), k = h.q + ',' + h.r;
      out += '<polygon class="cell' + (legal[k] ? ' legal' + (moveMode || placing ? ' hot' : '') : '') + '" points="' + hexPoints(c, .98) + '"/>';
    });
    if (planning || placing) {
      if (placing) { /* just the units and the enemy's aim */ }
      // The planned path as ghost hexes, and the cone of every planned attack.
      var proj = S.projection(G);
      G.plan.forEach(function (a, i) {
        if (!a) return;
        if (a.type === 'move') {
          var c = S.toPixel(proj[i].q, proj[i].r);
          out += '<polygon class="ghost-hex" points="' + hexPoints(c, .8) + '"/><text class="slot-n" x="' + c.x.toFixed(3) + '" y="' + (c.y + .62).toFixed(3) + '">' + (i + 1) + '</text>';
        } else {
          var cn = S.previewCone(G, i), o = S.toPixel(cn.q, cn.r), lab = polar(o, cn.angle, 1.05);
          out += coneSvg(o, cn.angle, cn.width, HERO, i === sel ? .2 : .1) +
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
    v.attacks.forEach(function (a) {
      var e = polar(a.o, a.angle, a.len);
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
    if (placing) tl = '<div class="place-hint">Choose your starting hex</div>';
    else {
      var lane = function (id, label) {
        var n = R[id].slots, s = '<div class="lane ' + id + '"><span class="lane-name">' + label + '</span>';
        for (var i = 0; i < n; i++) {
          var a = id === 'hero' ? G.plan[i] : G.enemyPlan[i], txt, tag = 'div', attr = '';
          if (id === 'hero') {
            txt = !a ? '—' : a.type === 'move' ? 'Move ' + ARROW[a.dir] : a.type === 'shot' ? 'Shot' : 'Beam';
            tag = 'button'; attr = ' type="button" data-slot="' + i + '"';
          } else txt = anim ? (a.type === 'move' ? 'Move ' + ARROW[a.dir] : 'Beam') : '→ you';   // before the round: only the target
          var now = anim && v.slot && v.slot[id] === i;
          s += '<' + tag + attr + ' class="seg' + (id === 'hero' && !a ? ' empty' : '') + (id === 'hero' && planning && i === sel ? ' sel' : '') +
            (now ? ' now' : '') + '" style="flex:1"><span class="n">' + (i + 1) + '</span><span class="what">' + txt + '</span></' + tag + '>';
        }
        return s + '</div>';
      };
      tl = lane('hero', 'You') + lane('enemy', 'Foe') + (anim ? '<div class="playhead" style="left:calc(34px + (100% - 34px) * ' + v.p.toFixed(4) + ')"></div>' : '');
    }
    $('slots').innerHTML = tl;
    ['a-move', 'a-shot', 'a-beam', 'a-clear'].forEach(function (id) { $(id).disabled = !planning; });
    $('slots').classList.toggle('placing', placing);
    $('a-move').classList.toggle('on', moveMode);
    $('go').disabled = !!anim;
    $('go').textContent = placing ? 'Start' : G.phase === 'plan' ? 'Go' : 'New game';
  }
  function bar(id, hp, max, name) {
    $(id + '-hp').style.width = (100 * hp / max) + '%';
    $(id + '-hp-text').textContent = name + ' ' + hp + '/' + max;
  }

  /* ---------- planning ---------- */
  function advance() {
    var n = G.rules.hero.slots, i;
    for (i = sel + 1; i < n; i++) if (!G.plan[i]) { sel = i; return; }
    for (i = 0; i < n; i++) if (!G.plan[i]) { sel = i; return; }
  }
  function setAction(a) {
    if (sel === null || !S.setSlot(G, sel, a)) return;
    moveMode = false; advance();
    say(G.plan.every(Boolean) ? 'Plan set. Tap <b>Go</b>, or tap a slot to change it.' : 'Next: slot <b>' + (sel + 1) + '</b>.');
    render();
  }
  $('slots').addEventListener('click', function (e) {
    var b = e.target.closest('[data-slot]');
    if (!b || anim || G.phase !== 'plan') return;
    sel = +b.getAttribute('data-slot'); moveMode = false; render();
  });
  $('a-move').addEventListener('click', function () { moveMode = true; say('Tap a lit neighbouring hex to step there in slot <b>' + (sel + 1) + '</b>.'); render(); });
  $('a-shot').addEventListener('click', function () { setAction({ type: 'shot', target: 'enemy' }); });
  $('a-beam').addEventListener('click', function () { setAction({ type: 'beam', target: 'enemy' }); });
  $('a-clear').addEventListener('click', function () { moveMode = false; S.setSlot(G, sel, null); render(); });
  svg.addEventListener('pointerup', function (e) {
    if (anim || (G.phase !== 'plan' && G.phase !== 'place')) return;
    var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    var l = p.matrixTransform(svg.getScreenCTM().inverse()), h = S.hexFromPixel(l.x, l.y);
    if (G.phase === 'place') { if (S.placeHero(G, h.q, h.r)) { say('Starting at that hex. Tap another to move, or <b>Start</b>.'); render(); } return; }
    var m = S.legalMoves(G, sel).filter(function (x) { return x.q === h.q && x.r === h.r; })[0];
    if (m) setAction({ type: 'move', dir: m.dir });
  });
  $('restart').addEventListener('click', newRun);

  /* ---------- the round ---------- */
  $('go').addEventListener('click', function () {
    if (anim) return;
    if (G.phase === 'place') {
      S.startPlanning(G); sel = 0;
      say('The enemy has you in its sights. Plan <b>' + G.rules.hero.slots + ' slots</b> (the enemy has ' + G.rules.enemy.slots + ') on one clock, then tap <b>Go</b>.');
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
      G = anim.res.state; anim = null; sel = 0; moveMode = false;
      if (G.phase === 'won') say('<b>Victory.</b> ' + G.result + ' Tap New game to go again.');
      else if (G.phase === 'lost') say('<b>Defeat.</b> ' + G.result + ' Tap New game to go again.');
      else say('Round ' + G.round + '. The enemy has you in its sights. Plan your slots, then <b>Go</b>.');
      render(); return;
    }
    render();
    requestAnimationFrame(tick);
  }

  newRun();
})();
