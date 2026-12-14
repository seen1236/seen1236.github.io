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
  var dragTop = 0;
  var dragHeight = 0;
  var dragMaxScroll = 0;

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

  /* Cached geometry during a drag: no layout reads per pointermove, so dragging stays in sync */
  function scrollFromPointer(clientY) {
    var size = thumbH || MIN_THUMB;
    var maxY = Math.max(0, dragHeight - size);
    var y = clamp(clientY - dragTop - grabOffset, 0, maxY);
    thumb.style.transform = 'translate3d(0,' + Math.round((maxY > 0 ? y : 0) * 100) / 100 + 'px,0)';
    window.scrollTo({ top: maxY > 0 ? (y / maxY) * dragMaxScroll : 0, left: 0, behavior: 'instant' });
  }

  rail.addEventListener('pointerdown', function (e) {
    if (e.button > 0 || !rail.classList.contains('is-on')) return;
    var thumbBox = thumb.getBoundingClientRect();
    var onThumb = e.clientY >= thumbBox.top && e.clientY <= thumbBox.bottom;
    grabOffset = onThumb ? e.clientY - thumbBox.top : (thumbH || MIN_THUMB) / 2;
    dragTop = rail.getBoundingClientRect().top;
    dragHeight = rail.getBoundingClientRect().height;
    dragMaxScroll = Math.max(0, pageHeight() - viewportH());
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

  /* Smooth mouse-wheel scrolling (0% idle CPU/GPU) */
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (false) { /* native wheel scrolling: no custom lerp, no scroll delay */
    var wheelTarget = scrollTop();
    var wheelCurrent = wheelTarget;
    var wheelRaf = 0;
    var lastTime = 0;

    function wheelStep(now) {
      var dt = lastTime ? Math.min(32, now - lastTime) : 16;
      lastTime = now;
      var factor = 1 - Math.pow(1 - 0.18, dt / 16.667);
      var diff = wheelTarget - wheelCurrent;
      if (Math.abs(diff) < 0.6) {
        wheelCurrent = wheelTarget;
        window.scrollTo({ top: wheelCurrent, left: 0, behavior: 'auto' });
        wheelRaf = 0;
        lastTime = 0;
        return;
      }
      wheelCurrent += diff * factor;
      window.scrollTo({ top: wheelCurrent, left: 0, behavior: 'auto' });
      wheelRaf = window.requestAnimationFrame(wheelStep);
    }

    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (document.documentElement.classList.contains('modal-active') || document.querySelector('dialog[open]')) return;
      var el = e.target;
      while (el && el !== document.body && el !== document.documentElement) {
        var st = window.getComputedStyle(el);
        if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight) return;
        el = el.parentElement;
      }
      e.preventDefault();
      var maxScroll = Math.max(0, pageHeight() - viewportH());
      if (!wheelRaf) {
        wheelCurrent = scrollTop();
        wheelTarget = wheelCurrent;
      }
      var delta = e.deltaMode === 1 ? e.deltaY * 32 : (e.deltaMode === 2 ? e.deltaY * viewportH() : e.deltaY);
      wheelTarget = clamp(wheelTarget + delta, 0, maxScroll);
      if (!wheelRaf) {
        wheelRaf = window.requestAnimationFrame(wheelStep);
      }
    }, { passive: false });
  }
})();
