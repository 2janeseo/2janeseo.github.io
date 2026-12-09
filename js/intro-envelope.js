/* 첫 장면 (#frame-01 = Figma Frame 01 + 02): 봉투를 누르면 초대장이 빠져나온다
   ① 처음: 봉투 속 초대장 (Figma Frame 01 그림 그대로) + '눌러서 초대장 꺼내기'
   ② 누르면: 봉투는 아래로 내려가고 초대장은 위로 쑥 빠져나옴 (주머니 안에 있는 동안은 반투명 종이 너머로 뿌옇게 보임)
   ③ 봉투가 사라지며 초대장이 화면 가운데로 커지면서 Figma Frame 02 와 같은 자리에 놓인다.
   ④ 초대장을 누르면 3D 종이 티켓(ticket-3d.js)이 화면 가운데로 와서 뒷면으로 뒤집힌다.
   ⑤ 뒷면을 아래로 드래그하면 절취선을 따라 찢어져
      양옆으로 날아가면서 그 뒤로 다음 장면(프린터 출력구)이 나타난다. 봉투 화면은 화면 높이를 다 차지해서 출력구가 미리 보이지 않는다.
   초대장·봉투 그림은 Figma 이미지 그대로 쓴다 (색·글꼴·질감 그대로).
   움직이는 동안에는 SVG 필터를 쓰지 않는다 (큰 그림에 필터를 걸면 Mac 브라우저에서 프레임이 끊겨 모션이 안 보임):
   주머니 너머로 뿌옇게 보이는 효과 = 반투명 흰 사각형, 그림자 = 티켓 모양을 미리 흐리게 만든 그림(img-02-shadow.png). */
(function () {
  'use strict';

  var EX = 137, EY = 77, ESX = 1647 / 1673, ESY = 925 / 940;   // 봉투 그림 위치·배율
  var T_BOX = [50, 177, 1573, 580];                              // img-02 안에서 티켓이 차지하는 부분
  // 봉투 속 티켓 자리 → 마지막 자리 (Figma Frame 02: 이미지 260,146 / 1401×787)
  var START = [EX + 243 * ESX, EY + 166 * ESY, 1186 * ESX, 469 * ESY];
  var FS = 1401 / 1673;
  var END = [260 + 50 * FS, 146 + 177 * (787 / 940), 1573 * FS, 580 * (787 / 940)];
  var LIFT = 170, ENV_DROP1 = 180, ENV_DROP2 = 300;   // 빠져나올 때 티켓은 위로, 봉투는 아래로
  var P1 = 950, P2 = 1900;                            // 1단계(빠져나옴) · 2단계(앞으로 나옴) 끝나는 시간
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function boxMatrix(b) {   // img-02 좌표 → 화면 상자
    var sx = b[2] / T_BOX[2], sy = b[3] / T_BOX[3];
    return 'matrix(' + sx.toFixed(5) + ' 0 0 ' + sy.toFixed(5) + ' ' + (b[0] - T_BOX[0] * sx).toFixed(2) + ' ' + (b[1] - T_BOX[1] * sy).toFixed(2) + ')';
  }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    var full = $('.iv-full'), env = $('.iv-env'), ticket = $('.iv-ticket'), tm = $('.iv-ticket-m');
    var shade = $('.iv-shade'), veil = $('.iv-veil'), veilEnv = $('.iv-veil-env'), vm = $('.iv-veil-m'), hint = $('.iv-hint'), hit = $('.iv-hit');
    var opened = false, t0 = 0;

    // 마우스를 따라 봉투째 살짝 기울고, 초대장 위로 진주빛 홀로그램이 지나감 (3D 초대장과 같은 느낌)
    var svg = scene.querySelector('.intro-svg');
    var holo = document.createElement('div'); holo.className = 'iv-holo'; holo.setAttribute('aria-hidden', 'true');
    var holoT = document.createElement('div'); holoT.className = 'iv-holo-t'; holo.appendChild(holoT);
    scene.appendChild(holo);
    var tilt = { x: 0, y: 0, mx: 0, my: 0, on: true, raf: 0 };
    function placeHolo() {
      // 홀로그램 층을 svg 와 같은 자리 · 크기로, 초대장 그림과 같은 변환으로
      var tf = svg.style.transform; svg.style.transform = 'none';
      var sr = svg.getBoundingClientRect(), pr = scene.getBoundingClientRect();
      svg.style.transform = tf;
      holo.style.left = (sr.left - pr.left) + 'px'; holo.style.top = (sr.top - pr.top) + 'px';
      holo.style.width = svg.clientWidth + 'px'; holo.style.height = svg.clientHeight + 'px';
      var w = svg.clientWidth, h = svg.clientHeight, k = Math.min(w / 1920, h / 1080);
      var ox = (w - 1920 * k) / 2, oy = (h - 1080 * k) / 2;
      var m = tm.transform.baseVal.consolidate();
      if (!m) return;
      m = m.matrix;
      // 초대장 전체를 살짝 줄인 바깥 묶음(.iv-fit)의 변환도 함께 곱함
      var fit = svg.querySelector('.iv-fit'), fc = fit && fit.transform.baseVal.consolidate();
      if (fc) m = fc.matrix.multiply(m);
      holoT.style.transform = 'matrix(' + [m.a * k, m.b * k, m.c * k, m.d * k, m.e * k + ox, m.f * k + oy].map(function (v) { return v.toFixed(4); }).join(',') + ')';
    }
    function applyTilt() {
      // 기울기와 함께 마우스 쪽으로 조금 따라 움직임 (위아래 · 좌우)
      var tf = 'translate(' + (tilt.y * 90).toFixed(1) + 'px,' + (-tilt.x * 90).toFixed(1) + 'px) rotateX(' + (-tilt.x * 57.3).toFixed(2) + 'deg) rotateY(' + (tilt.y * 57.3).toFixed(2) + 'deg)';
      svg.style.transform = holo.style.transform = tf;
      holoT.style.backgroundPositionX = (50 + (tilt.y * 1.1 - tilt.x * 0.7) * 420).toFixed(1) + '%';
    }
    function tiltStep() {
      tilt.raf = 0;
      var gx = tilt.on ? -tilt.my * 0.14 : 0, gy = tilt.on ? tilt.mx * 0.14 : 0;   // 위아래 · 좌우 같은 세기
      tilt.x += (gx - tilt.x) * 0.08; tilt.y += (gy - tilt.y) * 0.08;
      applyTilt();
      if (Math.abs(gx - tilt.x) > 0.0005 || Math.abs(gy - tilt.y) > 0.0005) tilt.raf = requestAnimationFrame(tiltStep);
    }
    function kick() { if (!tilt.raf && !reduce) tilt.raf = requestAnimationFrame(tiltStep); }
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = scene.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return;
      tilt.mx = e.clientX / window.innerWidth * 2 - 1; tilt.my = e.clientY / window.innerHeight * 2 - 1;
      kick();
    }, { passive: true });
    window.addEventListener('resize', placeHolo);

    function draw(t) {
      // 봉투: 1단계 동안 조금 내려가고, 2단계에는 뒤로 물러나듯 작아지며 서서히 사라짐
      var d1 = easeInOut(seg(t, 0, P1)), d2 = easeInOut(seg(t, P1 - 200, P2));
      var envDy = ENV_DROP1 * d1 + (ENV_DROP2 - ENV_DROP1) * d2;
      var es = 1 - 0.12 * d2;
      env.setAttribute('transform', 'translate(0 ' + envDy.toFixed(2) + ') translate(960 600) scale(' + es.toFixed(4) + ') translate(-960 -600)');
      env.setAttribute('opacity', (t < 0 ? 0 : 1 - easeOut(seg(t, P1 - 200, P2 - 100))).toFixed(3));
      // 티켓: 1단계에 위로 빠져나오고(살짝 기울었다가), 2단계에 마지막 자리로
      var up = easeOut(seg(t, 0, P1)), k = easeInOut(seg(t, P1 - 80, P2));
      var b = [lerp(START[0], END[0], k), lerp(START[1] - LIFT * up, END[1], k), lerp(START[2], END[2], k), lerp(START[3], END[3], k)];
      var rot = Math.sin(Math.PI * seg(t, 0, P2)) * -2.2;
      var cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2;
      var M = boxMatrix(b), R = 'rotate(' + rot.toFixed(2) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')';
      tm.setAttribute('transform', R + ' ' + M);
      placeHolo();
      ticket.setAttribute('opacity', t < 0 ? '0' : '1');
      shade.setAttribute('opacity', t < 0 ? '0' : (1 * up).toFixed(3));   // 떠오를수록 그림자 (티켓 뒤로 살짝 내려 그림)
      shade.setAttribute('transform', 'translate(0 ' + (30 * up).toFixed(1) + ')');
      // 주머니 안에 있는 동안: 같은 티켓을 주머니 모양 안에서만 뿌옇게 한 번 더 그림 (봉투와 같이 움직이는 주머니)
      veilEnv.setAttribute('transform', 'translate(0 ' + envDy.toFixed(2) + ')');
      vm.setAttribute('transform', 'translate(0 ' + (-envDy).toFixed(2) + ') ' + R + ' ' + M);
      veil.setAttribute('opacity', t < 0 ? '0' : (1 - seg(t, P1 - 160, P1)).toFixed(3));
      // 처음 그림(봉투+티켓)은 움직이기 시작하는 순간 살짝 겹쳐서 사라짐
      full.setAttribute('opacity', (1 - seg(t, 0, 90)).toFixed(3));
      if (t < 0) hint.style.opacity = ''; else hint.style.opacity = (0.75 * (1 - seg(t, 0, 250))).toFixed(3);
    }
    var hit2 = $('.iv-hit2'), hint2 = $('.iv-hint2'), entering = false;
    function ready() {   // 초대장이 다 나온 뒤: 초대장을 누를 수 있게
      hit2.setAttribute('data-off', '0'); hit2.setAttribute('tabindex', '0');
      hint2.setAttribute('opacity', '1'); hint2.classList.add('pulse');
    }
    // 첫 화면에서는 아래 장면(출력구 등)이 화면 크기와 상관없이 보이지 않게 가려 둠
    // 새로고침하면 늘 맨 처음 초대장 화면에서 시작
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    window.addEventListener('pageshow', function (e) { if (e.persisted) window.location.reload(); });
    var root = document.documentElement;
    root.classList.add('intro-lock');
    function unlock() { root.classList.remove('intro-lock'); }
    window.addEventListener('scroll', function () { if (window.scrollY > 4) unlock(); }, { passive: true });
    window.unlockIntro = unlock;

    function enter() {
      if (entering) return;
      entering = true;
      var next = document.getElementById('frame-03');
      function showNext() {   // 처음 한 번은 출력구에서 인쇄되고, 그 뒤로는 바로 이동
        if (window.PrintIntro) window.PrintIntro.play(next);
        else setTimeout(function () { next.scrollIntoView({ block: 'center', inline: 'nearest' }); window.scrollTo(0, window.scrollY); }, 60);
      }
      if (reduce || !next || !document.body.animate) { unlock(); if (next) { next.scrollIntoView({ inline: 'nearest' }); window.scrollTo(0, window.scrollY); } entering = false; return; }
      var img = tm.querySelectorAll('image'); img = img[img.length - 1];
      var r = img.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
      if (window.Ticket3D && window.Ticket3D.supported()) {   // 3D 종이 티켓으로 뒤집고 찢기
        var startTilt = { x: tilt.x, y: tilt.y };
        tilt.on = false; cancelAnimationFrame(tilt.raf); tilt.raf = 0; tilt.x = tilt.y = 0; applyTilt();
        r = img.getBoundingClientRect();                       // 기울기를 푼 자리에서 3D 로 이어받음
        ticket.setAttribute('opacity', '0'); hint2.setAttribute('opacity', '0'); hint2.classList.remove('pulse');
        holo.style.visibility = 'hidden';
        window.Ticket3D.play({
          from: r, tilt: startTilt, mouse: { x: tilt.mx, y: tilt.my },
          hintSize: 22 * hint2.ownerSVGElement.getScreenCTM().a,
          onTorn: function () { unlock(); showNext(); },
          onDone: function () { ticket.setAttribute('opacity', '1'); hint2.setAttribute('opacity', '1'); hint2.classList.add('pulse'); holo.style.visibility = ''; tilt.on = true; entering = false; }
        });
        return;
      }
      // WebGL 을 못 쓰는 브라우저: 화면 위에 같은 초대장을 HTML 로 띄워서 뒤집는다
      holo.style.visibility = 'hidden';
      var ov = document.createElement('div'); ov.className = 'iv-flip';
      ov.innerHTML = '<div class="iv-flip-stage"><div class="iv-flip-card">' +
        '<img class="iv-flip-front" src="images/img-02.png" alt="">' +
        '<img class="iv-flip-back" src="images/img-02-back.png" alt=""></div></div>';
      document.body.appendChild(ov);
      var stage = ov.firstChild, card = stage.firstChild;
      // 뒷면 티켓(114~1558)을 앞면 티켓(48~1624)과 같은 폭으로 맞춘다
      var BACK_POS = 'left:-4.57%;top:-4.34%;width:109.1%;height:109.1%';
      card.lastChild.style.cssText = BACK_POS;
      stage.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
      ticket.setAttribute('opacity', '0'); hint2.setAttribute('opacity', '0'); hint2.classList.remove('pulse');
      // 1) 앞면 그대로 화면 가운데로 온 뒤  2) 제자리에서 왼쪽으로 돌며 뒷면이 보이게 뒤집힌다
      var dx = vw / 2 - (r.left + r.width / 2), dy = vh / 2 - (r.top + r.height / 2);
      var sc = Math.min(1.2, vw * 0.78 / (r.width * 0.94));
      var hold = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sc + ')';
      stage.animate([{ transform: 'translate(0,0) scale(1)' }, { transform: hold }],
        { duration: 650, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'forwards' });
      var P = 'perspective(' + Math.round(r.width * 2.4) + 'px) ';
      var flip = card.animate([
        { transform: P + 'rotateY(0deg) scale(1)' },
        { offset: 0.5, transform: P + 'rotateY(-90deg) scale(1.06)' },
        { transform: P + 'rotateY(-180deg) scale(1)' }
      ], { duration: 900, delay: 600, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'both' });
      flip.onfinish = function () {
        // 뒷면이 가운데 멈추면 절취선을 따라 아래로 드래그해서 끊는다
        ov.classList.add('is-wait');
        var X = 69.8;

        // 절취선 기준으로 두 조각을 미리 만들어 둔다 (드래그하는 만큼 위쪽부터 벌어짐)
        var pts = [], k = 0;
        for (var y = 0; y <= 100.01; y += 1.6, k++) pts.push((X + (k % 2 ? 0.25 : -0.25)).toFixed(2) + '% ' + Math.min(100, y).toFixed(2) + '%');
        card.remove();
        function half(clip) {
          var h = document.createElement('img'); h.className = 'iv-tear'; h.src = 'images/img-02-back.png'; h.alt = ''; h.draggable = false;
          h.style.cssText = BACK_POS; h.style.clipPath = clip; h.style.webkitClipPath = clip;
          h.style.transformOrigin = X + '% 96%'; stage.appendChild(h); return h;
        }
        var L = half('polygon(0 0,' + pts.join(',') + ',0 100%)');
        var R = half('polygon(100% 0,' + pts.join(',') + ',100% 100%)');
        // 이미지 안에서 티켓이 차지하는 세로 범위(17.8%~81.3%)로 화면 위치를 구한다
        var b = L.getBoundingClientRect();
        var top = b.top + b.height * 0.178, H = b.height * 0.635, lineX = b.left + b.width * X / 100;
        var tip = document.createElement('div'); tip.className = 'iv-flip-hint'; tip.textContent = '절취선을 따라 아래로 드래그해서 끊기';
        var fs = hint2.ownerSVGElement.getScreenCTM().a;        // 앞 장면 안내 문구와 같은 크기
        tip.style.fontSize = (22 * fs).toFixed(1) + 'px'; tip.style.letterSpacing = fs.toFixed(2) + 'px';
        tip.style.top = Math.min(vh - 48, top + H + 32) + 'px';
        var guide = document.createElement('div'); guide.className = 'iv-tear-guide';
        guide.style.left = lineX + 'px'; guide.style.top = top + 'px';
        tip.style.opacity = '0'; guide.style.opacity = '0';
        ov.appendChild(tip); ov.appendChild(guide);
        setTimeout(function () { tip.style.transition = guide.style.transition = 'opacity .5s'; tip.style.opacity = ''; guide.style.opacity = ''; }, 350);

        var prog = 0, startY = null, downX = 0, done = false;
        var DIST = Math.max(140, H * 0.5);                    // 이만큼 끌면 끝까지 찢어짐
        ov.addEventListener('dragstart', function (e) { e.preventDefault(); });
        function pose(t) {
          prog = t;
          L.style.transform = 'rotate(' + (-3 * t) + 'deg)';
          R.style.transform = 'rotate(' + (7 * t) + 'deg)';
          guide.style.top = (top + H * t) + 'px';
        }
        function noScroll(e) { e.preventDefault(); }
        ov.addEventListener('wheel', noScroll, { passive: false });
        ov.addEventListener('touchmove', noScroll, { passive: false });
        ov.addEventListener('pointerdown', function (e) {
          if (done) return;
          e.preventDefault();                                   // 이미지 끌기(브라우저 기본 동작) 막기
          downX = e.clientX; startY = e.clientY - prog * DIST; ov.classList.add('is-drag'); guide.classList.add('is-on');
          try { ov.setPointerCapture(e.pointerId); } catch (err) {}
        });
        ov.addEventListener('pointermove', function (e) {
          if (done || startY === null) return;
          var d = Math.max(e.clientY - startY, Math.abs(e.clientX - downX));
          var t = Math.max(0, Math.min(1, d / DIST));
          pose(Math.max(t, prog * 0.98));                    // 한 번 찢어진 부분은 거의 되돌아가지 않음
          if (prog >= 0.75) rip();
        });
        function release() {
          if (done || startY === null) return;
          startY = null; ov.classList.remove('is-drag'); guide.classList.remove('is-on');
          if (prog > 0.3) { rip(); return; }                   // 어느 정도 끌었으면 나머지는 저절로 찢어짐
          // 덜 찢었으면 다시 붙는다
          var from = prog, t0 = performance.now();
          (function back(now) {
            var q = Math.min(1, (now - t0) / 300);
            pose(from * Math.pow(1 - q, 3));
            if (q < 1 && startY === null) requestAnimationFrame(back);
          })(t0);
        }
        ov.addEventListener('pointerup', release);
        ov.addEventListener('pointercancel', release);
        function rip() {
          // 위에서 아래로 빠르게 찢어진 뒤 양쪽으로 갈라짐
          done = true; var from = prog, t0 = performance.now();
          ov.classList.remove('is-wait', 'is-drag'); tip.remove(); guide.remove();
          (function go(now) {
            var q = Math.min(1, (now - t0) / 320);
            pose(from + (1 - from) * (1 - Math.pow(1 - q, 2)));
            if (q < 1) requestAnimationFrame(go); else tear(L, R, 1);
          })(t0);
        }
      };
      function tear(L, R, t) {
        // 끝까지 찢어지면: 왼쪽 조각은 왼쪽으로, 오른쪽 조각은 오른쪽으로 천천히 밀려 나감
        var la = -3 * t, ra = 7 * t;
        var opt = { duration: 3000, easing: 'linear', fill: 'forwards' };
        var spread = 'cubic-bezier(.2,.7,.3,1)', away = 'cubic-bezier(.5,0,.5,1)';
        L.animate([
          { transform: 'translateX(0) rotate(' + la + 'deg)', easing: spread },
          { offset: 0.18, transform: 'translateX(-70px) rotate(-2deg)', easing: away },
          { transform: 'translateX(' + (-vw) + 'px) rotate(-4deg)' }
        ], opt);
        R.animate([
          { transform: 'translateX(0) rotate(' + ra + 'deg)', easing: spread },
          { offset: 0.18, transform: 'translateX(70px) rotate(6deg)', easing: away },
          { transform: 'translateX(' + vw + 'px) rotate(8deg)' }
        ], opt).onfinish = function () {
            ov.remove(); ticket.setAttribute('opacity', '1'); hint2.setAttribute('opacity', '1'); hint2.classList.add('pulse'); holo.style.visibility = '';
            entering = false;
        };
        unlock();
        showNext();   // 벌어진 틈 뒤로 다음 장면
      }
    }
    hit2.addEventListener('click', function () { if (hit2.getAttribute('data-off') !== '1') enter(); });
    hit2.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(); } });

    function open() {
      if (opened) return;
      opened = true; hit.setAttribute('data-off', '1'); hint.classList.remove('pulse');
      if (window.Ticket3D) window.Ticket3D.preload();   // 초대장이 나오는 동안 3D 텍스처 미리 준비
      if (window.PrintIntro) window.PrintIntro.preload();
      if (reduce) { draw(P2); ready(); return; }
      t0 = performance.now();
      (function step(now) { var t = now - t0; draw(t); if (t < P2 + 30) requestAnimationFrame(step); else ready(); })(t0);
    }
    draw(-1);
    hint.classList.add('pulse');
    hit.addEventListener('click', open);
    hit.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }

  document.querySelectorAll('.intro-scene').forEach(setup);
})();
