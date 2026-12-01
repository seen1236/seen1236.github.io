/* Right-side scroll rail: sits under the fixed header, follows the page scroll and can be dragged or tapped. */
(function () {
  'use strict';

  var rail = document.getElementById('scroll-rail');
  var thumb = document.getElementById('scroll-rail-thumb');
  var header = document.querySelector('.site-header');
  if (!rail || !thumb) return;

  var TOP_GAP = 8;
  var BOTTOM_GAP = 14;
  var MIN_THUMB = 42;
  var track = 0;
  var thumbH = 0;
  var frame = 0;
  var dragging = false;
  var grabOffset = 0;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function viewportH() {
    return window.innerHeight || document.documentElement.clientHeight || 0;
  }

  function pageHeight() {
    var doc = document.documentElement;
    return Math.max(doc.scrollHeight, document.body ? document.body.scrollHeight : 0);
  }

  function scrollTop() {
    return window.pageYOffset || document.documentElement.scrollTop || 0;
  }

  function measure() {
    var vh = viewportH();
    var headBottom = header ? Math.max(0, Math.round(header.getBoundingClientRect().bottom)) : 66;
    var top = headBottom + TOP_GAP;
    var size = vh - top - BOTTOM_GAP;
    track = size > 90 ? size : 90;
    rail.style.top = top + 'px';
    rail.style.height = track + 'px';
  }

  function paint() {
    frame = 0;
    var vh = viewportH();
    var scrollHeight = pageHeight();
    var scrollable = scrollHeight - vh;
    if (scrollable < 12 || track < 90) {
      rail.classList.remove('is-on');
      return;
    }
    thumbH = Math.round(clamp(track * (vh / scrollHeight), MIN_THUMB, track));
    var y = (track - thumbH) * clamp(scrollTop() / scrollable, 0, 1);
    thumb.style.height = thumbH + 'px';
    thumb.style.transform = 'translate3d(0,' + Math.round(y * 100) / 100 + 'px,0)';
    rail.classList.add('is-on');
  }

  function update() {
    if (document.hidden || !window.requestAnimationFrame) {
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      paint();
      return;
    }
    if (frame) return;
    frame = window.requestAnimationFrame(paint);
  }

  function refresh() {
    measure();
    update();
  }

  function scrollFromPointer(clientY) {
    var box = rail.getBoundingClientRect();
    var size = thumbH || MIN_THUMB;
    var maxY = Math.max(0, box.height - size);
    var y = clamp(clientY - box.top - grabOffset, 0, maxY);
    var maximum = Math.max(0, pageHeight() - viewportH());
    window.scrollTo(0, maxY > 0 ? (y / maxY) * maximum : 0);
    paint();
  }

  rail.addEventListener('pointerdown', function (e) {
    if (e.button > 0 || !rail.classList.contains('is-on')) return;
    var thumbBox = thumb.getBoundingClientRect();
    var onThumb = e.clientY >= thumbBox.top && e.clientY <= thumbBox.bottom;
    grabOffset = onThumb ? e.clientY - thumbBox.top : (thumbH || MIN_THUMB) / 2;
    dragging = true;
    rail.classList.add('is-dragging');
    if (rail.setPointerCapture) {
      try { rail.setPointerCapture(e.pointerId); } catch (err) {}
    }
    if (e.pointerType === 'mouse') e.preventDefault();
    if (!onThumb) scrollFromPointer(e.clientY);
  });

  rail.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    scrollFromPointer(e.clientY);
  });

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    rail.classList.remove('is-dragging');
    paint();
  }

  rail.addEventListener('pointerup', endDrag);
  rail.addEventListener('pointercancel', endDrag);
  rail.addEventListener('lostpointercapture', endDrag);
  rail.addEventListener('dragstart', function (e) { e.preventDefault(); });

  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', refresh, { passive: true });
  window.addEventListener('orientationchange', refresh, { passive: true });
  window.addEventListener('visibilitychange', refresh);
  window.addEventListener('load', refresh);

  if (window.ResizeObserver && document.body) {
    new ResizeObserver(refresh).observe(document.body);
  }

  refresh();
  [300, 900, 1800, 3000].forEach(function (delay) { window.setTimeout(refresh, delay); });
})();
