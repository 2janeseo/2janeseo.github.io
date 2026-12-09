/* 직접 예매 vs 매크로 (#frame-20 = Figma Frame 22~28 을 한 장면으로)
   왼쪽: 사용자가 직접 예매 (예매하기 → 대기열 → 회차 선택 → 보안문자 → 좌석 → 결제 → 완료)
   실제 예매 사이트처럼 보안문자는 좌석 선택 바로 직전에 나온다.
   단계 번호: 0 예매하기 · 1 대기열 · 6 회차 선택 · 2 보안문자 · 3 좌석 · 4 결제 · 5 완료
   오른쪽: 예매하기를 누르는 순간 매크로가 같은 시간 동안 티켓을 쓸어 담는다.
   완료하면 결과 화면: "당신이 ○ 동안 단 한 장을 예매하는 사이, 매크로는 ○장" */
(function () {
  'use strict';

  var scene = document.querySelector('.ticket-scene');
  if (!scene) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 설정 ----------
  var MACRO_PER_SEC = 80 / 60;     // 매크로 속도 (1분에 80장)
  var MACRO_CAP = 240;             // 매크로 최대 (계정 120개 × 2)
  var QUEUE_MS = 3500;             // 대기열 시간
  var CAPTCHA = 'K7RQX';
  var STEAL_MS = 1400;             // 좌석 단계에서 매크로가 좌석을 하나 가져가는 간격
  var IDLE_HINT_MS = 5000;         // 이만큼 아무것도 안 하면 다음에 누를 곳이 깜빡임
  var ROUNDS = ['2026.07.24(금) 19:30', '2026.07.25(토) 18:30', '2026.07.26(일) 18:00'];
  var DATE_DOT = [[1053.2, 626.965], [1084, 626.965], [899, 652.6]];
  var NAVY = '#364E7B', MINT = '#3FC6E2', PINK = '#E58BC4', RED = '#E5546B';

  function $(s) { return scene.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(scene.querySelectorAll(s)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hms(sec) { sec = Math.floor(sec); return pad(Math.floor(sec / 3600)) + ':' + pad(Math.floor(sec / 60) % 60) + ':' + pad(sec % 60); }
  function human(sec) {
    sec = Math.max(1, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m ? (m + '분' + (s ? ' ' + s + '초' : '')) : s + '초';
  }

  var steps = $$('.tk-step'), timer = $('.tk-timer'), input = scene.querySelector('.tk-cap-input');
  var hint = $('.tk-hint'), toast = $('.tk-toast'), result = $('.tk-result');
  var instr = $('.tk-instr'), auto = $('.tk-auto');
  var seats = $$('.tk-seat');
  seats.forEach(function (s) { s.setAttribute('data-orig', s.getAttribute('data-state')); });

  // 좌석 이름 (구역·열·번) 계산
  (function () {
    var zones = { A: [], B: [], C: [] };
    seats.forEach(function (s) {
      var x = +s.getAttribute('x'); var z = x < 560 ? 'A' : x < 735 ? 'B' : 'C';
      s.setAttribute('data-zone', z); zones[z].push(s);
    });
    Object.keys(zones).forEach(function (z) {
      var xs = zones[z].map(function (s) { return +s.getAttribute('x'); }), ys = zones[z].map(function (s) { return +s.getAttribute('y'); });
      var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
      zones[z].forEach(function (s) {
        s.setAttribute('data-name', z + '구역 ' + (Math.round((+s.getAttribute('y') - y0) / 15.4) + 1) + '열 ' + (Math.round((+s.getAttribute('x') - x0) / 15.4) + 1) + '번');
      });
    });
  })();

  // ---------- 매크로 터미널 ----------
  var term = $('.tk-term'), count = $('.tk-count');
  var LINES = 18, lineEls = [];
  for (var i = 0; i < LINES; i++) {
    var t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', '1192.8'); t.setAttribute('y', (416.2 + 20.9 * i + 12.4).toFixed(1));
    t.setAttribute('font-family', "'IBM Plex Mono', Menlo, Consolas, monospace"); t.setAttribute('font-size', '12.1'); t.setAttribute('font-weight', '500');
    term.appendChild(t); lineEls.push(t);
  }
  var INTRO = [['$ python macro_bot.py', '#8B93A7'], ['> 계정 120개 로그인 완료', '#5BE49B'], ['> 동시 접속 세션 대기', '#5BE49B'],
               ['> 오픈 시각 동기화 00:00:00', '#5BE49B'], ['> 보안문자 자동 인식 · 좌석 자동 선택', '#5BE49B'], ['[00:00:00] 대기 중...', '#E7C86E']];
  var log = [];
  var SEAT_SEQ = [4, 7, 10, 13, 2, 5, 8, 11, 14, 3, 6, 9, 12, 1];
  function macroSeat(n) { return 'R석 ' + (Math.floor(n / 4) + 1) + '열 ' + SEAT_SEQ[n % SEAT_SEQ.length] + '번'; }
  function renderLog() {
    var start = Math.max(0, log.length - LINES);
    for (var i = 0; i < LINES; i++) {
      var l = log[start + i];
      lineEls[i].textContent = l ? l[0] : '';
      if (l) lineEls[i].setAttribute('fill', l[1]);
    }
  }

  // ---------- 상태 ----------
  var S;   // 현재 상태
  function fresh() {
    return { phase: 'idle', step: 0, round: 0, t0: 0, tEnd: 0, macro: 0, cap: '', seat: null, opt: -1, agree: false,
             lastAct: performance.now(), lastSteal: 0, autoMode: false, resultT: 0, raf: 0 };
  }

  function showStep(k) {
    S.step = k;
    steps.forEach(function (g) {
      var on = +g.getAttribute('data-step') === k;
      g.setAttribute('display', on ? 'inline' : 'none');
      if (on) { g.style.opacity = '0'; requestAnimationFrame(function () { g.style.opacity = '1'; }); }
    });
    timer.setAttribute('display', k >= 1 && k <= 4 ? 'inline' : 'none');
    input.style.display = k === 2 ? 'block' : 'none';
    $$('.tk-hit').forEach(function (h) {
      var st = h.getAttribute('data-step');
      if (st !== null) h.setAttribute('data-off', +st === k && S.phase !== 'result' ? '0' : '1');
    });
    if (k === 2) setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) {} }, 60);
    S.lastAct = performance.now(); setHint(null);
  }

  // ---------- 6: 회차 선택 (대기열 다음) ----------
  function setRound(k) {   // k = -1 이면 아무것도 고르지 않은 상태
    S.round = k;
    $$('.tk-round').forEach(function (r) {
      var on = +r.getAttribute('data-round') === k;
      r.setAttribute('fill', on ? '#EAF8FB' : 'none'); r.setAttribute('stroke', on ? MINT : NAVY);
      r.setAttribute('stroke-opacity', on ? '1' : '0.25'); r.setAttribute('stroke-width', on ? '1.65' : '1.1');
    });
    var dot = $('.tk-date-dot');
    dot.setAttribute('opacity', k >= 0 ? '1' : '0');
    if (k >= 0) { dot.setAttribute('cx', DATE_DOT[k][0]); dot.setAttribute('cy', DATE_DOT[k][1]); }
    $$('.tk-date').forEach(function (d, i) { d.setAttribute('fill', i === k ? '#FFF0E6' : NAVY); });
    $('.tk-round-go').setAttribute('fill-opacity', k >= 0 ? '1' : '0.4');
    if (k >= 0) { $('.tk-pay-date').textContent = ROUNDS[k]; $('.tk-done-date').textContent = ROUNDS[k]; }
  }

  // ---------- 시작 ----------
  function start() {
    if (S.phase !== 'idle') return;
    S.phase = 'run'; S.t0 = performance.now();
    log.push(['> 대기열 우회 · 즉시 입장', '#C9962E'], ['> 보안문자 자동 입력 완료', '#E7C86E']);
    renderLog();
    showStep(1);
    kick();
  }
  function elapsed(now) { return ((S.tEnd || now) - S.t0) / 1000; }

  // ---------- 2: 보안문자 ----------
  function setCap(v) {
    S.cap = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    input.value = S.cap;
    var t = $('.tk-cap-text'); t.textContent = S.cap;
    var w = 0; try { w = S.cap ? t.getComputedTextLength() : 0; } catch (e) {}
    $('.tk-caret').setAttribute('x', (610.6 + w + 2).toFixed(1));
    var ok = S.cap.length === 5, b = $('.tk-cap-btn');
    b.setAttribute('fill', ok ? MINT : NAVY); b.setAttribute('fill-opacity', ok ? '1' : '0.35');
  }
  function submitCap() {
    if (S.cap.length < 5) { shake($('.tk-cap-box')); return; }
    if (S.cap === CAPTCHA) goSeats();
    else { shake($('.tk-cap-box')); setCap(''); }
  }
  function shake(node) {
    var start = performance.now();
    (function step(now) {
      var t = (now - start) / 400;
      node.setAttribute('transform', t < 1 ? 'translate(' + (Math.sin(t * 25) * 6 * (1 - t)).toFixed(2) + ' 0)' : '');
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }
  // ----- 보안문자 입력 -----
  // 컴퓨터: 자판 위치(e.code)로 받는다 → 한글 모드여도 K 자리를 누르면 K 가 입력된다.
  // 휴대폰: 입력칸에 직접 입력. 한글이 들어오면 같은 자판 위치의 영문으로 바꾼다.
  var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (!touch) input.readOnly = true;   // 컴퓨터에서는 한글 조합이 끼어들지 않게
  var JAMO = { 'ㅂ':'Q','ㅈ':'W','ㄷ':'E','ㄱ':'R','ㅅ':'T','ㅛ':'Y','ㅕ':'U','ㅑ':'I','ㅐ':'O','ㅔ':'P','ㅁ':'A','ㄴ':'S','ㅇ':'D','ㄹ':'F','ㅎ':'G',
    'ㅗ':'H','ㅓ':'J','ㅏ':'K','ㅣ':'L','ㅋ':'Z','ㅌ':'X','ㅊ':'C','ㅍ':'V','ㅠ':'B','ㅜ':'N','ㅡ':'M','ㅃ':'Q','ㅉ':'W','ㄸ':'E','ㄲ':'R','ㅆ':'T','ㅒ':'O','ㅖ':'P',
    'ㅘ':'HK','ㅙ':'HO','ㅚ':'HL','ㅝ':'NJ','ㅞ':'NP','ㅟ':'NL','ㅢ':'ML','ㄳ':'RT','ㄵ':'SW','ㄶ':'SG','ㄺ':'FR','ㄻ':'FA','ㄼ':'FQ','ㄽ':'FT','ㄾ':'FX','ㄿ':'FV','ㅀ':'FG','ㅄ':'QT' };
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
  function toLatin(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str[i], c = ch.charCodeAt(0);
      if (c >= 0xAC00 && c <= 0xD7A3) {   // 완성된 한글 글자 → 자모로 나눔
        var n = c - 0xAC00, j = [CHO[Math.floor(n / 588)], JUNG[Math.floor(n % 588 / 28)], JONG[n % 28]];
        j.forEach(function (x) { if (x && x !== ' ') out += JAMO[x] || ''; });
      } else if (JAMO[ch]) out += JAMO[ch];
      else out += ch;
    }
    return out;
  }
  input.addEventListener('input', function () { if (touch) { setCap(toLatin(input.value)); act(); } });
  window.addEventListener('keydown', function (e) {
    if (!S || S.phase !== 'run' || S.step !== 2 || !visible || S.autoMode) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target;
    if (t && t !== input && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    var m = /^Key([A-Z])$/.exec(e.code || '') || /^(?:Digit|Numpad)([0-9])$/.exec(e.code || '');
    if (m) { e.preventDefault(); setCap(S.cap + m[1]); act(); }
    else if (e.key === 'Backspace') { e.preventDefault(); setCap(S.cap.slice(0, -1)); act(); }
    else if (e.key === 'Enter') { e.preventDefault(); submitCap(); }
  });
  // 입력칸을 누르면 (휴대폰) 키보드가 뜨도록 포커스
  input.addEventListener('click', function () { try { input.focus(); } catch (e) {} });

  function goSeats() { showStep(3); S.lastSteal = performance.now(); }
  function goCaptcha() { setCap(''); showStep(2); }

  // ---------- 3: 좌석 ----------
  function seatState(s, st) {
    s.setAttribute('data-state', st);
    if (st === 'sold') { s.setAttribute('fill', NAVY); s.setAttribute('fill-opacity', '0.16'); }
    else if (st === 'open') { s.setAttribute('fill', '#7E8FD8'); s.removeAttribute('fill-opacity'); }
    else if (st === 'mine') { s.setAttribute('fill', PINK); s.removeAttribute('fill-opacity'); }
  }
  function pickSeat(s) {
    if (S.step !== 3) return;
    act();
    var st = s.getAttribute('data-state');
    if (st === 'sold') { showToast(s); return; }
    if (S.seat && S.seat !== s) seatState(S.seat, 'open');
    S.seat = s; seatState(s, 'mine');
    $('.tk-seat-label').textContent = s.getAttribute('data-name');
    seatBtn();
  }
  function seatBtn() { $('.tk-seat-btn').setAttribute('fill-opacity', S.seat ? '1' : '0.4'); }
  var toastTimer = 0;
  function showToast(s) {
    var x = Math.max(400, Math.min(900, +s.getAttribute('x') - 110)), y = Math.max(560, +s.getAttribute('y') - 44);
    toast.setAttribute('transform', 'translate(' + (x - 520) + ' ' + (y - 592) + ')');
    toast.style.opacity = '1'; clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.style.opacity = '0'; }, 1300);
  }
  function stealSeat(now) {   // 매크로가 좌석을 하나 가져감
    var open = seats.filter(function (s) { return s.getAttribute('data-state') === 'open'; });
    if (open.length <= 3) return;
    var s = open[Math.floor(Math.random() * open.length)];
    s.setAttribute('fill', RED); s.removeAttribute('fill-opacity'); s.setAttribute('data-state', 'taking');
    setTimeout(function () { if (s.getAttribute('data-state') === 'taking') seatState(s, 'sold'); }, 350);
  }
  seats.forEach(function (s) { s.addEventListener('click', function () { pickSeat(s); }); });

  // ---------- 4: 결제 ----------
  function setOpt(k) {
    S.opt = k;
    $$('.tk-opt').forEach(function (r) {
      var on = +r.getAttribute('data-opt') === k;
      r.setAttribute('fill', on ? '#EAF8FB' : 'none'); r.setAttribute('stroke', on ? MINT : NAVY); r.setAttribute('stroke-opacity', on ? '1' : '0.25');
    });
    $$('.tk-opt-dot').forEach(function (c) {
      var on = +c.getAttribute('data-opt') === k;
      c.setAttribute('fill', on ? MINT : 'none'); c.setAttribute('r', on ? '7.7' : '6.875');
      c.setAttribute('stroke', on ? 'none' : NAVY); c.setAttribute('stroke-opacity', '0.35'); c.setAttribute('stroke-width', '1.65');
    });
    payBtn();
  }
  function setAgree(on) {
    S.agree = on;
    var b = $('.tk-agree-box');
    b.setAttribute('fill', on ? MINT : 'none'); b.setAttribute('stroke', on ? 'none' : NAVY); b.setAttribute('stroke-opacity', '0.35'); b.setAttribute('stroke-width', '1.5');
    $('.tk-agree-check').setAttribute('opacity', on ? '1' : '0');
    payBtn();
  }
  function payBtn() { $('.tk-pay-btn').setAttribute('fill-opacity', S.opt >= 0 && S.agree ? '1' : '0.4'); }
  function pay() {
    if (S.opt < 0 || !S.agree) { shake($('.tk-pay-btn')); return; }
    finish();
  }

  // ---------- 5: 완료 → 결과 ----------
  function finish() {
    var now = performance.now();
    S.tEnd = now;
    var sec = elapsed(now);
    $('.tk-done-time').textContent = hms(sec) + ' 소요 · 1장 확보';
    $('.tk-done-seat').textContent = (S.seat ? S.seat.getAttribute('data-name') : '') + ' · R석';
    log.push(['[' + hms(sec) + '] 완료 · ' + S.macro + '장 확보', '#E7C86E']); renderLog();
    showStep(5);
    setTimeout(function () { if (S.phase === 'run') showResult(sec); }, reduce ? 300 : 2200);
  }
  var piles, shards, shardC = [];
  function showResult(sec) {
    closePop();                                            // 예매가 끝나면 창을 닫고 결과는 장면에서
    S.phase = 'result'; S.resultT = performance.now(); S.resultSec = sec;
    $('.tk-res-line .l1').textContent = '당신이 ' + human(sec) + ' 동안';
    result.setAttribute('display', 'inline'); result.style.opacity = '0';
    // 조각마다 제자리에서 돌 수 있게 중심점을 구해 둔다 (보이는 상태에서만 크기를 잴 수 있음)
    shardC = shards.map(function (s) { s.removeAttribute('transform'); try { var bb = s.getBBox(); return [(bb.x + bb.width / 2).toFixed(1), (bb.y + bb.height / 2).toFixed(1)]; } catch (e) { return [0, 0]; } });
    addGlow();
    requestAnimationFrame(function () { result.style.opacity = '1'; });
    instr.style.opacity = '0'; auto.style.opacity = '0';
    input.style.display = 'none';
    $$('.tk-hit').forEach(function (h) { if (!h.closest('.tk-again')) h.setAttribute('data-off', '1'); });
    setHint(null); kick();
  }
  // ---------- 결과 티켓 빛 (조각 뒤 은은한 빛무리 + 반짝이는 가루) ----------
  var SVGNS = 'http://www.w3.org/2000/svg', glowDone = false, halos = [];
  function el(tag, attrs, parent) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function addGlow() {
    if (glowDone) return; glowDone = true;
    var svg = result.ownerSVGElement, defs = svg.querySelector('defs') || el('defs', {}, svg), grads = {};
    function grad(color) {
      if (grads[color]) return grads[color];
      var id = 'tk-glow-' + color.slice(1), g = el('radialGradient', { id: id }, defs);
      el('stop', { offset: '0', 'stop-color': color, 'stop-opacity': '.9' }, g);
      el('stop', { offset: '.4', 'stop-color': color, 'stop-opacity': '.45' }, g);
      el('stop', { offset: '1', 'stop-color': color, 'stop-opacity': '0' }, g);
      return (grads[color] = 'url(#' + id + ')');
    }
    piles.concat(shards).forEach(function (t, i) {
      var shape = t.querySelector('path'); if (!shape) return;
      var color = shape.getAttribute('fill') || '#7EA0DF', bb;
      try { bb = shape.getBBox(); } catch (e) { return; }
      var r = Math.max(bb.width, bb.height) * 1.1;
      // 티켓 뒤 빛무리, 가장자리 밝은 테두리
      halos.push([el('ellipse', { cx: bb.x + bb.width / 2, cy: bb.y + bb.height / 2, rx: r, ry: r * 0.8, fill: grad(color), 'class': 'tk-halo' }), i]);
      t.insertBefore(halos[halos.length - 1][0], t.firstChild);
      shape.setAttribute('stroke', '#FFFFFF'); shape.setAttribute('stroke-opacity', '.55'); shape.setAttribute('stroke-width', '1.2');
      var o = +(t.getAttribute('opacity') || 1); t.setAttribute('opacity', Math.min(1, o * 1.7).toFixed(2));
    });
    // 반짝이는 가루
    var card = result.querySelector('rect'), cx = +card.getAttribute('x'), cy = +card.getAttribute('y');
    var cw = +card.getAttribute('width'), ch = +card.getAttribute('height');
    var dust = el('g', { 'class': 'tk-dust' }), r = rnd(7);
    for (var i = 0; i < 70; i++) {
      var x = cx + cw * (0.42 + r() * 0.56), y = cy + ch * (0.04 + r() * 0.94), big = r() < 0.12;
      var c = el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (big ? 2.6 : 0.6 + r() * 1.4).toFixed(1),
        fill: r() < 0.6 ? '#FFFFFF' : '#9FE3F5' }, dust);
      c.style.animationDelay = (-r() * 4).toFixed(2) + 's';
      c.style.animationDuration = (1.6 + r() * 2.8).toFixed(2) + 's';
      if (big) c.setAttribute('class', 'big');
    }
    card.parentNode.insertBefore(dust, card.nextSibling);
    // 티켓 더미 쪽 바닥 빛
    var floor = el('ellipse', { cx: cx + cw * 0.78, cy: cy + ch * 0.97, rx: cw * 0.3, ry: ch * 0.22, fill: grad('#3FC6E2'), 'class': 'tk-floor' });
    card.parentNode.insertBefore(floor, dust);
  }
  function rnd(seed) { return function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }; }

  function drawResult(now) {
    var t = (now - S.resultT) / 1000;
    var k = Math.min(1, t / 1.1), e = 1 - Math.pow(1 - k, 3);
    $('.tk-res-num').textContent = Math.round(S.macro * e) + '장';
    piles.forEach(function (p, i) {   // 티켓 더미가 위에서 떨어져 쌓임
      var d = Math.min(1, Math.max(0, (t - 0.25 - i * 0.04) / 0.5)), ee = d * d;
      p.setAttribute('transform', 'translate(0 ' + (-260 * (1 - ee)).toFixed(1) + ')');
      p.setAttribute('opacity', (0.95 * Math.min(1, d * 3)).toFixed(3));
    });
    shards.forEach(function (s, i) {   // 흩날리는 티켓 조각: 바람에 날리듯 좌우로 흔들리고 빙글 돈다
      var c = shardC[i], a = t * 1.3 + i * 1.7, b = t * 0.9 + i * 2.3;
      var dx = Math.sin(a) * 26 + Math.sin(b * 2.1) * 8;
      var dy = Math.cos(a * 0.8) * 16 + Math.sin(b * 1.4) * 6 - (1 - Math.min(1, t)) * 60;
      var rot = Math.sin(a * 1.1 + i) * 28;
      s.setAttribute('transform', 'translate(' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ') rotate(' + rot.toFixed(1) + ' ' + c[0] + ' ' + c[1] + ')');
    });
    halos.forEach(function (h) { h[0].setAttribute('opacity', (0.55 + 0.45 * Math.sin(t * 2.2 + h[1] * 1.3)).toFixed(2)); });
    return t < 3;   // 쌓이는 동안은 계속, 그 뒤로는 화면에 보이는 동안 계속 흩날림 (다음 장면으로 넘어가면 멈춤)
  }

  // ---------- 안내 깜빡임 ----------
  function setHint(target, pad) {
    if (!target) { hint.classList.remove('on'); return; }
    pad = pad || 5;
    var x = +target.getAttribute('x'), y = +target.getAttribute('y'), w = +target.getAttribute('width'), h = +target.getAttribute('height');
    hint.setAttribute('x', x - pad); hint.setAttribute('y', y - pad); hint.setAttribute('width', w + pad * 2); hint.setAttribute('height', h + pad * 2);
    hint.setAttribute('rx', Math.min(12, (h + pad * 2) / 2));
    hint.classList.add('on');
  }
  function hintTarget() {
    if (S.phase === 'idle') return $('.h-start');
    if (S.step === 2) return S.cap.length < 5 ? $('.tk-cap-box') : $('.h-cap-btn');
    if (S.step === 6) return S.round < 0 ? $('.h-date') : $('.h-round-go');
    if (S.step === 3) return S.seat ? $('.h-seat-btn') : seats.filter(function (s) { return s.getAttribute('data-state') === 'open'; })[0];
    if (S.step === 4) return S.opt < 0 ? $('.h-opt') : !S.agree ? $('.h-agree') : $('.h-pay');
    return null;
  }
  function act() { S.lastAct = performance.now(); setHint(null); }

  // ---------- 매 프레임 ----------
  function loop(now) {
    S.raf = 0;
    var busy = false;
    if (S.phase === 'run') {
      var sec = elapsed(now);
      timer.textContent = hms(sec);
      if (!S.tEnd) {
        var target = Math.min(MACRO_CAP, Math.floor(sec * MACRO_PER_SEC));
        while (S.macro < target) {
          var n = S.macro++, ts = Math.max(1, Math.round((n + 1) / MACRO_PER_SEC));
          log.push(['[' + hms(ts) + '] ' + macroSeat(n) + ' 확보 ✓', '#5BE49B']);
        }
        renderLog();
        count.textContent = S.macro + '장';
        if (S.step === 1) {   // 대기열
          var q = Math.min(1, (now - S.t0) / QUEUE_MS), e = 1 - Math.pow(1 - q, 2), left = Math.round(38204 * (1 - e));
          $('.tk-queue').textContent = left >= 10000 ? Math.floor(left / 10000) + ',' + ('000' + left % 10000).slice(-4) : left.toLocaleString('en-US');
          $('.tk-qbar').setAttribute('width', (329 * e).toFixed(1));
          if (q >= 1) showStep(6);
        }
        if (S.step === 3 && now - S.lastSteal > STEAL_MS) { S.lastSteal = now; stealSeat(now); }
      }
      busy = true;
    }
    if (S.phase === 'result') busy = drawResult(now) || busy;
    // 안내 깜빡임
    if (!S.autoMode && (S.phase === 'idle' || S.phase === 'run') && now - S.lastAct > IDLE_HINT_MS && visible) {
      var tg = hintTarget(); if (tg && !hint.classList.contains('on')) setHint(tg, tg.classList.contains('tk-seat') ? 4 : 5);
    }
    if (busy || visible) S.raf = requestAnimationFrame(loop);
  }
  function kick() { if (!S.raf) S.raf = requestAnimationFrame(loop); }

  // ---------- 자동으로 보기 ----------
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function runAuto() {
    if (S.autoMode || S.phase === 'result') return;
    S.autoMode = true; setHint(null);
    var my = S;
    var go = Promise.resolve();
    if (S.phase === 'idle') go = wait(400).then(start);
    go.then(function waitQueue() { return S.step === 1 ? wait(200).then(waitQueue) : null; })
      .then(function () { return wait(600); })
      .then(function () { if (my === S && S.step === 6) setRound(1); return wait(700); })
      .then(function () { if (my === S && S.step === 6) goCaptcha(); return null; })
      .then(function () { return S.step === 2 ? CAPTCHA.split('').reduce(function (p, ch, i) { return p.then(function () { return wait(i ? 260 : 600); }).then(function () { if (my === S) setCap(S.cap + ch); }); }, Promise.resolve()).then(function () { return wait(500); }).then(function () { if (my === S && S.step === 2) submitCap(); }) : null; })
      .then(function () { return wait(1400); })
      .then(function () { if (my !== S || S.step !== 3) return; var open = seats.filter(function (s) { return s.getAttribute('data-state') === 'open'; }); pickSeat(open[Math.floor(open.length / 2)]); return wait(800); })
      .then(function () { if (my === S && S.step === 3 && S.seat) { $('.tk-pay-seat').textContent = S.seat.getAttribute('data-name') + ' · R석'; showStep(4); } return wait(900); })
      .then(function () { if (my === S && S.step === 4) setOpt(0); return wait(700); })
      .then(function () { if (my === S && S.step === 4) setAgree(true); return wait(700); })
      .then(function () { if (my === S && S.step === 4) pay(); });
  }


  // ---------- 예매 창 (팝업) ----------
  // 예매는 화면 가운데 뜬 새 창에서 한다. 장면의 그림을 그대로 옮겨 와서 예매 창과 매크로 창 부분만 크게 보여 준다.
  var CROP = { x: 352, y: 332, w: 1212, h: 626 };          // 예매 창 + 매크로 창 (SVG 좌표)
  var layers = Array.prototype.filter.call(scene.children, function (c) { return c.tagName.toLowerCase() === 'svg' && !c.classList.contains('hole-art'); });   // 그림 + 움직이는 층 (타공 그림은 장면에 남김)
  var pop = null, popOpen = false;
  function buildPop() {
    pop = document.createElement('div');
    pop.className = 'tk-pop';
    pop.innerHTML =
      '<div class="tk-pop-win" role="dialog" aria-modal="true" aria-label="TIXX 예매 창">' +
        '<div class="tk-pop-bar"><button class="tk-pop-x win-close" type="button" aria-label="예매 창 닫기"></button><i></i><i></i><span>TIXX · 2026 WORLD TOUR CONCERT 예매</span>' +
          '</div>' +
        '<div class="tk-pop-view"><div class="tk-pop-inner"></div></div>' +
      '</div>';
    scene.appendChild(pop);
    pop.addEventListener('click', function (e) { if (e.target === pop) closePop(); });
    pop.querySelector('.tk-pop-x').addEventListener('click', function () { closePop(); });
    pop.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
    pop.addEventListener('touchmove', function (e) { if (e.target === pop) e.preventDefault(); }, { passive: false });
  }
  // 창 안에서는 종이 바탕(주황색 티켓)을 감춰서 흰 웹 화면처럼 보이게
  var papers = null;
  function paper(on) {
    // 팝업 안에서는 종이 바탕과 무늬를 모두 숨겨 흰 화면으로 보이게 함 (모든 층에서 찾음)
    if (!papers) papers = layers.reduce(function (a, l) {
      return a.concat(Array.prototype.filter.call(l.querySelectorAll('rect'), function (r) { return +r.getAttribute('width') === 1334; }));
    }, []);
    papers.forEach(function (r) { r.style.display = on ? '' : 'none'; });
  }
  function fitPop() {
    var vw = window.innerWidth, vh = window.innerHeight, bar = 40;
    var k = Math.min(vw * 0.94 / CROP.w, (vh * 0.92 - bar) / CROP.h);
    var view = pop.querySelector('.tk-pop-view'), inner = pop.querySelector('.tk-pop-inner');
    view.style.width = (CROP.w * k) + 'px'; view.style.height = (CROP.h * k) + 'px';
    inner.style.width = (1920 * k) + 'px'; inner.style.height = (1080 * k) + 'px';
    inner.style.left = (-CROP.x * k) + 'px'; inner.style.top = (-CROP.y * k) + 'px';
  }
  function openPop() {
    if (popOpen || !layers.length) return;
    if (!pop) buildPop();
    popOpen = true;
    scene.style.height = scene.getBoundingClientRect().height + 'px';     // 그림이 빠져도 장면 높이 유지
    scene.scrollIntoView({ block: 'center', inline: 'nearest' }); window.scrollTo(0, window.scrollY);
    var inner = pop.querySelector('.tk-pop-inner');
    layers.forEach(function (l) { inner.appendChild(l); }); inner.appendChild(input);
    paper(false);
    fitPop(); pop.classList.add('is-on');
    window.addEventListener('resize', fitPop);
    document.addEventListener('keydown', onPopKey);
    var win = pop.querySelector('.tk-pop-win');
    if (!reduce && win.animate) {
      win.animate([{ transform: 'scale(.9) translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
      pop.animate([{ backgroundColor: 'rgba(14,18,30,0)' }, { backgroundColor: 'rgba(14,18,30,.6)' }], { duration: 300 });
    }
  }
  function closePop() {
    if (!popOpen) return;
    popOpen = false;
    window.removeEventListener('resize', fitPop);
    document.removeEventListener('keydown', onPopKey);
    pop.classList.remove('is-on');
    layers.slice().reverse().forEach(function (l) { scene.insertBefore(l, scene.firstChild); }); scene.appendChild(input);
    scene.style.height = '';
    paper(true);
  }
  function onPopKey(e) { if (e.key === 'Escape') closePop(); }

  // ---------- 클릭 연결 ----------
  scene.addEventListener('click', function (e) {
    var h = e.target.closest('.tk-hit, .tk-auto, .tk-again');
    if (!h || !scene.contains(h)) return;
    if (h.closest('.tk-auto')) { openPop(); runAuto(); return; }
    if (h.closest('.tk-again')) { reset(); return; }
    if (!popOpen && S.phase !== 'result') {               // 장면에서 누르면 먼저 예매 창이 뜬다
      openPop();
      if (h.classList.contains('h-start') && !S.autoMode) { act(); start(); }
      return;
    }
    if (S.autoMode) return;
    act();
    var c = h.classList;
    if (c.contains('h-round') || c.contains('h-date')) { if (S.step === 6) setRound(+h.getAttribute('data-round')); }
    else if (c.contains('h-round-go')) { if (S.step === 6) { if (S.round >= 0) goCaptcha(); else { shake($('.tk-round-go')); setHint($('.h-date'), 4); } } }
    else if (c.contains('h-start')) start();
    else if (c.contains('h-cap-btn')) submitCap();
    else if (c.contains('h-cap-refresh')) { setCap(''); try { input.focus({ preventScroll: true }); } catch (err) {} }
    else if (c.contains('h-seat-btn')) { if (S.seat) { $('.tk-pay-seat').textContent = S.seat.getAttribute('data-name') + ' · R석'; showStep(4); } else shake($('.tk-seat-btn')); }
    else if (c.contains('h-opt')) setOpt(+h.getAttribute('data-opt'));
    else if (c.contains('h-agree')) setAgree(!S.agree);
    else if (c.contains('h-pay')) pay();
  });
  scene.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.tk-auto, .tk-again')) { e.preventDefault(); e.target.closest('.tk-auto') ? runAuto() : reset(); }
  });

  // ---------- 처음 상태 / 다시 해보기 ----------
  function reset() {
    if (S && S.raf) cancelAnimationFrame(S.raf);
    S = fresh();
    log = INTRO.slice(); renderLog(); count.textContent = '0장';
    timer.textContent = '00:00:00';
    $('.tk-queue').textContent = '3,8204'; $('.tk-qbar').setAttribute('width', '0');
    setCap('');
    seats.forEach(function (s) { seatState(s, s.getAttribute('data-orig')); });
    var mine = seats.filter(function (s) { return s.getAttribute('fill') === PINK; });
    seats.forEach(function (s) { if (s.getAttribute('data-orig') === 'open') seatState(s, 'open'); });
    $('.tk-seat-label').textContent = '좌석을 선택해 주세요'; seatBtn();
    setOpt(-1); setAgree(false); setRound(-1);
    result.setAttribute('display', 'none'); result.style.opacity = '0';
    instr.style.opacity = '1'; auto.style.opacity = '1';
    piles = $$('.tk-pile'); shards = $$('.tk-shard');
    shards.forEach(function (s) { s.removeAttribute('transform'); });
    showStep(0);
    kick();
  }
  var visible = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) { S.lastAct = performance.now(); kick(); } }).observe(scene);
  } else visible = true;
  reset();
})();
