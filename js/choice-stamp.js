/* 체크박스 선택 (민트색 펜으로 체크 긋기) + 답변 도장 + 다시 판단하기
   - #frame-03 ~ #frame-05 : 첫 판단 (Q1, Q2, CASE A, B)
   - #frame-39 ~ #frame-42 : 다시 판단 (CASE A, B). 판단이 바뀌었습니다 또는 판단 유지 도장, Before/After, 해설 */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DRAW_MS = 240;   // 체크를 긋는 시간 (ms)

  // CASE 별 답 저장: answers.A[1] = 첫 판단, answers.A[2] = 다시 판단
  var answers = { A: {}, B: {} };

  // ---------- 펜으로 체크 긋기 ----------
  function drawPen(option) {
    var pen = option.querySelector('.cq-pen');
    if (!pen || reduce || !pen.getTotalLength) return;
    var len = pen.getTotalLength();
    pen.setAttribute('stroke-dasharray', len.toFixed(2));
    pen.setAttribute('stroke-dashoffset', len.toFixed(2));
    var start = performance.now();
    (function step(now) {
      var t = Math.min(1, (now - start) / DRAW_MS);
      var e = 1 - Math.pow(1 - t, 2.2);   // 처음부터 빠르게 긋고 끝에서 살짝 감속
      pen.setAttribute('stroke-dashoffset', (len * (1 - e)).toFixed(2));
      if (t < 1) requestAnimationFrame(step);
      else { pen.removeAttribute('stroke-dasharray'); pen.removeAttribute('stroke-dashoffset'); }
    })(start);
  }

  // ---------- 도장 ----------
  // 다른 장면 도장과 같은 동작: 위에서 크게 내려와 쾅, 살짝 눌렸다 펴지고 잉크 테가 번짐
  function seg(t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); }
  function ring(el) {           // 도장 색으로 번지는 잉크 테 (처음 한 번 만듦)
    if (el._ring) return el._ring;
    var c = el.querySelector('circle'), r = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    r.setAttribute('cx', el.getAttribute('data-cx')); r.setAttribute('cy', el.getAttribute('data-cy'));
    r.setAttribute('fill', 'none'); r.setAttribute('stroke', c.getAttribute('stroke')); r.setAttribute('opacity', '0');
    r._r = +c.getAttribute('r');
    el.parentNode.insertBefore(r, el);
    return (el._ring = r);
  }
  function pose(el, t) {
    var cx = +el.getAttribute('data-cx'), cy = +el.getAttribute('data-cy'), op = +el.getAttribute('data-op');
    var s = seg(t, 0, 300), es = s * s;
    var hit = seg(t, 300, 560), sq = hit > 0 && hit < 1 ? 1 - 0.06 * Math.sin(hit * Math.PI) : 1;
    el.setAttribute('opacity', (op * Math.min(1, s * 2.5)).toFixed(3));
    el.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') rotate(' + (-18 * (1 - es)).toFixed(2) + ') scale(' +
      ((1 + 1.6 * (1 - es)) * sq).toFixed(3) + ') translate(' + (-cx) + ' ' + (-cy) + ')');
    var rg = ring(el), k = seg(t, 300, 950);
    rg.setAttribute('r', (rg._r * (0.95 + 0.45 * (1 - Math.pow(1 - k, 3)))).toFixed(1));
    rg.setAttribute('opacity', k > 0 && k < 1 ? (0.55 * (1 - k)).toFixed(3) : '0');
    rg.setAttribute('stroke-width', (4 * (1 - k) + 1).toFixed(2));
  }
  function stamp(el, delay) {   // 처음부터 다시 찍음
    var tok = el._tok = (el._tok || 0) + 1, t0 = performance.now() + (delay || 0);
    el.classList.add('is-stamped');
    if (reduce) { pose(el, 2000); return; }
    (function step(now) {
      if (tok !== el._tok) return;
      var t = now - t0;
      if (t < 0) { el.setAttribute('opacity', '0'); requestAnimationFrame(step); return; }
      pose(el, t);
      if (t < 950) requestAnimationFrame(step);
    })(performance.now());
  }
  function unstamp(el) {
    el._tok = (el._tok || 0) + 1;
    el.classList.remove('is-stamped');
    el.setAttribute('opacity', '0');
    if (el._ring) el._ring.setAttribute('opacity', '0');
  }

  // ---------- 질문 하나에 체크 표시 ----------
  function mark(question, value, animate) {
    var options = question.querySelectorAll('.cq-option');
    for (var i = 0; i < options.length; i++) {
      var on = options[i].getAttribute('data-value') === value;
      var was = options[i].getAttribute('aria-checked') === 'true';
      options[i].setAttribute('aria-checked', on ? 'true' : 'false');
      if (on && !was && animate) drawPen(options[i]);
    }
    question.setAttribute('data-answer', value);
  }

  // ---------- 다시 판단 화면 갱신 (도장 + Before/After + 해설) ----------
  function updateRejudge(caseId, replay) {
    var first = answers[caseId][1] || null;
    var now = answers[caseId][2] || null;
    var scenes = document.querySelectorAll('.rejudge-scene[data-case="' + caseId + '"]');
    for (var s = 0; s < scenes.length; s++) {
      var scene = scenes[s];
      // 도장: 첫 답이 있어야 비교 가능
      var variant = (first && now) ? (first === now ? 'kept' : 'changed') : null;
      var stamps = scene.querySelectorAll('.cq-stamp');
      for (var k = 0; k < stamps.length; k++) {
        if (stamps[k].getAttribute('data-variant') === variant) {
          if (replay || !stamps[k].classList.contains('is-stamped')) stamp(stamps[k]);
        } else unstamp(stamps[k]);
      }
      // Before / After
      setSlot(scene, 'first', now ? (first || 'none') : null);
      setSlot(scene, 'now', now);
      // 해설: 다시 판단하면 (답이 같아도) 공개, 판단 꼬리표 도장은 해설이 뜬 뒤 찍힘
      var was = scene.classList.contains('is-revealed');
      scene.classList.toggle('is-revealed', !!now);
      var verdict = scene.querySelector('.ba-stamp');
      if (verdict) { if (!now) unstamp(verdict); else if (replay || !was) stamp(verdict, 500); }
    }
  }
  function setSlot(scene, slot, value) {
    var items = scene.querySelectorAll('.ba-slot[data-slot="' + slot + '"] .ba-answer');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('is-on', items[i].getAttribute('data-value') === value);
    }
  }

  // ---------- 선택 ----------
  function choose(option) {
    var question = option.closest('.cq-question');
    if (!question) return;
    var value = option.getAttribute('data-value');
    if (question.getAttribute('data-answer') === value) return;   // 이미 선택된 답
    var caseId = question.getAttribute('data-case');
    var round = question.getAttribute('data-round');
    var scene = question.closest('.choice-scene');

    if (!caseId) {                       // Frame 05 (Q1, Q2): 체크만
      mark(question, value, true);
      return;
    }
    answers[caseId][round] = value;
    // 같은 CASE, 같은 차례의 질문은 모두 같은 답으로 (Frame 41와 42 위쪽 줄)
    var same = document.querySelectorAll('.cq-question[data-case="' + caseId + '"][data-round="' + round + '"]');
    for (var i = 0; i < same.length; i++) mark(same[i], value, true);

    if (round === '1') {
      var st = scene.querySelector('.cq-stamp');   // Frame 06, 07: 답변 기록됨
      if (st) stamp(st);
      if (answers[caseId][2]) updateRejudge(caseId, false);   // 다시 판단 결과도 맞춰 갱신
    } else {
      updateRejudge(caseId, true);
    }
  }

  function initChoiceScene(scene) {
    // 마우스, 펜: 버튼을 누르는 순간 바로 체크 (click 은 손을 뗄 때라 한 박자 늦음)
    scene.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      var option = e.target.closest('.cq-option');
      if (option && scene.contains(option)) choose(option);
    });
    // 터치(스크롤과 구분), 키보드 등은 click 으로 처리 (이미 선택된 답이면 choose 가 무시)
    scene.addEventListener('click', function (e) {
      var option = e.target.closest('.cq-option');
      if (option && scene.contains(option)) choose(option);
    });
    scene.addEventListener('keydown', function (e) {
      var option = e.target.closest && e.target.closest('.cq-option');
      if (option && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        choose(option);
      }
    });
  }

  document.querySelectorAll('.choice-scene').forEach(initChoiceScene);
})();
