/* Frame 10 (#frame-08): 장면이 화면에 들어오면
   ① '3'이 도장처럼 쾅, ② 동시에 사람 3명이 차례로 색칠 (윗옷은 민트, 머리와 바지와 선은 말풍선 장면 사람과 같은 먹색), ③ 29.9% 말풍선, ④ '그렇다면' 질문
   위로 스크롤해서 장면을 벗어나면 처음 상태로 돌아가고, 다시 들어오면 다시 재생된다. */
(function () {
  'use strict';

  var GREY = [195, 203, 234];   // #C3CBEA (색칠 전 옷, 머리 색)
  var LINE0 = [169, 179, 219];  // #A9B3DB (색칠 전 선 색)
  var MINT = [63, 198, 226];    // #3FC6E2 (옷)
  var INK = [22, 23, 31];       // #16171F (머리, 바지, 선)
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function mix(a, b, t) {
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }

  function setup(scene) {
    var three = scene.querySelector('.st-three');
    var cx = parseFloat(three.getAttribute('data-cx')), cy = parseFloat(three.getAttribute('data-cy'));
    var persons = Array.prototype.map.call(scene.querySelectorAll('.st-person'), function (p) {
      return { cloth: p.querySelectorAll('[data-f="m"]'), hair: p.querySelectorAll('[data-f="n"]'),
               lines: p.querySelectorAll('[data-s]'), shadow: p.querySelector('.st-shadow'),
               shadowOp: parseFloat(p.querySelector('.st-shadow').getAttribute('opacity') || '1') };
    });
    var bubble = scene.querySelector('.st-bubble');
    var next = scene.querySelector('.st-next');
    var hint = scene.querySelector('.st-scroll');

    // 시간표 (ms): [시작, 길이]
    var T = {
      three:  [0, 420],
      people: [[120, 380], [330, 380], [540, 380]],
      bubble: [1050, 520],
      next:   [1750, 700],
      hint:   [2350, 500]
    };
    var END = 2900;

    function at(t, s) { return clamp((t - s[0]) / s[1]); }

    function draw(t) {
      // ① 3 도장: 크게, 쾅(살짝 작게), 제자리, 마지막에 미세한 흔들림
      var k = at(t, T.three);
      var scale = k < 1 ? 2.4 - 1.4 * easeOutBack(k) : 1;
      var shake = (t > T.three[1] && t < T.three[1] + 160) ? Math.sin((t - T.three[1]) / 160 * Math.PI * 4) * 2.2 * (1 - (t - T.three[1]) / 160) : 0;
      three.setAttribute('opacity', Math.min(1, k * 3).toFixed(3));
      three.setAttribute('transform', 'translate(' + (cx + shake).toFixed(2) + ' ' + cy + ') scale(' + scale.toFixed(3) + ') translate(' + (-cx) + ' ' + (-cy) + ')');
      // ② 사람 3명 색칠 (회색에서 민트와 먹색으로), 그림자도 함께
      persons.forEach(function (p, i) {
        var c = easeOut(at(t, T.people[i]));
        var cm = mix(GREY, MINT, c), cn = mix(GREY, INK, c), cl = mix(LINE0, INK, c), j;
        for (j = 0; j < p.cloth.length; j++) p.cloth[j].setAttribute('fill', cm);
        for (j = 0; j < p.hair.length; j++) p.hair[j].setAttribute('fill', cn);
        for (j = 0; j < p.lines.length; j++) p.lines[j].setAttribute('stroke', cl);
        p.shadow.setAttribute('opacity', (p.shadowOp * c).toFixed(3));
      });
      // ③ 말풍선: 아래에서 떠오르며 나타남
      var b = easeOut(at(t, T.bubble));
      bubble.setAttribute('opacity', b.toFixed(3));
      bubble.setAttribute('transform', 'translate(0 ' + (16 * (1 - b)).toFixed(2) + ')');
      // ④ 그렇다면 질문 + 스크롤 안내
      var n = easeOut(at(t, T.next));
      next.setAttribute('opacity', n.toFixed(3));
      next.setAttribute('transform', 'translate(0 ' + (24 * (1 - n)).toFixed(2) + ')');
      if (hint) hint.setAttribute('opacity', easeOut(at(t, T.hint)).toFixed(3));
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

    if (window.lockTimeline && window.lockTimeline(scene, END, draw)) return;   // 스크롤 고정
    reset();
    if (!('IntersectionObserver' in window)) { play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.intersectionRatio >= 0.35) play();
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();   // 위로 스크롤해서 벗어남
      });
    }, { threshold: [0, 0.35] }).observe(scene);
  }

  document.querySelectorAll('.stat-scene').forEach(setup);
})();
