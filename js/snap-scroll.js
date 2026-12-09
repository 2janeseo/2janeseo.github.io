/* 장면 단위 스크롤 (스냅)
   스크롤 한 번에 장면 하나씩 넘어가고, 장면은 화면 가운데에 멈춘다.
   직접 해 보는 장면은 동작을 다 마쳐야 하고, 마친 뒤 스크롤을 두 번 더 해야 다음 장면으로 넘어간다.
   스크롤 고정 장면은 기존처럼 애니메이션을 먼저 진행한 뒤 넘어간다. */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DUR = reduce ? 0 : 550;          // 장면 이동 시간
  var QUIET = 120;                     // 휠 입력이 이만큼 끊기면 새 스크롤
  var SETTLE = 900;                    // 동작을 마친 뒤 도장 등 마무리 애니메이션을 기다리는 시간
  var EXTRA = 2;                       // 동작을 마친 뒤 더 해야 하는 스크롤 횟수
  var HOLD = 450;                      // 고정 장면 애니메이션이 끝난 직후, 남은 관성을 무시하는 시간 단위

  var scenes = Array.prototype.slice.call(document.querySelectorAll('section.story-frame:not([hidden])'));
  if (!scenes.length) return;

  // 직접 해 보는 장면과 '다 했다'의 기준
  function clicked(el) { return !!el.__acted; }
  function answered(el) {        // 판매글 판단 등: 모든 질문에 답했을 때 (글을 열어 보기만 한 건 아님)
    var q = el.querySelectorAll('.cq-question');
    for (var i = 0; i < q.length; i++) if (!q[i].hasAttribute('data-answer')) return false;
    return true;
  }
  var TASKS = [
    { sel: '.intro-scene', done: clicked },
    { sel: '.choice-scene', done: answered },
    { sel: '.age-scene', done: clicked },
    { sel: '.ticket-scene', done: function (el) { var r = el.querySelector('.tk-result'); return !!r && r.getAttribute('display') === 'inline'; } },
    { sel: '.check-scene', done: function (el) { return el.querySelectorAll('.ck-res[display="inline"]').length > 0; } }
  ];
  function task(el) {
    if (el.matches('.choice-scene') && !el.querySelector('.cq-question')) return null;   // 결과만 보여 주는 장면
    for (var i = 0; i < TASKS.length; i++) if (el.matches(TASKS[i].sel)) return TASKS[i];
    return null;
  }
  scenes.forEach(function (el) {
    if (task(el)) el.addEventListener('click', function () {
      el.__acted = true;
      setTimeout(function () {                    // 방금 동작으로 다 마쳤으면 그때부터 마무리 시간을 셈
        var t = task(el);
        if (t && t.done(el) && !el.__doneAt) el.__doneAt = performance.now();
      }, 60);
    });
  });

  function targetY(el) {
    var r = el.getBoundingClientRect(), vh = window.innerHeight;
    var y = window.scrollY + r.top - (r.height < vh ? (vh - r.height) / 2 : 0);
    return Math.max(0, Math.min(y, document.documentElement.scrollHeight - vh));
  }
  function current() {
    var mid = window.innerHeight / 2, best = 0, bd = Infinity;
    scenes.forEach(function (el, i) {
      var r = el.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  var anim = 0, busy = false, endT = 0, takeT = 0, lastWheel = 0;
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function go(i) {
    i = Math.max(0, Math.min(scenes.length - 1, i));
    if (i > 0 && window.unlockIntro) window.unlockIntro();
    var from = window.scrollY, to = targetY(scenes[i]), t0 = performance.now();
    cancelAnimationFrame(anim);
    if (!DUR || Math.abs(to - from) < 2) { window.scrollTo(0, to); busy = false; return; }
    busy = true;
    (function step(now) {
      var q = Math.min(1, (now - t0) / DUR);
      window.scrollTo(0, from + (to - from) * ease(q));
      if (q < 1) anim = requestAnimationFrame(step); else { busy = false; endT = performance.now(); }
    })(t0);
  }

  // 스크롤 한 번 (dir: 1 아래, -1 위)
  function page(dir) {
    var i = current(), el = scenes[i], c = targetY(el);
    if (el.getAttribute('data-busy') === '1') return;                 // 장면 애니메이션이 아직 진행 중
    if (Math.abs(window.scrollY - c) > 40) { go(i); return; }       // 장면 사이에 걸쳐 있으면 먼저 가운데로
    if (dir > 0) {
      var t = task(el);
      if (t && !el.__passed) {
        if (!t.done(el)) { el.__doneAt = 0; el.__extra = 0; return; }        // 아직 다 안 함: 그대로 머묾
        var now = performance.now();
        if (!el.__doneAt) el.__doneAt = now;
        if (now - el.__doneAt < SETTLE) return;                              // 마무리 애니메이션 중
        if (++el.__extra < EXTRA) return;                                    // 다 끝난 뒤 두 번째 스크롤에서 넘어감
      }
    }
    el.__extra = 0;
    if (dir > 0 && task(el) && task(el).done(el)) el.__passed = true;   // 한 번 마친 장면은 다음엔 바로 지나감
    go(i + dir);
  }

  function blocked(e) {
    if (e.defaultPrevented) return true;                              // 팝업 등이 이미 막은 입력
    return !!document.querySelector('.rp-modal, .tk-pop.is-on, .iv-flip');
  }

  // 트랙패드는 손을 뗀 뒤에도 관성으로 휠 입력이 한동안 이어진다.
  // 입력이 잠깐 끊겼거나, 줄어들던 입력이 다시 커지면 새로 스크롤한 것으로 본다.
  var lastAbs = 0;
  function freshWheel(dy, now) {
    var a = Math.abs(dy), quiet = now - lastWheel > QUIET;
    var boost = a > 12 && a > lastAbs * 1.6 && now - endT > 400;   // 장면 이동 직후 관성은 새 스크롤로 안 봄
    lastWheel = now; lastAbs = a;
    return quiet || boost;
  }

  window.addEventListener('wheel', function (e) {
    if (blocked(e) || e.ctrlKey) return;
    var dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
    var fresh = freshWheel(dy, performance.now());
    e.preventDefault();
    if (busy) return;
    if (window.sceneLockTake && window.sceneLockTake(dy, fresh)) { takeT = performance.now(); return; }   // 고정 장면이 먼저 애니메이션에 씀
    if (!fresh && performance.now() - takeT < HOLD * 4) return;      // 애니메이션을 끝낸 그 스크롤의 남은 관성으로는 안 넘어감
    if (!fresh || Math.abs(dy) < 2) return;
    page(dy > 0 ? 1 : -1);
  }, { passive: false });

  var ty = null, acc = 0, lockedTouch = false;
  window.addEventListener('touchstart', function (e) { ty = e.touches[0].clientY; acc = 0; lockedTouch = false; }, { passive: true });
  window.addEventListener('touchmove', function (e) {
    if (ty === null || blocked(e)) return;
    var y = e.touches[0].clientY, dy = (ty - y) * 1.5;
    ty = y;
    if (window.sceneLockTake && window.sceneLockTake(dy, 'touch')) { lockedTouch = true; takeT = performance.now(); e.preventDefault(); return; }
    acc += dy; e.preventDefault();
  }, { passive: false });
  window.addEventListener('touchend', function () {
    if (ty === null) return;
    ty = null;
    if (!lockedTouch && !busy && Math.abs(acc) > 60) page(acc > 0 ? 1 : -1);
  }, { passive: true });

  // 창 크기가 바뀌면 보던 장면을 다시 가운데로
  var rsT = 0, seen = 0, rw = window.innerWidth, rh = window.innerHeight;
  window.addEventListener('scroll', function () {
    if (window.innerWidth === rw && window.innerHeight === rh) seen = current();
  }, { passive: true });
  window.addEventListener('resize', function () {
    rw = window.innerWidth; rh = window.innerHeight;
    clearTimeout(rsT);
    rsT = setTimeout(function () { if (!busy) window.scrollTo(0, targetY(scenes[seen])); }, 150);
  });

  window.addEventListener('keydown', function (e) {
    var map = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1, ' ': e.shiftKey ? -1 : 1 };
    if (!(e.key in map) || blocked(e)) return;
    var t = e.target;
    if (t && (/input|textarea|select|button/i.test(t.tagName) || t.isContentEditable)) return;
    if (window.sceneLockTake && window.sceneLockTake(map[e.key] * 120, true)) { e.preventDefault(); return; }
    e.preventDefault();
    if (!busy) page(map[e.key]);
  });
})();

/* 장면이 화면보다 넓어도 옆으로는 움직이지 않게 (양옆 금속 앞판만 잘림) */
window.addEventListener('scroll', function () { if (window.scrollX) window.scrollTo(0, window.scrollY); }, { passive: true });
