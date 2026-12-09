// 장면 그림 넣기
(function () {
  var art = window.SCENE_ART || {};
  Object.keys(art).forEach(function (id) {
    var scene = document.getElementById(id);
    if (scene) scene.insertAdjacentHTML('afterbegin', art[id]);
  });
})();


// 1. 스크롤 고정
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
  window.sceneLockReady = function (el, on) {
    for (var i = 0; i < scenes.length; i++) if (scenes[i].el === el) scenes[i].ready = !!on;
  };
  function notify() {
    scenes.forEach(function (s) { if (s.p >= 1 && s.live) s.done = true; });   // 스크롤로 끝까지 본 장면
    window.dispatchEvent(new Event('scenelock'));
  }
  window.sceneLockSet = function (el, p) {
    for (var i = 0; i < scenes.length; i++) if (scenes[i].el === el) scenes[i].p = clamp(p);
  };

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

  // 휠/터치 한 번의 이동량 dy 를 장면이 가져갈지 결정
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


// 2. 장면 단위 스크롤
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

window.addEventListener('scroll', function () { if (window.scrollX) window.scrollTo(0, window.scrollY); }, { passive: true });


// 3. 3D 초대장
(function () {
  'use strict';

  var IW = 1673, IH = 940;                                   // 원본 이미지 크기
  var X0 = 48, X1 = 1625, Y0 = 167, Y1 = 764, SPLIT = 1168;  // 티켓 영역 · 절취선 (이미지 px)
  var W = 4.2, S = W / (X1 - X0), THICK = 0.055, ROWS = 48;
  var FOV = 32, CAM_Z = 9;

  function supported() {
    if (!window.THREE) return false;
    try { var c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
    catch (e) { return false; }
  }

  var T = null, tex = null;
  function loadTextures() {
    if (tex) return tex;
    T = window.THREE;
    var src = window.TICKET_TEX || { front: 'images/img-02.png', back: 'images/img-02-back.png' };
    var loader = new T.TextureLoader();
    function color(u) { var t = loader.load(u); t.colorSpace = T.SRGBColorSpace; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; return t; }
    function plain(u) { if (!u) return null; var t = loader.load(u); t.anisotropy = 8; return t; }
    tex = { front: color(src.front), back: color(src.back), frontN: plain(src.frontN), backN: plain(src.backN) };
    return tex;
  }

  // 홀로그램: 왼쪽 아래에서 오른쪽 위로 비스듬한 진주빛 줄
  function holoMat(map) {
    return new T.ShaderMaterial({
      uniforms: { map: { value: map }, uShift: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform sampler2D map; uniform float uShift; varying vec2 vUv;' +
        'vec3 hue(float h){ return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.); }' +
        'void main(){ if(texture2D(map,vUv).a<.5) discard;' +
        ' float d=(vUv.x-vUv.y*.42)*1.6+uShift;' +
        ' float band=exp(-pow((fract(d)-.5)*6.,2.))+.6*exp(-pow((fract(d+.31)-.5)*10.,2.));' +
        ' vec3 c=mix(vec3(1.,.98,.92),hue(fract(d*.8+.1)),.18);' +
        ' gl_FragColor=vec4(c*band*.13,1.); }',
      transparent: true, blending: T.AdditiveBlending, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
  }
  function paperMat(map, normalMap) {
    var m = new T.MeshStandardMaterial({ map: map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.8,
      alphaTest: 0.5, roughness: 0.6, metalness: 0 });
    if (normalMap) { m.normalMap = normalMap; m.normalScale = new T.Vector2(0.3, 0.3); }
    return m;
  }

  function play(o) {
    var t = loadTextures();
    var vw = window.innerWidth, vh = window.innerHeight;

    var ov = document.createElement('div');
    ov.className = 'iv-flip iv-3d';
    document.body.appendChild(ov);
    var renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    ov.appendChild(renderer.domElement);

    var scene = new T.Scene();
    var camera = new T.PerspectiveCamera(FOV, 1, 0.1, 50);
    camera.position.set(0, 0, CAM_Z);
    scene.add(new T.AmbientLight(0xffffff, 0.12));
    var key = new T.DirectionalLight(0xffffff, 0.3); key.position.set(-3, 4, 5); scene.add(key);
    var rim = new T.DirectionalLight(0xb9c8ff, 0.25); rim.position.set(3, -2, -4); scene.add(rim);

    var matBack = paperMat(t.back, t.backN), matFront = paperMat(t.front, t.frontN);
    var holoBack = holoMat(t.back), holoFront = holoMat(t.front);
    var matEdge = new T.MeshStandardMaterial({ map: t.back, color: 0xe9c9dc, alphaTest: 0.5, roughness: 0.9, side: T.DoubleSide });

    function piece(xa, xb, cols) {
      var xs = [], ys = [], i, j;
      for (i = 0; i <= cols; i++) xs.push(xa + (xb - xa) * i / cols);
      for (j = 0; j <= ROWS; j++) ys.push(Y0 + (Y1 - Y0) * j / ROWS);
      function geo(front) {
        var g = new T.BufferGeometry(), n = xs.length * ys.length;
        var uv = new Float32Array(n * 2), idx = [], k = 0;
        for (j = 0; j < ys.length; j++) for (i = 0; i < xs.length; i++, k++) {
          uv[k * 2] = front ? (IW - xs[i]) / IW : xs[i] / IW; uv[k * 2 + 1] = 1 - ys[j] / IH;
        }
        for (j = 0; j < ROWS; j++) for (i = 0; i < cols; i++) {
          var a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1;
          if (front) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
        }
        g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
        g.setAttribute('uv', new T.BufferAttribute(uv, 2));
        g.setIndex(idx);
        return g;
      }
      var gB = geo(false), gF = geo(true), grp = new T.Group();
      grp.add(new T.Mesh(gB, matBack), new T.Mesh(gB, holoBack), new T.Mesh(gF, matFront), new T.Mesh(gF, holoFront));
      for (i = 1; i < 9; i++) { var e = new T.Mesh(gB, matEdge); e.position.z = -THICK * i / 9; grp.add(e); }
      return { grp: grp, gB: gB, gF: gF, xs: xs, ys: ys, left: xa < SPLIT };
    }
    var L = piece(X0, SPLIT, 36), R = piece(SPLIT, X1, 16);
    var flip = new T.Group(), tilt = new T.Group(), fly = new T.Group();
    flip.add(L.grp, R.grp); tilt.add(flip); fly.add(tilt); scene.add(fly);
    flip.rotation.y = Math.PI;                                  // 앞면이 보이는 상태에서 시작

    // 바닥 그림자
    var sc = document.createElement('canvas'); sc.width = sc.height = 256;
    var sx = sc.getContext('2d'), gr = sx.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = gr; sx.fillRect(0, 0, 256, 256);
    var shadowTex = new T.CanvasTexture(sc);
    var shadow = new T.Mesh(new T.PlaneGeometry(W * 1.25, W * 0.6), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
    shadow.position.set(0, -0.35, -1.4); tilt.add(shadow);

    var st = { tear: 0, bow: 0 };
    function shape(P) {
      var tornY = Y0 + (Y1 - Y0) * st.tear;
      [[P.gB, THICK / 2], [P.gF, -THICK / 2]].forEach(function (pair) {
        var g = pair[0], z0 = pair[1], pos = g.attributes.position.array, k = 0;
        for (var j = 0; j < P.ys.length; j++) for (var i = 0; i < P.xs.length; i++, k++) {
          var x = P.xs[i], y = P.ys[j];
          if (g === P.gB && st.tear > 0 && Math.abs(x - SPLIT) < 0.5) x += (j % 2 ? 4 : -4);   // 찢긴 단면은 톱니처럼
          var d = Math.abs(x - SPLIT);
          var a = st.tear > 0 ? T.MathUtils.smoothstep(tornY - y, -10, 140) : 0;
          var peel = a * Math.exp(-d / (P.left ? 420 : 260));
          var u = (x - (X0 + X1) / 2) / ((X1 - X0) / 2);
          pos[k * 3] = (x + (P.left ? -1 : 1) * peel * 26 - (X0 + X1) / 2) * S;
          pos[k * 3 + 1] = ((Y0 + Y1) / 2 - y) * S;
          pos[k * 3 + 2] = (peel * (P.left ? 55 : 45) + st.bow * (1 - u * u) * 30) * S + z0;
        }
        g.attributes.position.needsUpdate = true; g.computeVertexNormals();
      });
    }

    // 화면 px ↔ 3D 좌표
    var ppu = 1;
    function fit() {
      vw = window.innerWidth; vh = window.innerHeight;
      renderer.setSize(vw, vh, false);
      camera.aspect = vw / vh; camera.updateProjectionMatrix();
      ppu = vh / (2 * Math.tan(FOV * Math.PI / 360) * CAM_Z);
    }
    fit();
    var r = o.from;
    var startPx = r.width * (X1 - X0) / IW;
    var sx0 = (r.left + r.width * ((X0 + X1) / 2) / IW - vw / 2) / ppu;
    var sy0 = -(r.top + r.height * ((Y0 + Y1) / 2) / IH - vh / 2) / ppu;
    var s0 = startPx / (W * ppu);
    var SIZE_W = 0.7, SIZE_H = 1.62;                            // 가운데 놓였을 때 화면 대비 크기
    function endScale() { return Math.min(vw * SIZE_W, vh * SIZE_H) / (W * ppu); }
    fly.position.set(sx0, sy0, 0); fly.scale.setScalar(s0);

    var hint = document.createElement('div');
    hint.className = 'iv-flip-hint iv-3d-hint';
    hint.textContent = '절취선을 따라 아래로 드래그해서 끊기';
    hint.style.fontSize = o.hintSize.toFixed(1) + 'px'; hint.style.letterSpacing = (o.hintSize / 22).toFixed(2) + 'px';
    hint.style.visibility = 'hidden';
    ov.appendChild(hint);
    function placeHint() {
      var h = Math.min(vw * SIZE_W, vh * SIZE_H) * (Y1 - Y0) / (X1 - X0);
      hint.style.top = Math.min(vh - 48, vh / 2 + h / 2 + 32) + 'px';
    }
    placeHint();

    var guide = document.createElement('div');
    guide.className = 'iv-3d-guide';
    guide.style.visibility = 'hidden';
    ov.appendChild(guide);
    var mark = new T.Group(); L.grp.add(mark);                   // 절취선 위 점 (화면 위치 계산용)
    function mul(m, v) {                                         // 4x4 행렬 (열 우선) x 점
      var e = m.elements;
      return [e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12] * v[3], e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13] * v[3],
              e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14] * v[3], e[3] * v[0] + e[7] * v[1] + e[11] * v[2] + e[15] * v[3]];
    }
    function placeGuide() {
      var y = Y0 + 46 + (Y1 - Y0 - 46) * Math.min(1, st.tear);   // 위쪽 홈 바로 아래 절취선에서 시작
      mark.position.set((SPLIT - (X0 + X1) / 2) * S, ((Y0 + Y1) / 2 - y) * S, THICK);
      mark.updateMatrixWorld(true);
      var w = mark.matrixWorld.elements;
      var c = mul(camera.projectionMatrix, mul(camera.matrixWorldInverse, [w[12], w[13], w[14], 1]));
      guide.style.left = ((c[0] / c[3] + 1) / 2 * vw).toFixed(1) + 'px';
      guide.style.top = ((1 - c[1] / c[3]) / 2 * vh).toFixed(1) + 'px';
    }

    var phase = 'move', t0 = performance.now(), flipT = 0, goneT = 0, healT = 0, healFrom = 0, torn = false;
    var tx = o.tilt ? o.tilt.x : 0, ty = o.tilt ? o.tilt.y : 0, mx = o.mouse ? o.mouse.x : 0, my = o.mouse ? o.mouse.y : 0, drag = null;
    function ease(q) { return q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2; }

    ov.addEventListener('pointermove', function (e) {
      mx = (e.clientX / vw) * 2 - 1; my = (e.clientY / vh) * 2 - 1;
      if (drag !== null && phase === 'back') {
        var q = Math.max(0, Math.min(1, (e.clientY - drag) / (vh * 0.32)));
        st.tear = Math.max(st.tear, q * 0.98);
        if (st.tear > 0.82) finishTear();
      }
    });
    ov.addEventListener('pointerdown', function (e) {
      if (phase !== 'back') return;
      e.preventDefault();
      healT = 0; drag = e.clientY - st.tear * vh * 0.32; ov.classList.add('is-drag');
      try { ov.setPointerCapture(e.pointerId); } catch (err) {}
    });
    function release() {
      if (phase !== 'back' || drag === null) return;
      drag = null; ov.classList.remove('is-drag');
      if (st.tear > 0.3) finishTear(); else { healT = performance.now(); healFrom = st.tear; }   // 조금만 끌었으면 다시 붙음
    }
    ov.addEventListener('pointerup', release);
    ov.addEventListener('pointercancel', release);
    function noScroll(e) { e.preventDefault(); }
    ov.addEventListener('wheel', noScroll, { passive: false });
    ov.addEventListener('touchmove', noScroll, { passive: false });
    window.addEventListener('resize', onResize);
    function onResize() { fit(); placeHint(); if (phase !== 'move') { fly.scale.setScalar(endScale()); } }

    function finishTear() {
      if (phase !== 'back') return;
      phase = 'tearing'; drag = null; goneT = performance.now(); healFrom = st.tear;
      hint.remove(); guide.remove(); ov.classList.remove('is-wait', 'is-drag');
    }
    function cleanup() {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', onResize);
      [L, R].forEach(function (P) { P.gB.dispose(); P.gF.dispose(); });
      [matBack, matFront, holoBack, holoFront, matEdge, shadow.material].forEach(function (m) { m.dispose(); });
      shadow.geometry.dispose(); shadowTex.dispose(); renderer.dispose();
      ov.remove();
      if (o.onDone) o.onDone();
    }

    renderer.setAnimationLoop(function () {
      var now = performance.now();
      // 1) 초대장 자리에서 화면 가운데로
      if (phase === 'move') {
        var q = Math.min(1, (now - t0) / 650), e = 1 - Math.pow(1 - q, 3);
        fly.position.set(sx0 * (1 - e), sy0 * (1 - e), 0);
        fly.scale.setScalar(s0 + (endScale() - s0) * e);
        ov.style.backgroundColor = 'rgba(14,18,30,' + (0.35 * e).toFixed(3) + ')';
        if (q >= 1) { phase = 'flipping'; flipT = now; }
      }
      // 2) 들어 올리며 왼쪽으로 반 바퀴, 가운데쯤 종이가 살짝 휨
      if (phase === 'flipping') {
        var f = Math.min(1, (now - flipT) / 1150), fe = ease(f);
        flip.rotation.y = Math.PI * (1 - fe);
        flip.rotation.x = -Math.sin(f * Math.PI) * 0.12;
        fly.position.z = Math.sin(f * Math.PI) * 1.4;
        st.bow = Math.sin(f * Math.PI) * 0.3;
        if (f >= 1) {
          phase = 'back'; st.bow = 0; flip.rotation.x = 0; fly.position.z = 0;
          ov.classList.add('is-wait');
          hint.style.visibility = '';
          guide.style.visibility = '';
        }
      }
      // 3) 마우스로 기울기, 기울기에 따라 홀로그램이 미끄러짐
      var still = phase === 'tearing';
      tx += ((still ? 0 : -my * 0.34) - tx) * 0.08;
      ty += ((still ? 0 : mx * 0.38) - ty) * 0.08;
      tilt.rotation.set(tx, ty, 0);
      tilt.position.set(ty * 0.35, tx * 0.35, 0);               // 기울기와 함께 마우스 쪽으로 조금 이동
      holoBack.uniforms.uShift.value = holoFront.uniforms.uShift.value = ty * 1.1 - tx * 0.7;

      if (phase === 'back' && healT) {
        var h = Math.min(1, (now - healT) / 300);
        st.tear = healFrom * Math.pow(1 - h, 3);
        if (h >= 1) { st.tear = 0; healT = 0; }
      }
      // 4) 끝까지 찢어진 뒤 두 조각이 양옆으로 천천히 밀려 나감
      if (phase === 'tearing') {
        var g = (now - goneT) / 1000;
        st.tear = Math.min(1, healFrom + (1 - healFrom) * Math.min(1, g / 0.3));
        if (g > 0.3) {
          var k = ease(Math.min(1, (g - 0.3) / 3.2));
          if (!torn && k > 0.32) {                                // 조각이 어느 정도 빠져나간 뒤에 다음 장면(출력구)
            torn = true; ov.style.transition = 'background-color .8s'; ov.style.backgroundColor = 'rgba(14,18,30,0)'; if (o.onTorn) o.onTorn();
          }
          fly.scale.setScalar(endScale() * (1 + 0.1 * k));        // 빠져나가는 동안 조금 다가오며 커짐
          var w = (vw / 2 / ppu) / fly.scale.x + W * 0.7;
          L.grp.position.set(-k * w, -k * 0.3, k * 0.4); L.grp.rotation.set(0, k * 0.25, k * 0.10);
          R.grp.position.set(k * w * 0.9, k * 0.15, k * 0.5); R.grp.rotation.set(0, -k * 0.35, -k * 0.16);
        }
        if (g > 3.6) { cleanup(); return; }
      }
      shape(L); shape(R);
      if (phase === 'back') { scene.updateMatrixWorld(); camera.updateMatrixWorld(); placeGuide(); }
      var fade = phase === 'tearing' ? Math.min(1, (now - goneT) / 1200) : 0;
      shadow.material.opacity = (phase === 'move' ? 0 : 0.9 - fly.position.z * 0.3) * (1 - fade);
      shadow.position.x = -ty * 0.8; shadow.position.y = -0.35 + tx * 0.6;
      renderer.render(scene, camera);
    });
  }

  window.Ticket3D = { supported: supported, preload: function () { if (supported()) loadTextures(); }, play: play };
})();


// 4. 초대장
(function () {
  'use strict';

  var EX = 137, EY = 77, ESX = 1647 / 1673, ESY = 925 / 940;   // 봉투 그림 위치·배율
  var T_BOX = [50, 177, 1573, 580];                              // img-02 안에서 티켓이 차지하는 부분
  // 봉투 속 티켓 자리 -> 마지막 자리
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

    var svg = scene.querySelector('.intro-svg');
    var holo = document.createElement('div'); holo.className = 'iv-holo'; holo.setAttribute('aria-hidden', 'true');
    var holoT = document.createElement('div'); holoT.className = 'iv-holo-t'; holo.appendChild(holoT);
    scene.appendChild(holo);
    var tilt = { x: 0, y: 0, mx: 0, my: 0, on: true, raf: 0 };
    function placeHolo() {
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
      holoT.style.transform = 'matrix(' + [m.a * k, m.b * k, m.c * k, m.d * k, m.e * k + ox, m.f * k + oy].map(function (v) { return v.toFixed(4); }).join(',') + ')';
    }
    function applyTilt() {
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
      var d1 = easeInOut(seg(t, 0, P1)), d2 = easeInOut(seg(t, P1 - 200, P2));
      var envDy = ENV_DROP1 * d1 + (ENV_DROP2 - ENV_DROP1) * d2;
      var es = 1 - 0.12 * d2;
      env.setAttribute('transform', 'translate(0 ' + envDy.toFixed(2) + ') translate(960 600) scale(' + es.toFixed(4) + ') translate(-960 -600)');
      env.setAttribute('opacity', (t < 0 ? 0 : 1 - easeOut(seg(t, P1 - 200, P2 - 100))).toFixed(3));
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
      veilEnv.setAttribute('transform', 'translate(0 ' + envDy.toFixed(2) + ')');
      vm.setAttribute('transform', 'translate(0 ' + (-envDy).toFixed(2) + ') ' + R + ' ' + M);
      veil.setAttribute('opacity', t < 0 ? '0' : (1 - seg(t, P1 - 160, P1)).toFixed(3));
      full.setAttribute('opacity', (1 - seg(t, 0, 90)).toFixed(3));
      if (t < 0) hint.style.opacity = ''; else hint.style.opacity = (0.75 * (1 - seg(t, 0, 250))).toFixed(3);
    }
    var hit2 = $('.iv-hit2'), hint2 = $('.iv-hint2'), entering = false;
    function ready() {   // 초대장이 다 나온 뒤: 초대장을 누를 수 있게
      hit2.setAttribute('data-off', '0'); hit2.setAttribute('tabindex', '0');
      hint2.setAttribute('opacity', '1'); hint2.classList.add('pulse');
    }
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
      holo.style.visibility = 'hidden';
      var ov = document.createElement('div'); ov.className = 'iv-flip';
      ov.innerHTML = '<div class="iv-flip-stage"><div class="iv-flip-card">' +
        '<img class="iv-flip-front" src="images/img-02.png" alt="">' +
        '<img class="iv-flip-back" src="images/img-02-back.png" alt=""></div></div>';
      document.body.appendChild(ov);
      var stage = ov.firstChild, card = stage.firstChild;
      var BACK_POS = 'left:-4.57%;top:-4.34%;width:109.1%;height:109.1%';
      card.lastChild.style.cssText = BACK_POS;
      stage.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
      ticket.setAttribute('opacity', '0'); hint2.setAttribute('opacity', '0'); hint2.classList.remove('pulse');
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


// 5. 처음 출력구 인쇄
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
  var HOLES = [763.7, 1450.7, 2531.3, 3611.8, 3817.9, 4692.3, 4898.4, 5772.9, 6375.2, 6853.4, 7934.0, 8632.3, 9014.5, 10095.0,
    11175.6, 12256.1, 13336.7, 14119.1, 14417.2, 15497.7, 16578.3, 17081.2, 17658.8, 18297.8, 18739.4, 19819.9, 20900.4,
    21981.0, 23061.5, 23721.9];
  var HR = 38;

  var strip = new Image();
  function preload() { if (!strip.src) strip.src = 'images/print-strip.jpg?v=1209j'; }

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

    function draw(v, bend, blur) {
      ctx.clearRect(0, 0, 1920, SH); sx.clearRect(0, 0, 1920, SH);
      cv.style.filter = blur > 0 ? 'blur(' + blur.toFixed(2) + 'px)' : 'none';
      if (v <= 0) return;
      var pts = curve(bend), n = Math.min(pts.length - 1, Math.floor(v / DS)), i, x = CX - PW / 2;

      sx.fillStyle = 'rgba(0,1,6,' + (0.9 * bend).toFixed(3) + ')';   // 펴지면 사라짐
      sx.beginPath();
      for (i = 0; i <= n; i += 4) sx.lineTo(x - pts[i].z * 0.7 - 10, pts[i].y + pts[i].z * 0.45 + 8);
      for (i = n - (n % 4); i >= 0; i -= 4) sx.lineTo(x + PW - pts[i].z * 0.7 + 6, pts[i].y + pts[i].z * 0.45 + 8);
      sx.closePath(); sx.fill();

      var top = H - v, ys = [];
      for (i = 0; i < n; i++) {
        var p = pts[i], q = pts[i + 1];
        var y0 = p.y + (p.z - Z0 * bend) * VIEW, y1 = q.y + (q.z - Z0 * bend) * VIEW;
        ys.push(y0);
        if (y0 > SH) break;
        ctx.drawImage(strip, 0, (top + i * DS) * srcK, strip.naturalWidth, DS * srcK, x, y0, PW, Math.max(0.8, y1 - y0 + 0.8));
      }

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
        onScrollIntent = null;
        ov.classList.add('is-done');
        setTimeout(finish, 260);
      })(last);
    }
    setTimeout(function () {
      if (strip.complete && strip.naturalWidth) wait();
      else { strip.onload = wait; strip.onerror = finish; }
    }, 1300);
  }

  function printed() { document.documentElement.classList.add('is-printed'); }
  window.addEventListener('scroll', function () {
    var f = document.getElementById('frame-03');
    if (f && !document.querySelector('.pi-cover') && f.getBoundingClientRect().top < window.innerHeight * 0.5) printed();
  }, { passive: true });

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


// 6. 체크 / 도장 / 다시 판단
(function () {
  'use strict';

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DRAW_MS = 240;   // 체크를 긋는 시간 (ms)

  var answers = { A: {}, B: {} };

  // 펜으로 체크 긋기
  function drawPen(option) {
    var pen = option.querySelector('.cq-pen');
    if (!pen || reduce || !pen.getTotalLength) return;
    var len = pen.getTotalLength();
    pen.setAttribute('stroke-dasharray', len.toFixed(2));
    pen.setAttribute('stroke-dashoffset', len.toFixed(2));
    var start = performance.now();
    (function step(now) {
      var t = Math.min(1, (now - start) / DRAW_MS);
      var e = 1 - Math.pow(1 - t, 2.2);   // 처음부터 빠르게 긋고 끝에서 살짝 감속
      pen.setAttribute('stroke-dashoffset', (len * (1 - e)).toFixed(2));
      if (t < 1) requestAnimationFrame(step);
      else { pen.removeAttribute('stroke-dasharray'); pen.removeAttribute('stroke-dashoffset'); }
    })(start);
  }

  // 도장
  function seg(t, a, b) { return Math.max(0, Math.min(1, (t - a) / (b - a))); }
  function ring(el) {           // 도장 색으로 번지는 잉크 테 (처음 한 번 만듦)
    if (el._ring) return el._ring;
    var c = el.querySelector('circle'), r = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    r.setAttribute('cx', el.getAttribute('data-cx')); r.setAttribute('cy', el.getAttribute('data-cy'));
    r.setAttribute('fill', 'none'); r.setAttribute('stroke', c.getAttribute('stroke')); r.setAttribute('opacity', '0');
    r._r = +c.getAttribute('r');
    el.parentNode.insertBefore(r, el);
    return (el._ring = r);
  }
  function pose(el, t) {
    var cx = +el.getAttribute('data-cx'), cy = +el.getAttribute('data-cy'), op = +el.getAttribute('data-op');
    var s = seg(t, 0, 300), es = s * s;
    var hit = seg(t, 300, 560), sq = hit > 0 && hit < 1 ? 1 - 0.06 * Math.sin(hit * Math.PI) : 1;
    el.setAttribute('opacity', (op * Math.min(1, s * 2.5)).toFixed(3));
    el.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') rotate(' + (-18 * (1 - es)).toFixed(2) + ') scale(' +
      ((1 + 1.6 * (1 - es)) * sq).toFixed(3) + ') translate(' + (-cx) + ' ' + (-cy) + ')');
    var rg = ring(el), k = seg(t, 300, 950);
    rg.setAttribute('r', (rg._r * (0.95 + 0.45 * (1 - Math.pow(1 - k, 3)))).toFixed(1));
    rg.setAttribute('opacity', k > 0 && k < 1 ? (0.55 * (1 - k)).toFixed(3) : '0');
    rg.setAttribute('stroke-width', (4 * (1 - k) + 1).toFixed(2));
  }
  function stamp(el, delay) {   // 처음부터 다시 찍음
    var tok = el._tok = (el._tok || 0) + 1, t0 = performance.now() + (delay || 0);
    el.classList.add('is-stamped');
    if (reduce) { pose(el, 2000); return; }
    (function step(now) {
      if (tok !== el._tok) return;
      var t = now - t0;
      if (t < 0) { el.setAttribute('opacity', '0'); requestAnimationFrame(step); return; }
      pose(el, t);
      if (t < 950) requestAnimationFrame(step);
    })(performance.now());
  }
  function unstamp(el) {
    el._tok = (el._tok || 0) + 1;
    el.classList.remove('is-stamped');
    el.setAttribute('opacity', '0');
    if (el._ring) el._ring.setAttribute('opacity', '0');
  }

  // 질문 하나에 체크 표시
  function mark(question, value, animate) {
    var options = question.querySelectorAll('.cq-option');
    for (var i = 0; i < options.length; i++) {
      var on = options[i].getAttribute('data-value') === value;
      var was = options[i].getAttribute('aria-checked') === 'true';
      options[i].setAttribute('aria-checked', on ? 'true' : 'false');
      if (on && !was && animate) drawPen(options[i]);
    }
    question.setAttribute('data-answer', value);
  }

  function updateRejudge(caseId, replay) {
    var first = answers[caseId][1] || null;
    var now = answers[caseId][2] || null;
    var scenes = document.querySelectorAll('.rejudge-scene[data-case="' + caseId + '"]');
    for (var s = 0; s < scenes.length; s++) {
      var scene = scenes[s];
      // 도장: 첫 답이 있어야 비교 가능
      var variant = (first && now) ? (first === now ? 'kept' : 'changed') : null;
      var stamps = scene.querySelectorAll('.cq-stamp');
      for (var k = 0; k < stamps.length; k++) {
        if (stamps[k].getAttribute('data-variant') === variant) {
          if (replay || !stamps[k].classList.contains('is-stamped')) stamp(stamps[k]);
        } else unstamp(stamps[k]);
      }
      // Before / After
      setSlot(scene, 'first', now ? (first || 'none') : null);
      setSlot(scene, 'now', now);
      var was = scene.classList.contains('is-revealed');
      scene.classList.toggle('is-revealed', !!now);
      var verdict = scene.querySelector('.ba-stamp');
      if (verdict) { if (!now) unstamp(verdict); else if (replay || !was) stamp(verdict, 500); }
    }
  }
  function setSlot(scene, slot, value) {
    var items = scene.querySelectorAll('.ba-slot[data-slot="' + slot + '"] .ba-answer');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('is-on', items[i].getAttribute('data-value') === value);
    }
  }

  // 선택
  function choose(option) {
    var question = option.closest('.cq-question');
    if (!question) return;
    var value = option.getAttribute('data-value');
    if (question.getAttribute('data-answer') === value) return;   // 이미 선택된 답
    var caseId = question.getAttribute('data-case');
    var round = question.getAttribute('data-round');
    var scene = question.closest('.choice-scene');

    if (!caseId) {                       // Frame 05 (Q1, Q2): 체크만
      mark(question, value, true);
      return;
    }
    answers[caseId][round] = value;
    var same = document.querySelectorAll('.cq-question[data-case="' + caseId + '"][data-round="' + round + '"]');
    for (var i = 0; i < same.length; i++) mark(same[i], value, true);

    if (round === '1') {
      var st = scene.querySelector('.cq-stamp');   // Frame 06, 07: 답변 기록됨
      if (st) stamp(st);
      if (answers[caseId][2]) updateRejudge(caseId, false);   // 다시 판단 결과도 맞춰 갱신
    } else {
      updateRejudge(caseId, true);
    }
  }

  function initChoiceScene(scene) {
    scene.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch' || e.button !== 0) return;
      var option = e.target.closest('.cq-option');
      if (option && scene.contains(option)) choose(option);
    });
    scene.addEventListener('click', function (e) {
      var option = e.target.closest('.cq-option');
      if (option && scene.contains(option)) choose(option);
    });
    scene.addEventListener('keydown', function (e) {
      var option = e.target.closest && e.target.closest('.cq-option');
      if (option && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        choose(option);
      }
    });
  }

  document.querySelectorAll('.choice-scene').forEach(initChoiceScene);
})();


// 7. 펜 커서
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
  window.addEventListener('scroll', function () {
    if (x < 0) return;
    setKind(kindAt(document.elementFromPoint(x, y)));
  }, { passive: true });
  window.penRefresh = function () { if (x >= 0) setKind(kindAt(document.elementFromPoint(x, y))); };
  document.addEventListener('mouseleave', function () {
    if (active) pens[active].classList.remove('is-on');
    active = null;
  });
})();


// 8. 재판매글 보기
(function () {
  'use strict';

  var IDS = ['frame-04', 'frame-05'];   // 다시 판단 장면(39 · 41)은 판매글이 처음부터 보임
  var NS = 'http://www.w3.org/2000/svg';
  var CARD = { x: 375, y: 355, w: 1169, h: 393 };   // 판매글 카드 자리 (SVG 좌표)
  var SITE = [
    { url: 'secondhand-ticket.example/post/30412', tab: '[정가양도] 일행이 못 가게 돼서 남은 티켓 양도합니다' },
    { url: 'secondhand-ticket.example/post/30988', tab: '[양도] 일행이 안 맞아서 야구 티켓 양도합니다' }
  ];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function setup(scene, n) {
    var svg = scene.querySelector('svg.frame-svg');
    var root = svg && svg.querySelector('g');
    if (!root) return;
    var site = SITE[scene.getAttribute('data-case') === 'B' || scene.id === 'frame-05' ? 1 : 0];

    var post = root.querySelector('.rp-post');
    if (!post) return;
    var qText = root.querySelector('.rp-q');

    // 흐리게 가리고 그 위에 버튼
    var fid = 'rp-blur-' + n;
    var f = el('filter', { id: fid, x: '-5%', y: '-5%', width: '110%', height: '110%' }, el('defs', {}, root));
    var blur = el('feGaussianBlur', { stdDeviation: '9' }, f);
    var view = post.cloneNode(true);            // 창에 띄울 원본
    post.setAttribute('filter', 'url(#' + fid + ')');
    post.setAttribute('opacity', '0.55');

    var cover = el('g', { 'class': 'rp-cover', role: 'button', tabindex: '0', 'aria-label': '티켓 재판매글 보러가기' }, root);
    if (post.getAttribute('transform')) cover.setAttribute('transform', post.getAttribute('transform'));   // 판매글과 같은 자리
    el('rect', { x: CARD.x, y: CARD.y, width: CARD.w, height: CARD.h, rx: 14, fill: '#F6EEF6', 'fill-opacity': '0.35', stroke: '#364E7B', 'stroke-width': 2, 'stroke-dasharray': '8 8' }, cover);
    var cx = CARD.x + CARD.w / 2, cy = CARD.y + CARD.h / 2;
    var btn = el('g', { 'class': 'rp-btn' }, cover);
    el('rect', { x: cx - 190, y: cy - 38, width: 380, height: 76, rx: 38, fill: '#364E7B' }, btn);
    // 티켓 아이콘
    var ix = cx - 160, iy = cy - 13;
    el('path', { d: 'M' + ix + ' ' + iy + 'h36v7a4 4 0 0 0 0 12v7h-36v-7a4 4 0 0 0 0-12z',
      fill: 'none', stroke: '#FFF4FD', 'stroke-width': 3.2, 'stroke-linejoin': 'round' }, btn);
    el('path', { d: 'M' + (ix + 25) + ' ' + (iy + 4) + 'v18', stroke: '#FFF4FD', 'stroke-width': 2.4, 'stroke-dasharray': '3 3', 'stroke-linecap': 'round' }, btn);
    var t = el('text', { x: cx + 18, y: cy + 9, 'text-anchor': 'middle', fill: '#FFF4FD', 'font-size': 26, 'font-weight': 700,
      'font-family': "'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif" }, btn);
    t.textContent = '티켓 재판매글 보러가기';
    var sub = el('text', { x: cx, y: cy + 74, 'text-anchor': 'middle', fill: '#364E7B', 'font-size': 18, 'font-weight': 500,
      'font-family': "'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif" }, cover);
    sub.textContent = '중고 티켓 거래 사이트 · 판매글 1건';

    function flash() {
      // 팝업을 닫으면 질문 글이 깜빡인다
      if (!qText || reduce) return;
      qText.classList.remove('rp-flash'); void qText.getBBox(); qText.classList.add('rp-flash');
      setTimeout(function () { qText.classList.remove('rp-flash'); }, 2000);
    }
    function reveal() {
      if (cover.classList.contains('is-open')) return;
      cover.classList.add('is-open');
      cover.setAttribute('aria-label', '티켓 재판매글 다시 크게 보기');
      var t0 = performance.now(), D = reduce ? 0 : 550;
      (function step(now) {
        var q = D ? Math.min(1, (now - t0) / D) : 1, e = 1 - Math.pow(1 - q, 3);
        blur.setAttribute('stdDeviation', (9 * (1 - e)).toFixed(2));
        post.setAttribute('opacity', (0.55 + 0.45 * e).toFixed(3));
        if (q < 1) requestAnimationFrame(step);
        else { post.removeAttribute('filter'); post.removeAttribute('opacity'); }
      })(t0);
    }
    function open() { show(view, site, cover, function () { reveal(); setTimeout(flash, reduce ? 0 : 350); }); }
    cover.addEventListener('click', open);
    cover.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }

  function setPens(v) {
    Array.prototype.forEach.call(document.querySelectorAll('.pen-cursor'), function (p) { p.style.visibility = v; });
  }

  // 사이트 창
  var modal = null;
  function show(view, site, from, after) {
    if (modal) return;
    modal = document.createElement('div');
    modal.className = 'rp-modal';
    modal.innerHTML =
      '<div class="rp-win" role="dialog" aria-modal="true" aria-label="중고 티켓 거래 판매글">' +
        '<div class="rp-bar"><button class="rp-x win-close" type="button" aria-label="닫기"></button><i></i><i></i>' +
          '<div class="rp-tab"></div>' +
          '</div>' +
        '<div class="rp-addr"><span class="rp-nav">‹ ›</span><span class="rp-lock"></span><span class="rp-url"></span></div>' +
        '<div class="rp-page"></div>' +
      '</div>';
    modal.querySelector('.rp-tab').textContent = site.tab;
    modal.querySelector('.rp-url').textContent = site.url;
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', (CARD.x - 2) + ' ' + (CARD.y - 2) + ' ' + (CARD.w + 4) + ' ' + (CARD.h + 4));
    s.setAttribute('class', 'rp-view'); s.setAttribute('fill', 'none');
    s.appendChild(view.cloneNode(true));
    modal.querySelector('.rp-page').appendChild(s);
    document.body.appendChild(modal);
    setPens('hidden');                                   // 팝업 위에서는 보통 마우스

    var win = modal.querySelector('.rp-win');
    if (!reduce && win.animate) {
      var a = from.getBoundingClientRect(), b = win.getBoundingClientRect();
      var sx = a.width / b.width, dx = (a.left + a.width / 2) - (b.left + b.width / 2), dy = (a.top + a.height / 2) - (b.top + b.height / 2);
      win.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ')', opacity: 0 }, { transform: 'none', opacity: 1 }],
        { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
      modal.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    }
    function close() {
      if (!modal) return;
      var m = modal; modal = null;
      document.removeEventListener('keydown', onKey);
      setPens('');
      if (reduce || !m.animate) { m.remove(); return; }
      m.style.pointerEvents = 'none';
      m.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      setTimeout(function () { m.remove(); }, 240);
      setTimeout(function () { if (after) after(); }, 200);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    modal.querySelector('.rp-x').addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    modal.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
  }

  function init() {
    IDS.forEach(function (id, i) { var s = document.getElementById(id); if (s) setup(s, i); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();


// 9. 말풍선 사람 표정
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  var scenes = document.querySelectorAll('#frame-06, #frame-07');
  var io = new IntersectionObserver(function (list) {
    list.forEach(function (e) { e.target.classList.toggle('av-live', e.isIntersecting); });
  }, { threshold: 0.05 });
  for (var i = 0; i < scenes.length; i++) io.observe(scenes[i]);
})();


// 10. 말풍선 타이핑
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

  // 보이기: 등장 -> 바로 타이핑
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
      // 위쪽 말풍선부터 처리 -> 순서대로 뜸
      entries.sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top; });
      entries.forEach(function (en) {
        var v = byEl.get(en.target);
        if (en.isIntersecting) {
          if (!v.on) { v.on = true; show(v); }
        } else if (en.boundingClientRect.top > 0 && v.on) {
          v.on = false; hide(v);
        }
      });
    }, { rootMargin: '0px 0px -15% 0px', threshold: 0 });
    voices.forEach(function (v) { io.observe(v.g); });
  }

  document.querySelectorAll('.voice-scene').forEach(setup);
})();


// 11. 암표 구매 경험
(function () {
  'use strict';

  var GREY = [195, 203, 234];   // #C3CBEA (색칠 전 옷, 머리 색)
  var LINE0 = [169, 179, 219];  // #A9B3DB (색칠 전 선 색)
  var MINT = [63, 198, 226];    // #3FC6E2 (옷)
  var INK = [22, 23, 31];       // #16171F (머리, 바지, 선)
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function mix(a, b, t) {
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }

  function setup(scene) {
    var three = scene.querySelector('.st-three');
    var cx = parseFloat(three.getAttribute('data-cx')), cy = parseFloat(three.getAttribute('data-cy'));
    var persons = Array.prototype.map.call(scene.querySelectorAll('.st-person'), function (p) {
      return { cloth: p.querySelectorAll('[data-f="m"]'), hair: p.querySelectorAll('[data-f="n"]'),
               lines: p.querySelectorAll('[data-s]'), shadow: p.querySelector('.st-shadow'),
               shadowOp: parseFloat(p.querySelector('.st-shadow').getAttribute('opacity') || '1') };
    });
    var bubble = scene.querySelector('.st-bubble');
    var next = scene.querySelector('.st-next');
    var hint = scene.querySelector('.st-scroll');

    // 시간표 (ms): [시작, 길이]
    var T = {
      three:  [0, 420],
      people: [[120, 380], [330, 380], [540, 380]],
      bubble: [1050, 520],
      next:   [1750, 700],
      hint:   [2350, 500]
    };
    var END = 2900;

    function at(t, s) { return clamp((t - s[0]) / s[1]); }

    function draw(t) {
      var k = at(t, T.three);
      var scale = k < 1 ? 2.4 - 1.4 * easeOutBack(k) : 1;
      var shake = (t > T.three[1] && t < T.three[1] + 160) ? Math.sin((t - T.three[1]) / 160 * Math.PI * 4) * 2.2 * (1 - (t - T.three[1]) / 160) : 0;
      three.setAttribute('opacity', Math.min(1, k * 3).toFixed(3));
      three.setAttribute('transform', 'translate(' + (cx + shake).toFixed(2) + ' ' + cy + ') scale(' + scale.toFixed(3) + ') translate(' + (-cx) + ' ' + (-cy) + ')');
      // 사람 3명 색칠 (회색에서 민트와 먹색으로), 그림자도 함께
      persons.forEach(function (p, i) {
        var c = easeOut(at(t, T.people[i]));
        var cm = mix(GREY, MINT, c), cn = mix(GREY, INK, c), cl = mix(LINE0, INK, c), j;
        for (j = 0; j < p.cloth.length; j++) p.cloth[j].setAttribute('fill', cm);
        for (j = 0; j < p.hair.length; j++) p.hair[j].setAttribute('fill', cn);
        for (j = 0; j < p.lines.length; j++) p.lines[j].setAttribute('stroke', cl);
        p.shadow.setAttribute('opacity', (p.shadowOp * c).toFixed(3));
      });
      // 말풍선: 아래에서 떠오르며 나타남
      var b = easeOut(at(t, T.bubble));
      bubble.setAttribute('opacity', b.toFixed(3));
      bubble.setAttribute('transform', 'translate(0 ' + (16 * (1 - b)).toFixed(2) + ')');
      // 그렇다면 질문 + 스크롤 안내
      var n = easeOut(at(t, T.next));
      next.setAttribute('opacity', n.toFixed(3));
      next.setAttribute('transform', 'translate(0 ' + (24 * (1 - n)).toFixed(2) + ')');
      if (hint) hint.setAttribute('opacity', easeOut(at(t, T.hint)).toFixed(3));
    }

    var token = 0, playing = false;
    function play() {
      if (playing) return;
      playing = true;
      var my = ++token;
      if (reduce) { draw(END); return; }
      var start = performance.now();
      (function step(now) {
        if (my !== token) return;
        var t = now - start;
        draw(t);
        if (t < END) requestAnimationFrame(step);
      })(start);
    }
    function reset() { token++; playing = false; draw(-1); }

    if (window.lockTimeline && window.lockTimeline(scene, END, draw)) return;   // 스크롤 고정
    reset();
    if (!('IntersectionObserver' in window)) { play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.intersectionRatio >= 0.35) play();
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();   // 위로 스크롤해서 벗어남
      });
    }, { threshold: [0, 0.35] }).observe(scene);
  }

  document.querySelectorAll('.stat-scene').forEach(setup);
})();


// 12. 나이대 고르기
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

  // 그리기 도우미
  function setTitle(lines) {
    var t1 = title.querySelector('.l1'), t2 = title.querySelector('.l2');
    title.setAttribute('font-size', 46);
    t1.textContent = lines[0]; t1.setAttribute('y', '128');
    t2.textContent = lines[1] || ''; t2.setAttribute('y', '186');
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
      var val = row.querySelector('.ag-bar-value'), size = on ? 30 : 18;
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

  // 단계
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

  // 입력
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

  // 처음: 고르기 화면
  show(pickHead, true); show(title, false); show(loading, false); show(result, false); show(you, false);
  groups(0);
})();


// 13. 이용자 인식
(function () {
  'use strict';

  var CARD_GAP = 180;     // 카드 사이 시작 간격 (ms)
  var RISE_MS = 450;      // 카드가 떠오르는 시간
  var DRAW_MS = 1100;     // 도넛 그리기 + 숫자 올라가기 시간
  var RISE = 24;          // 떠오르는 거리 (SVG 좌표)
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  function setup(scene) {
    var cards = Array.prototype.map.call(scene.querySelectorAll('.dn-card'), function (g, i) {
      var arc = g.querySelector('.dn-arc');
      var len = arc && arc.getTotalLength ? arc.getTotalLength() : 0;
      if (arc) arc.setAttribute('stroke-dasharray', len.toFixed(2) + ' ' + (len + 20).toFixed(2));
      var start = i * CARD_GAP + (i === 4 ? 250 : 0);   // 마지막(민트) 카드는 살짝 더 쉬었다가
      return { g: g, arc: arc, len: len, num: g.querySelector('.dn-num'),
               value: parseFloat(g.getAttribute('data-value')), start: start };
    });
    var concl = scene.querySelector('.dn-concl');
    var lastEnd = cards.length ? cards[cards.length - 1].start + RISE_MS * 0.6 + DRAW_MS : 0;
    var END = lastEnd + 900;

    function draw(t) {
      cards.forEach(function (c) {
        var a = easeOut(clamp((t - c.start) / RISE_MS));
        c.g.setAttribute('opacity', a.toFixed(3));
        c.g.setAttribute('transform', 'translate(0 ' + (RISE * (1 - a)).toFixed(2) + ')');
        var d = easeOut(clamp((t - c.start - RISE_MS * 0.6) / DRAW_MS));
        if (c.arc) c.arc.setAttribute('stroke-dashoffset', (c.len * (1 - d)).toFixed(2));
        if (c.num) c.num.textContent = (c.value * d).toFixed(1);
      });
      var k = easeOut(clamp((t - lastEnd - 100) / 700));
      if (concl) {
        concl.setAttribute('opacity', k.toFixed(3));
        concl.setAttribute('transform', 'translate(0 ' + (16 * (1 - k)).toFixed(2) + ')');
      }
    }

    var token = 0, playing = false;
    function play() {
      if (playing) return;
      playing = true;
      var my = ++token;
      if (reduce) { draw(END); return; }
      var start = performance.now();
      (function step(now) {
        if (my !== token) return;
        var t = now - start;
        draw(t);
        if (t < END) requestAnimationFrame(step);
      })(start);
    }
    function reset() { token++; playing = false; draw(-1); }

    reset();
    if (!('IntersectionObserver' in window)) { play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.intersectionRatio >= 0.35) play();
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();   // 위로 스크롤해서 벗어남
      });
    }, { threshold: [0, 0.35] }).observe(scene);
  }

  document.querySelectorAll('.donut-scene').forEach(setup);
})();


// 14. 암표 거래 규모
(function () {
  'use strict';

  // 점 좌표. 1920×1080 기준
  var DOTS = window.SCENE_DOTS;
  DOTS.push([538.8, 319.5]);   // 마지막 점 (Figma '마지막 점' — 민트색, 숫자를 완성)
  var TOTAL = 129528;      // 최종 숫자
  var PER = 50;            // 점 1개 = 50건
  var R = 4.68;            // 점 반지름
  var COLOR = '#364E7B';
  var LAST_COLOR = '#364E7B';   // 마지막 점 색 (다른 점과 같은 남색으로 통일)
  var FALL_ALPHA = 0.5, TRAIL_ALPHA = 0.25;   // 떨어지는 점·꼬리 투명도 (Figma)
  var FALL_MS = 380;       // 한 점이 떨어지는 기본 시간 (깊은 줄일수록 조금 더 걸림)
  var RATE = 1600;         // 1초에 쌓이는 최대 점 수 (스크롤이 빨라도 이 속도로 따라감)
  var BOX_TOP = 300;       // 상자 윗변 (SVG 좌표)
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var scene = document.querySelector('.dots-scene');
  if (!scene) return;
  var canvas = scene.querySelector('.dt-canvas'), ctx = canvas.getContext('2d');
  var countEl = scene.querySelector('.dt-count');
  var parts = {
    titleA: scene.querySelector('.dt-title-a'), titleB: scene.querySelector('.dt-title-b'),
    footB: scene.querySelector('.dt-foot-b'),
    counter: scene.querySelector('.dt-counter'), legend: scene.querySelector('.dt-legend-dot')
  };
  var N = DOTS.length;
  var land = new Array(N);                  // 각 점이 떨어지기 시작한 시각
  var from = DOTS.map(function () { return 165 + Math.random() * 60; });   // 떨어지기 시작하는 높이 (제목 아래)
  var dur = DOTS.map(function (d, i) { return FALL_MS + (d[1] - from[i]) * 0.35; });
  var shown = 0, done = false, visible = false;
  var rain = [];                            // 아직 다 안 쌓였을 때 위에서 내리는 점 (분위기용)

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function resize() {
    var dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr * w / 1920, 0, 0, dpr * h / 1080, 0, 0);
  }

  function progress() {
    var lock = window.sceneLock && window.sceneLock(scene);
    if (lock !== null && lock !== undefined) return clamp(lock / 0.9);   // 고정된 동안 스크롤로 진행
    var r = scene.getBoundingClientRect(), vh = window.innerHeight;
    var start = vh - r.height * 0.8, end = Math.min(0, (vh - r.height) / 2);
    if (start <= end) return r.top <= end ? 1 : 0;
    return clamp((start - r.top) / (start - end));
  }

  var target = 0, lastT = 0;
  function setTarget() { target = Math.round(progress() * N); }
  // shown 을 target 쪽으로 RATE 속도로 옮김
  function step(now) {
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016; lastT = now;
    if (shown === target) { scene.setAttribute('data-busy', '0'); return false; }
    var next = reduce ? target : (target > shown ? Math.min(target, shown + Math.max(1, Math.round(RATE * dt)))
                                                 : Math.max(target, shown - Math.max(1, Math.round(RATE * 1.5 * dt))));
    if (next > shown) { for (var i = shown; i < next; i++) land[i] = reduce ? -1e9 : now; }
    else { for (var j = next; j < shown; j++) land[j] = undefined; }
    shown = next;
    scene.setAttribute('data-busy', shown !== target ? '1' : '0');   // 점이 다 떨어질 때까지 다음 장면으로 안 넘어감
    countEl.textContent = (shown >= N ? TOTAL : shown * PER).toLocaleString('en-US');
    setDone(shown >= N);
    return true;
  }

  function setDone(on) {
    if (on === done) return;
    done = on;
    parts.titleA.style.opacity = on ? '0' : '1';  parts.titleB.style.opacity = on ? '1' : '0';
    parts.footB.style.opacity = on ? '1' : '0';
    parts.counter.style.opacity = on ? '0' : '1';
    if (parts.legend) parts.legend.style.fill = on ? '#3FC6E2' : '';
  }

  function draw(now) {
    ctx.clearRect(0, 0, 1920, 1080);
    var busy = false;
    ctx.fillStyle = COLOR;
    ctx.beginPath();
    var falling = [];
    var lastLanded = false;
    for (var i = 0; i < shown; i++) {
      var t = (now - land[i]) / dur[i];
      if (t >= 1) {
        if (i === N - 1) { lastLanded = true; continue; }
        ctx.moveTo(DOTS[i][0] + R, DOTS[i][1]); ctx.arc(DOTS[i][0], DOTS[i][1], R, 0, 6.2832);
      }
      else { falling.push(i); busy = true; }
    }
    ctx.fill();
    if (lastLanded) { ctx.fillStyle = LAST_COLOR; ctx.beginPath(); ctx.arc(DOTS[N - 1][0], DOTS[N - 1][1], R, 0, 6.2832); ctx.fill(); ctx.fillStyle = COLOR; }
    // 떨어지는 점 (가속하며 낙하, 위로 짧은 꼬리)
    falling.forEach(function (i) {
      var t = clamp((now - land[i]) / dur[i]), y0 = from[i], y1 = DOTS[i][1];
      var y = y0 + (y1 - y0) * t * t, x = DOTS[i][0];
      ctx.globalAlpha = t <= 0 ? 0 : TRAIL_ALPHA;
      ctx.strokeStyle = COLOR; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, Math.max(y0, y - 8 - 22 * t)); ctx.lineTo(x, y - R); ctx.stroke();
      var last = i === N - 1;
      ctx.globalAlpha = t <= 0 ? 0 : (last ? 1 : FALL_ALPHA + (1 - FALL_ALPHA) * t * t);   // 내려앉을수록 진해짐
      if (last) ctx.fillStyle = LAST_COLOR;
      ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832); ctx.fill();
      if (last) ctx.fillStyle = COLOR;
    });
    ctx.globalAlpha = 1;
    // 분위기용 비 (다 쌓이기 전, 화면에 보일 때)
    if (!done && shown < N && visible && !reduce) {   // 다 쌓이면 더 이상 떨어지지 않음
      if (rain.length < 26 && Math.random() < 0.25) rain.push({ x: 450 + Math.random() * 1020, y: 160 + Math.random() * 20, v: 70 + Math.random() * 60 });
      ctx.fillStyle = COLOR;
      rain = rain.filter(function (d) {
        d.y += d.v / 60;
        var a = clamp(1 - (d.y - 170) / (BOX_TOP - 170));
        if (a <= 0) return false;
        ctx.globalAlpha = FALL_ALPHA * a;
        ctx.beginPath(); ctx.arc(d.x, d.y, R, 0, 6.2832); ctx.fill();
        ctx.globalAlpha = TRAIL_ALPHA * a;
        ctx.beginPath(); ctx.moveTo(d.x, Math.max(160, d.y - 26)); ctx.lineTo(d.x, d.y - R); ctx.strokeStyle = COLOR; ctx.lineWidth = 2; ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
      busy = true;
    } else rain = [];
    return busy;
  }

  var raf = 0;
  function loop(now) {
    raf = 0;
    var moving = step(now);
    if (draw(now) || moving) raf = requestAnimationFrame(loop); else lastT = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }
  function onScroll() { setTarget(); kick(); }

  resize();
  window.addEventListener('resize', function () { resize(); kick(); });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scenelock', onScroll);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) kick(); }).observe(scene);
  } else visible = true;
  onScroll();
})();


// 15. 가격 상승
(function () {
  'use strict';

  var NAVY = '#364E7B', RED = '#D9434F';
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


// 16. 일반 예매 vs 매크로
(function () {
  'use strict';

  var scene = document.querySelector('.ticket-scene');
  if (!scene) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 설정
  var MACRO_PER_SEC = 80 / 60;     // 매크로 속도 (1분에 80장)
  var MACRO_CAP = 240;             // 매크로 최대 (계정 120개 × 2)
  var QUEUE_MS = 3500;             // 대기열 시간
  var CAPTCHA = 'K7RQX';
  var STEAL_MS = 1400;             // 좌석 단계에서 매크로가 좌석을 하나 가져가는 간격
  var IDLE_HINT_MS = 5000;         // 이만큼 아무것도 안 하면 다음에 누를 곳이 깜빡임
  var ROUNDS = ['2026.07.24(금) 19:30', '2026.07.25(토) 18:30', '2026.07.26(일) 18:00'];
  var DATE_DOT = [[1053.2, 626.965], [1084, 626.965], [899, 652.6]];
  var NAVY = '#364E7B', MINT = '#3FC6E2', PINK = '#E58BC4', RED = '#E5546B';

  function $(s) { return scene.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(scene.querySelectorAll(s)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hms(sec) { sec = Math.floor(sec); return pad(Math.floor(sec / 3600)) + ':' + pad(Math.floor(sec / 60) % 60) + ':' + pad(sec % 60); }
  function human(sec) {
    sec = Math.max(1, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m ? (m + '분' + (s ? ' ' + s + '초' : '')) : s + '초';
  }

  var steps = $$('.tk-step'), timer = $('.tk-timer'), input = scene.querySelector('.tk-cap-input');
  var hint = $('.tk-hint'), toast = $('.tk-toast'), result = $('.tk-result');
  var instr = $('.tk-instr'), auto = $('.tk-auto');
  var seats = $$('.tk-seat');
  seats.forEach(function (s) { s.setAttribute('data-orig', s.getAttribute('data-state')); });

  // 좌석 이름 (구역/열/번) 계산
  (function () {
    var zones = { A: [], B: [], C: [] };
    seats.forEach(function (s) {
      var x = +s.getAttribute('x'); var z = x < 560 ? 'A' : x < 735 ? 'B' : 'C';
      s.setAttribute('data-zone', z); zones[z].push(s);
    });
    Object.keys(zones).forEach(function (z) {
      var xs = zones[z].map(function (s) { return +s.getAttribute('x'); }), ys = zones[z].map(function (s) { return +s.getAttribute('y'); });
      var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys);
      zones[z].forEach(function (s) {
        s.setAttribute('data-name', z + '구역 ' + (Math.round((+s.getAttribute('y') - y0) / 15.4) + 1) + '열 ' + (Math.round((+s.getAttribute('x') - x0) / 15.4) + 1) + '번');
      });
    });
  })();

  // 매크로 터미널
  var term = $('.tk-term'), count = $('.tk-count');
  var LINES = 18, lineEls = [];
  for (var i = 0; i < LINES; i++) {
    var t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', '1192.8'); t.setAttribute('y', (416.2 + 20.9 * i + 12.4).toFixed(1));
    t.setAttribute('font-family', "'IBM Plex Mono', Menlo, Consolas, monospace"); t.setAttribute('font-size', '12.1'); t.setAttribute('font-weight', '500');
    term.appendChild(t); lineEls.push(t);
  }
  var INTRO = [['$ python macro_bot.py', '#8B93A7'], ['> 계정 120개 로그인 완료', '#5BE49B'], ['> 동시 접속 세션 대기', '#5BE49B'],
               ['> 오픈 시각 동기화 00:00:00', '#5BE49B'], ['> 보안문자 자동 인식 · 좌석 자동 선택', '#5BE49B'], ['[00:00:00] 대기 중...', '#E7C86E']];
  var log = [];
  var SEAT_SEQ = [4, 7, 10, 13, 2, 5, 8, 11, 14, 3, 6, 9, 12, 1];
  function macroSeat(n) { return 'R석 ' + (Math.floor(n / 4) + 1) + '열 ' + SEAT_SEQ[n % SEAT_SEQ.length] + '번'; }
  function renderLog() {
    var start = Math.max(0, log.length - LINES);
    for (var i = 0; i < LINES; i++) {
      var l = log[start + i];
      lineEls[i].textContent = l ? l[0] : '';
      if (l) lineEls[i].setAttribute('fill', l[1]);
    }
  }

  // 상태
  var S;   // 현재 상태
  function fresh() {
    return { phase: 'idle', step: 0, round: 0, t0: 0, tEnd: 0, macro: 0, cap: '', seat: null, opt: -1, agree: false,
             lastAct: performance.now(), lastSteal: 0, autoMode: false, resultT: 0, raf: 0 };
  }

  function showStep(k) {
    S.step = k;
    steps.forEach(function (g) {
      var on = +g.getAttribute('data-step') === k;
      g.setAttribute('display', on ? 'inline' : 'none');
      if (on) { g.style.opacity = '0'; requestAnimationFrame(function () { g.style.opacity = '1'; }); }
    });
    timer.setAttribute('display', k >= 1 && k <= 4 ? 'inline' : 'none');
    input.style.display = k === 2 ? 'block' : 'none';
    $$('.tk-hit').forEach(function (h) {
      var st = h.getAttribute('data-step');
      if (st !== null) h.setAttribute('data-off', +st === k && S.phase !== 'result' ? '0' : '1');
    });
    if (k === 2) setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) {} }, 60);
    S.lastAct = performance.now(); setHint(null);
  }

  // 6: 회차 선택 (대기열 다음)
  function setRound(k) {   // k = -1 이면 아무것도 고르지 않은 상태
    S.round = k;
    $$('.tk-round').forEach(function (r) {
      var on = +r.getAttribute('data-round') === k;
      r.setAttribute('fill', on ? '#EAF8FB' : 'none'); r.setAttribute('stroke', on ? MINT : NAVY);
      r.setAttribute('stroke-opacity', on ? '1' : '0.25'); r.setAttribute('stroke-width', on ? '1.65' : '1.1');
    });
    var dot = $('.tk-date-dot');
    dot.setAttribute('opacity', k >= 0 ? '1' : '0');
    if (k >= 0) { dot.setAttribute('cx', DATE_DOT[k][0]); dot.setAttribute('cy', DATE_DOT[k][1]); }
    $$('.tk-date').forEach(function (d, i) { d.setAttribute('fill', i === k ? '#FFF4FD' : NAVY); });
    $('.tk-round-go').setAttribute('fill-opacity', k >= 0 ? '1' : '0.4');
    if (k >= 0) { $('.tk-pay-date').textContent = ROUNDS[k]; $('.tk-done-date').textContent = ROUNDS[k]; }
  }

  // 시작
  function start() {
    if (S.phase !== 'idle') return;
    S.phase = 'run'; S.t0 = performance.now();
    log.push(['> 대기열 우회 · 즉시 입장', '#C9962E'], ['> 보안문자 자동 입력 완료', '#E7C86E']);
    renderLog();
    showStep(1);
    kick();
  }
  function elapsed(now) { return ((S.tEnd || now) - S.t0) / 1000; }

  // 2: 보안문자
  function setCap(v) {
    S.cap = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    input.value = S.cap;
    var t = $('.tk-cap-text'); t.textContent = S.cap;
    var w = 0; try { w = S.cap ? t.getComputedTextLength() : 0; } catch (e) {}
    $('.tk-caret').setAttribute('x', (610.6 + w + 2).toFixed(1));
    var ok = S.cap.length === 5, b = $('.tk-cap-btn');
    b.setAttribute('fill', ok ? MINT : NAVY); b.setAttribute('fill-opacity', ok ? '1' : '0.35');
  }
  function submitCap() {
    if (S.cap.length < 5) { shake($('.tk-cap-box')); return; }
    if (S.cap === CAPTCHA) goSeats();
    else { shake($('.tk-cap-box')); setCap(''); }
  }
  function shake(node) {
    var start = performance.now();
    (function step(now) {
      var t = (now - start) / 400;
      node.setAttribute('transform', t < 1 ? 'translate(' + (Math.sin(t * 25) * 6 * (1 - t)).toFixed(2) + ' 0)' : '');
      if (t < 1) requestAnimationFrame(step);
    })(start);
  }
  // 보안문자 입력
  var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (!touch) input.readOnly = true;   // 컴퓨터에서는 한글 조합이 끼어들지 않게
  var JAMO = { 'ㅂ':'Q','ㅈ':'W','ㄷ':'E','ㄱ':'R','ㅅ':'T','ㅛ':'Y','ㅕ':'U','ㅑ':'I','ㅐ':'O','ㅔ':'P','ㅁ':'A','ㄴ':'S','ㅇ':'D','ㄹ':'F','ㅎ':'G',
    'ㅗ':'H','ㅓ':'J','ㅏ':'K','ㅣ':'L','ㅋ':'Z','ㅌ':'X','ㅊ':'C','ㅍ':'V','ㅠ':'B','ㅜ':'N','ㅡ':'M','ㅃ':'Q','ㅉ':'W','ㄸ':'E','ㄲ':'R','ㅆ':'T','ㅒ':'O','ㅖ':'P',
    'ㅘ':'HK','ㅙ':'HO','ㅚ':'HL','ㅝ':'NJ','ㅞ':'NP','ㅟ':'NL','ㅢ':'ML','ㄳ':'RT','ㄵ':'SW','ㄶ':'SG','ㄺ':'FR','ㄻ':'FA','ㄼ':'FQ','ㄽ':'FT','ㄾ':'FX','ㄿ':'FV','ㅀ':'FG','ㅄ':'QT' };
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
  function toLatin(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str[i], c = ch.charCodeAt(0);
      if (c >= 0xAC00 && c <= 0xD7A3) {   // 완성된 한글 글자 → 자모로 나눔
        var n = c - 0xAC00, j = [CHO[Math.floor(n / 588)], JUNG[Math.floor(n % 588 / 28)], JONG[n % 28]];
        j.forEach(function (x) { if (x && x !== ' ') out += JAMO[x] || ''; });
      } else if (JAMO[ch]) out += JAMO[ch];
      else out += ch;
    }
    return out;
  }
  input.addEventListener('input', function () { if (touch) { setCap(toLatin(input.value)); act(); } });
  window.addEventListener('keydown', function (e) {
    if (!S || S.phase !== 'run' || S.step !== 2 || !visible || S.autoMode) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target;
    if (t && t !== input && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    var m = /^Key([A-Z])$/.exec(e.code || '') || /^(?:Digit|Numpad)([0-9])$/.exec(e.code || '');
    if (m) { e.preventDefault(); setCap(S.cap + m[1]); act(); }
    else if (e.key === 'Backspace') { e.preventDefault(); setCap(S.cap.slice(0, -1)); act(); }
    else if (e.key === 'Enter') { e.preventDefault(); submitCap(); }
  });
  // 입력칸을 누르면 (휴대폰) 키보드가 뜨도록 포커스
  input.addEventListener('click', function () { try { input.focus(); } catch (e) {} });

  function goSeats() { showStep(3); S.lastSteal = performance.now(); }
  function goCaptcha() { setCap(''); showStep(2); }

  // 3: 좌석
  function seatState(s, st) {
    s.setAttribute('data-state', st);
    if (st === 'sold') { s.setAttribute('fill', NAVY); s.setAttribute('fill-opacity', '0.16'); }
    else if (st === 'open') { s.setAttribute('fill', '#7E8FD8'); s.removeAttribute('fill-opacity'); }
    else if (st === 'mine') { s.setAttribute('fill', PINK); s.removeAttribute('fill-opacity'); }
  }
  function pickSeat(s) {
    if (S.step !== 3) return;
    act();
    var st = s.getAttribute('data-state');
    if (st === 'sold') { showToast(s); return; }
    if (S.seat && S.seat !== s) seatState(S.seat, 'open');
    S.seat = s; seatState(s, 'mine');
    $('.tk-seat-label').textContent = s.getAttribute('data-name');
    seatBtn();
  }
  function seatBtn() { $('.tk-seat-btn').setAttribute('fill-opacity', S.seat ? '1' : '0.4'); }
  var toastTimer = 0;
  function showToast(s) {
    var x = Math.max(400, Math.min(900, +s.getAttribute('x') - 110)), y = Math.max(560, +s.getAttribute('y') - 44);
    toast.setAttribute('transform', 'translate(' + (x - 520) + ' ' + (y - 592) + ')');
    toast.style.opacity = '1'; clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.style.opacity = '0'; }, 1300);
  }
  function stealSeat(now) {   // 매크로가 좌석을 하나 가져감
    var open = seats.filter(function (s) { return s.getAttribute('data-state') === 'open'; });
    if (open.length <= 3) return;
    var s = open[Math.floor(Math.random() * open.length)];
    s.setAttribute('fill', RED); s.removeAttribute('fill-opacity'); s.setAttribute('data-state', 'taking');
    setTimeout(function () { if (s.getAttribute('data-state') === 'taking') seatState(s, 'sold'); }, 350);
  }
  seats.forEach(function (s) { s.addEventListener('click', function () { pickSeat(s); }); });

  // 4: 결제
  function setOpt(k) {
    S.opt = k;
    $$('.tk-opt').forEach(function (r) {
      var on = +r.getAttribute('data-opt') === k;
      r.setAttribute('fill', on ? '#EAF8FB' : 'none'); r.setAttribute('stroke', on ? MINT : NAVY); r.setAttribute('stroke-opacity', on ? '1' : '0.25');
    });
    $$('.tk-opt-dot').forEach(function (c) {
      var on = +c.getAttribute('data-opt') === k;
      c.setAttribute('fill', on ? MINT : 'none'); c.setAttribute('r', on ? '7.7' : '6.875');
      c.setAttribute('stroke', on ? 'none' : NAVY); c.setAttribute('stroke-opacity', '0.35'); c.setAttribute('stroke-width', '1.65');
    });
    payBtn();
  }
  function setAgree(on) {
    S.agree = on;
    var b = $('.tk-agree-box');
    b.setAttribute('fill', on ? MINT : 'none'); b.setAttribute('stroke', on ? 'none' : NAVY); b.setAttribute('stroke-opacity', '0.35'); b.setAttribute('stroke-width', '1.5');
    $('.tk-agree-check').setAttribute('opacity', on ? '1' : '0');
    payBtn();
  }
  function payBtn() { $('.tk-pay-btn').setAttribute('fill-opacity', S.opt >= 0 && S.agree ? '1' : '0.4'); }
  function pay() {
    if (S.opt < 0 || !S.agree) { shake($('.tk-pay-btn')); return; }
    finish();
  }

  // 5: 완료 -> 결과
  function finish() {
    var now = performance.now();
    S.tEnd = now;
    var sec = elapsed(now);
    $('.tk-done-time').textContent = hms(sec) + ' 소요 · 1장 확보';
    $('.tk-done-seat').textContent = (S.seat ? S.seat.getAttribute('data-name') : '') + ' · R석';
    log.push(['[' + hms(sec) + '] 완료 · ' + S.macro + '장 확보', '#E7C86E']); renderLog();
    showStep(5);
    setTimeout(function () { if (S.phase === 'run') showResult(sec); }, reduce ? 300 : 2200);
  }
  var piles, shards, shardC = [];
  function showResult(sec) {
    closePop();                                            // 예매가 끝나면 창을 닫고 결과는 장면에서
    S.phase = 'result'; S.resultT = performance.now(); S.resultSec = sec;
    $('.tk-res-line .l1').textContent = '당신이 ' + human(sec) + ' 동안';
    result.setAttribute('display', 'inline'); result.style.opacity = '0';
    shardC = shards.map(function (s) { s.removeAttribute('transform'); try { var bb = s.getBBox(); return [(bb.x + bb.width / 2).toFixed(1), (bb.y + bb.height / 2).toFixed(1)]; } catch (e) { return [0, 0]; } });
    addGlow();
    requestAnimationFrame(function () { result.style.opacity = '1'; });
    instr.style.opacity = '0'; auto.style.opacity = '0';
    input.style.display = 'none';
    $$('.tk-hit').forEach(function (h) { if (!h.closest('.tk-again')) h.setAttribute('data-off', '1'); });
    setHint(null); kick();
  }
  // 결과 티켓 빛 (조각 뒤 은은한 빛무리 + 반짝이는 가루)
  var SVGNS = 'http://www.w3.org/2000/svg', glowDone = false, halos = [];
  function el(tag, attrs, parent) {
    var n = document.createElementNS(SVGNS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function addGlow() {
    if (glowDone) return; glowDone = true;
    var svg = result.ownerSVGElement, defs = svg.querySelector('defs') || el('defs', {}, svg), grads = {};
    function grad(color) {
      if (grads[color]) return grads[color];
      var id = 'tk-glow-' + color.slice(1), g = el('radialGradient', { id: id }, defs);
      el('stop', { offset: '0', 'stop-color': color, 'stop-opacity': '.9' }, g);
      el('stop', { offset: '.4', 'stop-color': color, 'stop-opacity': '.45' }, g);
      el('stop', { offset: '1', 'stop-color': color, 'stop-opacity': '0' }, g);
      return (grads[color] = 'url(#' + id + ')');
    }
    piles.concat(shards).forEach(function (t, i) {
      var shape = t.querySelector('path'); if (!shape) return;
      var color = shape.getAttribute('fill') || '#7EA0DF', bb;
      try { bb = shape.getBBox(); } catch (e) { return; }
      var r = Math.max(bb.width, bb.height) * 1.1;
      // 티켓 뒤 빛무리, 가장자리 밝은 테두리
      halos.push([el('ellipse', { cx: bb.x + bb.width / 2, cy: bb.y + bb.height / 2, rx: r, ry: r * 0.8, fill: grad(color), 'class': 'tk-halo' }), i]);
      t.insertBefore(halos[halos.length - 1][0], t.firstChild);
      shape.setAttribute('stroke', '#FFFFFF'); shape.setAttribute('stroke-opacity', '.55'); shape.setAttribute('stroke-width', '1.2');
      var o = +(t.getAttribute('opacity') || 1); t.setAttribute('opacity', Math.min(1, o * 1.7).toFixed(2));
    });
    // 반짝이는 가루
    var card = result.querySelector('rect'), cx = +card.getAttribute('x'), cy = +card.getAttribute('y');
    var cw = +card.getAttribute('width'), ch = +card.getAttribute('height');
    var dust = el('g', { 'class': 'tk-dust' }), r = rnd(7);
    for (var i = 0; i < 70; i++) {
      var x = cx + cw * (0.42 + r() * 0.56), y = cy + ch * (0.04 + r() * 0.94), big = r() < 0.12;
      var c = el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: (big ? 2.6 : 0.6 + r() * 1.4).toFixed(1),
        fill: r() < 0.6 ? '#FFFFFF' : '#9FE3F5' }, dust);
      c.style.animationDelay = (-r() * 4).toFixed(2) + 's';
      c.style.animationDuration = (1.6 + r() * 2.8).toFixed(2) + 's';
      if (big) c.setAttribute('class', 'big');
    }
    card.parentNode.insertBefore(dust, card.nextSibling);
    // 티켓 더미 쪽 바닥 빛
    var floor = el('ellipse', { cx: cx + cw * 0.78, cy: cy + ch * 0.97, rx: cw * 0.3, ry: ch * 0.22, fill: grad('#3FC6E2'), 'class': 'tk-floor' });
    card.parentNode.insertBefore(floor, dust);
  }
  function rnd(seed) { return function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }; }

  function drawResult(now) {
    var t = (now - S.resultT) / 1000;
    var k = Math.min(1, t / 1.1), e = 1 - Math.pow(1 - k, 3);
    $('.tk-res-num').textContent = Math.round(S.macro * e) + '장';
    piles.forEach(function (p, i) {   // 티켓 더미가 위에서 떨어져 쌓임
      var d = Math.min(1, Math.max(0, (t - 0.25 - i * 0.04) / 0.5)), ee = d * d;
      p.setAttribute('transform', 'translate(0 ' + (-260 * (1 - ee)).toFixed(1) + ')');
      p.setAttribute('opacity', (0.95 * Math.min(1, d * 3)).toFixed(3));
    });
    shards.forEach(function (s, i) {   // 흩날리는 티켓 조각: 바람에 날리듯 좌우로 흔들리고 빙글 돈다
      var c = shardC[i], a = t * 1.3 + i * 1.7, b = t * 0.9 + i * 2.3;
      var dx = Math.sin(a) * 26 + Math.sin(b * 2.1) * 8;
      var dy = Math.cos(a * 0.8) * 16 + Math.sin(b * 1.4) * 6 - (1 - Math.min(1, t)) * 60;
      var rot = Math.sin(a * 1.1 + i) * 28;
      s.setAttribute('transform', 'translate(' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ') rotate(' + rot.toFixed(1) + ' ' + c[0] + ' ' + c[1] + ')');
    });
    halos.forEach(function (h) { h[0].setAttribute('opacity', (0.55 + 0.45 * Math.sin(t * 2.2 + h[1] * 1.3)).toFixed(2)); });
    return t < 3;   // 쌓이는 동안은 계속, 그 뒤로는 화면에 보이는 동안 계속 흩날림 (다음 장면으로 넘어가면 멈춤)
  }

  // 안내 깜빡임
  function setHint(target, pad) {
    if (!target) { hint.classList.remove('on'); return; }
    pad = pad || 5;
    var x = +target.getAttribute('x'), y = +target.getAttribute('y'), w = +target.getAttribute('width'), h = +target.getAttribute('height');
    hint.setAttribute('x', x - pad); hint.setAttribute('y', y - pad); hint.setAttribute('width', w + pad * 2); hint.setAttribute('height', h + pad * 2);
    hint.setAttribute('rx', Math.min(12, (h + pad * 2) / 2));
    hint.classList.add('on');
  }
  function hintTarget() {
    if (S.phase === 'idle') return $('.h-start');
    if (S.step === 2) return S.cap.length < 5 ? $('.tk-cap-box') : $('.h-cap-btn');
    if (S.step === 6) return S.round < 0 ? $('.h-date') : $('.h-round-go');
    if (S.step === 3) return S.seat ? $('.h-seat-btn') : seats.filter(function (s) { return s.getAttribute('data-state') === 'open'; })[0];
    if (S.step === 4) return S.opt < 0 ? $('.h-opt') : !S.agree ? $('.h-agree') : $('.h-pay');
    return null;
  }
  function act() { S.lastAct = performance.now(); setHint(null); }

  // 매 프레임
  function loop(now) {
    S.raf = 0;
    var busy = false;
    if (S.phase === 'run') {
      var sec = elapsed(now);
      timer.textContent = hms(sec);
      if (!S.tEnd) {
        var target = Math.min(MACRO_CAP, Math.floor(sec * MACRO_PER_SEC));
        while (S.macro < target) {
          var n = S.macro++, ts = Math.max(1, Math.round((n + 1) / MACRO_PER_SEC));
          log.push(['[' + hms(ts) + '] ' + macroSeat(n) + ' 확보 ✓', '#5BE49B']);
        }
        renderLog();
        count.textContent = S.macro + '장';
        if (S.step === 1) {   // 대기열
          var q = Math.min(1, (now - S.t0) / QUEUE_MS), e = 1 - Math.pow(1 - q, 2), left = Math.round(38204 * (1 - e));
          $('.tk-queue').textContent = left >= 10000 ? Math.floor(left / 10000) + ',' + ('000' + left % 10000).slice(-4) : left.toLocaleString('en-US');
          $('.tk-qbar').setAttribute('width', (329 * e).toFixed(1));
          if (q >= 1) showStep(6);
        }
        if (S.step === 3 && now - S.lastSteal > STEAL_MS) { S.lastSteal = now; stealSeat(now); }
      }
      busy = true;
    }
    if (S.phase === 'result') busy = drawResult(now) || busy;
    // 안내 깜빡임
    if (!S.autoMode && (S.phase === 'idle' || S.phase === 'run') && now - S.lastAct > IDLE_HINT_MS && visible) {
      var tg = hintTarget(); if (tg && !hint.classList.contains('on')) setHint(tg, tg.classList.contains('tk-seat') ? 4 : 5);
    }
    if (busy || visible) S.raf = requestAnimationFrame(loop);
  }
  function kick() { if (!S.raf) S.raf = requestAnimationFrame(loop); }

  // 자동으로 보기
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function runAuto() {
    if (S.autoMode || S.phase === 'result') return;
    S.autoMode = true; setHint(null);
    var my = S;
    var go = Promise.resolve();
    if (S.phase === 'idle') go = wait(400).then(start);
    go.then(function waitQueue() { return S.step === 1 ? wait(200).then(waitQueue) : null; })
      .then(function () { return wait(600); })
      .then(function () { if (my === S && S.step === 6) setRound(1); return wait(700); })
      .then(function () { if (my === S && S.step === 6) goCaptcha(); return null; })
      .then(function () { return S.step === 2 ? CAPTCHA.split('').reduce(function (p, ch, i) { return p.then(function () { return wait(i ? 260 : 600); }).then(function () { if (my === S) setCap(S.cap + ch); }); }, Promise.resolve()).then(function () { return wait(500); }).then(function () { if (my === S && S.step === 2) submitCap(); }) : null; })
      .then(function () { return wait(1400); })
      .then(function () { if (my !== S || S.step !== 3) return; var open = seats.filter(function (s) { return s.getAttribute('data-state') === 'open'; }); pickSeat(open[Math.floor(open.length / 2)]); return wait(800); })
      .then(function () { if (my === S && S.step === 3 && S.seat) { $('.tk-pay-seat').textContent = S.seat.getAttribute('data-name') + ' · R석'; showStep(4); } return wait(900); })
      .then(function () { if (my === S && S.step === 4) setOpt(0); return wait(700); })
      .then(function () { if (my === S && S.step === 4) setAgree(true); return wait(700); })
      .then(function () { if (my === S && S.step === 4) pay(); });
  }

  // 예매 창 (팝업)
  var CROP = { x: 352, y: 332, w: 1212, h: 626 };          // 예매 창 + 매크로 창 (SVG 좌표)
  var layers = Array.prototype.filter.call(scene.children, function (c) { return c.tagName.toLowerCase() === 'svg' && !c.classList.contains('hole-art'); });   // 그림 + 움직이는 층 (타공 그림은 장면에 남김)
  var pop = null, popOpen = false;
  function buildPop() {
    pop = document.createElement('div');
    pop.className = 'tk-pop';
    pop.innerHTML =
      '<div class="tk-pop-win" role="dialog" aria-modal="true" aria-label="TIXX 예매 창">' +
        '<div class="tk-pop-bar"><button class="tk-pop-x win-close" type="button" aria-label="예매 창 닫기"></button><i></i><i></i><span>TIXX · 2026 WORLD TOUR CONCERT 예매</span>' +
          '</div>' +
        '<div class="tk-pop-view"><div class="tk-pop-inner"></div></div>' +
      '</div>';
    scene.appendChild(pop);
    pop.addEventListener('click', function (e) { if (e.target === pop) closePop(); });
    pop.querySelector('.tk-pop-x').addEventListener('click', function () { closePop(); });
    pop.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
    pop.addEventListener('touchmove', function (e) { if (e.target === pop) e.preventDefault(); }, { passive: false });
  }
  var papers = null;
  function paper(on) {
    if (!papers) papers = Array.prototype.filter.call(layers[0].querySelectorAll('rect'), function (r) { return +r.getAttribute('width') === 1334; });
    papers.forEach(function (r) { r.style.display = on ? '' : 'none'; });
  }
  function fitPop() {
    var vw = window.innerWidth, vh = window.innerHeight, bar = 40;
    var k = Math.min(vw * 0.94 / CROP.w, (vh * 0.92 - bar) / CROP.h);
    var view = pop.querySelector('.tk-pop-view'), inner = pop.querySelector('.tk-pop-inner');
    view.style.width = (CROP.w * k) + 'px'; view.style.height = (CROP.h * k) + 'px';
    inner.style.width = (1920 * k) + 'px'; inner.style.height = (1080 * k) + 'px';
    inner.style.left = (-CROP.x * k) + 'px'; inner.style.top = (-CROP.y * k) + 'px';
  }
  function openPop() {
    if (popOpen || !layers.length) return;
    if (!pop) buildPop();
    popOpen = true;
    scene.style.height = scene.getBoundingClientRect().height + 'px';     // 그림이 빠져도 장면 높이 유지
    scene.scrollIntoView({ block: 'center', inline: 'nearest' }); window.scrollTo(0, window.scrollY);
    var inner = pop.querySelector('.tk-pop-inner');
    layers.forEach(function (l) { inner.appendChild(l); }); inner.appendChild(input);
    paper(false);
    fitPop(); pop.classList.add('is-on');
    window.addEventListener('resize', fitPop);
    document.addEventListener('keydown', onPopKey);
    var win = pop.querySelector('.tk-pop-win');
    if (!reduce && win.animate) {
      win.animate([{ transform: 'scale(.9) translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
      pop.animate([{ backgroundColor: 'rgba(14,18,30,0)' }, { backgroundColor: 'rgba(14,18,30,.6)' }], { duration: 300 });
    }
  }
  function closePop() {
    if (!popOpen) return;
    popOpen = false;
    window.removeEventListener('resize', fitPop);
    document.removeEventListener('keydown', onPopKey);
    pop.classList.remove('is-on');
    layers.slice().reverse().forEach(function (l) { scene.insertBefore(l, scene.firstChild); }); scene.appendChild(input);
    scene.style.height = '';
    paper(true);
  }
  function onPopKey(e) { if (e.key === 'Escape') closePop(); }

  // 클릭 연결
  scene.addEventListener('click', function (e) {
    var h = e.target.closest('.tk-hit, .tk-auto, .tk-again');
    if (!h || !scene.contains(h)) return;
    if (h.closest('.tk-auto')) { openPop(); runAuto(); return; }
    if (h.closest('.tk-again')) { reset(); return; }
    if (!popOpen && S.phase !== 'result') {               // 장면에서 누르면 먼저 예매 창이 뜬다
      openPop();
      if (h.classList.contains('h-start') && !S.autoMode) { act(); start(); }
      return;
    }
    if (S.autoMode) return;
    act();
    var c = h.classList;
    if (c.contains('h-round') || c.contains('h-date')) { if (S.step === 6) setRound(+h.getAttribute('data-round')); }
    else if (c.contains('h-round-go')) { if (S.step === 6) { if (S.round >= 0) goCaptcha(); else { shake($('.tk-round-go')); setHint($('.h-date'), 4); } } }
    else if (c.contains('h-start')) start();
    else if (c.contains('h-cap-btn')) submitCap();
    else if (c.contains('h-cap-refresh')) { setCap(''); try { input.focus({ preventScroll: true }); } catch (err) {} }
    else if (c.contains('h-seat-btn')) { if (S.seat) { $('.tk-pay-seat').textContent = S.seat.getAttribute('data-name') + ' · R석'; showStep(4); } else shake($('.tk-seat-btn')); }
    else if (c.contains('h-opt')) setOpt(+h.getAttribute('data-opt'));
    else if (c.contains('h-agree')) setAgree(!S.agree);
    else if (c.contains('h-pay')) pay();
  });
  scene.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.tk-auto, .tk-again')) { e.preventDefault(); e.target.closest('.tk-auto') ? runAuto() : reset(); }
  });

  // 처음 상태 / 다시 해보기
  function reset() {
    if (S && S.raf) cancelAnimationFrame(S.raf);
    S = fresh();
    log = INTRO.slice(); renderLog(); count.textContent = '0장';
    timer.textContent = '00:00:00';
    $('.tk-queue').textContent = '3,8204'; $('.tk-qbar').setAttribute('width', '0');
    setCap('');
    seats.forEach(function (s) { seatState(s, s.getAttribute('data-orig')); });
    var mine = seats.filter(function (s) { return s.getAttribute('fill') === PINK; });
    seats.forEach(function (s) { if (s.getAttribute('data-orig') === 'open') seatState(s, 'open'); });
    $('.tk-seat-label').textContent = '좌석을 선택해 주세요'; seatBtn();
    setOpt(-1); setAgree(false); setRound(-1);
    result.setAttribute('display', 'none'); result.style.opacity = '0';
    instr.style.opacity = '1'; auto.style.opacity = '1';
    piles = $$('.tk-pile'); shards = $$('.tk-shard');
    shards.forEach(function (s) { s.removeAttribute('transform'); });
    showStep(0);
    kick();
  }
  var visible = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) { S.lastAct = performance.now(); kick(); } }).observe(scene);
  } else visible = true;
  reset();
})();


// 17. 양도와 암표의 구분
(function () {
  'use strict';

  var STAMP_AT = 700, STAMP_MS = 300;   // 도장 찍히는 때와 시간
  var CARD_AT = 1050, CARD_GAP = 160;   // 처벌 카드
  var NUM_AT = 1750, NUM_MS = 1300;     // 숫자 카운트업
  var END = NUM_AT + NUM_MS + 100;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    var def = $('.lw-def'), stamp = $('.lw-stamp'), stats = $('.lw-stats'), head = $('.lw-head');
    var cards = Array.prototype.slice.call(scene.querySelectorAll('.lw-card'));
    var nums = Array.prototype.slice.call(scene.querySelectorAll('.lw-num'));
    var sop = +stamp.getAttribute('data-op') || 1;
    var bb = null, ring = null;

    function fmt(n, node) {
      var v = parseFloat(node.getAttribute('data-value')) * n, f = node.getAttribute('data-fmt');
      var s = f === 'comma' ? Math.round(v).toLocaleString('en-US') : v.toFixed(1);
      return (node.getAttribute('data-prefix') || '') + s + (node.getAttribute('data-suffix') || '');
    }
    function rise(node, a, d) {
      node.setAttribute('opacity', a.toFixed(3));
      node.setAttribute('transform', 'translate(0 ' + ((d || 20) * (1 - a)).toFixed(2) + ')');
    }
    function draw(t) {
      if (!bb) {
        try { var b = stamp.getBBox(); bb = [b.x + b.width / 2, b.y + b.height / 2, b.width / 2]; } catch (e) { bb = [1538, 315, 116]; }
        ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');   // 찍힐 때 번지는 잉크 테
        ring.setAttribute('cx', bb[0]); ring.setAttribute('cy', bb[1]); ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', '#E5546B'); ring.setAttribute('stroke-width', '6');
        stamp.parentNode.insertBefore(ring, stamp);
      }
      // 정의 카드 + 도장이 찍힐 때 흔들림
      var hit = seg(t, STAMP_AT + STAMP_MS, STAMP_AT + STAMP_MS + 260), jig = hit > 0 && hit < 1 ? Math.sin(hit * 30) * 6 * (1 - hit) : 0;
      var a = easeOut(seg(t, 0, 500));
      def.setAttribute('opacity', a.toFixed(3));
      def.setAttribute('transform', 'translate(' + jig.toFixed(2) + ' ' + (20 * (1 - a)).toFixed(2) + ')');
      var s = seg(t, STAMP_AT, STAMP_AT + STAMP_MS), es = s * s;
      stamp.setAttribute('opacity', (sop * clamp(s * 2.5)).toFixed(3));
      // 위에서 크게(2.6배) 내려와 쾅 -> 살짝 눌렸다가 제자리
      var sq = hit > 0 && hit < 1 ? 1 - 0.06 * Math.sin(hit * Math.PI) : 1;
      stamp.setAttribute('transform', 'translate(' + (bb[0] + jig * 0.5).toFixed(2) + ' ' + bb[1] + ') rotate(' + (-18 * (1 - es)).toFixed(2) + ') scale(' + ((1 + 1.6 * (1 - es)) * sq).toFixed(3) + ') translate(' + (-bb[0]) + ' ' + (-bb[1]) + ')');
      var rg = seg(t, STAMP_AT + STAMP_MS, STAMP_AT + STAMP_MS + 650);
      ring.setAttribute('r', (bb[2] * (0.95 + 0.45 * easeOut(rg))).toFixed(1));
      ring.setAttribute('opacity', rg > 0 && rg < 1 ? (0.55 * (1 - rg)).toFixed(3) : '0');
      ring.setAttribute('stroke-width', (6 * (1 - rg) + 1).toFixed(2));
      if (head) rise(head, easeOut(seg(t, CARD_AT - 250, CARD_AT + 150)), 14);   // 처벌 제목은 카드 바로 앞에
      cards.forEach(function (c, i) { rise(c, easeOut(seg(t, CARD_AT + i * CARD_GAP, CARD_AT + i * CARD_GAP + 450)), 24); });
      rise(stats, easeOut(seg(t, NUM_AT - 200, NUM_AT + 200)), 12);
      var n = easeOut(seg(t, NUM_AT, NUM_AT + NUM_MS));
      nums.forEach(function (node) { node.textContent = fmt(n, node); });
    }

    var token = 0, playing = false;
    function play() {
      if (playing) return;
      playing = true;
      var my = ++token, start = performance.now();
      if (reduce) { draw(END); return; }
      (function step(now) { if (my !== token) return; var t = now - start; draw(t); if (t < END) requestAnimationFrame(step); })(start);
    }
    function reset() { token++; playing = false; draw(-1); }
    if (window.lockTimeline && window.lockTimeline(scene, END, draw)) return;
    reset();
    if (!('IntersectionObserver' in window)) { play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.intersectionRatio >= 0.6) play();
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();
      });
    }, { threshold: [0, 0.6] }).observe(scene);
  }

  document.querySelectorAll('.law-scene').forEach(setup);
})();


// 18. 처벌 기준
(function () {
  'use strict';

  var LINE_MS = 1700;               // 선이 끝까지 그려지는 시간
  var X0 = 395, X1 = 1520;          // 선의 시작·끝 (SVG 좌표)
  var CHIP_AT = LINE_MS + 250, CHIP_GAP = 110;
  var END = CHIP_AT + CHIP_GAP * 6 + 500;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function back(t) { var c = 1.8; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $$(s) { return Array.prototype.slice.call(scene.querySelectorAll(s)); }
    var rect = scene.querySelector('.ls-line-rect'), head = scene.querySelector('.ls-head'), title = scene.querySelector('.ls-chips-title');
    var dots = $$('.ls-dot').map(function (d) { return { d: d, x: +d.getAttribute('cx'), y: +d.getAttribute('cy'), r: +d.getAttribute('r') }; });
    var cards = $$('.ls-card'), chips = $$('.ls-chip');
    function when(x) { return (x - X0) / (X1 - X0) * LINE_MS; }   // 선이 x 에 닿는 시간

    function draw(t) {
      var p = seg(t, 0, LINE_MS);
      rect.setAttribute('width', ((X1 - X0) * p).toFixed(1));
      head.setAttribute('opacity', seg(t, LINE_MS - 80, LINE_MS + 100).toFixed(3));
      dots.forEach(function (o, i) {
        var k = seg(t, when(o.x) - 40, when(o.x) + 260);
        o.d.setAttribute('r', (o.r * back(k)).toFixed(2));
        o.d.setAttribute('opacity', k > 0 ? '1' : '0');
        var a = easeOut(seg(t, when(o.x) + 60, when(o.x) + 560));
        cards[i].setAttribute('opacity', a.toFixed(3));
        cards[i].setAttribute('transform', 'translate(0 ' + (30 * (1 - a)).toFixed(2) + ')');
      });
      var ta = easeOut(seg(t, CHIP_AT - 250, CHIP_AT + 150));
      title.setAttribute('opacity', ta.toFixed(3));
      chips.forEach(function (c, i) {
        var e = back(seg(t, CHIP_AT + i * CHIP_GAP, CHIP_AT + i * CHIP_GAP + 380));
        c.setAttribute('opacity', clamp(e * 1.5).toFixed(3));
        c.setAttribute('transform', 'translate(0 ' + (14 * (1 - e)).toFixed(2) + ')');
      });
    }

    var token = 0, playing = false;
    function play() {
      if (playing) return;
      playing = true;
      var my = ++token, start = performance.now();
      if (reduce) { draw(END); return; }
      (function step(now) { if (my !== token) return; var t = now - start; draw(t); if (t < END) requestAnimationFrame(step); })(start);
    }
    function reset() { token++; playing = false; draw(-1); }
    if (window.lockTimeline && window.lockTimeline(scene, END, draw)) return;
    reset();
    if (!('IntersectionObserver' in window)) { play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.intersectionRatio >= 0.35) play();
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();
      });
    }, { threshold: [0, 0.35] }).observe(scene);
  }

  document.querySelectorAll('.steps-scene').forEach(setup);
})();


// 19. 거래 조건 체크
(function () {
  'use strict';

  var LABELS = [['갑자기 못 가게 돼서', '처음부터 되팔려고 샀어요'], ['이번 1장만', '여러 장·여러 번 팔아요'],
                ['내 계정으로 직접 예매', '다른 사람 계정·매크로로 예매'], ['산 가격 이하로', '산 가격보다 조금 비싸게', '정가의 2배 이상'],
                ['공식 양도 서비스로', '중고거래·SNS 직거래로']];
  var DRAW_MS = 320;    // 칠하는 시간
  var NAVY = '#364E7B', RED = '#E5546B', MINT = '#3FC6E2';
  var BADGE = {   // 표시별 모양
    '해당': { fill: RED, stroke: 'none', text: '#FFFFFF', row: RED },
    'OK':   { fill: 'none', stroke: MINT, text: '#3FC6E2' },
    '참고': { fill: 'none', stroke: '#8B86BE', text: '#8B86BE' }
  };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  // 고른 답 -> 결과 번호(0~3)와 줄별 표시
  function judge(ans) {
    var resell = ans[0] === 1, many = ans[1] === 1, macro = ans[2] === 1, markup = ans[3] >= 1, sns = ans[4] === 1;
    var r = macro ? 3 : (markup && (many || resell)) ? 2 : (markup || resell || many) ? 1 : 0;
    var marks = [resell, many, macro, markup].map(function (b) { return b ? '해당' : 'OK'; });
    marks.push(sns ? (r === 2 ? '해당' : '참고') : 'OK');
    return { r: r, marks: marks, n: marks.filter(function (m) { return m === '해당'; }).length };
  }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    function $$(s) { return Array.prototype.slice.call(scene.querySelectorAll(s)); }
    var quiz = $('.ck-quiz'), results = $('.ck-results'), resGroups = $$('.ck-res'), prog = $('.ck-prog');
    var pbars = $$('.ck-pbar'), goBtn = $('.ck-go-btn');
    var rows = $$('.ck-row'), bars = $$('.ck-bar'), count = $('.ck-count');
    var common = $('.ck-common');
    var marks = {};
    $$('.ck-mark').forEach(function (m) {
      var p = m.querySelector('.ck-scribble'), len = p.getTotalLength ? p.getTotalLength() : 300;
      p.setAttribute('stroke-dasharray', len.toFixed(1) + ' ' + (len + 10).toFixed(1));
      marks[m.getAttribute('data-q') + '-' + m.getAttribute('data-o')] = { g: m, p: p, len: len, fill: m.querySelector('.ck-fill'), anim: 0 };
    });
    var ans = [-1, -1, -1, -1, -1], view = 'quiz', resT = 0, result = null, raf = 0;

    // 칠하기
    function paint(mk, on) {
      var start = performance.now(), my = ++mk.anim;
      if (on) { mk.g.setAttribute('opacity', '1'); mk.fill.setAttribute('opacity', '0'); if (window.penFollow && !reduce) window.penFollow(mk.p, DRAW_MS); }
      (function step(now) {
        if (my !== mk.anim) return;
        var k = reduce ? 1 : clamp((now - start) / (on ? DRAW_MS : 160));
        if (on) {
          mk.p.setAttribute('stroke-dashoffset', (mk.len * (1 - k)).toFixed(1));        // 슥슥 칠하는 선
          mk.fill.setAttribute('opacity', (0.82 * seg(k, 0.55, 1)).toFixed(3));          // 다 칠하면 꽉 찬 느낌
        } else mk.g.setAttribute('opacity', (1 - k).toFixed(3));                          // 지우기
        if (k < 1) requestAnimationFrame(step);
      })(start);
    }
    function choose(q, o) {
      if (view !== 'quiz') return;
      if (ans[q] === o) return;
      if (ans[q] >= 0) paint(marks[q + '-' + ans[q]], false);
      ans[q] = o; paint(marks[q + '-' + o], true);
      updateProgress();
    }
    function updateProgress() {
      var done = ans.filter(function (a) { return a >= 0; }).length;
      prog.textContent = done + ' / 5';
      pbars.forEach(function (b, i) { b.setAttribute('fill', ans[i] >= 0 ? MINT : NAVY); b.setAttribute('fill-opacity', ans[i] >= 0 ? '1' : '0.12'); });
      goBtn.setAttribute('fill-opacity', done === 5 ? '1' : '0.22');
      $$('.ck-go').forEach(function (h) { h.style.cursor = done === 5 ? 'pointer' : 'default'; });
    }

    // 결과
    function showResult() {
      if (ans.some(function (a) { return a < 0; })) { shake(goBtn); return; }
      result = judge(ans);
      resGroups.forEach(function (g) { g.setAttribute('display', +g.getAttribute('data-r') === result.r ? 'inline' : 'none'); });
      rows.forEach(function (row, k) {
        var m = result.marks[k], st = BADGE[m];
        row.querySelector('.ck-row-text').textContent = LABELS[k][ans[k]];
        row.querySelector('.ck-row-bg').setAttribute('opacity', m === '해당' ? '1' : '0');
        var bd = row.querySelector('.ck-row-border');
        bd.setAttribute('stroke', m === '해당' ? RED : NAVY); bd.setAttribute('stroke-opacity', m === '해당' ? '1' : '0.7'); bd.setAttribute('stroke-width', m === '해당' ? '2' : '1.5');
        var br = row.querySelector('.ck-badge-rect'), bt = row.querySelector('.ck-badge-text');
        br.setAttribute('fill', st.fill); br.setAttribute('stroke', st.stroke); br.setAttribute('stroke-width', '1.5');
        bt.setAttribute('fill', st.text); bt.textContent = m;
      });
      view = 'result'; resT = performance.now();
      scene.classList.add('is-result'); if (window.penRefresh) window.penRefresh();   // 결과를 보면 펜은 사라짐
      quiz.style.opacity = '0';
      setTimeout(function () { if (view === 'result') quiz.setAttribute('display', 'none'); }, 300);
      results.setAttribute('display', 'inline');
      hitsFor();
      kick();
    }
    function backToQuiz() {
      view = 'quiz';
      scene.classList.remove('is-result'); if (window.penRefresh) window.penRefresh();
      results.setAttribute('display', 'none');
      quiz.setAttribute('display', 'inline'); quiz.style.opacity = '1';
      for (var q = 0; q < 5; q++) if (ans[q] >= 0) { var mk = marks[q + '-' + ans[q]]; mk.anim++; mk.g.setAttribute('opacity', '0'); }
      ans = [-1, -1, -1, -1, -1]; updateProgress(); hitsFor();
    }
    function drawResult(now) {
      var t = reduce ? 5000 : now - resT, g = resGroups[result.r];
      var head = g.querySelector('.ck-head'), pan = g.querySelector('.ck-panels'), stamp = g.querySelector('.ck-stamp');
      var a = easeOut(seg(t, 0, 450));
      head.setAttribute('opacity', a.toFixed(3)); head.setAttribute('transform', 'translate(0 ' + (16 * (1 - a)).toFixed(2) + ')');
      common.setAttribute('opacity', easeOut(seg(t, 100, 450)).toFixed(3));
      if (stamp) {   // 결과 도장(양도·주의·암표·부정구매): 위에서 크게 내려와 쾅 → 잉크 테가 번지고 제목이 흔들림
        var cx = +stamp.getAttribute('data-cx'), cy = +stamp.getAttribute('data-cy'), s = seg(t, STAMP_AT, STAMP_AT + 300), es = s * s;
        var hit = seg(t, STAMP_AT + 300, STAMP_AT + 560), sq = hit > 0 && hit < 1 ? 1 - 0.06 * Math.sin(hit * Math.PI) : 1;
        var jig = hit > 0 && hit < 1 ? Math.sin(hit * 30) * 5 * (1 - hit) : 0;
        stamp.setAttribute('opacity', (+stamp.getAttribute('data-op') * clamp(s * 2.5)).toFixed(3));
        stamp.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') rotate(' + (-18 * (1 - es)).toFixed(2) + ') scale(' + ((1 + 1.6 * (1 - es)) * sq).toFixed(3) + ') translate(' + (-cx) + ' ' + (-cy) + ')');
        head.setAttribute('transform', 'translate(' + jig.toFixed(2) + ' ' + (16 * (1 - a)).toFixed(2) + ')');
        var ring = stampRing(stamp), rg = seg(t, STAMP_AT + 300, STAMP_AT + 950);
        ring.setAttribute('r', (ring._r * (0.95 + 0.45 * easeOut(rg))).toFixed(1));
        ring.setAttribute('opacity', rg > 0 && rg < 1 ? (0.55 * (1 - rg)).toFixed(3) : '0');
        ring.setAttribute('stroke-width', (6 * (1 - rg) + 1).toFixed(2));
      }
      rows.forEach(function (row, k) {   // 고른 조건이 한 줄씩
        var e = easeOut(seg(t, 350 + k * 140, 750 + k * 140));
        row.setAttribute('opacity', e.toFixed(3)); row.setAttribute('transform', 'translate(' + (-16 * (1 - e)).toFixed(2) + ' 0)');
        var b = seg(t, 600 + k * 140, 820 + k * 140), bb = row.querySelector('.ck-badge');
        var sc = b < 1 ? 0.4 + 0.6 * easeOut(b) + Math.sin(b * Math.PI) * 0.18 : 1;
        bb.setAttribute('opacity', clamp(b * 2).toFixed(3));
        bb.setAttribute('transform', 'translate(890.5 ' + (290 + 100 * k) + ') scale(' + sc.toFixed(3) + ') translate(-890.5 ' + (-(290 + 100 * k)) + ')');
      });
      var filled = 0;   // 위험 신호 막대가 하나씩
      bars.forEach(function (b, j) {
        var on = j < result.n && t >= 1250 + j * 160;
        if (on) filled++;
        b.setAttribute('fill', on ? RED : NAVY); b.setAttribute('fill-opacity', on ? '1' : '0.1');
      });
      count.textContent = '5개 중 ' + filled + '개';
      count.setAttribute('fill', result.n ? RED : '#3FC6E2');
      pan.setAttribute('opacity', easeOut(seg(t, 700, 1150)).toFixed(3));
      pan.setAttribute('transform', 'translate(0 ' + (18 * (1 - easeOut(seg(t, 700, 1150)))).toFixed(2) + ')');
      return t < 1250 + 5 * 160 + 200;
    }
    var STAMP_AT = 550;   // 결과가 나온 뒤 도장이 내려오기 시작하는 때 (ms)
    function stampRing(stamp) {   // 도장 색으로 번지는 잉크 테 (처음 한 번 만듦)
      if (stamp._ring) return stamp._ring;
      var c = stamp.querySelector('circle'), col = (c && c.getAttribute('stroke')) || RED;
      var r = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      r.setAttribute('cx', stamp.getAttribute('data-cx')); r.setAttribute('cy', stamp.getAttribute('data-cy'));
      r.setAttribute('fill', 'none'); r.setAttribute('stroke', col); r.setAttribute('opacity', '0');
      r._r = c ? +c.getAttribute('r') || 90 : 90;
      stamp.parentNode.insertBefore(r, stamp);
      return (stamp._ring = r);
    }
    function loop(now) { raf = 0; if (view === 'result' && drawResult(now)) raf = requestAnimationFrame(loop); }
    function kick() { if (!raf) raf = requestAnimationFrame(loop); }
    function shake(node) {
      var start = performance.now();
      (function step(now) {
        var k = (now - start) / 380;
        node.setAttribute('transform', k < 1 ? 'translate(' + (Math.sin(k * 26) * 5 * (1 - k)).toFixed(2) + ' 0)' : '');
        if (k < 1) requestAnimationFrame(step);
      })(start);
    }

    // 누르기
    var hits = $$('.ck-hit');
    function hitsFor() {
      hits.forEach(function (h) {
        var c = h.classList, onResult = c.contains('ck-retry');
        h.setAttribute('data-off', (view === 'result') === onResult ? '0' : '1');
      });
    }
    function act(h) {
      if (h.getAttribute('data-off') === '1') return;
      var c = h.classList;
      if (c.contains('ck-go')) showResult();
      else if (c.contains('ck-retry')) backToQuiz();
      else choose(+h.getAttribute('data-q'), +h.getAttribute('data-o'));
    }
    hits.forEach(function (h) {
      h.addEventListener('pointerdown', function (e) { if (!h.classList.contains('ck-go') && !h.classList.contains('ck-retry')) { e.preventDefault(); act(h); } });
      h.addEventListener('click', function () { if (h.classList.contains('ck-go') || h.classList.contains('ck-retry')) act(h); });
      h.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(h); } });
    });

    updateProgress(); hitsFor();
  }

  document.querySelectorAll('.check-scene').forEach(setup);
})();


// 20. 규제 이후 플랫폼
(function () {
  'use strict';

  function initSceneSlider(scene) {
    var range  = scene.querySelector('.scene-slider__range');
    var rewind = scene.querySelector('.scene-slider__rewind');
    var knob   = scene.querySelector('.ss-knob');
    var lines  = scene.querySelector('.ss-lines');
    var g2025  = scene.querySelectorAll('.ss-2025');
    var g2026  = scene.querySelectorAll('.ss-2026');
    if (!range || !knob) return;

    var TRACK = 1362 - 568;   // 슬라이더 트랙 길이 (SVG 좌표)
    var WIN = 0.55;           // 사람 1명이 이동하는 데 쓰는 진행 구간
    var SPEED = 0.8;          // 진행 속도 (1 = 2025→2026 전체를 1초에)
    var STRIDE = 3.8;         // 초당 걸음 사이클 수
    var LEG = 48, ARM = 60;   // 다리·팔 흔들림 각도(도)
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
      if (lines) lines.setAttribute('opacity', smooth(0.1, 0.45, t).toFixed(3));
      setOpacity(g2026, smooth(0.75, 1, t));
      range.setAttribute('aria-valuetext', range.value / range.max < 0.5 ? '2025년' : '2026년');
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

        ag.swing += ((moving ? 1 : 0) - ag.swing) * Math.min(1, dt * 10);
        if (moving) ag.phase += dt * STRIDE * 6.2832;
        var s = (1 - Math.cos(ag.phase)) / 2 * ag.swing;          // 0..1
        var bob = -Math.abs(Math.sin(ag.phase)) * 2.2 * ag.swing;  // 위아래 통통
        rot(ag.legB, -LEG * s);
        rot(ag.legF,  LEG * s);
        rot(ag.armB,  ARM * s);
        rot(ag.armF, -ARM * s);
        ag.run.setAttribute('transform',
          'translate(' + (ag.cx + x).toFixed(1) + ' ' + (ag.cy + y + bob).toFixed(1) + ')');
        if (moving || ag.swing > 0.01) busy = true;
      }
      return busy;
    }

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
    if (scene.hasAttribute('data-lock') && window.sceneLock) {
      window.addEventListener('scenelock', function () {
        var p = Math.min(1, window.sceneLock(scene) / 0.9);
        range.value = Math.round(p * range.max); target = p; drawStatic(shown); kick();
      });
    }
    range.addEventListener('pointerdown', function () { scene.classList.add('is-dragging'); });
    window.addEventListener('pointerup', function () { scene.classList.remove('is-dragging'); });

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


// 21. 재판매의 목적
(function () {
  'use strict';

  var SPLIT = 60;          // 2줄 두 무리가 처음에 가운데로 모여 있는 거리 (SVG 좌표)
  var TEAR_X = 26, TEAR_Y = 10, TEAR_DEG = 9;   // 티켓 끝이 찢어져 나가는 정도
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function back(t) { var c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    function $$(s) { return Array.prototype.slice.call(scene.querySelectorAll(s)); }
    function count(node, d) {
      var v = parseFloat(node.getAttribute('data-value')), dec = node.hasAttribute('data-dec') ? +node.getAttribute('data-dec') : 1;
      node.textContent = (v * d).toFixed(dec) + '%';
    }
    function show(node, a, dy) {
      if (!node) return;
      node.setAttribute('opacity', a.toFixed(3));
      if (dy) node.setAttribute('transform', 'translate(0 ' + (dy * (1 - a)).toFixed(2) + ')');
    }

    var g1 = $('.rs-g1'), g2 = $('.rs-g2'), g3 = $('.rs-g3');
    var labs = {}; $$('.rs-lab').forEach(function (l) { labs[l.getAttribute('data-k')] = l; });
    var ticket = $('.rs-ticket'), stub = $('.rs-stub'), n80 = $('.rs-n80'), n80lab = $('.rs-n80-lab'), n94 = $('.rs-n94');
    var n51 = $('.rs-n51'), n51lab = $('.rs-n51-lab'), box = $('.rs-box'), curveRect = $('.rs-curve-rect'), pills = $$('.rs-pill');
    var xs = $$('.rs-x line').map(function (l) {
      var len = Math.hypot(l.getAttribute('x2') - l.getAttribute('x1'), l.getAttribute('y2') - l.getAttribute('y1'));
      l.setAttribute('stroke-dasharray', len.toFixed(1) + ' ' + (len + 10).toFixed(1));
      return { l: l, len: len };
    });

    // 사람 도표
    function drawPeople(t) {
      [g1, g2, g3].forEach(function (g) { g.classList.toggle('in', t >= 0); });
      g1.classList.toggle('on', t >= 900);
      var k1 = seg(t, 900, 2000);
      count(labs[1].querySelector('.rs-num'), easeOut(k1)); show(labs[1], easeOut(seg(t, 900, 1300)), 10);
      var s = t < 2000 ? 0 : back(seg(t, 2000, 2800));
      g2.setAttribute('transform', 'translate(' + (SPLIT * (1 - s)).toFixed(2) + ' 0)');
      g3.setAttribute('transform', 'translate(' + (-SPLIT * (1 - s)).toFixed(2) + ' 0)');
      g2.classList.toggle('on', t >= 2000); g3.classList.toggle('on', t >= 2000);
      [2, 3].forEach(function (k) {
        show(labs[k], easeOut(seg(t, 2300, 2700)), 8);
        count(labs[k].querySelector('.rs-num'), easeOut(seg(t, 2300, 3300)));
      });
    }
    // 재판매 동기
    function drawMotive(t) {
      var e = easeOut(seg(t, 0, 600));
      ticket.setAttribute('opacity', e.toFixed(3));
      ticket.setAttribute('transform', 'translate(' + (-50 * (1 - e)).toFixed(2) + ' 0)');
      n80.setAttribute('opacity', easeOut(seg(t, 0, 300)).toFixed(3)); count(n80, easeOut(seg(t, 200, 1300)));
      show(n80lab, easeOut(seg(t, 600, 1000)));
      var tr = '';
      if (t >= 1250 && t < 1500) tr = 'rotate(' + (Math.sin((t - 1250) / 18) * 1.4).toFixed(2) + ' 818 750)';   // 찢어지기 직전 떨림
      else if (t >= 1500) { var k = back(seg(t, 1500, 2200)); tr = 'translate(' + (TEAR_X * k).toFixed(2) + ' ' + (TEAR_Y * k).toFixed(2) + ') rotate(' + (TEAR_DEG * k).toFixed(2) + ' 818 750)'; }
      stub.setAttribute('transform', tr);
      show(n94, easeOut(seg(t, 2000, 2400)), 10);
      count(n94.querySelector('.rs-num'), easeOut(seg(t, 2000, 2900)));
    }
    // 경로가 세 갈래로
    function drawPath(t) {
      n51.setAttribute('opacity', easeOut(seg(t, 0, 300)).toFixed(3)); count(n51, easeOut(seg(t, 0, 1100)));
      show(n51lab, easeOut(seg(t, 400, 800)));
      var b = easeOut(seg(t, 0, 400));
      box.setAttribute('opacity', (b * (1 - 0.5 * easeOut(seg(t, 1100, 1300)))).toFixed(3));
      box.setAttribute('transform', 'translate(0 ' + (10 * (1 - b)).toFixed(2) + ')');
      xs.forEach(function (x, i) {
        var d = easeOut(seg(t, 600 + i * 250, 850 + i * 250));
        x.l.setAttribute('stroke-dashoffset', (x.len * (1 - d)).toFixed(1));
        x.l.setAttribute('opacity', d > 0 ? '1' : '0');
      });
      curveRect.setAttribute('width', (150 * easeOut(seg(t, 1200, 1900))).toFixed(1));
      pills.forEach(function (p, i) {
        var e = back(seg(t, 1800 + i * 180, 2250 + i * 180));
        p.setAttribute('opacity', clamp(e).toFixed(3));
        p.setAttribute('transform', 'translate(' + (-14 * (1 - e)).toFixed(2) + ' 0)');
      });
    }

    var blocks = [
      { y: 285, draw: drawPeople, end: 3400 },
      { y: 760, draw: drawMotive, end: 3000 },
      { y: 760, draw: drawPath, end: 2800, delay: 500 }
    ];
    blocks.forEach(function (b) { b.t0 = 0; b.on = false; b.draw(-1); });

    var PARTS = [[0, 0.42], [0.36, 0.72], [0.66, 1]];
    if (window.lockTimeline && window.lockTimeline(scene, 1000, function (T) {
      blocks.forEach(function (b, i) {
        var k = T < 0 ? -1 : (T / 1000 - PARTS[i][0]) / (PARTS[i][1] - PARTS[i][0]);
        b.draw(k < 0 ? -1 : Math.min(1, k) * b.end);
      });
    })) return;

    var raf = 0;
    function tick(now) {
      raf = 0;
      var r = scene.getBoundingClientRect(), vh = window.innerHeight || 800, busy = false;
      if (r.top > vh) {   // 장면 아래쪽으로 벗어남(위로 스크롤) → 처음 상태
        blocks.forEach(function (b) { if (b.on) { b.on = false; b.draw(-1); } });
        return;
      }
      blocks.forEach(function (b) {
        var sy = r.top + b.y * r.height / 1080;
        if (!b.on && sy < vh * 0.82 && r.bottom > 0) { b.on = true; b.t0 = now + (b.delay || 0); }
        if (b.on) {
          var t = reduce ? b.end : now - b.t0;
          if (t <= b.end + 50) { b.draw(Math.max(-1, t)); busy = true; }
        }
      });
      if (busy) raf = requestAnimationFrame(tick);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }
    window.addEventListener('scroll', kick, { passive: true });
    window.addEventListener('resize', kick);
    kick();
  }

  document.querySelectorAll('.resale-scene').forEach(setup);
})();


// 22. 비공식 거래의 우려
(function () {
  'use strict';

  var CARD_GAP = 220;   // 카드 사이 시작 간격 (ms)
  var RISE_MS = 520;    // 카드가 올라오는 시간
  var FILL_MS = 1200;   // 숫자·막대 차오르는 시간
  var RISE = 40;        // 올라오는 거리 (SVG 좌표)
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }

  function setup(scene) {
    function $(s) { return scene.querySelector(s); }
    var cards = Array.prototype.map.call(scene.querySelectorAll('.cc-card'), function (g, i) {
      var num = g.querySelector('.cc-num'), bar = g.querySelector('.cc-bar');
      return { g: g, num: num, numNode: num.firstChild, value: parseFloat(num.getAttribute('data-value')),
               move: g.querySelector('.cc-bar-move'), w: +bar.getAttribute('data-w'), start: i * CARD_GAP };
    });
    var arrow = $('.cc-i-arrow'), q1 = $('.cc-i-q1'), q2 = $('.cc-i-q2'), tag = $('.cc-i-tag'), trend = $('.cc-i-trend');
    var ICON_T = (cards.length - 1) * CARD_GAP + RISE_MS;

    function draw(t) {
      cards.forEach(function (c) {
        var a = easeOut(seg(t, c.start, c.start + RISE_MS));
        c.g.setAttribute('opacity', a.toFixed(3));
        c.g.setAttribute('transform', 'translate(0 ' + (RISE * (1 - a)).toFixed(2) + ')');
        var d = easeOut(seg(t, c.start + RISE_MS * 0.5, c.start + RISE_MS * 0.5 + FILL_MS));
        c.numNode.nodeValue = (c.value * d).toFixed(1);
        c.move.setAttribute('transform', 'translate(' + (-c.w * (1 - d)).toFixed(2) + ' 0)');
      });
      // 아이콘 (계속 반복)
      var s = Math.max(0, t - ICON_T) / 1000, on = t >= ICON_T;
      var p = (s % 1.6) / 1.6;   // 송금 화살표: 앞으로 밀려 나갔다가 돌아옴
      arrow.setAttribute('transform', on ? 'translate(' + (Math.sin(p * Math.PI) * 7).toFixed(2) + ' 0)' : '');
      q1.setAttribute('opacity', on ? (0.45 + 0.55 * (0.5 + 0.5 * Math.cos(s * 4))).toFixed(3) : '1');
      q2.setAttribute('opacity', on ? (0.35 + 0.65 * (0.5 + 0.5 * Math.cos(s * 3.4 + 1))).toFixed(3) : '1');
      tag.setAttribute('transform', on ? 'rotate(' + (Math.sin(s * 3) * 7).toFixed(2) + ' 1467 225)' : '');
      var u = (s % 1.4) / 1.4;   // 오르는 화살표: 아래에서 위로 솟고 사라졌다 다시
      trend.setAttribute('transform', on ? 'translate(' + (-6 * (1 - u)).toFixed(2) + ' ' + (6 * (1 - u)).toFixed(2) + ')' : '');
      trend.setAttribute('opacity', on ? Math.min(1, Math.min(u * 4, (1 - u) * 5)).toFixed(3) : '1');
    }

    var token = 0, playing = false, visible = false, t0 = 0;
    function play() {
      if (playing) return;
      playing = true; t0 = performance.now();
      var my = ++token;
      (function step(now) {
        if (my !== token) return;
        var t = reduce ? ICON_T + FILL_MS : now - t0;
        draw(t);
        if (!reduce && (t < ICON_T + FILL_MS || visible)) requestAnimationFrame(step);
        else if (!reduce) playing = 'paused';
      })(t0);
    }
    function resume() {   // 아이콘 반복이 멈춰 있었다면 다시 돌림 (시간은 이어서)
      if (playing !== 'paused') return;
      playing = true; var my = ++token;
      (function step(now) { if (my !== token) return; draw(now - t0); if (visible) requestAnimationFrame(step); else playing = 'paused'; })(performance.now());
    }
    function reset() { token++; playing = false; draw(-1); }

    reset();
    if (!('IntersectionObserver' in window)) { visible = true; play(); return; }
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        visible = en.isIntersecting;
        if (en.intersectionRatio >= 0.35) { if (!playing) play(); else resume(); }
        else if (!en.isIntersecting && en.boundingClientRect.top > 0) reset();   // 위로 스크롤해서 벗어남
      });
    }, { threshold: [0, 0.35] }).observe(scene);
  }

  document.querySelectorAll('.concern-scene').forEach(setup);
})();


// 23. 마무리
(function () {
  'use strict';

  var X0 = 351, X1 = 1569, LINE_Y = 660;   // 절취선 (SVG 좌표)
  var DONE_AT = 0.9;       // 이만큼 자르면 끝까지 찢어짐
  var SAG = 2.2;           // 찢어진 쪽이 처지는 각도 (도, 다 잘랐을 때)
  var AUTO_MS = 380;       // 눌렀을 때 끝까지 찢어지는 시간
  var TOP_UP = 140;        // 위 조각이 올라가는 거리 (Figma Frame 47)
  // 아래 조각 최종 위치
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

    function A(el, n, v) {
      var c = el.__a || (el.__a = {});
      if (c[n] !== v) { c[n] = v; el.setAttribute(n, v); }
    }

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

    // 왼쪽 끝을 오른쪽으로 끌기 / 누르기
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

    // 버튼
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
