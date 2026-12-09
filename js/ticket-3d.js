/* 3D 초대장 (Three.js)
   초대장을 누르면 두께 있는 종이 티켓이 화면 가운데로 와서 왼쪽으로 뒤집히고,
   마우스를 따라 살짝 기울며 진주빛 홀로그램이 비스듬히 지나간다.
   뒷면 절취선을 아래로 드래그하면 종이가 들뜨며 찢어지고 두 조각이 양옆으로 빠져나간다. */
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

    // 조각 하나 = 앞면 판 + 뒷면 판 + 두께 (휘어질 수 있게 촘촘한 격자)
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

    // 종이 모양: 찢어진 정도 tear, 뒤집을 때 살짝 휜 정도 bow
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

    // 절취선 위 반짝이는 작은 동그라미 (어디를 끌지 알려 줌, 찢는 만큼 따라 내려감)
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

    // 상태: move → flipping → back → tearing → done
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
