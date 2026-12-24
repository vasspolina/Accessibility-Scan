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

  /* The strip fades at an edge past which there are more tabs. */
  function edges() {
    var rest = strip.scrollWidth - strip.clientWidth - strip.scrollLeft;
    strip.setAttribute("data-more", [strip.scrollLeft > 4 ? "before" : "", rest > 4 ? "after" : ""].join(" ").trim());
  }
  strip.addEventListener("scroll", edges, { passive: true });
  window.addEventListener("resize", edges);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(edges);
  edges();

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

(function () {
  "use strict";

  /* Contact us on the home page opens a form under it. Send posts it to the studio's request endpoint; once it has gone, the form gives way to a short line. Where the service has no mail set up (503 not_configured), the visitor's own mail app opens with the message written out, and the line says so. Any other failure keeps the form and names the address to write to. */
  var root = document.querySelector("[data-ask]");
  if (!root) return;
  var toggle = root.querySelector("[data-ask-toggle]");
  var panel = root.querySelector("[data-ask-panel]");
  var form = root.querySelector("[data-ask-form]");
  var status = root.querySelector("[data-ask-status]");
  var done = root.querySelector("[data-ask-done]");
  var doneText = root.querySelector("[data-ask-done-text]");
  var submit = form.querySelector("button[type=submit]");
  var TO = "gf@barrierfreeweb.de";

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open && !form.hidden) form.querySelector("input").focus();
  }
  toggle.addEventListener("click", function () { setOpen(panel.hidden); });
  root.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) { setOpen(false); toggle.focus(); }
  });

  function finish(text) {
    status.textContent = "";
    form.hidden = true;
    doneText.textContent = text;
    done.hidden = false;
    done.focus();
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!form.reportValidity()) return;
    var data = new FormData(form);
    var name = String(data.get("name") || "").trim();
    var email = String(data.get("email") || "").trim();
    var message = String(data.get("message") || "").trim();
    var body = {
      email: email,
      request: "From: " + name + "\n\n" + message,
      answers: [],
      consent: true,
      company_url: String(data.get("company_url") || "")
    };
    submit.disabled = true;
    status.textContent = "Sending…";
    fetch("/api/inquiry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) { return { status: res.status, json: json }; });
      })
      .then(function (r) {
        if (r.status === 200 && r.json && r.json.ok) {
          finish("Thank you, " + name + ". Your message has been sent to us.");
          return;
        }
        if (r.status === 503 && r.json && r.json.error === "not_configured") {
          var href = "mailto:" + TO + "?subject=" + encodeURIComponent("Message from " + name) + "&body=" + encodeURIComponent(message + "\n\n" + name + "\n" + email);
          finish("This form can’t send mail yet, so your mail app has opened with your message to " + TO + ". Send it from there.");
          window.location.href = href;
          return;
        }
        throw new Error("send failed");
      })
      .catch(function () {
        submit.disabled = false;
        status.textContent = "Your message didn’t send. Please write to " + TO + ".";
      });
  });
})();

(function () {
  "use strict";

  /* The scanner opens in a window over the page, from the marked button in the text or from the message box. What was sent in the box is handed to the scanner, which scans an address and answers a question. The scanner loads the first time the window opens and keeps its conversation after that. It says when it is ready and when Escape was pressed inside it, since keys pressed in a frame never reach this page. */
  var root = document.querySelector("[data-scan]");
  var win = document.querySelector("[data-scan-window]");
  if (!root || !win || typeof win.showModal !== "function") return;
  var frame = win.querySelector("[data-scan-frame]");
  var form = root.querySelector("[data-scan-form]");
  var input = form.querySelector("input");
  var ready = false;
  var waiting = null;
  var opener = null;

  function tell(message) {
    if (!ready) { waiting = message; return; }
    frame.contentWindow.postMessage(message, window.location.origin);
  }
  function open(message, from) {
    opener = from;
    if (!frame.getAttribute("src")) frame.src = frame.getAttribute("data-src");
    if (!win.open) win.showModal();
    tell(message);
  }

  root.querySelector("[data-scan-open]").addEventListener("click", function (e) { open({ type: "a11y-scan:focus" }, e.currentTarget); });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) { input.focus(); return; }
    input.value = "";
    open({ type: "a11y-scan:ask", text: text }, input);
  });
  win.querySelector("[data-scan-close]").addEventListener("click", function () { win.close(); });
  win.addEventListener("close", function () { if (opener) opener.focus(); });
  win.addEventListener("click", function (e) { if (e.target === win) win.close(); });
  window.addEventListener("message", function (e) {
    if (e.source !== frame.contentWindow || e.origin !== window.location.origin || !e.data) return;
    if (e.data.type === "a11y-scan:close") win.close();
    if (e.data.type === "a11y-scan:ready") {
      ready = true;
      if (waiting) { var next = waiting; waiting = null; tell(next); }
    }
  });
})();
