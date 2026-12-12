/* Sightline UI: SVG board, cards, and the tick playback. All rules live in engine.js / rules.js. */
(function () {
  'use strict';
  var S = window.Sightline, DIRS = S.DIRS;
  var COLOR = { fire: '#ff7b2e', frost: '#4cc4ff', neutral: '#d5d9e6' };
  var SQ3 = Math.sqrt(3);
  var $ = function (id) { return document.getElementById(id); };

  var G, sel = null, anim = null, fx = [], msg = '', moveMode = false, dragging = false;

  function newRun() {
    G = S.newGame(null, (Math.random() * 4294967296) >>> 0); sel = 'ember'; anim = null; fx = []; moveMode = false; dragging = false;
    msg = 'Place your heroes on the bottom two rows. Tap a hero, then a highlighted hex.';
    render();
  }

  /* ---------- geometry ---------- */
  function px(q, r) { return S.toPixel(q, r); }
  function hexPoints(c, s) {
    var pts = [];
    for (var i = 0; i < 6; i++) {
      var a = (60 * i - 30) * Math.PI / 180;
      pts.push((c.x + s * Math.cos(a)).toFixed(3) + ',' + (c.y + s * Math.sin(a)).toFixed(3));
    }
    return pts.join(' ');
  }
  function wedge(c, deg, r0, r1, half, fill) {
    var a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
    var p = [[c.x + ca * r1, c.y + sa * r1],
             [c.x + ca * r0 + nx * half, c.y + sa * r0 + ny * half],
             [c.x + ca * r0 - nx * half, c.y + sa * r0 - ny * half]];
    return '<polygon points="' + p.map(function (v) { return v[0].toFixed(3) + ',' + v[1].toFixed(3); }).join(' ') +
      '" fill="' + fill + '" stroke="#11131a" stroke-width=".04"/>';
  }
  function polar(c, deg, r) { var a = deg * Math.PI / 180; return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r]; }
  function pt(p) { return p[0].toFixed(3) + ',' + p[1].toFixed(3); }
  // Faint accuracy cone: the area the beam's real angle is drawn from. Fill only, no glow.
  function coneSvg(c, deg, width, col) {
    var half = Math.max(width / 2, 0.5), R = 5.5;
    return '<path class="cone" d="M' + pt([c.x, c.y]) + ' L' + pt(polar(c, deg - half, R)) + ' A' + R + ' ' + R + ' 0 0 1 ' + pt(polar(c, deg + half, R)) +
      ' Z" fill="' + col + '"/>' +
      '<line class="cone-edge" x1="' + c.x + '" y1="' + c.y + '" x2="' + polar(c, deg - half, R)[0].toFixed(3) + '" y2="' + polar(c, deg - half, R)[1].toFixed(3) + '" stroke="' + col + '"/>' +
      '<line class="cone-edge" x1="' + c.x + '" y1="' + c.y + '" x2="' + polar(c, deg + half, R)[0].toFixed(3) + '" y2="' + polar(c, deg + half, R)[1].toFixed(3) + '" stroke="' + col + '"/>';
  }
  // Ring arc showing how far the selected hero may still turn this pause.
  function limitSvg(c, h) {
    if (h.turnDeg >= 180) return '<circle class="limit" cx="' + c.x + '" cy="' + c.y + '" r=".78"/>';
    return '<path class="limit" d="M' + pt(polar(c, h.facing0 - h.turnDeg, .78)) + ' A.78 .78 0 ' + (h.turnDeg > 90 ? 1 : 0) + ' 1 ' + pt(polar(c, h.facing0 + h.turnDeg, .78)) + '"/>';
  }

  /* ---------- svg ---------- */
  function beamSvg(pts, cls) {
    var out = '';
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i], col = COLOR[b.el];
      out += '<line class="beam ' + cls + '" x1="' + a.x.toFixed(3) + '" y1="' + a.y.toFixed(3) +
        '" x2="' + b.x.toFixed(3) + '" y2="' + b.y.toFixed(3) + '" stroke="' + col + '" style="color:' + col + '"/>';
    }
    return out;
  }

  function boardSvg() {
    var R = G.rules, m = G.monster, svg = '', i;
    var selHero = sel && S.hero(G, sel);
    var stepTargets = {};
    if (G.phase === 'aim' && moveMode && selHero && selHero.alive) {
      for (var d = 0; d < 6; d++) { var n = S.neighbor(selHero, d); if (S.canMove(G, selHero.id, n.q, n.r)) stepTargets[S.key(n.q, n.r)] = true; }
    }
    var fxHit = {};
    fx.forEach(function (f) { if (f.type === 'hit') fxHit[S.key(f.q, f.r)] = true; });

    // cells
    S.allHexes(R).forEach(function (h) {
      var k = S.key(h.q, h.r), cls = 'cell';
      if (R.backRows.indexOf(h.r) >= 0) cls += ' back';
      if (G.phase === 'setup' && selHero && S.canPlace(G, selHero.id, h.q, h.r)) cls += ' legal';
      if (stepTargets[k]) cls += ' aimable';
      if (selHero && selHero.placed && selHero.q === h.q && selHero.r === h.r) cls += ' sel';
      if (fxHit[k]) cls += ' fx-hit';
      svg += '<polygon class="' + cls + '" data-q="' + h.q + '" data-r="' + h.r + '" points="' + hexPoints(px(h.q, h.r), 0.97) + '"/>';
    });

    // mirror
    var mp = px(R.mirror.q, R.mirror.r);
    svg += '<line x1="' + mp.x + '" y1="' + (mp.y - .62) + '" x2="' + mp.x + '" y2="' + (mp.y + .62) +
      '" stroke="#cfe9ff" stroke-width=".16" stroke-linecap="round" pointer-events="none"/>' +
      '<line x1="' + mp.x + '" y1="' + (mp.y - .62) + '" x2="' + mp.x + '" y2="' + (mp.y + .62) +
      '" stroke="#6aa6d8" stroke-width=".05" pointer-events="none"/>' +
      '<text x="' + (mp.x + .4) + '" y="' + (mp.y + .08) + '" font-size=".5" fill="#9ed0ff">' + (R.mirror.turn > 0 ? '&#x21BB;' : '&#x21BA;') + '</text>';

    // accuracy cones and the dead-centre preview of each beam, while aiming
    if (G.phase === 'aim' || G.phase === 'setup') {
      S.live(G).forEach(function (h) { svg += coneSvg(px(h.q, h.r), h.facing, h.accuracy, COLOR[h.element]); });
      S.live(G).forEach(function (h) { svg += beamSvg(S.traceBeam(G, h).pts, 'preview'); });
    }
    if (G.phase === 'aim') {
      var seen = {};
      S.resolveRound(G, { noSpread: true }).frames.forEach(function (f) {
        f.crossings.forEach(function (c) {
          var k = S.key(c.q, c.r);
          if (seen[k]) return; seen[k] = 1; var p = px(c.q, c.r);
          svg += '<circle class="hint-ring" cx="' + p.x + '" cy="' + p.y + '" r=".4"/>';
        });
      });
    }

    // live beams during playback
    if (anim && anim.frame) {
      anim.frame.beams.forEach(function (b) {
        svg += beamSvg(b.pts, 'live');
      });
      anim.frame.crossings.forEach(function (c) {
        var p = px(c.q, c.r), col = c.steam ? '#e9f6ff' : COLOR.fire;
        svg += '<g class="flash"><circle cx="' + p.x + '" cy="' + p.y + '" r=".7" fill="' + (c.steam ? '#cfe8ff' : '#ffd35a') + '" opacity=".85"/>' +
          '<text x="' + p.x + '" y="' + (p.y + .17) + '" font-size=".5" font-weight="800" fill="#11131a">' + (c.steam ? '&#x2668;' : '&#xD7;') + '</text></g>';
        if (c.steam) svg += '<text class="float" x="' + p.x + '" y="' + (p.y - .8) + '" fill="#cfe8ff">STEAM</text>';
      });
    }

    // units
    G.heroes.forEach(function (h) {
      if (!h.placed || !h.alive) return;
      var c = px(h.q, h.r), col = COLOR[h.element];
      svg += '<circle cx="' + c.x + '" cy="' + c.y + '" r=".5" fill="' + col + '" stroke="' + (h.id === sel ? '#ffd35a' : '#11131a') + '" stroke-width=".07" pointer-events="none"/>' +
        wedge(c, h.facing, .46, .93, .27, col) +
        '<text class="unit-letter" x="' + c.x + '" y="' + c.y + '">' + h.name[0] + '</text>';
      if (G.phase === 'aim') {
        var left = Math.round(S.turnsLeft(G, h));
        svg += '<rect x="' + (c.x - .72) + '" y="' + (c.y + .3) + '" width=".62" height=".34" rx=".17" fill="' + (left ? '#ffd35a' : '#555b70') + '" pointer-events="none"/>' +
          '<text class="badge-t" x="' + (c.x - .41) + '" y="' + (c.y + .47) + '">' + left + '&#176;</text>';
        if (h.moved) svg += '<text class="badge-t moved" x="' + (c.x + .5) + '" y="' + (c.y - .45) + '">&#x21E2;</text>';
        if (h.id === sel) svg += limitSvg(c, h);
      }
    });
    if (m.hp > 0 || anim) {
      var mc = px(m.q, m.r);
      svg += '<polygon points="' + hexPoints(mc, .62) + '" fill="#e0455a" stroke="#11131a" stroke-width=".07" pointer-events="none"/>' +
        wedge(mc, m.facing, .56, .95, .3, '#ff8a99') +
        '<text class="unit-letter" x="' + mc.x + '" y="' + mc.y + '">M</text>';
      if (m.stunned) svg += '<text x="' + mc.x + '" y="' + (mc.y - .72) + '" font-size=".42" font-weight="800" fill="#ffd35a">STUN</text>';
    }
    // damage numbers
    if (anim && anim.frame) {
      var mc2 = px(m.q, m.r), tot = 0, behind = false;
      anim.frame.hits.forEach(function (h) { tot += h.damage; behind = behind || h.behind; });
      anim.frame.crossings.forEach(function (c) { tot += c.bonus; });
      if (tot) svg += '<text class="float" x="' + mc2.x + '" y="' + (mc2.y - .75) + '" fill="' + (behind ? '#ffd35a' : '#fff') + '">-' + tot + (behind ? ' BACK!' : '') + '</text>';
    }
    fx.forEach(function (f) {
      if (f.type === 'text') { var p = px(f.q, f.r); svg += '<text class="float" x="' + p.x + '" y="' + (p.y - .6) + '" fill="#ff8a99">' + f.text + '</text>'; }
    });
    return svg;
  }

  /* ---------- panels ---------- */
  function renderCards() {
    $('cards').innerHTML = G.heroes.map(function (h) {
      var sub;
      if (!h.placed) sub = 'tap, then a hex';
      else if (!h.alive) sub = 'down';
      else if (G.phase === 'aim') {
        var left = Math.round(S.turnsLeft(G, h));
        sub = '<span class="pips">' + left + '&#176;</span> / ' + h.turnDeg + '&#176; &middot; ' + (h.moved ? 'moved' : 'can step');
      } else sub = h.turnDeg + '&#176; turn, ' + h.accuracy + '&#176; cone';
      return '<button type="button" class="card' + (h.id === sel ? ' sel' : '') + (h.alive ? '' : ' dead') + '" data-hero="' + h.id + '">' +
        '<div class="name"><span class="dot ' + h.element + '"></span>' + h.name + '</div>' +
        '<div class="sub">HP ' + h.hp + '/' + h.maxHp + '</div><div class="sub">' + sub + '</div></button>';
    }).join('');
  }

  function renderTimeline() {
    var R = G.rules, now = anim && anim.frame ? anim.frame.tick : -1;
    $('timeline').innerHTML = G.heroes.map(function (h) {
      var cells = '';
      for (var t = 0; t < R.ticksPerRound; t++) {
        var on = t >= h.window[0] && t < h.window[1];
        cells += '<div class="tl-cell' + (on ? ' on ' + h.element : '') + (t === now ? ' now' : '') + (h.alive ? '' : ' dead') + '"></div>';
      }
      return '<div class="tl-row"><span>' + h.name + '</span>' + cells + '</div>';
    }).join('');
  }

  function render() {
    var R = G.rules, m = G.monster;
    var hp = anim && anim.frame ? anim.frame.monsterHp : m.hp;
    $('board').innerHTML = boardSvg();
    renderCards(); renderTimeline();
    $('round').textContent = G.phase === 'setup' ? 'Setup' : 'Round ' + Math.min(G.round, R.rounds) + ' / ' + R.rounds;
    $('foe-hp').style.width = (100 * hp / m.maxHp) + '%';
    $('foe-hp-text').textContent = hp + ' / ' + m.maxHp;
    $('stun').hidden = !m.stunned;
    $('msg').innerHTML = msg;
    var main = $('main'), over = G.phase === 'won' || G.phase === 'lost';
    main.textContent = { setup: 'Begin', aim: 'Fire ▶', playing: '…', won: 'Play again', lost: 'Play again' }[G.phase];
    main.disabled = (G.phase === 'setup' && !S.allPlaced(G)) || G.phase === 'playing';
    var sh = sel && S.hero(G, sel);
    var canRot = !over && G.phase !== 'playing' && sh && sh.placed && sh.alive;
    $('cw').disabled = $('ccw').disabled = !canRot;
    var mv = $('move');
    mv.disabled = !(G.phase === 'aim' && sh && sh.alive);
    mv.textContent = sh && sh.moved ? 'Undo step' : 'Step';
    mv.classList.toggle('on', moveMode);
  }

  function say(html) { msg = html; $('msg').innerHTML = html; }
  function shake() { var b = $('board'); b.classList.remove('shake'); void b.getBoundingClientRect(); b.classList.add('shake'); }

  /* ---------- input ---------- */
  function aimNote(h, clamped) {
    var left = Math.round(S.turnsLeft(G, h));
    return '<b>' + h.name + '</b>: ' + left + '&#176; of turn left' + (clamped ? ' (at the limit)' : '') + '. Cone ' + h.accuracy + '&#176;.';
  }
  function rotate(delta) {
    if (!sel) return;
    var h = S.hero(G, sel), before = h.facing;
    var ok = S.rotate(G, sel, delta);
    if (!ok) { S.rotate(G, sel, delta, { clamp: true }); say(aimNote(h, true)); shake(); }
    else if (G.phase === 'aim') say(aimNote(h));
    render();
  }

  function svgPoint(e) {
    var svg = $('board'), pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    var p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  }

  function aimTo(p) {
    var h = sel && S.hero(G, sel);
    if (!h || !h.placed || !h.alive) return;
    var before = h.facing;
    var ok = S.aimAt(G, h.id, p.x, p.y);
    var clamped = false;
    if (!ok && G.phase === 'aim') { clamped = S.aimAt(G, h.id, p.x, p.y, { clamp: true }); if (clamped) shake1(); }
    if (G.phase === 'aim') say(aimNote(h, clamped && S.turnsLeft(G, h) < 0.5));
    render();
  }
  function shake1() { /* the limit arc is the cue while dragging; no screen shake */ }

  function onPointerDown(e) {
    if (G.phase === 'playing' || G.phase === 'won' || G.phase === 'lost') return;
    var p = svgPoint(e), hx = S.hexFromPixel(p.x, p.y), here = S.inBoard(G.rules, hx.q, hx.r) ? S.heroAt(G, hx.q, hx.r) : null;
    var cur = sel && S.hero(G, sel);
    e.preventDefault();
    if (G.phase === 'aim' && moveMode && cur) {
      if (S.moveHero(G, cur.id, hx.q, hx.r)) { say('<b>' + cur.name + '</b> steps. Now aim: drag on the board.'); }
      else say('Pick a highlighted hex, or tap <b>Step</b> to cancel.');
      moveMode = false; return render();
    }
    if (here && here.id !== sel) {
      sel = here.id;
      say(G.phase === 'setup' ? 'Drag on the board to aim <b>' + here.name + '</b>, or tap a free back-row hex to move it.' : aimNote(here));
      return render();
    }
    if (G.phase === 'setup' && cur && !here && S.place(G, cur.id, hx.q, hx.r)) {
      var next = G.heroes.filter(function (h) { return !h.placed; })[0];
      if (next) { sel = next.id; say('Place <b>' + next.name + '</b>.'); }
      else say('Drag on the board to aim each hero, then <b>Begin</b>.');
      return render();
    }
    if (cur && cur.placed && cur.alive && !here) {
      dragging = true;
      try { $('board').setPointerCapture(e.pointerId); } catch (_) {}
      aimTo(p);
    }
  }
  $('board').addEventListener('pointerdown', onPointerDown);
  $('board').addEventListener('pointermove', function (e) { if (dragging) aimTo(svgPoint(e)); });
  function endDrag() { dragging = false; }
  $('board').addEventListener('pointerup', endDrag);
  $('board').addEventListener('pointercancel', endDrag);
  $('move').addEventListener('click', function () {
    var h = sel && S.hero(G, sel);
    if (!h || G.phase !== 'aim') return;
    if (h.moved) { say(S.undoMove(G, h.id) ? '<b>' + h.name + '</b> steps back.' : 'The old hex is taken.'); moveMode = false; return render(); }
    moveMode = !moveMode;
    say(moveMode ? '<b>' + h.name + '</b>: tap a highlighted hex to step there (one step a round).' : aimNote(h));
    render();
  });
  $('cards').addEventListener('click', function (e) {
    var t = e.target.closest('[data-hero]');
    if (!t || G.phase === 'playing') return;
    sel = t.getAttribute('data-hero'); moveMode = false;
    var h = S.hero(G, sel);
    if (G.phase === 'setup' && !h.placed) say('Place <b>' + h.name + '</b> on a highlighted hex.');
    render();
  });
  $('cw').addEventListener('click', function () { rotate(G.rules.nudgeDeg || 15); });
  $('ccw').addEventListener('click', function () { rotate(-(G.rules.nudgeDeg || 15)); });
  $('restart').addEventListener('click', newRun);
  $('main').addEventListener('click', function () {
    if (G.phase === 'setup') { if (S.start(G)) { say(aimHint()); render(); } }
    else if (G.phase === 'aim') fire();
    else if (G.phase === 'won' || G.phase === 'lost') newRun();
  });

  function aimHint() {
    return 'Round ' + G.round + ': drag on the board to aim, <b>Step</b> to move one hex, then <b>Fire</b>. Faint cones show the spread; rings mark crossings.';
  }

  /* ---------- playback ---------- */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function describe(ev) {
    return ev.map(function (e) {
      if (e.type === 'stunned') return 'The monster is stunned and loses its turn.';
      if (e.type === 'turn') return 'It turns to face ' + S.hero(G, e.toward).name + '.';
      if (e.type === 'move') return 'It advances.';
      if (e.type === 'attack') return S.hero(G, e.heroId).name + (e.killed ? ' is struck down!' : ' is hit.');
      return '';
    }).join(' ');
  }

  async function fire() {
    var res = S.resolveRound(G), R = G.rules;
    G.phase = 'playing'; sel = null; moveMode = false; dragging = false; say('Firing…'); render();
    var steamed = false;
    for (var i = 0; i < res.frames.length; i++) {
      anim = { frame: res.frames[i] };
      if (res.frames[i].crossings.some(function (c) { return c.stun; })) steamed = true;
      render();
      await sleep(R.tickMs);
    }
    anim = { frame: null }; render();
    var after = res.state, lastHit = res.frames.map(function (f) { return f.hits.length; });
    var note = describe(res.monsterEvents);
    var fxs = [];
    res.monsterEvents.forEach(function (e) {
      if (e.type === 'attack') fxs.push({ type: 'hit', q: e.at.q, r: e.at.r }, { type: 'text', q: e.at.q, r: e.at.r, text: '-' + e.damage });
    });
    G = after; anim = null; fx = fxs; moveMode = false;
    if (G.phase === 'aim') {
      sel = (G.heroes.filter(function (h) { return h.alive; })[0] || {}).id || null;
      say((steamed ? 'Steam! ' : '') + note + '<br>' + aimHint());
    } else {
      say('<b>' + (G.phase === 'won' ? 'Victory. ' : 'Defeat. ') + '</b>' + G.result + ' ' + note);
    }
    render();
    setTimeout(function () { fx = []; if (G.phase !== 'playing') render(); }, 700);
  }

  window.__sightline = { get G() { return G; } };
  newRun();
})();
