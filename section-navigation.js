(function(){
"use strict";

var root = document.documentElement;
var button = document.createElement("button");
button.type = "button";
button.id = "section-step";
button.className = "section-step";
button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v16M5 13l7 7 7-7"/></svg>';
document.body.appendChild(button);

var maxY = 0;
var atBottom = false;
var updateFrame = null;
var measureFrame = null;
var hovered = false;
var focused = false;

function measure(){
  maxY = Math.max(0, (document.scrollingElement || root).scrollHeight - window.innerHeight);
  update();
}

function scheduleMeasure(){
  if (measureFrame === null) {
    measureFrame = requestAnimationFrame(function(){ measureFrame = null; measure(); });
  }
}

function isAtBottom(){
  var y = window.scrollY || window.pageYOffset || 0;
  return maxY > 0 && y >= maxY - 24;
}

function update(){
  atBottom = isAtBottom();
  button.hidden = maxY < 2 || root.classList.contains("modal-active") || !!document.querySelector("dialog[open]");
  button.classList.toggle("is-top", atBottom);
  var label = atBottom ? "กลับขึ้นด้านบน" : "เลื่อนลงล่างสุด";
  if (button.getAttribute("aria-label") !== label) {
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  button.dataset.direction = atBottom ? "up" : "down";
}

function scheduleUpdate(){
  if (updateFrame === null) {
    updateFrame = requestAnimationFrame(function(){ updateFrame = null; update(); });
  }
}

button.addEventListener("click", function(){
  measure();
  if (isAtBottom()) {
    if (typeof window.scrollToSection === "function") window.scrollToSection("hero-section");
    else window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  } else {
    window.scrollTo({ top: maxY, left: 0, behavior: "instant" });
  }
  update();
});

function engaged(){
  root.classList.toggle("section-nav-engaged", hovered || focused);
}

var idleTimer = null;
function wakeStepButton(){
  button.classList.remove("is-idle-hidden");
  clearTimeout(idleTimer);
  if (!hovered && !focused) {
    idleTimer = setTimeout(function(){ button.classList.add("is-idle-hidden"); }, 800);
  }
}

window.addEventListener("mousemove", wakeStepButton, { passive: true });
window.addEventListener("pointermove", wakeStepButton, { passive: true });
window.addEventListener("scroll", wakeStepButton, { passive: true });
window.addEventListener("touchstart", wakeStepButton, { passive: true });

button.addEventListener("pointerenter", function(event){
  if (event.pointerType === "touch") return;
  hovered = true;
  clearTimeout(idleTimer);
  button.classList.remove("is-idle-hidden");
  engaged();
});

button.addEventListener("pointerleave", function(){
  hovered = false;
  wakeStepButton();
  engaged();
});

button.addEventListener("focus", function(){
  focused = button.matches(":focus-visible");
  clearTimeout(idleTimer);
  button.classList.remove("is-idle-hidden");
  engaged();
});

button.addEventListener("keydown", function(){
  focused = true;
  clearTimeout(idleTimer);
  button.classList.remove("is-idle-hidden");
  engaged();
});

button.addEventListener("blur", function(){
  focused = false;
  wakeStepButton();
  engaged();
});

wakeStepButton();

window.addEventListener("scroll", scheduleUpdate, { passive: true });
window.addEventListener("resize", scheduleMeasure, { passive: true });
window.addEventListener("load", scheduleMeasure, { once: true });

document.addEventListener("visibilitychange", function(){
  if (!document.hidden) { scheduleMeasure(); scheduleUpdate(); }
});

new MutationObserver(scheduleUpdate).observe(root, { attributes: true, attributeFilter: ["class"] });
new MutationObserver(scheduleUpdate).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });

var portfolio = document.querySelector("main.bento");
if (portfolio && "ResizeObserver" in window) new ResizeObserver(scheduleMeasure).observe(portfolio);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleMeasure);

measure();
})();
