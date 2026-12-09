/* 말풍선 씬 사람들 표정 (눈 깜빡임, 눈동자, 눈썹)
   화면에 보일 때만 움직이게 해서 다른 장면을 느리게 하지 않음 */
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  var scenes = document.querySelectorAll('#frame-06, #frame-07');
  var io = new IntersectionObserver(function (list) {
    list.forEach(function (e) { e.target.classList.toggle('av-live', e.isIntersecting); });
  }, { threshold: 0.05 });
  for (var i = 0; i < scenes.length; i++) io.observe(scenes[i]);
})();
