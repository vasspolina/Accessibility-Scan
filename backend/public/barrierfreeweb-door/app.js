(function () {
  "use strict";

  /* From 760px a page's list of sections opens under the bar on hover or keyboard focus. Under 760px the Menu button opens every page and section. Escape shuts either one. */
  var bar = document.querySelector("[data-bar]");
  var nav = document.querySelector("[data-nav]");
  var button = document.querySelector("[data-menu]");
  var items = Array.prototype.slice.call(nav.querySelectorAll(".nav__item"));
  var wide = window.matchMedia("(min-width: 760px)");
  var timer = null;

  function show(item) {
    window.clearTimeout(timer);
    items.forEach(function (it) { it.toggleAttribute("data-open", it === item); });
  }
  items.forEach(function (item) {
    item.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") show(item); });
    item.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "touch") return;
      window.clearTimeout(timer);
      timer = window.setTimeout(function () { show(null); }, 160);
    });
    item.addEventListener("focusin", function () { show(item); });
    item.addEventListener("focusout", function (e) { if (!item.contains(e.relatedTarget)) show(null); });
  });
  function panel(open) {
    bar.toggleAttribute("data-open", open);
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? "Close" : "Menu";
  }
  button.addEventListener("click", function () { panel(!bar.hasAttribute("data-open")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) { panel(false); show(null); } });
  document.addEventListener("click", function (e) { if (!bar.contains(e.target)) panel(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (bar.hasAttribute("data-open")) { panel(false); button.focus(); return; }
    var open = items.filter(function (it) { return it.hasAttribute("data-open"); })[0];
    if (!open) return;
    if (open.querySelector(".nav__list").contains(document.activeElement)) open.querySelector(".nav__page").focus();
    show(null);
  });
  wide.addEventListener("change", function () { panel(false); show(null); });
})();

(function () {
  "use strict";

  /* A service's picture moves while it is pointed at or focused; on a touch screen, while it is in the middle of the window. */
  var tiles = Array.prototype.slice.call(document.querySelectorAll(".tile"));
  if (!tiles.length) return;
  if (window.matchMedia("(hover: hover)").matches) {
    tiles.forEach(function (t) {
      var link = t.querySelector("a");
      function on() { t.setAttribute("data-on", ""); }
      function off() { t.removeAttribute("data-on"); }
      link.addEventListener("pointerenter", on);
      link.addEventListener("pointerleave", off);
      link.addEventListener("focus", on);
      link.addEventListener("blur", off);
    });
  } else {
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { e.target.toggleAttribute("data-on", e.isIntersecting); });
    }, { rootMargin: "-35% 0px -35% 0px" });
    tiles.forEach(function (t) { seen.observe(t); });
  }
})();

(function () {
  "use strict";

  /* The scanner page is framed in the room under the headline. It is served from this site, so this script can dress it for the room (scan-frame.css), keep the frame as tall as what it holds, and read when a conversation has begun: then the door opens and the room gives way to the page. Clear chat brings the room back where no report is open. */
  var film = document.querySelector("[data-film]");
  if (!film) return;
  var frame = film.querySelector("[data-scan]");

  function set() {
    var doc = frame.contentDocument;
    if (!doc || !doc.getElementById("f") || film.hasAttribute("data-ready")) return;
    var root = doc.documentElement;
    var chat = doc.getElementById("chat");
    var results = doc.getElementById("results");
    var box = doc.getElementById("q");
    if (frame.clientWidth < 480) box.placeholder = "Website address";

    function fit() { frame.style.height = Math.ceil(doc.body.getBoundingClientRect().height) + "px"; }
    function state() {
      var used = !chat.hidden || !results.hidden;
      film.toggleAttribute("data-used", used);
      root.classList.toggle("idle", !used);
      fit();
    }
    var css = doc.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("scan-frame.css?v=1", window.location.href).href;
    css.addEventListener("load", function () {
      state();
      film.setAttribute("data-ready", "");
      new ResizeObserver(fit).observe(doc.body);
      var watch = new MutationObserver(state);
      [chat, results].forEach(function (part) { watch.observe(part, { attributes: true, attributeFilter: ["hidden"] }); });
    });
    css.addEventListener("error", function () { film.setAttribute("data-ready", ""); });
    doc.head.appendChild(css);
    /* The scanner scrolls to its summary and to its parts. The frame has no scroll of its own, so the page does it, once the frame has grown to hold what was added. */
    frame.contentWindow.Element.prototype.scrollIntoView = function (how) {
      var target = this;
      fit();
      window.requestAnimationFrame(function () {
        var top = window.scrollY + frame.getBoundingClientRect().top + target.getBoundingClientRect().top;
        window.scrollTo({ top: top - document.querySelector("[data-bar]").offsetHeight, behavior: how && how.behavior || "auto" });
      });
    };
    doc.addEventListener("focusin", function (e) { film.toggleAttribute("data-typing", e.target.id === "q"); });
    doc.addEventListener("focusout", function () { film.removeAttribute("data-typing"); });
  }
  frame.addEventListener("load", set);
  if (frame.contentDocument && frame.contentDocument.readyState === "complete") set();
})();
