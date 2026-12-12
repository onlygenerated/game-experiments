/* Sightline UI: SVG board, cards, and the tick playback. All rules live in engine.js / rules.js. */
(function () {
  'use strict';
  var S = window.Sightline, DIRS = S.DIRS;
  var COLOR = { fire: '#ff7b2e', frost: '#4cc4ff', neutral: '#d5d9e6' };
  var SQ3 = Math.sqrt(3);
  var $ = function (id) { return document.getElementById(id); };

  var G, sel = null, anim = null, fx = [], msg = '';

  function newRun() {
    G = S.newGame(); sel = 'ember'; anim = null; fx = [];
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
  function wedge(c, dir, r0, r1, half, fill) {
    var a = dir * Math.PI / 3, ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
    var p = [[c.x + ca * r1, c.y + sa * r1],
             [c.x + ca * r0 + nx * half, c.y + sa * r0 + ny * half],
             [c.x + ca * r0 - nx * half, c.y + sa * r0 - ny * half]];
    return '<polygon points="' + p.map(function (v) { return v[0].toFixed(3) + ',' + v[1].toFixed(3); }).join(' ') +
      '" fill="' + fill + '" stroke="#11131a" stroke-width=".04"/>';
  }

  /* ---------- svg ---------- */
  function beamSvg(heroPos, cells, cls) {
    var out = '', prev = heroPos;
    cells.forEach(function (c) {
      var p = px(c.q, c.r), col = COLOR[c.el];
      out += '<line class="beam ' + cls + '" x1="' + prev.x.toFixed(3) + '" y1="' + prev.y.toFixed(3) +
        '" x2="' + p.x.toFixed(3) + '" y2="' + p.y.toFixed(3) + '" stroke="' + col + '" style="color:' + col + '"/>';
      prev = p;
    });
    return out;
  }

  function boardSvg() {
    var R = G.rules, m = G.monster, svg = '', i;
    var selHero = sel && S.hero(G, sel);
    var aimTargets = {};
    if (G.phase === 'aim' && selHero && selHero.alive) {
      for (var d = 0; d < 6; d++) { var n = S.neighbor(selHero, d); aimTargets[S.key(n.q, n.r)] = d; }
    }
    var fxHit = {};
    fx.forEach(function (f) { if (f.type === 'hit') fxHit[S.key(f.q, f.r)] = true; });

    // cells
    S.allHexes(R).forEach(function (h) {
      var k = S.key(h.q, h.r), cls = 'cell';
      if (R.backRows.indexOf(h.r) >= 0) cls += ' back';
      if (G.phase === 'setup' && selHero && S.canPlace(G, selHero.id, h.q, h.r)) cls += ' legal';
      if (aimTargets[k] !== undefined && !(h.q === m.q && h.r === m.r)) cls += ' aimable';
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

    // preview of the beams and where they will cross, while aiming
    if (G.phase === 'aim' || G.phase === 'setup') {
      S.live(G).forEach(function (h) {
        var b = S.traceBeam(G, h);
        svg += beamSvg(px(h.q, h.r), b.cells, 'preview');
      });
    }
    if (G.phase === 'aim') {
      var seen = {};
      S.resolveRound(G).frames.forEach(function (f) {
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
        var h = S.hero(G, b.heroId);
        svg += beamSvg(px(h.q, h.r), b.cells, 'live');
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
        var left = S.turnsLeft(G, h);
        svg += '<circle cx="' + (c.x - .38) + '" cy="' + (c.y + .4) + '" r=".24" fill="' + (left ? '#ffd35a' : '#555b70') + '" pointer-events="none"/>' +
          '<text class="badge-t" x="' + (c.x - .38) + '" y="' + (c.y + .4) + '">' + left + '</text>';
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
        var left = S.turnsLeft(G, h), pips = '';
        for (var i = 0; i < h.turns; i++) pips += i < left ? '&#9679;' : '&#9675;';
        sub = '<span class="pips">' + pips + '</span> turns';
      } else sub = h.turns + ' turn' + (h.turns > 1 ? 's' : '') + '/round';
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
    var canRot = !over && G.phase !== 'playing' && sel && S.hero(G, sel) && S.hero(G, sel).placed && S.hero(G, sel).alive;
    $('cw').disabled = $('ccw').disabled = !canRot;
  }

  function say(html) { msg = html; $('msg').innerHTML = html; }
  function shake() { var b = $('board'); b.classList.remove('shake'); void b.getBoundingClientRect(); b.classList.add('shake'); }

  /* ---------- input ---------- */
  function rotate(delta) {
    if (!sel) return;
    var h = S.hero(G, sel);
    if (!S.rotate(G, sel, delta)) { say('<b>' + h.name + '</b> has no turns left this round.'); shake(); }
    else if (G.phase === 'aim') say('<b>' + h.name + '</b>: ' + S.turnsLeft(G, h) + ' turn(s) left.');
    render();
  }

  function onCell(q, r) {
    if (G.phase === 'playing' || G.phase === 'won' || G.phase === 'lost') return;
    var here = S.heroAt(G, q, r), cur = sel && S.hero(G, sel);
    if (here) {
      if (sel === here.id) {
        // second tap on the selected hero spins it a notch; past the budget it snaps back
        if (!S.rotate(G, here.id, 1)) { S.setFacing(G, here.id, here.facing0); say('<b>' + here.name + '</b> back to start facing.'); }
        else if (G.phase === 'aim') say('<b>' + here.name + '</b>: ' + S.turnsLeft(G, here) + ' turn(s) left.');
      } else { sel = here.id; say(G.phase === 'setup' ? 'Tap the hero again to turn it, or tap a free back-row hex to move it.' : 'Tap a neighbouring hex, or the hero, to aim.'); }
      return render();
    }
    if (G.phase === 'setup' && cur && S.place(G, cur.id, q, r)) {
      var next = G.heroes.filter(function (h) { return !h.placed; })[0];
      if (next) { sel = next.id; say('Place <b>' + next.name + '</b>.'); }
      else say('Tap a hero to turn it, then <b>Begin</b>.');
      return render();
    }
    if (G.phase === 'aim' && cur && cur.alive) {
      var d = S.dirBetween(cur, { q: q, r: r });
      if (d >= 0) {
        if (S.setFacing(G, cur.id, d)) say('<b>' + cur.name + '</b>: ' + S.turnsLeft(G, cur) + ' turn(s) left.');
        else { say('<b>' + cur.name + '</b> can only turn ' + cur.turns + ' time(s) a round.'); shake(); }
        return render();
      }
    }
    render();
  }

  $('board').addEventListener('click', function (e) {
    var t = e.target.closest('[data-q]');
    if (t) onCell(+t.getAttribute('data-q'), +t.getAttribute('data-r'));
  });
  $('cards').addEventListener('click', function (e) {
    var t = e.target.closest('[data-hero]');
    if (!t || G.phase === 'playing') return;
    sel = t.getAttribute('data-hero');
    var h = S.hero(G, sel);
    if (G.phase === 'setup' && !h.placed) say('Place <b>' + h.name + '</b> on a highlighted hex.');
    render();
  });
  $('cw').addEventListener('click', function () { rotate(1); });
  $('ccw').addEventListener('click', function () { rotate(-1); });
  $('restart').addEventListener('click', newRun);
  $('main').addEventListener('click', function () {
    if (G.phase === 'setup') { if (S.start(G)) { say(aimHint()); render(); } }
    else if (G.phase === 'aim') fire();
    else if (G.phase === 'won' || G.phase === 'lost') newRun();
  });

  function aimHint() {
    return 'Round ' + G.round + ': re-aim with the turns shown on each hero, then <b>Fire</b>. Rings mark crossings.';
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
    G.phase = 'playing'; sel = null; say('Firing…'); render();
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
    G = after; anim = null; fx = fxs;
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
