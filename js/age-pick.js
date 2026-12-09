/* 나이대 고르기 — Figma Frame 11·12·13 을 한 장면(#frame-09)에서 이어서 보여 준다.
   ① 고르기: "당신은 이 중 어디에 있나요?" → 사람 한 명을 누름
   ② 모으는 중: 제목 "○○세를 골랐어요", 고른 나이대만 진하게, YOU, "같은 나이대 사람들을 모으는 중…"
   ③ 결과: 사람들이 위로 올라가고, 제목 "당신 또래 10명 중 약 N명은…", 큰 퍼센트·설명·칩·막대 도표
   결과 화면에서 다른 사람을 누르면 ②부터 다시. */
(function () {
  'use strict';

  var DATA = [
    { label: '19–29세', pct: 32.08 },
    { label: '30–39세', pct: 25.00 },
    { label: '40–49세', pct: 25.00 },
    { label: '50–59세', pct: 19.20 },
    { label: '60세 이상', pct: 12.90 }
  ];
  var AVG = 29.9;
  var MINT = '#3FC6E2', NAVY = '#364E7B', LAVENDER = '#AEB8DD', ACC = MINT;   // ACC: 글자 강조 색
  var DIM = 0.22;            // 고르지 않은 나이대 투명도
  var YOU_CX = 520;          // 디자인에서 YOU·호버 원 기준 위치 (25세)
  var SHIFT = -40;           // 결과 단계에서 사람들이 올라가는 거리
  var LOADING_MS = 1500;     // '모으는 중…' 보여 주는 시간
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var scene = document.querySelector('.age-scene');
  if (!scene) return;
  function $(sel) { return scene.querySelector(sel); }
  function $$(sel, fn) { Array.prototype.forEach.call(scene.querySelectorAll(sel), fn); }
  function show(el, on) { if (el) el.style.opacity = on ? '1' : '0'; }
  function fmt(v) { return v.toFixed(2) + '%'; }
  function baseline(top, size, lh) { return top + (lh - 1.448 * size) / 2 + 1.16 * size; }

  var pickHead = $('.ag-pick-head'), title = $('.ag-title'), stage = $('.ag-stage');
  var you = $('.ag-you'), loading = $('.ag-loading'), result = $('.ag-result');
  var state = 'pick', age = 0, cx = YOU_CX, token = 0;

  // ---------- 그리기 도우미 ----------
  // 제목은 다른 장면과 같은 규칙: 58px 굵게, 가운데, 첫 줄 기준선 128, 줄 간격 70
  function setTitle(lines) {
    var t1 = title.querySelector('.l1'), t2 = title.querySelector('.l2');
    title.setAttribute('font-size', 58);
    t1.textContent = lines[0]; t1.setAttribute('y', '128');
    t2.textContent = lines[1] || ''; t2.setAttribute('y', '198');
  }
  function swapTitle(lines, size, lh) {   // 살짝 사라졌다 바뀐 글자로 나타남
    var my = token;
    show(title, false);
    setTimeout(function () { if (my !== token) return; setTitle(lines); show(title, true); }, reduce ? 0 : 220);
  }
  function groups(dim) {
    $$('.ag-group', function (g) {
      var on = +g.getAttribute('data-age') === age;
      g.style.opacity = (!dim || on) ? '1' : String(dim);
      var lab = g.querySelector('.ag-label'); if (lab) lab.style.fill = (state !== 'pick' && on) ? ACC : NAVY;
    });
  }
  // 고른 사람: 손을 든 채로 하늘색. 다른 사람을 고르면 옮겨 감
  var picked = null;
  function toFront(el) { el.parentNode.insertBefore(el, el.parentNode.querySelector('.ag-numbers')); }
  function toPlace(el) {       // 원래 순서 자리로
    var p = +el.getAttribute('data-p'), sib = null;
    Array.prototype.some.call(el.parentNode.querySelectorAll('.ag-person'), function (o) {
      if (o !== el && +o.getAttribute('data-p') > p && o !== picked) { sib = o; return true; }
    });
    el.parentNode.insertBefore(el, sib || el.parentNode.querySelector('.ag-numbers'));
  }
  function pick(el) {
    if (picked && picked !== el) { picked.classList.remove('is-picked', 'is-up'); toPlace(picked); }
    picked = el;
    if (el) { el.classList.add('is-picked', 'is-up'); toFront(el); }
  }
  var shift = 0, shiftToken = 0;
  function moveStage(to) {   // 사람들 무대를 위아래로 부드럽게
    var from = shift, my = ++shiftToken, start = performance.now(), dur = reduce ? 0 : 550;
    (function step(now) {
      if (my !== shiftToken) return;
      var t = dur ? Math.min(1, (now - start) / dur) : 1, e = 1 - Math.pow(1 - t, 3);
      shift = from + (to - from) * e;
      stage.setAttribute('transform', 'translate(0 ' + shift.toFixed(2) + ')');
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }
  function fillResult() {
    var d = DATA[age], n = Math.round(d.pct / 10);
    var dl = $('.ag-desc .l1'); if (dl) dl.textContent = d.label + ' 응답자 중 공식 예매처 외 경로로';
    var chipText = $('.ag-chip-text'), chipRect = $('.ag-chip rect');
    chipText.textContent = '전체 평균 ' + AVG + '%보다 ' + (d.pct >= AVG ? '높아요' : '낮아요');
    try { chipRect.setAttribute('width', (chipText.getComputedTextLength() + 32).toFixed(1)); } catch (e) {}
    $$('.ag-bar', function (row) {
      var k = +row.getAttribute('data-age'), on = k === age;
      row.querySelector('.ag-bar-fill').style.fill = on ? MINT : LAVENDER;
      row.querySelector('.ag-bar-label').style.fill = on ? ACC : NAVY;
      var val = row.querySelector('.ag-bar-value'), size = on ? 30 : 20;
      val.textContent = fmt(DATA[k].pct);
      val.setAttribute('font-size', size);
      val.setAttribute('font-weight', on ? 900 : 700);
      val.setAttribute('fill', on ? ACC : NAVY);
      val.setAttribute('y', (parseFloat(val.getAttribute('data-cy')) + 0.436 * size).toFixed(1));
    });
    return n;
  }
  function countUp(target) {
    var big = $('.ag-big'), my = token, start = performance.now(), dur = reduce ? 0 : 900;
    (function step(now) {
      if (my !== token) return;
      var t = dur ? Math.min(1, (now - start) / dur) : 1, e = 1 - Math.pow(1 - t, 3);
      big.textContent = fmt(target * e);
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }

  // ---------- 단계 ----------
  function toChosen(k, x) {
    var my = ++token;
    state = 'chosen'; age = k; cx = x;
    show(pickHead, false);
    show(result, false);
    groups(DIM);
    you.setAttribute('transform', 'translate(' + (cx - YOU_CX).toFixed(1) + ' 0)');
    show(you, true);
    moveStage(0);
    swapTitle([DATA[age].label + '를 골랐어요', ''], 46, 57.5);
    show(loading, true);
    setTimeout(function () { if (my === token) toResult(); }, reduce ? 300 : LOADING_MS);
  }
  function toResult() {
    state = 'result';
    var n = fillResult();
    show(loading, false);
    moveStage(SHIFT);
    swapTitle(['당신 또래 10명 중 약 ' + n + '명은', '암표를 사 본 적이 있어요'], 44, 55);
    var my = token;
    setTimeout(function () {
      if (my !== token) return;
      show(result, true);
      countUp(DATA[age].pct);
    }, reduce ? 0 : 450);
  }

  // ---------- 입력 ----------
  $$('.ag-hit', function (hit) {
    var k = +hit.getAttribute('data-age'), x = parseFloat(hit.getAttribute('data-cx'));
    var who = scene.querySelector('.ag-group[data-age="' + k + '"] .ag-person[data-p="' + hit.getAttribute('data-p') + '"]');
    function enter() {
      if (who && who !== picked) { toFront(who); who.classList.add('is-up'); }   // 마우스를 올린 사람이 앞으로 나와 손을 듦
      if (state === 'pick') $$('.ag-group', function (g) { g.style.opacity = +g.getAttribute('data-age') === k ? '1' : '0.55'; });
    }
    function leave() {
      if (who && who !== picked) { who.classList.remove('is-up'); toPlace(who); }
      if (state === 'pick') $$('.ag-group', function (g) { g.style.opacity = '1'; });
    }
    hit.addEventListener('pointerenter', enter);
    hit.addEventListener('pointerleave', leave);
    hit.addEventListener('focus', enter);
    hit.addEventListener('blur', leave);
    hit.addEventListener('click', function () { pick(who); toChosen(k, x); });
    hit.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(who); toChosen(k, x); }
    });
  });

  // 처음: 고르기 화면 (Figma Frame 11 그대로)
  show(pickHead, true); show(title, false); show(loading, false); show(result, false); show(you, false);
  groups(0);
})();
