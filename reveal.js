/* SEEN — staged per-part loading (no animation: each part just appears) */
(function () {
  "use strict";

  var GAP = 60;              // ms between two parts (was 120: 50% faster)
  var PRELOAD = 0.7;         // fill the page up to this share of all parts right away
  var SCREEN = 0.94;         // a part counts as "on screen" once its top is above 94% of the viewport
  var SAFETY = 10000;        // failsafe after start: reveal whatever is on screen
  var START_TIMEOUT = 8000;  // failsafe before start: never stay hidden forever
  var INTRO_EARLY = 0;       // the intro fades for 900ms: begin right as it starts, 0.9s before it is gone

  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, LINK: 1, META: 1, BR: 1, HR: 1, SOURCE: 1, TRACK: 1 };
  var MEDIA = "img,picture,video,canvas,svg,iframe,object,embed,a,button,input,select,textarea,label,[role='button'],[role='link'],[role='tab']";
  var GROUP_TAGS = { DIV: 1, SECTION: 1, ARTICLE: 1, UL: 1, OL: 1, NAV: 1, FOOTER: 1, HEADER: 1, FORM: 1, DL: 1, FIGURE: 1 };

  var units = [];
  var timer = null;
  var done = false; // all parts already shown: stop waking up on scroll/resize
  var prepared = false;
  var started = false;
  var earlyStarted = false;
  var lastBuild = 0;
  var t0 = Date.now();

  function usable(el) {
    if (!el.isConnected) return false;
    var style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    if (style.clipPath && style.clipPath !== "none") return false;
    return true;
  }

  function sized(el) {
    var rect = el.getBoundingClientRect();
    return rect.width >= 4 && rect.height >= 4;
  }

  function expandable(el) {
    var kids = el.children;
    if (kids.length < 2 || kids.length > 8) return false;
    for (var i = 0; i < kids.length; i++) {
      var kid = kids[i];
      if (kid.matches && kid.matches(MEDIA)) return false;
      var ks = window.getComputedStyle(kid);
      if (ks.display === "none") continue;
      if (ks.display === "inline" || ks.display === "contents") return false;
    }
    return true;
  }

  function collect(node, out) {
    for (var i = 0; i < node.children.length; i++) {
      var el = node.children[i];
      if (el.hidden || SKIP_TAGS[el.tagName]) continue;
      if (el.classList.contains("seo-crawlable-content")) continue;
      var style = window.getComputedStyle(el);
      if (style.display === "contents") { collect(el, out); continue; }
      if (style.display === "none") continue;
      if (style.position === "fixed" || style.position === "absolute" || style.position === "sticky") continue;
      if (!usable(el)) continue;
      if (GROUP_TAGS[el.tagName] && expandable(el)) { collect(el, out); continue; }
      out.push(el);
    }
  }

  /* Registers the parts (idempotent, safe to re-run while the intro is on screen) */
  function build() {
    var main = document.querySelector("main.bento");
    if (!main) return;
    for (var i = 0; i < main.children.length; i++) {
      var card = main.children[i];
      if (card.hidden || SKIP_TAGS[card.tagName]) continue;
      if (card.classList.contains("seo-crawlable-content")) continue;
      if (!usable(card) || !sized(card)) continue;
      var list = [];
      collect(card, list);
      for (var j = 0; j < list.length; j++) {
        var unit = list[j];
        if (unit === card) continue;
        unit.__seenCard = card;
        if (unit.classList.contains("reveal-unit")) continue;
        unit.classList.add("reveal-unit");
        units.push(unit);
      }
    }
  }

  function cardReady(unit) {
    var card = unit.__seenCard;
    return !card || card.classList.contains("load-ready");
  }

  function show(el) {
    el.classList.add("is-loaded");
  }

  function tick() {
    timer = null;
    if (allLoaded()) { done = true; return; }
    var limit = window.innerHeight * SCREEN;
    var waiting = [];
    for (var i = 0; i < units.length; i++) {
      var el = units[i];
      if (el.classList.contains("is-loaded")) continue;
      if (!el.isConnected) { show(el); continue; }
      var rect = el.getBoundingClientRect();
      if (rect.bottom <= 0) { show(el); continue; }
      if (rect.width < 1 || rect.height < 1) { show(el); continue; }
      if (!cardReady(el)) continue;
      if (rect.top < limit) waiting.push({ el: el, top: rect.top });
    }
    if (waiting.length) {
      waiting.sort(function (a, b) { return a.top - b.top; });
      show(waiting[0].el);
      timer = window.setTimeout(tick, GAP);
      return;
    }
    /* Nothing on screen left: keep filling below the fold until PRELOAD of the parts
       are in, the rest waits for its turn when it scrolls into view. */
    if (loadedShare() < PRELOAD) {
      var next = firstHidden();
      if (next) {
        show(next);
        timer = window.setTimeout(tick, GAP);
      }
    }
  }

  function loadedShare() {
    var total = 0;
    var loaded = 0;
    for (var i = 0; i < units.length; i++) {
      var el = units[i];
      if (!el.isConnected) continue;
      total++;
      if (el.classList.contains("is-loaded")) loaded++;
    }
    return total ? loaded / total : 1;
  }

  function firstHidden() {
    for (var i = 0; i < units.length; i++) {
      var el = units[i];
      if (!el.isConnected || el.classList.contains("is-loaded")) continue;
      var rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (!cardReady(el)) continue;
      return el;
    }
    return null;
  }

  function kick() {
    if (done) return;
    if (timer === null) timer = window.setTimeout(tick, 20);
  }

  /* True once every live part has been revealed, so scroll work can stop for good */
  function allLoaded() {
    for (var i = 0; i < units.length; i++) {
      if (units[i].isConnected && !units[i].classList.contains("is-loaded")) return false;
    }
    return true;
  }

  /* The intro is over once its overlay is gone or fully faded out */
  function introGone() {
    var overlay = document.getElementById("intro-overlay");
    if (!overlay) return true;
    var style = window.getComputedStyle(overlay);
    if (style.display === "none" || style.visibility === "hidden") return true;
    var opacity = parseFloat(style.opacity);
    return !isNaN(opacity) && opacity < 0.12;
  }

  /* Start the parts the moment the intro clears: release the old loader so the page is
     visible now instead of waiting for its own card queue. */
  function releasePage() {
    var root = document.documentElement;
    if (!root.classList.contains("page-loading")) return;
    root.classList.remove("page-loading");
    var cards = document.querySelectorAll("main.bento > *");
    for (var i = 0; i < cards.length; i++) cards[i].classList.add("load-ready");
    var lazy = document.querySelectorAll("img[data-section-src]");
    for (var j = 0; j < lazy.length; j++) {
      lazy[j].src = lazy[j].getAttribute("data-section-src");
      lazy[j].removeAttribute("data-section-src");
    }
  }

  function start() {
    if (started) return;
    started = true;
    releasePage();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick, { passive: true });
    document.addEventListener("visibilitychange", kick);

    if ("MutationObserver" in window) {
      var main = document.querySelector("main.bento");
      if (main) {
        new MutationObserver(function (records) {
          for (var i = 0; i < records.length; i++) {
            var target = records[i].target;
            if (target.classList && target.classList.contains("load-ready")) { kick(); return; }
          }
        }).observe(main, { attributes: true, attributeFilter: ["class"], subtree: true });
      }
    }

    kick();
    window.setTimeout(function () {
      for (var i = 0; i < units.length; i++) {
        var el = units[i];
        if (el.classList.contains("is-loaded")) continue;
        if (!el.isConnected || el.getBoundingClientRect().top < window.innerHeight) show(el);
      }
    }, SAFETY);
  }

  function wait() {
    var now = Date.now();
    if (now - lastBuild > 250) { lastBuild = now; build(); }
    if (introGone() || now - t0 > START_TIMEOUT) { start(); return; }
    /* intro.js clears __introHold when the 900ms fade-out begins: start the parts
       right away, i.e. 0.9 second before the intro is fully gone. */
    if (!earlyStarted && window.__introHold === false) {
      earlyStarted = true;
      window.setTimeout(start, INTRO_EARLY);
    }
    window.setTimeout(wait, 60);
  }

  function prepare() {
    if (prepared) return;
    prepared = true;
    build();
    wait();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", prepare);
  } else {
    prepare();
  }
})();
