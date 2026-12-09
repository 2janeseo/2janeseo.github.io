/* 인트로가 끝나면 처음 한 번만, 출력구에서 티켓 전체가 인쇄됨 (#frame-03)
   - 벽(기계 앞판)에서 튀어나온 출력구의 앞쪽 입구로 종이가 앞으로 나왔다가 아래로 휘어 늘어진다.
   - 휜 면은 캔버스에 줄 단위로 그리고, 벽에서 떨어진 만큼 그림자가 진다.
   - 처음에는 종이 끝만 살짝 나와 있고 "스크롤해서 출력하기" 안내가 뜬다.
     아래로 스크롤하면 인쇄가 시작된다. 앞부분은 빠르게 지나가고(더 스크롤하면 조금 더 빨라짐),
     마지막 첫 장면은 프린터처럼 끊어가며 천천히 나온다.
   - 다 나오면 종이가 벽 쪽으로 펴지고, 덮개를 걷어서 실제 장면(같은 위치)이 드러난다. */
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Figma 프레임(1920) 기준 좌표
  var PW = 1334, CX = 960, SLOT = 100;          // 종이 폭, 가운데, 종이가 나오는 높이
  var Z0 = 46, VIEW = 0.6;                      // 출력구가 튀어나온 정도, 살짝 위에서 내려다보는 정도
  var CURL = 70 * Math.PI / 180, CURL_LEN = 110; // 앞으로 나오는 각도, 아래로 꺾이는 길이
  var DS = 2;                                    // 줄 간격 (종이 단위)
  var SLOW_PX = 472, SLOW_T = 2400, STEPS = 28;  // 천천히 끊어 나오는 길이, 시간, 횟수
  var RELAX = 900;                               // 다 나온 뒤 종이가 펴지는 시간
  var TOP = 80;                                  // 기계 앞판이 첫 장면 위로 올라가는 높이
  var played = false;
  // 출력되는 티켓의 타공 구멍 위치 (종이 위쪽부터, 1920 기준). 이 자리는 그려진 원 대신 실제로 뚫어 뒤 벽이 보이게
  var HOLES = [639.5, 1450.7, 2531.3, 3611.8, 3817.9, 4692.3, 4898.4, 5772.9, 6375.2, 6853.4, 7934.0, 8632.3, 9014.5, 10095.0, 11175.6, 12256.1, 13336.7, 14119.1, 14417.2, 15497.7, 16578.3, 17658.8, 18739.3, 19422.3, 19819.9, 20900.4, 21980.9, 23061.5, 24142.0, 24802.4];
  var HR = 38;

  var strip = new Image();
  function preload() { if (!strip.src) strip.src = 'images/print-strip.jpg?v=1210b'; }

  // 스냅 스크롤과 같은 기준으로 장면 위치 계산
  function sceneY(el) {
    var r = el.getBoundingClientRect(), vh = window.innerHeight;
    var y = window.scrollY + r.top - (r.height < vh ? (vh - r.height) / 2 : 0);
    return Math.max(0, Math.min(y, document.documentElement.scrollHeight - vh));
  }

  // 1ms 단위 이동 거리
  function profile(H, slow) {
    var fast = H - slow, vs = slow / SLOW_T;
    var UP = 600, DOWN = 1000, vmax = H / 2600;
    var hold = Math.max(0, (fast - vmax / 2 * UP - (vmax + vs) / 2 * DOWN) / vmax);
    var T1 = Math.round(UP + hold + DOWN), d = 0, out = [0], t;
    for (t = 1; t <= T1; t++) {
      var v;
      if (t < UP) v = vmax * (1 - Math.cos(t / UP * Math.PI)) / 2;
      else if (t < UP + hold) v = vmax;
      else v = vs + (vmax - vs) * (1 + Math.cos((t - UP - hold) / DOWN * Math.PI)) / 2;
      d += v; out.push(d);
    }
    var sc = fast / d;
    out = out.map(function (x) { return x * sc; });
    // 한 줄씩 뚝뚝 밀려 나옴
    for (t = 1; t <= SLOW_T; t++) {
      var u = t / SLOW_T * STEPS, n = Math.floor(u), f = u - n;
      var e = f < .45 ? 1 - Math.pow(1 - f / .45, 2) : 1;
      out.push(fast + slow * Math.min(1, (n + e) / STEPS));
    }
    return { d: out, slowFrom: T1 };
  }

  // 종이 모양: 출력구에서 길이 s 만큼 간 지점의 높이 y, 벽에서 떨어진 거리 z, 기울기 th
  function curve(k) {
    var pts = [], y = SLOT, z = Z0 * k, s;
    for (s = 0; s <= 1600; s += DS) {
      var th = CURL * k * Math.exp(-s / CURL_LEN);
      pts.push({ y: y, z: z, th: th });
      y += Math.cos(th) * DS; z += Math.sin(th) * DS;
    }
    return pts;
  }

  // 인쇄 중에는 스크롤 입력을 막음
  var onScrollIntent = null;   // 출력 중 아래로 스크롤했을 때 할 일
  function stopInput(e) {
    if (e.type === 'keydown' && !/Arrow|Page|Home|End| /.test(e.key)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var down = e.type === 'wheel' ? e.deltaY > 0 : e.type === 'touchmove' ? true : /ArrowDown|PageDown|End| /.test(e.key);
    if (down && onScrollIntent) onScrollIntent();
  }
  function lockInput(on) {
    var f = on ? 'addEventListener' : 'removeEventListener';
    ['wheel', 'touchmove', 'keydown'].forEach(function (t) { window[f](t, stopInput, { capture: true, passive: false }); });
  }

  var ROLLER = '<svg class="pi-roller CLS" viewBox="0 0 220 60" aria-hidden="true">' +
    '<defs><linearGradient id="pi-rubber-CLS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A505B"/><stop offset=".35" stop-color="#1A1D23"/><stop offset="1" stop-color="#050608"/></linearGradient></defs>' +
    '<path d="M0 8 Q0 0 8 0 H220 V26 C200 26 190 50 168 50 C146 50 140 32 118 32 C96 32 90 54 66 54 C42 54 36 36 16 36 C6 36 0 42 0 48 Z" fill="url(#pi-rubber-CLS)"/>' +
    '<path d="M6 5 H214" stroke="#fff" stroke-opacity=".45" stroke-width="2"/>' +
    '<path d="M168 46 C150 46 144 30 118 30" stroke="#fff" stroke-opacity=".18" stroke-width="2" fill="none"/></svg>';

  function play(scene, done) {
    if (!scene) return;
    if (played || reduce) { printed(); window.scrollTo(0, sceneY(scene)); if (done) done(); return; }
    played = true;
    preload();
    lockInput(true);

    // 실제 장면이 잠깐이라도 보이지 않게 덮개(기계 앞판)부터 깔고 이동
    var ov = document.createElement('div'); ov.className = 'pi-cover';
    document.body.appendChild(ov);
    window.scrollTo(0, sceneY(scene));

    var r = scene.getBoundingClientRect(), k = r.width / 1920, vh = window.innerHeight;
    var SH = Math.ceil((vh - r.top) / k);            // 장면 위쪽부터 화면 아래까지 (1920 기준)
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    ov.innerHTML =
      '<div class="pi-stage">' +
        '<div class="pi-recess"></div>' +
        '<canvas class="pi-canvas pi-shadow"></canvas><canvas class="pi-canvas"></canvas>' +
        '<div class="pi-slot"><div class="pi-hshadow"></div><div class="pi-htop"></div>' +
          '<div class="pi-rod"><i class="pi-cap l"></i><i class="pi-cap r"></i></div>' +
          '<div class="pi-front"><div class="pi-mouth"></div></div>' +
          ROLLER.replace(/CLS/g, 'l') + ROLLER.replace(/CLS/g, 'r') +
        '</div>' +
        '<div class="pi-hint"><span>스크롤해서 출력하기</span><i></i></div>' +
      '</div>';
    var stage = ov.firstChild, cvs = stage.querySelectorAll('canvas');
    var sh = cvs[0], cv = cvs[1], sx = sh.getContext('2d'), ctx = cv.getContext('2d');
    var slot = stage.querySelector('.pi-slot'), hint = stage.querySelector('.pi-hint');
    stage.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;height:' + SH + 'px;transform:scale(' + k + ')';
    var mbTop = r.top - TOP * k;                                // 페이지 배경과 같은 위치에서 앞판 시작
    ov.style.setProperty('--mb-top', mbTop + 'px');
    var rim = document.createElement('div'); rim.className = 'pi-rim'; rim.style.top = mbTop + 'px';
    ov.insertBefore(rim, stage);
    [sh, cv].forEach(function (c) { c.width = Math.round(1920 * k * dpr); c.height = Math.round(SH * k * dpr); c.style.height = SH + 'px'; });
    sx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);

    var H = 0, srcK = 1;

    // v: 나온 종이 길이, bend: 휨 정도 (1 휨, 0 벽에 붙음), blur: 빠를 때 흐림
    function draw(v, bend, blur) {
      ctx.clearRect(0, 0, 1920, SH); sx.clearRect(0, 0, 1920, SH);
      cv.style.filter = blur > 0 ? 'blur(' + blur.toFixed(2) + 'px)' : 'none';
      if (v <= 0) return;
      var pts = curve(bend), n = Math.min(pts.length - 1, Math.floor(v / DS)), i, x = CX - PW / 2;

      // 벽 그림자: 벽에서 떨어진 만큼 왼쪽 아래로 밀림 (흐림은 CSS)
      sx.fillStyle = 'rgba(0,1,6,' + (0.9 * bend).toFixed(3) + ')';   // 펴지면 사라짐
      sx.beginPath();
      for (i = 0; i <= n; i += 4) sx.lineTo(x - pts[i].z * 0.7 - 10, pts[i].y + pts[i].z * 0.45 + 8);
      for (i = n - (n % 4); i >= 0; i -= 4) sx.lineTo(x + PW - pts[i].z * 0.7 + 6, pts[i].y + pts[i].z * 0.45 + 8);
      sx.closePath(); sx.fill();

      // 종이: 출력구 쪽부터 한 줄씩 (폭은 그대로, 앞으로 나온 만큼 아래로 보임)
      var top = H - v, ys = [];
      for (i = 0; i < n; i++) {
        var p = pts[i], q = pts[i + 1];
        var y0 = p.y + (p.z - Z0 * bend) * VIEW, y1 = q.y + (q.z - Z0 * bend) * VIEW;
        ys.push(y0);
        if (y0 > SH) break;
        ctx.drawImage(strip, 0, (top + i * DS) * srcK, strip.naturalWidth, DS * srcK, x, y0, PW, Math.max(0.8, y1 - y0 + 0.8));
      }

      // 굴곡 빛: 꺾이는 곳이 가장 밝고, 늘어진 면은 살짝 어둡고, 출력구 바로 아래는 그림자
      var m = ys.length;
      if (m > 1 && bend > 0) {
        var yA = ys[0], yB = Math.min(SH, ys[m - 1]);
        var g = ctx.createLinearGradient(0, yA, 0, yB), step = Math.max(1, Math.floor(m / 60));
        for (i = 0; i < m; i += step) {
          var b = Math.sin(pts[i].th + Math.PI / 4);
          var dim = (1 - (b - 0.707) / 0.293) * 0.11 * bend;
          var bar = Math.max(0, 1 - (ys[i] - yA) / 34) * 0.4 * bend;
          var off = (ys[i] - yA) / Math.max(1, yB - yA);
          g.addColorStop(Math.min(1, Math.max(0, off)), 'rgba(12,18,34,' + Math.min(0.8, dim + bar).toFixed(3) + ')');
        }
        ctx.fillStyle = g; ctx.fillRect(x, yA, PW, yB - yA);
        for (i = 0; i < m; i++) if (pts[i].th < Math.PI / 4) break;
        if (i < m) {
          var yc = ys[i], g2 = ctx.createLinearGradient(0, yc - 26, 0, yc + 26);
          g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(.5, 'rgba(255,255,255,' + (0.55 * bend).toFixed(3) + ')'); g2.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g2; ctx.fillRect(x, yc - 26, PW, 52);
        }
      }

      // 타공 구멍 뚫기: 종이와 그림자에서 같은 자리를 지움 (그림자도 구멍 모양을 따라감)
      var cnt = ys.length;
      if (cnt > 1) {
        ctx.save(); sx.save();
        ctx.globalCompositeOperation = sx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = sx.fillStyle = '#000';
        for (var h = 0; h < HOLES.length; h++) {
          var rel = HOLES[h] - top;                       // 출력구에서 구멍까지 종이 길이
          if (rel < -HR || rel > cnt * DS + HR) continue;
          var j = Math.max(0, Math.min(cnt - 2, Math.floor(rel / DS)));
          var f = rel / DS - j, yy = ys[j] + (ys[j + 1] - ys[j]) * f + (rel < 0 ? rel : 0);
          var sq = Math.max(0.2, (ys[j + 1] - ys[j]) / DS), P = pts[j];
          ctx.beginPath();
          ctx.ellipse(x, yy, HR, HR * sq, 0, 0, Math.PI * 2);
          ctx.ellipse(x + PW, yy, HR, HR * sq, 0, 0, Math.PI * 2);
          ctx.fill();
          var syy = P.y + (rel - j * DS) + P.z * 0.45 + 8, ox = -P.z * 0.7;
          sx.beginPath();
          sx.ellipse(x + ox - 2, syy, HR, HR, 0, 0, Math.PI * 2);
          sx.ellipse(x + PW + ox - 2, syy, HR, HR, 0, 0, Math.PI * 2);
          sx.fill();
        }
        ctx.restore(); sx.restore();
      }
    }

    function finish() { onScrollIntent = null; printed(); ov.remove(); lockInput(false); if (done) done(); }

    var TIP = 64;   // 기다리는 동안 출력구 밖으로 나와 있는 종이 끝

    // 처음에 찍찍 두세 번 조금 나오다 멈춘 뒤, 스크롤 안내를 띄우고 기다림
    function wait() {
      H = PW * strip.naturalHeight / strip.naturalWidth; srcK = strip.naturalWidth / PW;
      var JERKS = 3, MOVE = 170, PAUSE = 260, t0 = performance.now();
      (function jerk(now) {
        var t = now - t0, per = MOVE + PAUSE, n = Math.min(JERKS, Math.floor(t / per)), f = (t - n * per) / MOVE;
        var moving = n < JERKS && f < 1;
        var e = n >= JERKS ? 0 : moving ? 1 - Math.pow(1 - f, 3) : 1;
        draw(TIP * Math.min(1, (n + e) / JERKS), 1, 0);
        slot.style.transform = moving ? 'translate(' + ((Math.random() - .5) * .8).toFixed(2) + 'px,' + (Math.random() * .8).toFixed(2) + 'px)' : 'none';
        if (n < JERKS) { requestAnimationFrame(jerk); return; }
        hint.classList.add('is-on');
        onScrollIntent = function () { onScrollIntent = null; hint.classList.remove('is-on'); start(); };
      })(t0);
    }

    function start() {
      var p = profile(H, SLOW_PX), D = p.d, END = D.length - 1, last = performance.now(), tt = 0, boost = 1;
      // 빠른 구간에서 더 스크롤하면 조금 빨라짐 (천천히 나오는 구간은 그대로)
      onScrollIntent = function () { if (tt < p.slowFrom) boost = Math.min(2.6, boost + 0.35); };
      (function step(now) {
        var dt = Math.min(50, now - last); last = now;
        boost = 1 + (boost - 1) * 0.94;
        tt += tt < p.slowFrom ? dt * boost : dt;
        var t = Math.round(tt);
        if (t <= END) {
          var dd = D[t] < TIP ? TIP : D[t];
          var sp = t > 0 ? D[t] - D[t - 1] : 0;
          draw(dd, 1, sp > 4 ? Math.min(2.2, (sp - 4) / 4) : 0);
          slot.style.transform = t > p.slowFrom || sp > 1 ? 'translate(' + ((Math.random() - .5) * .8).toFixed(2) + 'px,' + (Math.random() * .8).toFixed(2) + 'px)' : 'none';
          requestAnimationFrame(step); return;
        }
        // 다 나오면 휜 종이가 벽 쪽으로 펴짐
        slot.style.transform = 'none';
        var e = Math.min(1, (t - END - 250) / RELAX);
        draw(H, e <= 0 ? 1 : Math.pow(1 - e, 3), 0);
        if (e < 1) { requestAnimationFrame(step); return; }
        // 실제 장면과 같은 자리에서 멈추면 덮개를 걷음 (페이지 배경도 같은 기계 앞판이라 그대로 이어짐)
        onScrollIntent = null;
        ov.classList.add('is-done');
        setTimeout(finish, 260);
      })(last);
    }
    // 찢어진 조각이 화면 밖으로 다 빠지고 잠깐 쉰 뒤 기다림 상태로
    setTimeout(function () {
      if (strip.complete && strip.naturalWidth) wait();
      else { strip.onload = wait; strip.onerror = finish; }
    }, 1300);
  }

  // 인쇄가 끝났거나 인쇄 없이 첫 장면까지 내려오면 기계 앞판 배경을 보임 (첫 화면에서는 숨김)
  function printed() { document.documentElement.classList.add('is-printed'); }
  window.addEventListener('scroll', function () {
    var f = document.getElementById('frame-03');
    if (f && !document.querySelector('.pi-cover') && f.getBoundingClientRect().top < window.innerHeight * 0.5) printed();
  }, { passive: true });

  // 출력이 끝난 뒤에도 기계 앞판과 들어간 프레임을 배경으로 유지 (#frame-03 부터 끝까지)
  function machineBg() {
    var first = document.getElementById('frame-03'), story = first && first.parentNode;
    if (!first) return;
    var bg = document.createElement('div'); bg.className = 'machine-bg'; bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = '<div class="mb-recess"></div>';
    document.body.insertBefore(bg, document.body.firstChild);
    var rec = bg.firstChild;
    function place() {
      var r = first.getBoundingClientRect(), s = story.getBoundingClientRect(), k = r.width / 1920;
      var top = window.scrollY + r.top - TOP * k, end = document.documentElement.scrollHeight;
      bg.style.top = top + 'px'; bg.style.height = (end - top) + 'px';
      rec.style.cssText = 'left:' + (s.left + 70 * k) + 'px;width:' + (1780 * k) + 'px;top:' + ((TOP - 46) * k - 2) + 'px;bottom:' + (-60 * k) + 'px;border-radius:' + (30 * k) + 'px';
    }
    place();
    window.addEventListener('resize', place);
    window.addEventListener('load', place);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', machineBg); else machineBg();

  window.PrintIntro = { preload: preload, play: play };
})();
