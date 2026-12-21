(function () {
  "use strict";

  /* The Menu button opens the page list. Escape or a click elsewhere closes it; Escape returns focus to the button. */
  var button = document.querySelector("[data-menu-button]");
  var menu = document.querySelector("[data-menu]");
  if (!button || !menu) return;
  var label = button.querySelector("[data-menu-label]");
  var caret = button.querySelector(".bar__caret");

  function set(open) {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    label.textContent = open ? "Close" : "Menu";
    caret.textContent = open ? "\u25B2" : "\u25BC";
  }
  button.addEventListener("click", function () { set(menu.hidden); });
  menu.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !menu.hidden) { set(false); button.focus(); }
  });
  document.addEventListener("click", function (e) {
    if (!menu.hidden && !menu.contains(e.target) && !button.contains(e.target)) set(false);
  });
})();

(function () {
  "use strict";

  /* On phones each list of labelled cards, and each list marked data-deck, is a stack: swipe the top card left or right, tap it, or use the arrow keys, and it goes to the back. Every card stays in the page in its own order, so a screen reader reads them all. */
  var phone = window.matchMedia("(max-width: 671px)");
  var still = window.matchMedia("(prefers-reduced-motion: reduce)");
  var FLY_MS = 260;

  Array.prototype.forEach.call(document.querySelectorAll(".cards__list"), function (list, n) {
    var cards = Array.prototype.filter.call(list.children, function (li) {
      return (list.hasAttribute("data-deck") || li.querySelector(":scope > .card__term")) && li.querySelector(".card__text") && (!li.querySelector("a") || li.matches(".card--link") || list.matches(".cards__list--tinder"));
    });
    if (cards.length < 2) return;
    list.classList.add("deck");
    cards.forEach(function (c) { c.classList.add("deck__card"); });

    var head = list.previousElementSibling;
    while (head && !head.matches(".cards__title")) head = head.previousElementSibling;
    if (head) {
      if (!head.id) head.id = "deck-title-" + n;
      list.setAttribute("aria-labelledby", head.id);
    }

    /* In the service sections the cards sit in one row that scrolls sideways on phones; the row takes focus so the arrow keys scroll it. */
    if (list.closest(".cards__small")) {
      list.classList.add("deck--row");
      var armRow = function () {
        if (phone.matches) list.tabIndex = 0;
        else list.removeAttribute("tabindex");
      };
      armRow();
      phone.addEventListener("change", armRow);
      return;
    }

    var order = cards.slice();
    var busy = false;

    function paint() {
      order.forEach(function (c, i) {
        c.style.setProperty("--d", String(Math.min(i, 3)));
        c.toggleAttribute("data-far", i > 2);
      });
    }

    function settle(card) {
      card.classList.add("is-snap");
      card.style.transform = "";
      paint();
      void card.offsetWidth;
      card.classList.remove("is-snap");
      busy = false;
    }

    function next(dir) {
      if (busy) return;
      busy = true;
      var top = order.shift();
      order.push(top);
      if (still.matches) { settle(top); return; }
      top.classList.remove("is-drag");
      top.style.transform = "translateX(" + (dir < 0 ? -130 : 130) + "%) rotate(" + (dir < 0 ? -14 : 14) + "deg)";
      window.setTimeout(function () { settle(top); }, FLY_MS);
    }

    function back() {
      if (busy) return;
      order.unshift(order.pop());
      paint();
    }

    function arm() {
      if (phone.matches) list.tabIndex = 0;
      else {
        list.removeAttribute("tabindex");
        cards.forEach(function (c) { c.style.transform = ""; });
      }
    }

    paint();
    arm();
    phone.addEventListener("change", arm);

    list.addEventListener("keydown", function (e) {
      if (!phone.matches || e.target !== list) return;
      if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") { e.preventDefault(); next(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    });

    var drag = null, swiped = false;
    list.addEventListener("click", function (e) {
      if (swiped) { e.preventDefault(); swiped = false; }
    }, true);
    list.addEventListener("focusin", function (e) {
      if (!phone.matches || busy) return;
      var card = e.target.closest(".deck__card");
      if (!card || card === order[0]) return;
      while (order[0] !== card) order.push(order.shift());
      paint();
    });
    list.addEventListener("pointerdown", function (e) {
      if (!phone.matches || busy || e.button !== 0) return;
      var card = e.target.closest(".deck__card");
      if (card !== order[0]) return;
      swiped = false;
      drag = { card: card, x: e.clientX, y: e.clientY, dx: 0, moved: false, id: e.pointerId };
    });
    list.addEventListener("pointermove", function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) {
          if (Math.abs(dy) > 10) drag = null;
          return;
        }
        drag.moved = true;
        drag.card.setPointerCapture(e.pointerId);
        drag.card.classList.add("is-drag");
      }
      drag.dx = dx;
      drag.card.style.transform = "translateX(" + dx + "px) rotate(" + dx / 18 + "deg)";
    });
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag;
      drag = null;
      if (!d.moved) { if (e.type === "pointerup" && !d.card.querySelector("a")) next(1); return; }
      swiped = true;
      d.card.classList.remove("is-drag");
      if (Math.abs(d.dx) > 80) next(d.dx < 0 ? -1 : 1);
      else d.card.style.transform = "";
    }
    list.addEventListener("pointerup", end);
    list.addEventListener("pointercancel", end);
  });
})();

(function () {
  "use strict";

  /* Under the bar, one tab per section title on the page; the tab of the section in view is marked, and the strip scrolls sideways to keep it in sight. The menu panel opens from the bar's lower edge. */
  var bar = document.querySelector("[data-bar]");
  var root = document.documentElement;
  function measure() {
    if (!bar) return;
    root.style.setProperty("--menu-top", bar.offsetHeight + "px");
    root.style.setProperty("--tabs-top", bar.offsetHeight + "px");
  }
  measure();
  window.addEventListener("resize", measure);

  var heads = Array.prototype.filter.call(document.querySelectorAll("main h2.cards__title[id]"), function (h) { return h.textContent.trim(); });
  if (heads.length < 2 || !bar) return;

  var nav = document.createElement("nav");
  nav.className = "tabs";
  nav.setAttribute("aria-label", "On this page");
  var links = heads.map(function (h) {
    var a = document.createElement("a");
    a.href = "#" + h.id;
    a.textContent = h.textContent.replace(/\u00a0/g, " ").trim();
    nav.appendChild(a);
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
    var left = a.offsetLeft - nav.offsetLeft, right = left + a.offsetWidth;
    if (left < nav.scrollLeft || right > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = left - 16;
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

/* The scanner opens over the page in a dialog with Close; Escape shuts it too,
   and focus goes back to the link that opened it. A modified click and a page
   without script follow the link to the scanner's own page. */
(function () {
  var dialog = document.querySelector("[data-scan]");
  var links = document.querySelectorAll("[data-scan-open]");
  if (!dialog || !links.length || typeof dialog.showModal !== "function") return;
  var from = null;
  links.forEach(function (link) {
    link.addEventListener("click", function (e) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      from = link;
      dialog.showModal();
    });
  });
  dialog.querySelector("[data-scan-close]").addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", function () { if (from) from.focus({ preventScroll: true }); });
})();
