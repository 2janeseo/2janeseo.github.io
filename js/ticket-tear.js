/* Figma Frame 46, 47 (#frame-43): 마지막 장면, 절취선을 따라 티켓을 끊는다
   티켓 왼쪽 끝(PULL 표시)을 잡고 오른쪽으로 끌면 손을 따라 절취선이 조금씩 찢어지고
   (찢어진 쪽은 살짝 처짐), 끝까지 가까이 끌면 아래 조각이 떨어져 나간다.
   누르기만 하면 스스로 끝까지 찢어진다.
   이어서 종이 부스러기가 흩날리고 '판단 완료' 도장이 찍히고 '처음으로' / '다시 판단해 보기' 버튼이 나타난다.
   위로 스크롤해서 장면을 벗어나면 다시 붙은 티켓으로 돌아간다. */
(function () {
  'use strict';

  var X0 = 351, X1 = 1569, LINE_Y = 660;   // 절취선 (SVG 좌표)
  var DONE_AT = 0.9;       // 이만큼 자르면 끝까지 찢어짐
  var SAG = 2.2;           // 찢어진 쪽이 처지는 각도 (도, 다 잘랐을 때)
  var AUTO_MS = 380;       // 눌렀을 때 끝까지 찢어지는 시간
  var TOP_UP = 140;        // 위 조각이 올라가는 거리 (Figma Frame 47)
  // 아래 조각 최종 위치 (Figma Frame 47 과 같은 기울기)
  var END = { tx: 19.3, ty: 18.6, deg: 7.0148, cx: 985, cy: 660 };
  var TEAR_MS = 560, STAMP_AT = 640, STAMP_MS = 200, BTN_AT = 980;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    function $$(s) { return Array.prototype.slice.call(scene.querySelectorAll(s)); }
    var top = $('.tr-top'), bottom = $('.tr-bottom'), extras = $('.tr-extras'), stamp = $('.tr-stamp');
    var grab = $('.tr-cut'), btns = $$('.tr-btn');
    var perf = document.querySelector('#tr-sheet .tr-perf');
    var holes = $('.tr-holes'), hint = $('.tr-hint'), slit = document.querySelector('#tr-sheet .tr-cutline');
    var guide = document.querySelector('#tr-sheet .tr-guide');
    var shade = $('.paper-shadow');   // 붙은 종이 모양 그림자: 찢으면 걷어 냄
    var bits = $$('.tr-bit').map(function (b) { return { g: b, cx: +b.getAttribute('data-cx'), cy: +b.getAttribute('data-cy'), op: +b.getAttribute('data-op') }; });
    var scx = +stamp.getAttribute('data-cx'), scy = +stamp.getAttribute('data-cy') + 20, sop = +stamp.getAttribute('data-op');

    var S = { phase: 'idle', cut: 0, t0: 0 }, visible = false, raf = 0, auto = 0, down = null;

    // 값이 바뀔 때만 속성을 고침 (같은 값을 매 프레임 다시 쓰면 무거운 종이 그림이 계속 다시 그려짐)
    function A(el, n, v) {
      var c = el.__a || (el.__a = {});
      if (c[n] !== v) { c[n] = v; el.setAttribute(n, v); }
    }

    // PULL 표시는 흔들리는 동안 계속 바뀌므로 따로 작은 그림 층으로 옮김 (종이 그림은 다시 그리지 않게)
    var fx = hint.ownerSVGElement;
    if (fx) {
      var layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      layer.setAttribute('class', 'fx-layer tr-hint-layer');
      layer.setAttribute('viewBox', fx.getAttribute('viewBox'));
      if (fx.getAttribute('preserveAspectRatio')) layer.setAttribute('preserveAspectRatio', fx.getAttribute('preserveAspectRatio'));
      layer.setAttribute('aria-hidden', 'true');
      var cl = hint, m = new DOMMatrix();
      for (var pn = hint.parentNode; pn && pn !== fx; pn = pn.parentNode) if (pn.transform && pn.transform.baseVal.consolidate()) m = pn.transform.baseVal.consolidate().matrix.multiply(m);
      var wrap = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      wrap.setAttribute('transform', 'matrix(' + [m.a, m.b, m.c, m.d, m.e, m.f].join(' ') + ')');
      fx.parentNode.insertBefore(layer, fx.nextSibling);
      layer.appendChild(wrap); wrap.appendChild(cl);
    }

    function cutX(c) { return X0 + (X1 - X0) * c; }
    // 잘린 자리: 들쭉날쭉한 틈
    function slitPath(c) {
      if (c <= 0) return '';
      var x = X0, end = cutX(c), d = 'M' + X0 + ' ' + LINE_Y, i = 0;
      while (x < end) { x = Math.min(end, x + 7); d += 'L' + x.toFixed(1) + ' ' + (LINE_Y + (i++ % 2 ? 1.6 : -1.6)); }
      return d;
    }
    // 아래 조각: 자르는 동안은 아직 붙어 있는 오른쪽 끝을 축으로 왼쪽이 처짐, 다 찢어지면 Figma 최종 위치로
    function bottomPose(c, e, k) {
      var sag = -SAG * c * (1 - e);
      var deg = END.deg * k, tx = END.tx * e, ty = END.ty * e + 2.5 * c * (1 - e);
      return 'translate(' + tx.toFixed(2) + ' ' + ty.toFixed(2) + ') rotate(' + deg.toFixed(3) + ' ' + END.cx + ' ' + END.cy + ')' +
             ' rotate(' + sag.toFixed(3) + ' ' + X1 + ' ' + LINE_Y + ')';
    }
    function draw(now) {
      var s = now / 1000;
      if (S.phase === 'idle') {
        A(top, 'transform', '');
        A(bottom, 'transform', bottomPose(S.cut, 0, 0));
        // 찢어지는 자리에 PULL 표시가 오른쪽으로 살짝 흔들리며 끌어 보라고 알림 (끄는 동안은 숨김)
        var nudge = reduce ? 0 : Math.max(0, Math.sin(s * 3.2)) * 6;
        A(hint, 'transform', 'translate(' + (cutX(S.cut) - X0 + nudge).toFixed(2) + ' ' + (2.5 * S.cut).toFixed(2) + ')');
        A(hint, 'opacity', down ? '0' : '1');
        A(holes, 'opacity', (1 - clamp(S.cut * 12)).toFixed(3));   // 양옆 구멍을 깔끔하게 덮어 둠 (찢기 시작하면 사라짐)
        A(slit, 'd', slitPath(S.cut));
        A(slit, 'opacity', '1');
        A(grab, 'x', (cutX(S.cut) - 40).toFixed(1));
        return;
      }
      var t = reduce ? 4000 : now - S.t0;
      var e = easeOut(seg(t, 0, TEAR_MS)), k = e;
      A(top, 'transform', 'translate(0 ' + (-TOP_UP * easeOut(seg(t, 0, TEAR_MS))).toFixed(2) + ')');
      A(guide, 'opacity', (1 - seg(t, 0, 160)).toFixed(3));
      if (shade) A(shade, 'opacity', (1 - seg(t, 0, TEAR_MS * 0.6)).toFixed(3));
      // 도장이 찍히는 순간 아래 조각이 살짝 흔들림
      var hit = seg(t, STAMP_AT + STAMP_MS, STAMP_AT + STAMP_MS + 180), jig = hit > 0 && hit < 1 ? Math.sin(hit * 30) * 3 * (1 - hit) : 0;
      A(bottom, 'transform', 'translate(0 ' + jig.toFixed(2) + ') ' + bottomPose(S.cut, e, k));
      A(extras, 'transform', 'translate(0 ' + (20 + jig).toFixed(2) + ')');
      A(hint, 'opacity', '0');
      A(holes, 'opacity', '0');
      A(slit, 'opacity', (1 - seg(t, 0, 200)).toFixed(3));
      bits.forEach(function (b, i) {   // 찢김선에서 튀어나와 흩날림
        var d = easeOut(seg(t, 40 + i * 10, 480 + i * 10));
        var fx = Math.sin(s * 1.3 + i * 1.7) * 5 * d, fy = Math.cos(s * 1.0 + i * 2.1) * 4 * d;
        A(b.g, 'transform', 'translate(' + fx.toFixed(2) + ' ' + ((LINE_Y - b.cy) * (1 - d) + fy).toFixed(2) + ')');
        A(b.g, 'opacity', (b.op * d).toFixed(3));
      });
      var a = seg(t, STAMP_AT, STAMP_AT + STAMP_MS), ea = a * a;   // 도장: 크게 떠 있다가 쾅
      var sc = 1 + 0.8 * (1 - ea), rot = -10 * (1 - ea);
      A(stamp, 'opacity', (sop * clamp(a * 2.5)).toFixed(3));
      A(stamp, 'transform', 'translate(' + scx + ' ' + scy + ') rotate(' + rot.toFixed(2) + ') scale(' + sc.toFixed(3) + ') translate(' + (-scx) + ' ' + (-scy) + ')');
      var bt = easeOut(seg(t, BTN_AT, BTN_AT + 320));
      btns.forEach(function (b, i) {
        var bb = easeOut(seg(t, BTN_AT + i * 90, BTN_AT + i * 90 + 320));
        A(b, 'opacity', bb.toFixed(3));
        A(b, 'data-off', bt > 0.5 ? '0' : '1');
      });
    }

    function loop(now) {
      raf = 0; draw(now);
      if (visible || (S.phase === 'torn' && now - S.t0 < BTN_AT + 600)) raf = requestAnimationFrame(loop);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(loop); }

    function tear() {
      if (S.phase !== 'idle') return;
      cancelAnimationFrame(auto); auto = 0;
      S.phase = 'torn'; S.t0 = performance.now();
      if (perf) perf.setAttribute('opacity', '0');
      grab.setAttribute('data-off', '1');
      scene.__acted = true;
      kick();
    }
    function setCut(c) {
      S.cut = clamp(c);
      if (S.cut >= DONE_AT) tear(); else kick();
    }
    // 누르기만 했을 때: 스스로 끝까지 찢어짐
    function autoCut() {
      if (S.phase !== 'idle' || auto) return;
      var from = S.cut, t0 = performance.now(), dur = reduce ? 1 : AUTO_MS * (1 - from);
      (function step(now) {
        auto = 0;
        if (S.phase !== 'idle') return;
        var q = clamp((now - t0) / dur);
        setCut(from + (1 - from) * q * q);   // 처음엔 천천히, 갈수록 빠르게 찢어짐
        if (q < 1 && S.phase === 'idle') auto = requestAnimationFrame(step);
      })(t0);
    }
    function reset() {
      cancelAnimationFrame(auto); auto = 0;
      S = { phase: 'idle', cut: 0, t0: 0 };
      if (perf) perf.removeAttribute('opacity');
      grab.setAttribute('data-off', '0');
      bits.forEach(function (b) { b.g.setAttribute('opacity', '0'); });
      stamp.setAttribute('opacity', '0');
      if (guide) { guide.removeAttribute('opacity'); guide.__a = null; }
      if (shade) { shade.removeAttribute('opacity'); shade.__a = null; }
      btns.forEach(function (b) { b.setAttribute('opacity', '0'); b.setAttribute('data-off', '1'); });
      extras.setAttribute('transform', 'translate(0 20)');
      draw(performance.now());
    }

    // ---- 왼쪽 끝을 오른쪽으로 끌기 / 누르기 ----
    grab.addEventListener('pointerdown', function (e) {
      if (S.phase !== 'idle') return;
      cancelAnimationFrame(auto); auto = 0;
      var r = scene.getBoundingClientRect();
      down = { x: e.clientX, scale: 1920 / r.width, moved: 0, cut0: S.cut }; kick();
      try { grab.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    grab.addEventListener('pointermove', function (e) {
      if (!down || S.phase !== 'idle') return;
      var dx = (e.clientX - down.x) * down.scale;
      down.moved = Math.max(down.moved, Math.abs(dx));
      setCut(Math.max(down.cut0, down.cut0 + dx / (X1 - X0)));   // 되돌아가며 붙지는 않음
      if (S.phase !== 'idle') down = null;
    });
    function up() {
      if (!down) return;
      var click = down.moved < 6; down = null;
      if (click) autoCut(); else kick();
    }
    grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up);
    grab.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); autoCut(); } });

    // ---- 버튼 ----
    function act(b) {
      if (b.getAttribute('data-off') === '1') return;
      if (b.classList.contains('tr-home')) window.scrollTo({ top: 0, behavior: 'smooth' });
      else { var t = document.getElementById('frame-39'); if (t) window.scrollTo({ left: 0, top: t.getBoundingClientRect().top + window.scrollY, behavior: 'smooth' }); }
    }
    btns.forEach(function (b) {
      b.addEventListener('click', function () { act(b); });
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(b); } });
    });

    reset();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        visible = en[0].isIntersecting;
        if (visible) kick();
        else if (en[0].boundingClientRect.top > 0) reset();   // 위로 스크롤해서 벗어나면 다시 붙은 티켓
      }).observe(scene);
    } else { visible = true; kick(); }
  }

  document.querySelectorAll('.tear-scene').forEach(setup);
})();
