/* Figma Frame 32 → 33~36 (#frame-29): 거래 조건을 직접 체크해 보세요
   ① 질문 화면: 보기를 누르면 OMR 카드에 컴싸로 칠하듯 동그라미 안이 슥슥 칠해짐 (같은 줄의 다른 보기는 지워짐)
      5개를 모두 고르면 '결과 보기' 버튼이 켜짐
   ② 결과 화면 (같은 자리에서 바뀜): 고른 조건으로 4가지 결과 중 하나
        다른 사람 계정·매크로로 예매                → 04 정가로 팔아도 부정구매 (Frame 36)
        웃돈(조금 비싸게·2배 이상) + (여러 번 또는 처음부터 되팔 목적) → 03 암표(부정판매) (Frame 35)
        웃돈, 되팔 목적, 여러 번 중 하나라도         → 02 주의가 필요해요 (Frame 34)
        그 밖                                        → 01 일반 양도에 가까워요 (Frame 33)
      '내가 고른 조건' 다섯 줄에 고른 보기와 OK / 해당 / 참고 표시, '암표 위험 신호' 막대가 해당 개수만큼 차오름
      '다시 체크하기' → 질문 화면
      결과 도장(양도·주의·암표·부정구매)은 위에서 크게 내려와 쾅 찍히고, 도장 색 잉크 테가 번진다. */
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

  // 고른 답 → 결과 번호(0~3)와 줄별 표시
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

    // ---------- ① 칠하기 ----------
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

    // ---------- ② 결과 ----------
    function showResult() {
      if (ans.some(function (a) { return a < 0; })) { shake(goBtn); return; }
      result = judge(ans);
      resGroups.forEach(function (g) { g.setAttribute('display', +g.getAttribute('data-r') === result.r ? 'inline' : 'none'); });
      rows.forEach(function (row, k) {
        var m = result.marks[k], st = BADGE[m];
        row.querySelector('.ck-row-text').textContent = LABELS[k][ans[k]];
        row.querySelector('.ck-row-bg').setAttribute('opacity', m === '해당' ? '1' : '0');
        var bd = row.querySelector('.ck-row-border');
        bd.setAttribute('stroke', m === '해당' ? RED : NAVY); bd.setAttribute('stroke-opacity', m === '해당' ? '1' : '0.7'); bd.setAttribute('stroke-width', '2');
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

    // ---------- 누르기 ----------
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
