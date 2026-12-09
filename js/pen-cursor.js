/* 펜 커서
   - 거래 조건 체크 장면에서 컴퓨터용 사인펜이 마우스를 따라다닌다. 움직이는 방향으로 살짝 기울어진다.
   - 체크가 그어질 때는 펜 끝이 체크 선을 그대로 따라가며 그린다 (window.penFollow).
   - 결과 화면(장면에 is-result)에서는 펜을 숨기고 보통 커서로 돌아간다.
   - 마우스가 있는 기기에서만 켠다 (터치 화면은 그대로). */
(function () {
  'use strict';

  if (!window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;

  var KINDS = {
    omr: { scenes: '.check-scene', body: '#1E2230', cap: '#1E2230', band: '#FFFFFF' }
  };

  function makePen(k) {
    var el = document.createElement('div');
    el.className = 'pen-cursor';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<svg width="83" height="94" viewBox="0 0 64 72">' +
      '<g transform="translate(3 4) rotate(32 5 60)">' +
      '<rect x="0" y="0" width="10" height="13" rx="2" fill="' + k.cap + '"/>' +
      '<rect x="0" y="13" width="10" height="34" fill="' + k.body + '"/>' +
      '<rect x="0" y="22" width="10" height="5" fill="' + k.band + '" opacity=".9"/>' +
      '<path d="M0 47H10L6.4 57H3.6Z" fill="#E9E4D8"/>' +
      '<path d="M3.6 57H6.4L5 61Z" fill="' + k.cap + '"/>' +
      '<rect x="1.5" y="2" width="2" height="40" rx="1" fill="#fff" opacity=".35"/>' +
      '</g></svg>';
    document.body.appendChild(el);
    return el;
  }
  var pens = {};
  Object.keys(KINDS).forEach(function (n) { pens[n] = makePen(KINDS[n]); });

  var active = null, x = -100, y = -100, px = -100, py = -100, tilt = 0, raf = 0;
  var follow = null;   // { path, len, start, ms, ease } : 그어지는 선을 따라가는 중

  // 장면 코드가 선을 긋기 시작할 때 부른다: 펜 끝이 같은 속도로 선을 따라감
  window.penFollow = function (path, ms, ease) {
    if (!active || !path.getTotalLength) return;
    follow = { path: path, len: path.getTotalLength(), start: performance.now(), ms: ms, ease: ease || function (t) { return t; } };
    kick();
  };
  function tipOnPath(f, now) {
    var t = Math.min(1, (now - f.start) / f.ms);
    var pt = f.path.getPointAtLength(f.len * f.ease(t)), m = f.path.getScreenCTM();
    return { x: m.a * pt.x + m.c * pt.y + m.e, y: m.b * pt.x + m.d * pt.y + m.f, done: t >= 1 };
  }
  function kindAt(target) {
    if (!target || !target.closest) return null;
    for (var n in KINDS) { var sc = target.closest(KINDS[n].scenes); if (sc && !sc.classList.contains('is-result')) return n; }
    return null;
  }
  function loop() {
    raf = 0;
    if (!active) return;
    var now = performance.now(), ox = px;
    if (follow) {                                            // 선 위를 그대로 따라 그림
      var tp = tipOnPath(follow, now);
      px = tp.x; py = tp.y;
      if (tp.done) follow = null;
    } else {
      px = x; py = y;                                        // 마우스 위치에 바로 붙음
    }
    tilt += (Math.max(-12, Math.min(12, (px - ox) * 0.6)) - tilt) * 0.3;   // 움직이는 방향으로 기울기
    pens[active].style.transform = 'translate3d(' + (px - 10).toFixed(1) + 'px,' + (py - 84).toFixed(1) + 'px,0) rotate(' + tilt.toFixed(1) + 'deg)';
    if (follow || Math.abs(x - px) > 0.3 || Math.abs(y - py) > 0.3 || Math.abs(tilt) > 0.2) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }

  function setKind(k) {
    if (k === active) return;
    if (active) pens[active].classList.remove('is-on');
    active = k;
    if (k) { px = x; py = y; pens[k].classList.add('is-on'); kick(); }
  }
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    setKind(kindAt(e.target));
    kick();
  }, { passive: true });
  // 마우스는 가만히 있고 화면만 넘어간 경우 (스크롤): 마우스 아래 장면으로 다시 판단
  window.addEventListener('scroll', function () {
    if (x < 0) return;
    setKind(kindAt(document.elementFromPoint(x, y)));
  }, { passive: true });
  // 장면 상태가 바뀌면 (결과 보기, 다시 하기) 마우스 아래 장면으로 다시 판단
  window.penRefresh = function () { if (x >= 0) setKind(kindAt(document.elementFromPoint(x, y))); };
  document.addEventListener('mouseleave', function () {
    if (active) pens[active].classList.remove('is-on');
    active = null;
  });
})();
