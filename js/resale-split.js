/* Figma Frame 40 (#frame-37): "티켓 재판매 자체를 막으면 해결될까?"
   ① 사람 도표: 흐릿한 사람들이 나타나고 → 1줄(일정 변경)이 색을 찾으며 46.8% →
      2줄은 가운데 뭉쳐 있다가 좌석 변경(민트) / 환불 수수료(보라) 두 무리로 갈라짐
   ② 재판매 동기: 티켓이 들어오며 80% → 티켓 끝(수익 목적 9.4%)이 절취선에서 찢어져 나감
   ③ 플랫폼 이용이 어려워지면: 51.4% → '재판매 플랫폼' 상자에 X → 점선이 세 갈래로 뻗고 SNS·개인거래·다른 플랫폼이 하나씩 나타남
   각 묶음은 화면에 보이기 시작하면 재생되고, 위로 스크롤해서 장면을 벗어나면 처음 상태로 돌아간다. */
(function () {
  'use strict';

  var SPLIT = 60;          // 2줄 두 무리가 처음에 가운데로 모여 있는 거리 (SVG 좌표)
  var TEAR_X = 26, TEAR_Y = 10, TEAR_DEG = 9;   // 티켓 끝이 찢어져 나가는 정도
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function back(t) { var c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    function $$(s) { return Array.prototype.slice.call(scene.querySelectorAll(s)); }
    function count(node, d) {
      var v = parseFloat(node.getAttribute('data-value')), dec = node.hasAttribute('data-dec') ? +node.getAttribute('data-dec') : 1;
      node.textContent = (v * d).toFixed(dec) + '%';
    }
    function show(node, a, dy) {
      if (!node) return;
      node.setAttribute('opacity', a.toFixed(3));
      if (dy) node.setAttribute('transform', 'translate(0 ' + (dy * (1 - a)).toFixed(2) + ')');
    }

    // 첫 페이지: 100명 줄에 차례로 불이 들어옴
    var grid = $('.rg-grid');
    if (grid) {
      var ppl = $$('.rg-person'), glab = $$('.rg-lab');
      var RANGE = { 1: [0.05, 0.5], 2: [0.55, 0.75], 3: [0.8, 1], 0: [2, 3] };
      var byK = { 0: [], 1: [], 2: [], 3: [] };
      ppl.forEach(function (p) { byK[p.getAttribute('data-k')].push(p); });
      function light(T) {
        [1, 2, 3, 0].forEach(function (k) {
          var r = RANGE[k], list = byK[k], f = T < 0 ? 0 : clamp((T - r[0]) / (r[1] - r[0]));
          var n = Math.round(f * list.length);
          list.forEach(function (p, i) { p.classList.toggle('lit', i < n); });
          glab.forEach(function (l) { if (+l.getAttribute('data-k') === k) l.classList.toggle('on', f > 0); });
        });
      }
      light(-1);
      if (window.lockTimeline && window.lockTimeline(scene, 1000, function (T) { light(T < 0 ? -1 : T / 1000); })) return;
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) light(1); }); }, { threshold: 0.5 });
      io.observe(scene); return;
    }
    var g1 = $('.rs-g1'), g2 = $('.rs-g2'), g3 = $('.rs-g3');
    var labs = {}; $$('.rs-lab').forEach(function (l) { labs[l.getAttribute('data-k')] = l; });
    var ticket = $('.rs-ticket'), stub = $('.rs-stub'), n80 = $('.rs-n80'), n80lab = $('.rs-n80-lab'), n94 = $('.rs-n94');
    var n51 = $('.rs-n51'), n51lab = $('.rs-n51-lab'), box = $('.rs-box'), curveRect = $('.rs-curve-rect'), pills = $$('.rs-pill');
    var xs = $$('.rs-x line').map(function (l) {
      var len = Math.hypot(l.getAttribute('x2') - l.getAttribute('x1'), l.getAttribute('y2') - l.getAttribute('y1'));
      l.setAttribute('stroke-dasharray', len.toFixed(1) + ' ' + (len + 10).toFixed(1));
      return { l: l, len: len };
    });

    // ① 사람 도표
    function drawPeople(t) {
      [g1, g2, g3].forEach(function (g) { g.classList.toggle('in', t >= 0); });
      g1.classList.toggle('on', t >= 900);
      var k1 = seg(t, 900, 2000);
      count(labs[1].querySelector('.rs-num'), easeOut(k1)); show(labs[1], easeOut(seg(t, 900, 1300)), 10);
      var s = t < 2000 ? 0 : back(seg(t, 2000, 2800));
      g2.setAttribute('transform', 'translate(' + (SPLIT * (1 - s)).toFixed(2) + ' 0)');
      g3.setAttribute('transform', 'translate(' + (-SPLIT * (1 - s)).toFixed(2) + ' 0)');
      g2.classList.toggle('on', t >= 2000); g3.classList.toggle('on', t >= 2000);
      [2, 3].forEach(function (k) {
        show(labs[k], easeOut(seg(t, 2300, 2700)), 8);
        count(labs[k].querySelector('.rs-num'), easeOut(seg(t, 2300, 3300)));
      });
    }
    // ② 재판매 동기
    function drawMotive(t) {
      var e = easeOut(seg(t, 0, 600));
      ticket.setAttribute('opacity', e.toFixed(3));
      ticket.setAttribute('transform', 'translate(' + (-50 * (1 - e)).toFixed(2) + ' 0)');
      n80.setAttribute('opacity', easeOut(seg(t, 0, 300)).toFixed(3)); count(n80, easeOut(seg(t, 200, 1300)));
      show(n80lab, easeOut(seg(t, 600, 1000)));
      var tr = '';
      if (t >= 1250 && t < 1500) tr = 'rotate(' + (Math.sin((t - 1250) / 18) * 1.4).toFixed(2) + ' 818 750)';   // 찢어지기 직전 떨림
      else if (t >= 1500) { var k = back(seg(t, 1500, 2200)); tr = 'translate(' + (TEAR_X * k).toFixed(2) + ' ' + (TEAR_Y * k).toFixed(2) + ') rotate(' + (TEAR_DEG * k).toFixed(2) + ' 818 750)'; }
      stub.setAttribute('transform', tr);
      show(n94, easeOut(seg(t, 2000, 2400)), 10);
      count(n94.querySelector('.rs-num'), easeOut(seg(t, 2000, 2900)));
    }
    // ③ 경로가 세 갈래로
    function drawPath(t) {
      n51.setAttribute('opacity', easeOut(seg(t, 0, 300)).toFixed(3)); count(n51, easeOut(seg(t, 0, 1100)));
      show(n51lab, easeOut(seg(t, 400, 800)));
      var b = easeOut(seg(t, 0, 400));
      box.setAttribute('opacity', (b * (1 - 0.5 * easeOut(seg(t, 1100, 1300)))).toFixed(3));
      box.setAttribute('transform', 'translate(0 ' + (10 * (1 - b)).toFixed(2) + ')');
      xs.forEach(function (x, i) {
        var d = easeOut(seg(t, 600 + i * 250, 850 + i * 250));
        x.l.setAttribute('stroke-dashoffset', (x.len * (1 - d)).toFixed(1));
        x.l.setAttribute('opacity', d > 0 ? '1' : '0');
      });
      curveRect.setAttribute('width', (150 * easeOut(seg(t, 1200, 1900))).toFixed(1));
      pills.forEach(function (p, i) {
        var e = back(seg(t, 1800 + i * 180, 2250 + i * 180));
        p.setAttribute('opacity', clamp(e).toFixed(3));
        p.setAttribute('transform', 'translate(' + (-14 * (1 - e)).toFixed(2) + ' 0)');
      });
    }

    // 묶음: SVG 안의 세로 위치 → 그 부분이 화면에 보이기 시작하면 재생
    // 둘째 페이지: 재판매 동기 → 플랫폼 이동
    var blocks = [
      { y: 330, draw: drawMotive, end: 3000 },
      { y: 700, draw: drawPath, end: 2800, delay: 500 }
    ];
    blocks.forEach(function (b) { b.t0 = 0; b.on = false; b.draw(-1); });

    // 스크롤 고정: 사람 도표 → 티켓 찢어짐 → 경로 갈라짐 순서로 스크롤에 붙임
    var PARTS = [[0, 0.55], [0.45, 1]];
    if (window.lockTimeline && window.lockTimeline(scene, 1000, function (T) {
      blocks.forEach(function (b, i) {
        var k = T < 0 ? -1 : (T / 1000 - PARTS[i][0]) / (PARTS[i][1] - PARTS[i][0]);
        b.draw(k < 0 ? -1 : Math.min(1, k) * b.end);
      });
    })) return;

    var raf = 0;
    function tick(now) {
      raf = 0;
      var r = scene.getBoundingClientRect(), vh = window.innerHeight || 800, busy = false;
      if (r.top > vh) {   // 장면 아래쪽으로 벗어남(위로 스크롤) → 처음 상태
        blocks.forEach(function (b) { if (b.on) { b.on = false; b.draw(-1); } });
        return;
      }
      blocks.forEach(function (b) {
        var sy = r.top + b.y * r.height / 1080;
        if (!b.on && sy < vh * 0.82 && r.bottom > 0) { b.on = true; b.t0 = now + (b.delay || 0); }
        if (b.on) {
          var t = reduce ? b.end : now - b.t0;
          if (t <= b.end + 50) { b.draw(Math.max(-1, t)); busy = true; }
        }
      });
      if (busy) raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick);
    kick();
  }

  document.querySelectorAll('.resale-scene').forEach(setup);
})();
