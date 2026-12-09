/* 말풍선 타이핑 (#frame-06 = Frame 08 + Frame 09 를 한 장면으로)
   - 재판매를 이해하는 목소리(data-set 1)가 스크롤마다 하나씩 뜨고,
     다음 스크롤에 모두 사라진 뒤, 비판하는 목소리(data-set 2)가 하나씩 뜬다.
   - 스크롤해서 말풍선이 화면 아래 15% 선을 넘어 들어오면 말풍선이 뜬다.
   - 뜨자마자 글자가 자동으로 쭈루룩 타이핑된다 (스크롤과 상관없이).
   - 위로 스크롤해서 말풍선이 다시 화면 아래로 내려가면 사라지고 글자도 지워진다.
   - 스크롤 고정(data-lock)일 때는 장면이 멈춘 채 스크롤할 때마다 말풍선이 하나씩 뜬다.
   - 한 번 다 본 뒤 다시 들어오면 긍정 목소리, 아래로 스크롤하면 부정, 위로 스크롤하면 다시 긍정. */
(function () {
  'use strict';

  var APPEAR_MS = 750;   // 말풍선이 나타나는 시간 (천천히)
  var CHAR_MS = 28;      // 한 글자 타이핑 간격
  var GAP_MS = 380;      // 여러 개가 한꺼번에 들어올 때 말풍선 사이 간격
  var RISE = 44;         // 아래에서 올라오는 거리 (SVG 좌표)
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function easeOut(t) { return 1 - Math.pow(1 - t, 4); }   // 빠르게 출발해 부드럽게 멈춤

  function makeVoice(g) {
    var lines = JSON.parse(g.getAttribute('data-lines'));
    var total = 0;
    lines.forEach(function (l) { total += l[1].length; });
    return { g: g, lines: lines, rects: g.querySelectorAll('.vline'), total: total,
             x0: parseFloat(g.getAttribute('data-x0')), cursor: g.querySelector('.voice-cursor'),
             token: 0 };
  }

  // 글자 수만큼 줄별 클립 사각형을 늘리고 커서를 옮긴다
  function typeTo(v, count) {
    var left = count, cx = v.x0 + 8, cy = v.lines[0][0], k;
    for (k = 0; k < v.lines.length; k++) {
      var y = v.lines[k][0], cuts = v.lines[k][1];
      var take = Math.min(Math.max(left, 0), cuts.length);
      v.rects[k].setAttribute('width', take > 0 ? (cuts[take - 1] - v.x0 + 6).toFixed(1) : '0');
      if (take > 0) { cx = cuts[take - 1]; cy = y; }
      left -= take;
    }
    var lh = v.lines.length > 1 ? v.lines[1][0] - v.lines[0][0] : parseFloat(v.cursor.getAttribute('height')) / 1.08 * 1.4;
    v.cursor.setAttribute('x', (cx + 2).toFixed(1));
    v.cursor.setAttribute('y', (cy + lh * 0.14).toFixed(1));
  }

  function setLook(v, a) {
    v.g.setAttribute('opacity', a.toFixed(3));
    v.g.setAttribute('transform', 'translate(0 ' + (RISE * (1 - a)).toFixed(2) + ')');
  }

  // 보이기: 등장 → 바로 타이핑
  var nextSlot = 0;   // 한꺼번에 들어오면 순서대로 조금씩 늦게
  function show(v) {
    var token = ++v.token; v.done = false;
    if (reduce) { setLook(v, 1); typeTo(v, v.total); v.done = true; if (v.onDone) v.onDone(); return; }
    var now = performance.now();
    var start = Math.max(now, nextSlot);
    nextSlot = start + GAP_MS;
    typeTo(v, 0);
    (function step(t) {
      if (token !== v.token) return;                 // 그 사이 숨겨졌으면 중단
      var e = t - start;
      if (e < 0) { requestAnimationFrame(step); return; }
      var a = Math.min(1, e / APPEAR_MS);
      setLook(v, easeOut(a));
      var typeStart = APPEAR_MS * 0.7;   // 거의 다 올라왔을 때 타이핑 시작
      if (e >= typeStart) {
        var n = Math.min(v.total, Math.floor((e - typeStart) / CHAR_MS) + 1);
        typeTo(v, n);
        v.cursor.classList.toggle('is-on', n < v.total);
        if (n >= v.total && a >= 1) { v.cursor.classList.remove('is-on'); v.cursor.setAttribute('opacity', '0'); v.done = true; if (v.onDone) v.onDone(); return; }
      }
      requestAnimationFrame(step);
    })(now);
  }

  // 숨기기: 사라지고 글자 지움
  function hide(v) {
    v.token++; v.done = false;
    setLook(v, 0);
    typeTo(v, 0);
    v.cursor.classList.remove('is-on');
    v.cursor.setAttribute('opacity', '0');
  }

  // 천천히 사라짐 (아래로 살짝 내려가며)
  function fadeOut(v) {
    var token = ++v.token, from = parseFloat(v.g.getAttribute('opacity')) || 0, t0 = performance.now();
    v.done = false;
    v.cursor.classList.remove('is-on'); v.cursor.setAttribute('opacity', '0');
    if (reduce || from <= 0) { hide(v); return; }
    (function step(t) {
      if (token !== v.token) return;
      var a = Math.min(1, (t - t0) / 420);
      setLook(v, from * (1 - a));
      if (a < 1) requestAnimationFrame(step); else { typeTo(v, 0); }
    })(t0);
  }

  function setup(scene) {
    var voices = Array.prototype.map.call(scene.querySelectorAll('.voice'), makeVoice);
    voices.forEach(function (v) { hide(v); });
    if (scene.hasAttribute('data-lock') && window.sceneLock) {   // 스크롤 고정: 스크롤한 만큼 말풍선이 하나씩
      var byY = function (a, b) { return a.g.getBBox().y - b.g.getBBox().y; };
      var set1 = voices.filter(function (v) { return v.g.getAttribute('data-set') !== '2'; }).sort(byY);
      var set2 = voices.filter(function (v) { return v.g.getAttribute('data-set') === '2'; }).sort(byY);
      var pills = scene.querySelectorAll('.vs-pill');
      var steps = set1.length + (set2.length ? 1 + set2.length : 0), cur = '1';
      function showPill(set) {
        if (set === cur) return; cur = set;
        Array.prototype.forEach.call(pills, function (p) { p.style.opacity = p.getAttribute('data-set') === set ? '1' : '0'; });
      }
      function apply(list, n) {
        list.forEach(function (v, i) {
          if (i < n && !v.on) { v.on = true; show(v); }
          else if (i >= n && v.on) { v.on = false; fadeOut(v); }
        });
      }
      // 마지막 단계의 글자가 모두 나오면 다음 장면으로 넘어갈 수 있다고 알림
      var last = (set2.length ? set2 : set1);
      function check() {
        var k = Math.ceil(Math.min(1, window.sceneLock(scene) / 0.9) * steps - 0.15);
        window.sceneLockReady(scene, k >= steps && last.every(function (v) { return v.done; }));
      }
      voices.forEach(function (v) { v.onDone = check; });
      window.addEventListener('scenelock', function () {
        if (free) return;                                  // 다 본 뒤에는 아래 방식으로
        var k = Math.max(0, Math.ceil(Math.min(1, window.sceneLock(scene) / 0.9) * steps - 0.15));
        if (k <= set1.length) { apply(set2, 0); apply(set1, k); showPill('1'); }
        else { apply(set1, 0); apply(set2, k - set1.length - 1); showPill('2'); }   // 한 칸 비워서 앞 목소리가 사라지는 단계
        check();
      });

      // 한 번 다 본 뒤: 장면에 다시 들어오면 긍정 목소리, 아래로 스크롤하면 부정,
      // 위로 스크롤하면 다시 긍정. 바꿀 게 없는 방향이면 그대로 다음 장면으로
      var free = false, inView = false, swT = 0, tAcc = 0;
      function centered() {
        var r = scene.getBoundingClientRect();
        return Math.abs(r.top + r.height / 2 - window.innerHeight / 2) < 60;
      }
      function showSet(set) {
        if (set === '1') { apply(set2, 0); apply(set1, set1.length); }
        else { apply(set1, 0); apply(set2, set2.length); }
        showPill(set);
      }
      window.addEventListener('scroll', function () {
        var c = centered();
        if (!free) free = !c && window.sceneLock(scene) >= 1;
        else if (c && !inView) showSet('1');
        inView = c;
      }, { passive: true });
      var take = window.sceneLockTake;
      window.sceneLockTake = function (dy, fresh) {
        if (free && centered() && set2.length) {
          var now = performance.now();
          var can = (dy > 0 && cur === '1') || (dy < 0 && cur === '2');
          if (fresh === 'touch') {
            if (!can) return false;
            if (tAcc * dy < 0) tAcc = 0;
            tAcc += dy;
            if (Math.abs(tAcc) >= 90) { tAcc = 0; showSet(dy > 0 ? '2' : '1'); }
            return true;
          }
          if (!fresh && now - swT < 800) return true;      // 바꾼 그 스크롤의 남은 관성은 먹기만
          if (fresh && can) { swT = now; showSet(dy > 0 ? '2' : '1'); return true; }
        }
        return take ? take(dy, fresh) : false;
      };
      return;
    }
    if (!('IntersectionObserver' in window)) { voices.forEach(show); return; }
    var byEl = new Map(voices.map(function (v) { return [v.g, v]; }));
    var io = new IntersectionObserver(function (entries) {
      // 위쪽 말풍선부터 처리 → 순서대로 뜸
      entries.sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top; });
      entries.forEach(function (en) {
        var v = byEl.get(en.target);
        if (en.isIntersecting) {
          if (!v.on) { v.on = true; show(v); }
        } else if (en.boundingClientRect.top > 0 && v.on) {
          // 화면 아래로 내려간 경우(위로 스크롤)만 숨김. 위로 지나간 건 그대로 둠
          v.on = false; hide(v);
        }
      });
    }, { rootMargin: '0px 0px -15% 0px', threshold: 0 });
    voices.forEach(function (v) { io.observe(v.g); });
  }

  document.querySelectorAll('.voice-scene').forEach(setup);
})();
