/* Figma Frame 31 (#frame-28): 판매 횟수·거래 금액·영리 목적 등을 종합해 판단
   장면이 화면에 들어오면 위쪽 단계 선이 왼쪽에서 오른쪽으로 그려지고,
   선이 각 점에 닿을 때마다 점이 톡 커지며 STEP 01 → 04 카드가 차례로 올라온다 (03·04 는 처벌 가능 구간 = 민트).
   마지막으로 '처벌 여부를 가르는 주요 기준' 칩들이 하나씩 나타난다.
   위로 스크롤해서 장면을 벗어나면 처음 상태로 돌아가고, 다시 들어오면 다시 재생된다. */
(function () {
  'use strict';

  var LINE_MS = 1700;               // 선이 끝까지 그려지는 시간
  var X0 = 395, X1 = 1520;          // 선의 시작·끝 (SVG 좌표)
  var CHIP_AT = LINE_MS + 250, CHIP_GAP = 110;
  var END = CHIP_AT + CHIP_GAP * 6 + 500;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function back(t) { var c = 1.8; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $$(s) { return Array.prototype.slice.call(scene.querySelectorAll(s)); }
    var rect = scene.querySelector('.ls-line-rect'), head = scene.querySelector('.ls-head'), title = scene.querySelector('.ls-chips-title');
    var dots = $$('.ls-dot').map(function (d) { return { d: d, x: +d.getAttribute('cx'), y: +d.getAttribute('cy'), r: +d.getAttribute('r') }; });
    var cards = $$('.ls-card'), chips = $$('.ls-chip');
    function when(x) { return (x - X0) / (X1 - X0) * LINE_MS; }   // 선이 x 에 닿는 시간

    function draw(t) {
      var p = seg(t, 0, LINE_MS);
      rect.setAttribute('width', ((X1 - X0) * p).toFixed(1));
      head.setAttribute('opacity', seg(t, LINE_MS - 80, LINE_MS + 100).toFixed(3));
      dots.forEach(function (o, i) {
        var k = seg(t, when(o.x) - 40, when(o.x) + 260);
        o.d.setAttribute('r', (o.r * back(k)).toFixed(2));
        o.d.setAttribute('opacity', k > 0 ? '1' : '0');
        var a = easeOut(seg(t, when(o.x) + 60, when(o.x) + 560));
        cards[i].setAttribute('opacity', a.toFixed(3));
        cards[i].setAttribute('transform', 'translate(0 ' + (30 * (1 - a)).toFixed(2) + ')');
      });
      var ta = easeOut(seg(t, CHIP_AT - 250, CHIP_AT + 150));
      title.setAttribute('opacity', ta.toFixed(3));
      chips.forEach(function (c, i) {
        var e = back(seg(t, CHIP_AT + i * CHIP_GAP, CHIP_AT + i * CHIP_GAP + 380));
        c.setAttribute('opacity', clamp(e * 1.5).toFixed(3));
        c.setAttribute('transform', 'translate(0 ' + (14 * (1 - e)).toFixed(2) + ')');
      });
    }

    var token = 0, playing = false;
    function play() {
      if (playing) return;
      playing = true;
      var my = ++token, start = performance.now();
      if (reduce) { draw(END); return; }
      (function step(now) { if (my !== token) return; var t = now - start; draw(t); if (t < END) requestAnimationFrame(step); })(start);
    }
    function reset() { token++; playing = false; draw(-1); }
    if (window.lockTimeline && window.lockTimeline(scene, END, draw)) return;
    reset();
    if (!('IntersectionObserver' in window)) { play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.intersectionRatio >= 0.35) play();
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();
      });
    }, { threshold: [0, 0.35] }).observe(scene);
  }

  document.querySelectorAll('.steps-scene').forEach(setup);
})();
