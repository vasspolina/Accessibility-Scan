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
      return (list.hasAttribute("data-deck") || li.querySelector(":scope > .card__term")) && li.querySelector(".card__text") && (!li.querySelector("a") || li.matches(".card--link"));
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
