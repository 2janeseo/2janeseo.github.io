/* 슬라이더 씬: 2025 → 2026 플랫폼 이동 (#frame-34 안에서만 동작)
   - 슬라이더 = 목표 연도. 사람들은 목표 위치까지 '뛰어서' 따라간다.
   - 이동 중에는 Frame 37 의 달리는 그림으로 바뀌고 팔·다리가 흔들린다.
   - 스크롤, 슬라이더, 버튼('2026으로' / '2025로 되감기') 어느 쪽으로도 바꿀 수 있다. */
(function () {
  'use strict';

  function initSceneSlider(scene) {
    var range  = scene.querySelector('.scene-slider__range');
    var rewind = scene.querySelector('.scene-slider__rewind');
    var knob   = scene.querySelector('.ss-knob');
    var g2025  = scene.querySelectorAll('.ss-2025');
    var g2026  = scene.querySelectorAll('.ss-2026');
    if (!range || !knob) return;

    var TRACK = 1362 - 568;   // 슬라이더 트랙 길이 (SVG 좌표)
    var WIN = 0.55;           // 사람 1명이 이동하는 데 쓰는 진행 구간
    var SPEED = 0.8;          // 진행 속도 (1 = 2025→2026 전체를 1초에)
    var STRIDE = 3.8;         // 초당 걸음 사이클 수
    var LEG = 26, ARM = 8;   // 다리 들어 올리는 높이(그림 단위), 팔 흔들림 각도(도)
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function limb(el) {
      return el ? { el: el, px: el.dataset.px, py: el.dataset.py } : null;
    }
    var agents = Array.prototype.map.call(scene.querySelectorAll('.ss-agent'), function (el) {
      var run = el.querySelector('.ss-run');
      return {
        a: el.querySelector('.ss-a'),
        b: el.querySelector('.ss-b'),
        run: run,
        legB: run && limb(run.querySelector('.rl-b')),
        legF: run && limb(run.querySelector('.rl-f')),
        armB: run && limb(run.querySelector('.ra-b')),
        armF: run && limb(run.querySelector('.ra-f')),
        kind: el.dataset.kind,
        delay: parseFloat(el.dataset.delay) || 0,
        dx: parseFloat(el.dataset.dx) || 0,
        dy: parseFloat(el.dataset.dy) || 0,
        cx: 0, cy: 0,              // 원래 위치 기준 중심 (아래에서 계산)
        p: -1,                     // 직전 진행값
        phase: Math.random() * 6.28,
        swing: 0                   // 0 = 멈춤 자세, 1 = 전력 질주
      };
    });
    // 달리는 그림은 (0,0) 중심으로 만들어져 있으므로, 서 있는 그림의 중심을 구해 둔다
    agents.forEach(function (ag) {
      if (!ag.run) return;
      var bb = ag.a.getBBox();
      ag.cx = bb.x + bb.width / 2;
      ag.cy = bb.y + bb.height / 2;
    });

    function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    function smooth(a, b, t) { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); }
    function setOpacity(list, v) { for (var i = 0; i < list.length; i++) list[i].setAttribute('opacity', v.toFixed(3)); }
    function show(el, on) { if (el) el.setAttribute('opacity', on ? '1' : '0'); }
    function rot(l, deg) { if (l) l.el.setAttribute('transform', 'rotate(' + deg.toFixed(1) + ' ' + l.px + ' ' + l.py + ')'); }

    var target = range.value / range.max;   // 슬라이더가 가리키는 값
    var shown = target;                     // 화면에 그려지는 값 (target 을 따라감)

    function drawStatic(t) {
      knob.setAttribute('transform', 'translate(' + (TRACK * (range.value / range.max)).toFixed(1) + ' 0)');
      setOpacity(g2025, 1 - smooth(0, 0.25, t));
      setOpacity(g2026, smooth(0.75, 1, t));
      range.setAttribute('aria-valuetext', range.value / range.max < 0.5 ? '2025년' : '2026년');
      // 버튼: 2025 쪽이면 '2026으로', 2026 쪽이면 '2025로 되감기'
      var at2026 = target >= 0.5;
      if (at2026 !== scene.classList.contains('is-2026')) {
        scene.classList.toggle('is-2026', at2026);
        if (rewind) rewind.setAttribute('aria-label', at2026 ? '2025로 되감기' : '2026으로');
      }
    }

    function drawPeople(t, dt) {
      var busy = false;
      for (var i = 0; i < agents.length; i++) {
        var ag = agents[i];
        var p = clamp((t - ag.delay) / WIN);
        if (ag.kind === 'leave') { ag.a.setAttribute('opacity', (1 - p).toFixed(3)); ag.p = p; continue; }

        var moving = ag.p >= 0 && Math.abs(p - ag.p) > 1e-5;
        ag.p = p;
        var x = ag.dx * p, y = ag.dy * p;

        if (!ag.run || reduce) {
          // 달리는 그림이 없으면 예전처럼 위치만 이동
          ag.a.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
          show(ag.a, p < 0.5); show(ag.b, p >= 0.5);
          if (ag.b) ag.b.setAttribute('transform', 'translate(' + (x - ag.dx).toFixed(1) + ' ' + (y - ag.dy).toFixed(1) + ')');
          continue;
        }

        var running = p > 0 && p < 1;
        show(ag.a, p <= 0);
        show(ag.b, p >= 1);
        show(ag.run, running);
        if (!running) {
          ag.swing = 0;
          ag.a.removeAttribute('transform');
          if (ag.b) ag.b.setAttribute('transform', 'translate(0 0)');
          continue;
        }

        // 팔다리: 움직이는 동안 흔들고, 멈추면 디자인 자세(0)로 천천히 돌아감
        ag.swing += ((moving ? 1 : 0) - ag.swing) * Math.min(1, dt * 10);
        if (moving) ag.phase += dt * STRIDE * 6.2832;
        var s = (1 - Math.cos(ag.phase)) / 2 * ag.swing;          // 0..1
        var bob = -Math.abs(Math.sin(ag.phase)) * 2.2 * ag.swing;  // 위아래 통통
        // 정면 걸음: 다리를 번갈아 들어 올리고, 팔은 살짝만 흔듦
        var w = Math.sin(ag.phase) * ag.swing;
        if (ag.legB) ag.legB.el.setAttribute('transform', 'translate(0 ' + (-Math.max(0, w) * LEG).toFixed(1) + ')');
        if (ag.legF) ag.legF.el.setAttribute('transform', 'translate(0 ' + (-Math.max(0, -w) * LEG).toFixed(1) + ')');
        rot(ag.armB,  ARM * w);
        rot(ag.armF,  ARM * w);
        ag.run.setAttribute('transform',
          'translate(' + (ag.cx + x).toFixed(1) + ' ' + (ag.cy + y + bob).toFixed(1) + ')');
        if (moving || ag.swing > 0.01) busy = true;
      }
      return busy;
    }

    // 애니메이션 루프: shown 을 target 쪽으로 일정 속도로 이동
    var raf = 0, last = 0;
    function tick(now) {
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      var diff = target - shown;
      var step = SPEED * dt;
      shown = reduce || Math.abs(diff) <= step ? target : shown + (diff > 0 ? step : -step);
      drawStatic(shown);
      var busy = drawPeople(shown, dt);
      if (shown !== target || busy) raf = requestAnimationFrame(tick);
      else { raf = 0; last = 0; }
    }
    function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }

    range.addEventListener('input', function () {
      target = range.value / range.max; drawStatic(shown); kick();
      if (window.sceneLockSet) window.sceneLockSet(scene, target * 0.9);   // 스크롤 진행도도 같이 맞춤
    });
    // 스크롤 고정: 스크롤하면 슬라이더가 같이 움직이며 사람들이 흩어지고, 되돌리면 다시 모인다
    if (scene.hasAttribute('data-lock') && window.sceneLock) {
      window.addEventListener('scenelock', function () {
        // 조금만 내려도 2026 으로 뛰어가고, 다시 올리면 2025 로 돌아감
        var p = window.sceneLock(scene), to = target;
        if (p > 0.12) to = 1; else if (p < 0.08) to = 0;
        if (to === target) return;
        range.value = to * range.max; target = to; drawStatic(shown); kick();
      });
    }
    range.addEventListener('pointerdown', function () { scene.classList.add('is-dragging'); });
    window.addEventListener('pointerup', function () { scene.classList.remove('is-dragging'); });

    // 버튼: 2025 쪽이면 2026으로 보내고, 2026 쪽이면 되감음. 손잡이는 바로 가고 사람들은 뛰어서 따라감
    if (rewind) {
      rewind.addEventListener('click', function () {
        var to = target >= 0.5 ? 0 : 1;
        range.value = to * range.max; target = to; drawStatic(shown); kick();
        if (window.sceneLockSet) window.sceneLockSet(scene, to * 0.9);
      });
      rewind.addEventListener('pointerenter', function () { scene.classList.add('is-rewind-hover'); });
      rewind.addEventListener('pointerleave', function () { scene.classList.remove('is-rewind-hover'); });
    }

    drawStatic(shown);
    drawPeople(shown, 0);
  }

  document.querySelectorAll('.scene-slider').forEach(initSceneSlider);
})();
