/* Figma Frame 41 (#frame-38): 비공식 거래가 늘어났을 때 우려점
   카드 3장이 차례로 올라오고, 숫자(84.0 / 50.9 / 19.5)가 0 에서 올라가며 아래 막대가 그만큼 차오른다.
   카드가 다 올라온 뒤에는 아이콘이 계속 움직인다:
     카드 1: 송금 화살표가 '?' 쪽으로 밀려 나가고 '?' 상자가 깜빡임 (돈만 보내고 못 받음)
     카드 2: 신분증의 '?'가 깜빡임 (판매자 신원 불명)
     카드 3: 가격표가 흔들리고 오르는 화살표가 위로 솟음 (웃돈)
   위로 스크롤해서 장면을 벗어나면 처음 상태로 돌아가고, 다시 들어오면 다시 재생된다. */
(function () {
  'use strict';

  var CARD_GAP = 220;   // 카드 사이 시작 간격 (ms)
  var RISE_MS = 520;    // 카드가 올라오는 시간
  var FILL_MS = 1200;   // 숫자·막대 차오르는 시간
  var RISE = 40;        // 올라오는 거리 (SVG 좌표)
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    var cards = Array.prototype.map.call(scene.querySelectorAll('.cc-card'), function (g, i) {
      var num = g.querySelector('.cc-num'), bar = g.querySelector('.cc-bar');
      return { g: g, num: num, numNode: num.firstChild, value: parseFloat(num.getAttribute('data-value')),
               move: g.querySelector('.cc-bar-move'), w: +bar.getAttribute('data-w'), start: i * CARD_GAP };
    });
    var arrow = $('.cc-i-arrow'), q1 = $('.cc-i-q1'), q2 = $('.cc-i-q2'), tag = $('.cc-i-tag'), trend = $('.cc-i-trend');
    var ICON_T = (cards.length - 1) * CARD_GAP + RISE_MS;

    function draw(t) {
      cards.forEach(function (c) {
        var a = easeOut(seg(t, c.start, c.start + RISE_MS));
        c.g.setAttribute('opacity', a.toFixed(3));
        c.g.setAttribute('transform', 'translate(0 ' + (RISE * (1 - a)).toFixed(2) + ')');
        var d = easeOut(seg(t, c.start + RISE_MS * 0.5, c.start + RISE_MS * 0.5 + FILL_MS));
        c.numNode.nodeValue = (c.value * d).toFixed(1);
        c.move.setAttribute('transform', 'translate(' + (-c.w * (1 - d)).toFixed(2) + ' 0)');
      });
      // 아이콘 (계속 반복)
      var s = Math.max(0, t - ICON_T) / 1000, on = t >= ICON_T;
      var p = (s % 1.6) / 1.6;   // 송금 화살표: 앞으로 밀려 나갔다가 돌아옴
      arrow.setAttribute('transform', on ? 'translate(' + (Math.sin(p * Math.PI) * 7).toFixed(2) + ' 0)' : '');
      q1.setAttribute('opacity', on ? (0.45 + 0.55 * (0.5 + 0.5 * Math.cos(s * 4))).toFixed(3) : '1');
      q2.setAttribute('opacity', on ? (0.35 + 0.65 * (0.5 + 0.5 * Math.cos(s * 3.4 + 1))).toFixed(3) : '1');
      tag.setAttribute('transform', on ? 'rotate(' + (Math.sin(s * 3) * 7).toFixed(2) + ' 1467 225)' : '');
      var u = (s % 1.4) / 1.4;   // 오르는 화살표: 아래에서 위로 솟고 사라졌다 다시
      trend.setAttribute('transform', on ? 'translate(' + (-6 * (1 - u)).toFixed(2) + ' ' + (6 * (1 - u)).toFixed(2) + ')' : '');
      trend.setAttribute('opacity', on ? Math.min(1, Math.min(u * 4, (1 - u) * 5)).toFixed(3) : '1');
    }

    var token = 0, playing = false, visible = false, t0 = 0;
    function play() {
      if (playing) return;
      playing = true; t0 = performance.now();
      var my = ++token;
      (function step(now) {
        if (my !== token) return;
        var t = reduce ? ICON_T + FILL_MS : now - t0;
        draw(t);
        if (!reduce && (t < ICON_T + FILL_MS || visible)) requestAnimationFrame(step);
        else if (!reduce) playing = 'paused';
      })(t0);
    }
    function resume() {   // 아이콘 반복이 멈춰 있었다면 다시 돌림 (시간은 이어서)
      if (playing !== 'paused') return;
      playing = true; var my = ++token;
      (function step(now) { if (my !== token) return; draw(now - t0); if (visible) requestAnimationFrame(step); else playing = 'paused'; })(performance.now());
    }
    function reset() { token++; playing = false; draw(-1); }

    reset();
    if (!('IntersectionObserver' in window)) { visible = true; play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        visible = en.isIntersecting;
        if (en.intersectionRatio >= 0.35) { if (!playing) play(); else resume(); }
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();   // 위로 스크롤해서 벗어남
      });
    }, { threshold: [0, 0.35] }).observe(scene);
  }

  document.querySelectorAll('.concern-scene').forEach(setup);
})();
