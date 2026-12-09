/* Figma Frame 30 (#frame-27): 일반적인 티켓 양도와 암표는 어떻게 구분될까?
   장면이 충분히 보이면(60%) 부정구매·부정판매 정의 카드가 떠오르고 → '금지' 도장이 크게 내려와 쾅 찍히며
   잉크가 퍼지듯 둥근 테가 번지고 카드가 흔들림
   → 형사처벌·과징금·부당이익·신고포상금 카드가 차례로 → 4,907건 · ×36.5 가 0 에서 올라감
   위로 스크롤해서 장면을 벗어나면 처음 상태로 돌아가고, 다시 들어오면 다시 재생된다. */
(function () {
  'use strict';

  var STAMP_AT = 700, STAMP_MS = 300;   // 도장 찍히는 때와 시간
  var CARD_AT = 1050, CARD_GAP = 160;   // 처벌 카드
  var NUM_AT = 1750, NUM_MS = 1300;     // 숫자 카운트업
  var END = NUM_AT + NUM_MS + 100;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    var def = $('.lw-def'), stamp = $('.lw-stamp'), stats = $('.lw-stats'), head = $('.lw-head');
    var cards = Array.prototype.slice.call(scene.querySelectorAll('.lw-card'));
    var nums = Array.prototype.slice.call(scene.querySelectorAll('.lw-num'));
    var sop = +stamp.getAttribute('data-op') || 1;
    var bb = null, ring = null;

    function fmt(n, node) {
      var v = parseFloat(node.getAttribute('data-value')) * n, f = node.getAttribute('data-fmt');
      var s = f === 'comma' ? Math.round(v).toLocaleString('en-US') : v.toFixed(1);
      return (node.getAttribute('data-prefix') || '') + s + (node.getAttribute('data-suffix') || '');
    }
    function rise(node, a, d) {
      node.setAttribute('opacity', a.toFixed(3));
      node.setAttribute('transform', 'translate(0 ' + ((d || 20) * (1 - a)).toFixed(2) + ')');
    }
    function draw(t) {
      if (!bb) {
        try { var b = stamp.getBBox(); bb = [b.x + b.width / 2, b.y + b.height / 2, b.width / 2]; } catch (e) { bb = [1538, 315, 116]; }
        ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');   // 찍힐 때 번지는 잉크 테
        ring.setAttribute('cx', bb[0]); ring.setAttribute('cy', bb[1]); ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', '#E5546B'); ring.setAttribute('stroke-width', '6');
        stamp.parentNode.insertBefore(ring, stamp);
      }
      // 정의 카드 + 도장이 찍힐 때 흔들림
      var hit = seg(t, STAMP_AT + STAMP_MS, STAMP_AT + STAMP_MS + 260), jig = hit > 0 && hit < 1 ? Math.sin(hit * 30) * 6 * (1 - hit) : 0;
      var a = easeOut(seg(t, 0, 500));
      def.setAttribute('opacity', a.toFixed(3));
      def.setAttribute('transform', 'translate(' + jig.toFixed(2) + ' ' + (20 * (1 - a)).toFixed(2) + ')');
      var s = seg(t, STAMP_AT, STAMP_AT + STAMP_MS), es = s * s;
      stamp.setAttribute('opacity', (sop * clamp(s * 2.5)).toFixed(3));
      // 위에서 크게(2.6배) 내려와 쾅 → 살짝 눌렸다가 제자리
      var sq = hit > 0 && hit < 1 ? 1 - 0.06 * Math.sin(hit * Math.PI) : 1;
      stamp.setAttribute('transform', 'translate(' + (bb[0] + jig * 0.5).toFixed(2) + ' ' + bb[1] + ') rotate(' + (-18 * (1 - es)).toFixed(2) + ') scale(' + ((1 + 1.6 * (1 - es)) * sq).toFixed(3) + ') translate(' + (-bb[0]) + ' ' + (-bb[1]) + ')');
      var rg = seg(t, STAMP_AT + STAMP_MS, STAMP_AT + STAMP_MS + 650);
      ring.setAttribute('r', (bb[2] * (0.95 + 0.45 * easeOut(rg))).toFixed(1));
      ring.setAttribute('opacity', rg > 0 && rg < 1 ? (0.55 * (1 - rg)).toFixed(3) : '0');
      ring.setAttribute('stroke-width', (6 * (1 - rg) + 1).toFixed(2));
      if (head) rise(head, easeOut(seg(t, CARD_AT - 250, CARD_AT + 150)), 14);   // 처벌 제목은 카드 바로 앞에
      cards.forEach(function (c, i) { rise(c, easeOut(seg(t, CARD_AT + i * CARD_GAP, CARD_AT + i * CARD_GAP + 450)), 24); });
      rise(stats, easeOut(seg(t, NUM_AT - 200, NUM_AT + 200)), 12);
      var n = easeOut(seg(t, NUM_AT, NUM_AT + NUM_MS));
      nums.forEach(function (node) { node.textContent = fmt(n, node); });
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
        if (en.intersectionRatio >= 0.6) play();
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();
      });
    }, { threshold: [0, 0.6] }).observe(scene);
  }

  document.querySelectorAll('.law-scene').forEach(setup);
})();
