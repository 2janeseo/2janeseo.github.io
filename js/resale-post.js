/* 첫 판단 장면 (#frame-04 · 05)
   판매글은 처음에 흐릿하게 가려 두고, '티켓 재판매글 보러가기'를 누르면
   중고 티켓 거래 사이트 창이 떠서 판매글을 크게 보여 준다. */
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

    // 판매글 카드와 질문 글은 빌드 때 미리 표시해 둠 (rp-post, rp-q)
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
    el('rect', { x: CARD.x, y: CARD.y, width: CARD.w, height: CARD.h, rx: 16, fill: '#F6EEF6', 'fill-opacity': '0.35', stroke: '#364E7B', 'stroke-width': 2, 'stroke-dasharray': '8 8' }, cover);
    var cx = CARD.x + CARD.w / 2, cy = CARD.y + CARD.h / 2;
    var btn = el('g', { 'class': 'rp-btn' }, cover);
    el('rect', { x: cx - 190, y: cy - 38, width: 380, height: 76, rx: 9, fill: '#364E7B' }, btn);
    // 티켓 아이콘
    var ix = cx - 160, iy = cy - 13;
    el('path', { d: 'M' + ix + ' ' + iy + 'h36v7a4 4 0 0 0 0 12v7h-36v-7a4 4 0 0 0 0-12z',
      fill: 'none', stroke: '#FFF4FD', 'stroke-width': 3.2, 'stroke-linejoin': 'round' }, btn);
    el('path', { d: 'M' + (ix + 25) + ' ' + (iy + 4) + 'v18', stroke: '#FFF4FD', 'stroke-width': 2.4, 'stroke-dasharray': '3 3', 'stroke-linecap': 'round' }, btn);
    var t = el('text', { x: cx + 18, y: cy + 9, 'text-anchor': 'middle', fill: '#FFF4FD', 'font-size': 26, 'font-weight': 700,
      'font-family': "'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif" }, btn);
    t.textContent = '티켓 재판매글 보러가기';

    function flash() {
      // 팝업을 닫으면 질문 글이 깜빡인다
      if (!qText || reduce) return;
      qText.classList.remove('rp-flash'); void qText.getBBox(); qText.classList.add('rp-flash');
      setTimeout(function () { qText.classList.remove('rp-flash'); }, 2000);
    }
    function reveal() {
      // 팝업을 닫으면 흐림이 걷히면서 판매글이 티켓 위에 그대로 남는다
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
