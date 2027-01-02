(function () {
  "use strict";

  /* The service sections are open in the page as written, and this script shuts them. A shut section is hidden "until-found", so find-in-page and a link to it still reach its words and open it. */
  function setFold(fold, open) {
    var panel = fold.querySelector("[data-fold-panel]");
    var inner = panel.firstElementChild;
    fold.querySelector("[data-fold-button]").setAttribute("aria-expanded", String(open));
    window.clearTimeout(fold.hiding);
    if (open) {
      inner.removeAttribute("hidden");
      void panel.offsetHeight;
      fold.removeAttribute("data-shut");
    } else {
      fold.setAttribute("data-shut", "");
      fold.hiding = window.setTimeout(function () { inner.setAttribute("hidden", "until-found"); }, 440);
    }
  }
  var folds = Array.prototype.slice.call(document.querySelectorAll("[data-fold]"));
  folds.forEach(function (fold) {
    setFold(fold, false);
    fold.querySelector("[data-fold-button]").addEventListener("click", function () { setFold(fold, fold.hasAttribute("data-shut")); });
    fold.addEventListener("beforematch", function () { setFold(fold, true); });
  });
  function reach() {
    var target = window.location.hash.length > 1 && document.getElementById(window.location.hash.slice(1));
    var fold = target && target.closest("[data-fold]");
    if (!fold) return;
    setFold(fold, true);
    target.scrollIntoView();
  }
  window.addEventListener("hashchange", reach);
  reach();
})();

(function () {
  "use strict";

  /* Send posts the form to the studio's request endpoint; once it has gone, the form gives way to a short line. Where the service has no mail set up (503 not_configured), the visitor's own mail app opens with the message written out, and the line says so. Any other failure keeps the form and names the address to write to. */
  var root = document.querySelector("[data-ask]");
  if (!root) return;
  var form = root.querySelector("[data-ask-form]");
  var status = root.querySelector("[data-ask-status]");
  var done = root.querySelector("[data-ask-done]");
  var doneText = root.querySelector("[data-ask-done-text]");
  var submit = form.querySelector("button[type=submit]");
  var TO = "gf@barrierfreeweb.de";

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

  /* The scanner opens in a window over the page, from the tab at the side or from the message box. What was sent in the box is handed to the scanner, which scans an address and answers a question. The scanner loads the first time the window opens and keeps its conversation after that. It says when it is ready and when Escape was pressed inside it, since keys pressed in a frame never reach this page. */
  var win = document.querySelector("[data-scan-window]");
  if (!win || typeof win.showModal !== "function") return;
  var frame = win.querySelector("[data-scan-frame]");
  var form = document.querySelector("[data-scan-form]");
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

  document.querySelector("[data-scan-open]").addEventListener("click", function (e) { open({ type: "a11y-scan:focus" }, e.currentTarget); });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) { input.focus(); return; }
    input.value = "";
    open({ type: "a11y-scan:ask", text: text }, input);
  });
  win.querySelector("[data-scan-close]").addEventListener("click", function () { win.close(); });
  win.addEventListener("close", function () { if (opener) opener.focus(); });
  window.addEventListener("message", function (e) {
    if (e.source !== frame.contentWindow || e.origin !== window.location.origin || !e.data) return;
    if (e.data.type === "a11y-scan:close") win.close();
    if (e.data.type === "a11y-scan:ready") {
      ready = true;
      if (waiting) { var next = waiting; waiting = null; tell(next); }
    }
  });
})();
