/* 스크롤 고정 장면 (말풍선 · 암표 구매 경험 · 점 쌓기 · 영수증 · 금지 도장 · 처벌 기준 · 재판매의 목적)
   - 장면이 화면 가운데에 멈춰 있는 동안 스크롤(휠·터치)은 장면 안 애니메이션을 진행시킨다.
   - 애니메이션이 끝까지 가면 다음 장면으로 넘어가고, 위로 올릴 때는 거꾸로 되감긴 뒤 올라간다.
   - 페이지 구조는 그대로라 장면 사이에 빈 공간이 생기지 않는다.
   - 각 장면 코드는 window.sceneLock(scene) 으로 0~1 진행도를 받거나,
     window.lockTimeline(scene, end, draw) 로 시간 기반 애니메이션을 스크롤에 붙인다.
   - data-lock 값 = 그 장면에 쓰는 휠 이동량 (없으면 1600)
   - data-steps 가 있으면 이동량 대신 스크롤 한 번에 정확히 한 단계씩 진행 (관성은 무시)
   - 한 번 끝까지 본 장면은 다시 지나갈 때 고정하지 않고 끝난 모습 그대로 둔다.
   - data-wait 가 있으면 장면이 sceneLockReady 로 끝났다고 알려 줄 때까지 마지막 단계에서 머묾 */
(function () {
  'use strict';

  var LEN = 1600;   // 애니메이션 전체에 쓰는 휠 이동량 (px)
  var scenes = Array.prototype.slice.call(document.querySelectorAll('[data-lock]')).map(function (el) {
    return { el: el, p: 0, len: parseFloat(el.getAttribute('data-lock')) || LEN,
             tail: parseInt(el.getAttribute('data-tail'), 10) || 0, ready: false, count: 0, done: false,
             steps: parseInt(el.getAttribute('data-steps'), 10) || 0, acc: 0, wait: el.hasAttribute('data-wait') };
  });
  if (!scenes.length) return;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function center(r) { var vh = window.innerHeight; return Math.max(0, (vh - r.height) / 2); }

  window.sceneLock = function (el) {
    for (var i = 0; i < scenes.length; i++) if (scenes[i].el === el) return scenes[i].p;
    return null;
  };
  // data-tail 장면: 애니메이션이 다 끝났다고 알려 줌 (끝난 뒤 스크롤 tail 번을 더 해야 다음 장면으로)
  window.sceneLockReady = function (el, on) {
    for (var i = 0; i < scenes.length; i++) if (scenes[i].el === el) scenes[i].ready = !!on;
  };
  function notify() {
    scenes.forEach(function (s) { if (s.p >= 1 && s.live) s.done = true; });   // 스크롤로 끝까지 본 장면
    window.dispatchEvent(new Event('scenelock'));
  }
  // 장면 쪽에서 진행도를 바꿀 때 (예: 슬라이더를 직접 끌었을 때) → 이어서 스크롤하면 그 위치부터 진행
  window.sceneLockSet = function (el, p) {
    for (var i = 0; i < scenes.length; i++) if (scenes[i].el === el) scenes[i].p = clamp(p);
  };

  // 시간 기반 애니메이션(draw(t), t = 0 ~ end)을 진행도에 붙인다. 현재 시간이 목표 쪽으로 부드럽게 따라감
  window.lockTimeline = function (el, end, draw) {
    if (!el.hasAttribute('data-lock')) return false;
    var cur = -1, last = 0, raf = 0;
    function tick(now) {
      raf = 0;
      var p = window.sceneLock(el), goal = p <= 0 ? -1 : Math.min(1, p / 0.9) * end;
      var dt = last ? Math.min(50, now - last) : 16; last = now;
      var speed = end / 700 * dt;
      if (Math.abs(goal - cur) <= speed) cur = goal; else cur += goal > cur ? speed : -speed;
      draw(cur);
      if (cur !== goal) raf = requestAnimationFrame(tick); else last = 0;
    }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    window.addEventListener('scenelock', kick);
    draw(-1);
    return true;
  };

  // 휠·터치 한 번의 이동량 dy 를 장면이 가져갈지 결정
  function take(dy, fresh) {
    for (var i = 0; i < scenes.length; i++) {
      var s = scenes[i], r = s.el.getBoundingClientRect(), t = center(r);
      if (s.done) continue;                               // 이미 끝까지 본 장면은 그냥 지나감
      var down = dy > 0 && s.p < 1 && r.top <= t + 1 && r.top > t - r.height * 0.5;
      var up = dy < 0 && s.p > 0 && r.top >= t - 1 && r.top < t + r.height * 0.5;
      if (down || up) {
        if (Math.abs(r.top - t) > 0.5) window.scrollBy(0, r.top - t);   // 장면을 가운데에 맞춤
        s.live = true;
        if (dy < 0) s.count = 0;
        if (s.steps) return step(s, dy, fresh);
        if (s.tail && dy > 0 && fresh !== 'touch') {
          if (s.p >= 0.9 - 1e-6) {                       // 애니메이션 끝 지점에서 멈춤
            if (!s.ready || !fresh) return true;          // 아직 그리는 중이거나 같은 스크롤의 관성
            if (++s.count < s.tail) return true;          // 다 끝난 뒤 새 스크롤을 tail 번 받아야
            s.p = 1; notify(); return false;              // 고정이 풀리며 다음 장면으로
          }
          s.p = Math.min(0.9, s.p + dy / s.len); notify(); return true;
        }
        s.p = clamp(s.p + dy / s.len);
        notify();
        return true;
      }
    }
    return false;
  }

  // 한 단계씩 진행: 단계 k 의 진행도는 k / steps * 0.9, 마지막 단계 다음 스크롤에 고정이 풀림
  function step(s, dy, fresh) {
    if (fresh === 'touch') {                          // 터치는 일정 거리를 끌 때마다 한 단계
      s.acc += dy;
      if (Math.abs(s.acc) < 90) return true;
      s.acc = 0;
    } else if (!fresh) return true;                   // 같은 스크롤의 관성은 장면이 먹기만 함
    var k = Math.round(s.p / 0.9 * s.steps);
    if (dy > 0) {
      if (s.p >= 0.9 - 1e-6) {
        if (s.wait && !s.ready) return true;          // 아직 글자가 나오는 중
        s.p = 1; notify(); return false;
      }
      k = Math.min(s.steps, k + 1);
    } else {
      if (k <= 0) { s.p = 0; notify(); return false; }
      k = k - 1;
    }
    s.p = k / s.steps * 0.9; notify();
    return true;
  }

  // 휠·터치·키 입력은 장면 단위 스크롤(snap-scroll.js)이 받아서 먼저 여기로 넘긴다
  window.sceneLockTake = take;

  // 스크롤바를 끌어서 건너뛴 경우: 위치로 진행도를 맞춤
  window.addEventListener('scroll', function () {
    scenes.forEach(function (s) {
      if (s.done) return;                                  // 끝난 모습 그대로 (되감지 않음)
      var r = s.el.getBoundingClientRect(), t = center(r);
      if (r.top > t + r.height * 0.5 && s.p !== 0) { s.p = 0; notify(); }
      else if (r.top < t - r.height * 0.5 && s.p !== 1) { s.p = 1; notify(); }
    });
  }, { passive: true });
})();
