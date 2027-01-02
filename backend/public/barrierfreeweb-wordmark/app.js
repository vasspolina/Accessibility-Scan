(function () {
  "use strict";

  /* The bar takes the tone of the band under it. On the home page the name shrinks from poster size into the bar over the first stretch of scrolling. Under 672px the Menu button opens the pages over the whole window; Escape shuts it. */
  var root = document.documentElement;
  root.classList.add("js");
  var bar = document.querySelector("[data-bar]");
  var button = document.querySelector("[data-menu-button]");
  var nav = document.getElementById("menu");
  var behind = [document.getElementById("main"), document.querySelector(".foot")];
  var bands = Array.prototype.slice.call(document.querySelectorAll(".band"));
  var home = document.body.classList.contains("page-index");

  function update() {
    var tone = "ink";
    bands.forEach(function (b) { if (b.getBoundingClientRect().top <= 30) tone = b.classList.contains("paper") ? "paper" : "ink"; });
    bar.setAttribute("data-tone", tone);
    if (home) bar.style.setProperty("--p", String(Math.max(0, 1 - window.scrollY / (window.innerWidth * 0.16))));
  }
  var ticking = false;
  function later() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { ticking = false; update(); });
  }
  window.addEventListener("scroll", later, { passive: true });
  window.addEventListener("resize", later);
  update();

  function setOpen(open) {
    bar.toggleAttribute("data-open", open);
    button.setAttribute("aria-expanded", String(open));
    button.textContent = open ? "Close" : "Menu";
    behind.forEach(function (el) { el.inert = open; });
    root.style.overflow = open ? "hidden" : "";
  }
  button.addEventListener("click", function () { setOpen(!bar.hasAttribute("data-open")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a") && bar.hasAttribute("data-open")) setOpen(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && bar.hasAttribute("data-open")) { setOpen(false); button.focus(); }
  });
  window.matchMedia("(min-width: 672px)").addEventListener("change", function () { setOpen(false); });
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
