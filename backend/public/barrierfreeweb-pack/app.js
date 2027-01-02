(function () {
  "use strict";

  /* The packages in the opening pile can be dragged about, and the one taken comes to the top. They are decoration: nothing is lost by leaving them. A touch moves one only sideways, so the page still scrolls. */
  var pile = document.querySelector("[data-pile]");
  var top = 20;
  Array.prototype.forEach.call(pile.children, function (el) {
    var x = 0, y = 0, fromX, fromY;
    el.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      el.setPointerCapture(e.pointerId);
      el.style.zIndex = String(++top);
      fromX = e.clientX - x; fromY = e.clientY - y;
      el.setAttribute("data-held", "");
    });
    el.addEventListener("pointermove", function (e) {
      if (!el.hasAttribute("data-held")) return;
      x = e.clientX - fromX; y = e.clientY - fromY;
      el.style.translate = x + "px " + y + "px";
    });
    ["pointerup", "pointercancel"].forEach(function (type) { el.addEventListener(type, function () { el.removeAttribute("data-held"); }); });
  });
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

  /* The scanner opens in a window over the page, from the message box. What was sent in the box is handed to the scanner, which scans an address and answers a question. The scanner loads the first time the window opens and keeps its conversation after that. It says when it is ready and when Escape was pressed inside it, since keys pressed in a frame never reach this page. */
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
