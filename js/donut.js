/* Frame 14 (#frame-12): 장면이 화면에 들어오면
   카드 01 → 05 가 차례로 떠오르고, 각 카드의 도넛이 0 에서 값까지 그려지며 숫자가 함께 올라간다.
   마지막 민트 카드(05)가 끝나면 아래 결론 문장이 나타난다.
   위로 스크롤해서 장면을 벗어나면 처음 상태로 돌아가고, 다시 들어오면 다시 재생된다. */
(function () {
  'use strict';

  var CARD_GAP = 180;     // 카드 사이 시작 간격 (ms)
  var RISE_MS = 450;      // 카드가 떠오르는 시간
  var DRAW_MS = 1100;     // 도넛 그리기 + 숫자 올라가기 시간
  var RISE = 24;          // 떠오르는 거리 (SVG 좌표)
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  function setup(scene) {
    var cards = Array.prototype.map.call(scene.querySelectorAll('.dn-card'), function (g, i) {
      var arc = g.querySelector('.dn-arc');
      var len = arc && arc.getTotalLength ? arc.getTotalLength() : 0;
      if (arc) arc.setAttribute('stroke-dasharray', len.toFixed(2) + ' ' + (len + 20).toFixed(2));
      var start = i * CARD_GAP + (i === 4 ? 250 : 0);   // 마지막(민트) 카드는 살짝 더 쉬었다가
      return { g: g, arc: arc, len: len, num: g.querySelector('.dn-num'),
               value: parseFloat(g.getAttribute('data-value')), start: start };
    });
    var concl = scene.querySelector('.dn-concl');
    var lastEnd = cards.length ? cards[cards.length - 1].start + RISE_MS * 0.6 + DRAW_MS : 0;
    var END = lastEnd + 900;

    function draw(t) {
      cards.forEach(function (c) {
        var a = easeOut(clamp((t - c.start) / RISE_MS));
        c.g.setAttribute('opacity', a.toFixed(3));
        c.g.setAttribute('transform', 'translate(0 ' + (RISE * (1 - a)).toFixed(2) + ')');
        var d = easeOut(clamp((t - c.start - RISE_MS * 0.6) / DRAW_MS));
        if (c.arc) c.arc.setAttribute('stroke-dashoffset', (c.len * (1 - d)).toFixed(2));
        if (c.num) c.num.textContent = (c.value * d).toFixed(1);
      });
      var k = easeOut(clamp((t - lastEnd - 100) / 700));
      if (concl) {
        concl.setAttribute('opacity', k.toFixed(3));
        concl.setAttribute('transform', 'translate(0 ' + (16 * (1 - k)).toFixed(2) + ')');
      }
    }

    var token = 0, playing = false;
    function play() {
      if (playing) return;
      playing = true;
      var my = ++token;
      if (reduce) { draw(END); return; }
      var start = performance.now();
      (function step(now) {
        if (my !== token) return;
        var t = now - start;
        draw(t);
        if (t < END) requestAnimationFrame(step);
      })(start);
    }
    function reset() { token++; playing = false; draw(-1); }

    reset();
    if (!('IntersectionObserver' in window)) { play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.intersectionRatio >= 0.35) play();
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();   // 위로 스크롤해서 벗어남
      });
    }, { threshold: [0, 0.35] }).observe(scene);
  }

  document.querySelectorAll('.donut-scene').forEach(setup);
})();
