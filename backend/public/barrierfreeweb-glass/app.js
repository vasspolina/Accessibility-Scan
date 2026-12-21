(function () {
  "use strict";

  /* From 672px each page pill opens its list of sections under the bar on hover or keyboard focus; the list stays while the pointer is over the pill or the list, and Escape shuts it. Under 672px the Menu button opens every page and section in one panel; Escape or a click elsewhere shuts it and Escape returns focus to the button. */
  var bar = document.querySelector("[data-bar]");
  var button = document.querySelector("[data-menu-button]");
  var menu = document.querySelector("[data-menu]");
  if (!bar || !button || !menu) return;
  var wide = window.matchMedia("(min-width: 672px)");
  var items = Array.prototype.slice.call(menu.querySelectorAll(".menu__item"));
  var shut = null;

  function show(item) {
    window.clearTimeout(shut);
    items.forEach(function (it) { it.toggleAttribute("data-open", it === item); });
    bar.toggleAttribute("data-drop", !!item);
  }
  function later() {
    window.clearTimeout(shut);
    shut = window.setTimeout(function () { show(null); }, 180);
  }

  items.forEach(function (item) {
    item.addEventListener("pointerenter", function (e) { if (wide.matches && e.pointerType !== "touch") show(item); });
    item.addEventListener("pointerleave", function (e) { if (wide.matches && e.pointerType !== "touch") later(); });
    item.addEventListener("focusin", function () { if (wide.matches) show(item); });
    item.addEventListener("focusout", function (e) {
      if (wide.matches && !item.contains(e.relatedTarget)) show(null);
    });
  });

  function setPanel(open) {
    bar.toggleAttribute("data-open", open);
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? "Close" : "Menu";
  }
  button.addEventListener("click", function () { setPanel(!bar.hasAttribute("data-open")); });
  menu.addEventListener("click", function (e) { if (e.target.closest("a")) { setPanel(false); show(null); } });
  document.addEventListener("click", function (e) {
    if (bar.hasAttribute("data-open") && !menu.contains(e.target) && !button.contains(e.target)) setPanel(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (bar.hasAttribute("data-open")) { setPanel(false); button.focus(); return; }
    var open = items.filter(function (it) { return it.hasAttribute("data-open"); })[0];
    if (open) {
      var inside = open.contains(document.activeElement);
      show(null);
      if (inside) open.querySelector(".menu__pill").focus();
      window.clearTimeout(shut);
    }
  });
  wide.addEventListener("change", function () { setPanel(false); show(null); });

  function measure() { document.documentElement.style.setProperty("--bar-h", bar.offsetHeight + "px"); }
  measure();
  window.addEventListener("resize", measure);
})();

(function () {
  "use strict";

  /* Under the bar, one tab per section title on the page; the tab of the section in view is marked, and the strip scrolls sideways to keep it in sight. */
  var bar = document.querySelector("[data-bar]");
  var heads = Array.prototype.filter.call(document.querySelectorAll("main h2.cards__title[id]"), function (h) { return h.textContent.trim(); });
  if (heads.length < 2 || !bar) return;

  var nav = document.createElement("nav");
  nav.className = "tabs";
  nav.setAttribute("aria-label", "On this page");
  var strip = document.createElement("div");
  strip.className = "tabs__strip";
  nav.appendChild(strip);
  var links = heads.map(function (h) {
    var a = document.createElement("a");
    a.href = "#" + h.id;
    a.textContent = h.textContent.replace(/\u00a0/g, " ").trim();
    strip.appendChild(a);
    return a;
  });
  bar.insertAdjacentElement("afterend", nav);

  var current = -1;
  function mark(i) {
    if (i === current) return;
    current = i;
    links.forEach(function (a, n) {
      if (n === i) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
    var a = links[i];
    if (!a) return;
    var left = a.offsetLeft, right = left + a.offsetWidth;
    if (left < strip.scrollLeft || right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = left - 8;
  }
  function update() {
    var line = nav.getBoundingClientRect().bottom + 24;
    var i = -1;
    heads.forEach(function (h, n) { if (h.getBoundingClientRect().top <= line) i = n; });
    mark(i);
  }
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { ticking = false; update(); });
  }, { passive: true });
  window.addEventListener("resize", update);
  update();
})();
