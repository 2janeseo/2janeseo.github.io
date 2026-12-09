/* 영수증 (#frame-16), Figma Frame 18, 21
   - 위쪽 출력구에 정가 영수증이 걸려 있다 (합계 ₩110,000, × 1.0).
   - 장면에서 스크롤을 한 번 하면 웃돈 줄이 한 줄씩 끼어들며 영수증이 아래로 길어진다.
     한 줄씩 빠르게 늘어났다가 탁 멈추고, 잠깐 쉬고 다시 늘어난다.
   - 웃돈 줄이 나올 때마다 위쪽 금액과 배수, 영수증 합계가 올라가고, 다 나오면 STOP 도장이 찍힌다.
   - 위로 스크롤하면 처음 상태로 돌아간다. */
(function () {
  'use strict';

  var NAVY = '#364E7B', RED = '#3FC6E2';   // 강조는 하늘색으로 통일
  var GROW_MS = 280, HOLD_MS = 150, START_MS = 120, STAMP_DELAY = 220;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var scene = document.querySelector('.receipt-scene');
  var stage = scene && scene.querySelector('.rr-stage');
  if (!stage) return;

  function won(v) { return '₩' + Math.round(v).toLocaleString('en-US'); }
  function times(v) { return '× ' + v.toFixed(1); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 4); }
  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }

  var tops = scene.querySelectorAll('.rc-top');
  var cols = Array.prototype.map.call(stage.querySelectorAll('.rr-col'), function (el) {
    var top = tops[el.getAttribute('data-side') === 'L' ? 0 : 1];
    return {
      base: +el.getAttribute('data-base'), prem: JSON.parse(el.getAttribute('data-prem')),
      wrap: el.querySelector('.rr-wrap'), paper: el.querySelector('.rr-paper'),
      rows: Array.prototype.slice.call(el.querySelectorAll('.rr-row')),
      slot: el.querySelector('.rr-slot'), stamp: el.querySelector('.rr-stamp'),
      total: el.querySelector('.rr-total b'), mult: el.querySelector('.rr-mult b'),
      amount: top.querySelector('.rc-amount'), topMult: top.querySelector('.rc-mult')
    };
  });

  // 장면 폭에 맞춰 1920 좌표 무대를 축소
  function fit() { stage.style.setProperty('--rr-s', scene.clientWidth / 1920); }

  // 아래쪽 톱니 가장자리 (위쪽은 출력구 안에 들어가 있음)
  function zigzag(w, h) {
    var t = 8, d = 5, p = ['0px 0px', w + 'px 0px'], x;
    for (x = w; x >= 0; x -= t) p.push(x + 'px ' + (h - (x / t % 2 ? d : 0)) + 'px');
    return 'polygon(' + p.join(',') + ')';
  }

  function sum(c, k) { var t = c.base; for (var i = 0; i < k; i++) t += c.prem[i]; return t; }

  // 웃돈 줄을 f 줄만큼 펼침 (2.4 이면 두 줄은 다 나오고 세 번째 줄은 40%)
  function setRows(c, f) {
    c.rows.forEach(function (r, k) {
      var p = clamp(f - k);
      r.style.height = (c.rh[k] * p).toFixed(2) + 'px';
      r.style.paddingTop = (c.pad * p).toFixed(2) + 'px';
      r.style.opacity = p.toFixed(3);
    });
    c.paper.style.clipPath = zigzag(c.paper.offsetWidth, c.paper.offsetHeight);
  }

  function measure() {
    cols.forEach(function (c) {
      c.rows.forEach(function (r) { r.style.height = r.style.paddingTop = r.style.opacity = ''; });
      var cs = getComputedStyle(c.rows[0]);
      c.pad = parseFloat(cs.paddingTop);
      // height 값이 안쪽 여백을 포함하는지에 따라 줄 높이를 잼
      c.rh = c.rows.map(function (r) { return r.offsetHeight - (cs.boxSizing === 'border-box' ? 0 : c.pad); });
      // 도장은 종이 밖으로 걸치도록 종이 바깥 층에 둠
      if (c.stamp.parentNode !== c.wrap) c.wrap.appendChild(c.stamp);
      var mid = c.rows[Math.floor(c.rows.length / 2) - 1];
      c.stamp.style.top = (mid.getBoundingClientRect().top - c.wrap.getBoundingClientRect().top) / (scene.clientWidth / 1920) - 40 + 'px';
    });
  }

  var state = 'idle', runId = 0;   // idle: 정가 영수증, run: 웃돈 줄이 붙는 중, done: 다 붙음

  function show(c, value, done) {
    c.amount.textContent = won(value);
    c.topMult.textContent = times(value / c.base);
    c.amount.style.fill = done ? RED : NAVY;
    c.total.textContent = won(value);
    c.mult.textContent = times(value / c.base);
    c.total.classList.toggle('rr-red', value > c.base);
  }

  function reset() {
    runId++; state = 'idle';
    cols.forEach(function (c) {
      setRows(c, 0);
      c.slot.style.transform = '';
      c.stamp.style.opacity = '0';
      show(c, c.base, false);
    });
    if (window.sceneLockReady) window.sceneLockReady(scene, false);
  }

  function finish() {
    runId++; state = 'done';
    cols.forEach(function (c) {
      setRows(c, c.rows.length);
      c.stamp.style.opacity = '1';
      c.stamp.style.transform = 'rotate(-12deg)';
      show(c, sum(c, c.prem.length), true);
    });
    if (window.sceneLockReady) window.sceneLockReady(scene, true);
  }

  function run() {
    if (reduce) { finish(); return; }
    var id = ++runId; state = 'run';
    var begin = performance.now() + START_MS;
    cols.forEach(function (c) { c.k = 0; c.phase = 'grow'; c.t0 = begin; c.value = c.base; c.goal = c.base; c.done = false; });
    function frame(now) {
      if (id !== runId) return;
      var alive = false;
      cols.forEach(function (c) { if (tick(c, now)) alive = true; });
      if (alive) requestAnimationFrame(frame);
      else { state = 'done'; if (window.sceneLockReady) window.sceneLockReady(scene, true); }
    }
    requestAnimationFrame(frame);
  }

  function tick(c, now) {
    if (now < c.t0) return true;
    var f = c.k, sy = 0;
    if (c.phase === 'grow') {
      var t = clamp((now - c.t0) / GROW_MS);
      f = c.k + easeOut(t);
      sy = Math.sin(now / 11) * 0.5;            // 출력구 떨림
      if (t >= 1) { c.k++; f = c.k; c.phase = 'hold'; c.t0 = now; c.goal = sum(c, c.k); }
    } else if (c.phase === 'hold') {
      var h = (now - c.t0) / 1000;
      f = c.k + Math.exp(-h * 14) * Math.sin(h * 46) * 0.05;   // 멈출 때 탁 튕김
      if (now - c.t0 >= HOLD_MS) {
        f = c.k; c.t0 = now;
        c.phase = c.k < c.rows.length ? 'grow' : 'end';
      }
    } else if (c.phase === 'end' && !c.done && now - c.t0 > STAMP_DELAY) {
      c.done = true; c.stampT = now;
    }
    setRows(c, Math.min(f, c.rows.length));
    c.slot.style.transform = sy ? 'translateY(' + sy.toFixed(2) + 'px)' : '';

    // 위쪽 금액과 영수증 합계가 따라 올라감
    c.value += (c.goal - c.value) * 0.2;
    if (Math.abs(c.goal - c.value) < 300) c.value = c.goal;
    show(c, c.value, c.done);

    // 도장 쾅
    if (c.done) {
      var k = Math.min(1, (now - c.stampT) / 380);
      var sc = 1.9 - 0.9 * (1 - Math.pow(1 - k, 3));
      c.stamp.style.opacity = Math.min(1, k * 2.5).toFixed(3);
      c.stamp.style.transform = 'rotate(-12deg) scale(' + sc.toFixed(3) + ')';
      return k < 1 || c.value !== c.goal;
    }
    return true;
  }

  // 스크롤 고정 진행도로 시작과 되돌림을 판단
  function onLock() {
    var p = window.sceneLock ? window.sceneLock(scene) : null;
    if (p === null || p === undefined) return;
    if (p >= 1) { if (state !== 'done') finish(); return; }
    if (state === 'idle' && p > 0) {
      window.sceneLockSet(scene, 0.9);           // 이후 스크롤은 다 붙을 때까지 대기
      run();
    } else if (state !== 'idle' && p < 0.9 - 1e-3) {
      window.sceneLockSet(scene, 0);              // 위로 스크롤: 처음 상태로
      reset();
    }
  }

  // 고정이 없는 환경: 장면이 화면에 들어오면 시작
  function onScroll() {
    if (window.sceneLock && window.sceneLock(scene) !== null) return;
    var r = scene.getBoundingClientRect(), vh = window.innerHeight;
    if (state === 'idle' && r.top < vh * 0.4) run();
    else if (state !== 'idle' && r.top > vh) reset();
  }

  fit();
  window.addEventListener('resize', function () { fit(); measure(); if (state === 'done') finish(); else if (state === 'idle') reset(); });
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
    fit(); measure(); reset(); onLock(); onScroll();
    window.addEventListener('scenelock', onLock);
    window.addEventListener('scroll', onScroll, { passive: true });
  });
})();
