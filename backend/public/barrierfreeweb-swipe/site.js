// BarrierFreeWeb, card landing.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // Glow under each card: its own random mix of the accent colours, angle
  // and spread, and never the same leading colour as the card before it.
  const accents = ["--a1", "--a2", "--a3", "--a4", "--a5"];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
  let lead = "";
  $$(".glow").forEach((el) => {
    let mix = shuffle([...accents]).slice(0, 3 + Math.floor(Math.random() * 3));
    if (mix[0] === lead) mix.push(mix.shift());
    lead = mix[0];
    const stops = mix.map((v, n) => `var(${v}) ${Math.round((n / (mix.length - 1)) * 100)}%`).join(", ");
    el.style.setProperty("--glow-bg", `linear-gradient(${Math.floor(Math.random() * 360)}deg, ${stops})`);
  });

  // Theme toggle (same storage key as the live site).
  const themeBtn = $("[data-theme-toggle]");
  if (themeBtn) {
    const isDark = () => document.documentElement.dataset.theme === "dark" ||
      (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    const label = () => { themeBtn.textContent = isDark() ? "Light mode" : "Dark mode"; };
    themeBtn.hidden = false; label();
    themeBtn.addEventListener("click", () => {
      const next = isDark() ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("bfw-theme", next); } catch (e) {}
      label();
    });
  }

  // Header turns solid once the page scrolls.
  // On this page: a row of links under the menu, one per section heading of the page (words taken from the headings)
  (() => {
    const head = $("[data-bar]");
    const heads = $$("main h2[id]").filter((h) => !h.closest("dialog, form, .svc") && h.textContent.trim());
    if (!head || heads.length < 2) return;
    const nav = document.createElement("nav");
    nav.className = "toc";
    nav.setAttribute("aria-label", "On this page");
    const ul = document.createElement("ul");
    ul.setAttribute("role", "list");
    heads.forEach((h) => {
      const li = document.createElement("li"), a = document.createElement("a");
      a.href = "#" + h.id; a.textContent = h.textContent.trim();
      li.append(a); ul.append(li);
    });
    nav.append(ul);
    head.append(nav);
  })();
  const bar = $("[data-bar]");
  const onScroll = () => bar.classList.toggle("is-stuck", scrollY > 24);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // The menu of page tiles: the ••• button in the title line, the Menu button on small screens.
  const menu = $("[data-menu]"), nav = $("#main-nav"), panel = $("#site-menu");
  const toggles = $$("[data-menu], [data-more]");
  let lastToggle = null;
  const setMenu = (open, from) => {
    if (!panel) return;
    panel.hidden = !open;
    toggles.forEach((b) => b.setAttribute("aria-expanded", String(open)));
    if (from) lastToggle = from;
  };
  toggles.forEach((b) => b.addEventListener("click", () => setMenu(panel.hidden, b)));

  // Each menu tile shows its page live, loaded the first time the menu opens.
  // The view is a picture: hidden from assistive technology, out of the tab order, not clickable.
  // Narrow tiles get the page at phone width, wider tiles the desktop page.
  let webBuilt = false;
  const fitWeb = (box) => {
    const w = box.clientWidth; if (!w) return;
    const vw = w < 420 ? 390 : 1280;
    box.style.setProperty("--w", vw + "px");
    box.style.setProperty("--s", String(w / vw));
    const f = box.firstElementChild;
    if (f) f.style.height = Math.ceil(box.clientHeight * vw / w) + "px";
  };
  const webFit = "ResizeObserver" in window ? new ResizeObserver((es) => es.forEach((e) => fitWeb(e.target))) : null;
  const buildWeb = () => {
    if (webBuilt || !panel) return;
    webBuilt = true;
    $$(".menu__tile", panel).forEach((a) => {
      const href = a.getAttribute("href") || "";
      const src = /\/demo\.html$/.test(href) ? "../demo.html" : href;
      const box = document.createElement("div");
      box.className = "menu__web";
      box.setAttribute("aria-hidden", "true");
      box.inert = true;
      const f = document.createElement("iframe");
      f.tabIndex = -1;
      f.loading = "lazy";
      f.title = "";
      f.setAttribute("scrolling", "no");
      f.addEventListener("load", () => box.classList.add("is-loaded"), { once: true });
      f.src = src;
      box.append(f);
      a.after(box);
      fitWeb(box);
      if (webFit) webFit.observe(box);
    });
  };
  toggles.forEach((b) => b.addEventListener("click", () => { if (!panel.hidden) buildWeb(); }));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && panel && !panel.hidden) { setMenu(false); (lastToggle || menu).focus(); }
  });
  document.addEventListener("click", (e) => {
    if (panel && !panel.hidden && !panel.contains(e.target) && !e.target.closest("[data-menu], [data-more]")) setMenu(false);
  });
  if (panel) panel.addEventListener("focusout", (e) => {
    if (!panel.hidden && e.relatedTarget && !panel.contains(e.relatedTarget) && !e.relatedTarget.closest("[data-menu], [data-more]")) setMenu(false);
  });

  // Request sheet.
  const sheet = $("[data-request]");
  let opener = null;
  $$("[data-open-request]").forEach((a) => a.addEventListener("click", (e) => {
    if (!sheet || typeof sheet.showModal !== "function") return; // fall back to the mailto link
    e.preventDefault(); opener = a;
    setMenu(false);
    sheet.showModal();
    $("#req-email", sheet).focus();
  }));
  if (sheet) {
    $("[data-close]", sheet).addEventListener("click", () => sheet.close());
    sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
    // The request button inside the menu is gone once the menu shuts: focus goes back to the Menu button instead.
    sheet.addEventListener("close", () => opener && (opener.offsetParent ? opener : menu).focus());
  }

  // Swipe rows: touch and trackpads scroll them natively; a mouse can drag them.
  $$("[data-rail]").forEach((rail) => {
    const track = $("[data-rail-track]", rail);
    if (!track) return;
    const prev = $("[data-rail-prev]", rail), next = $("[data-rail-next]", rail);
    const step = () => { const c = track.firstElementChild; return c ? c.offsetWidth + parseFloat(getComputedStyle(track).columnGap || 24) : 320; };
    // the count between the arrows: the first card in view over all cards (the last, once the row is at its end); screen readers hear the list's own label instead
    let count = null;
    if (prev && next) {
      count = document.createElement("span");
      count.className = "rail__count";
      count.setAttribute("aria-hidden", "true");
      prev.after(count);
    }
    // a row with every card in view is no scroll area: no Tab stop, and its label drops the swipe hint
    const label = track.getAttribute("aria-label") || "";
    const sync = () => {
      const atEnd = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
      const still = track.scrollWidth <= track.clientWidth + 4;
      rail.classList.toggle("rail--still", still);
      if (still) track.removeAttribute("tabindex"); else track.tabIndex = 0;
      if (label) track.setAttribute("aria-label", still ? label.replace(/\s*(Swipe or scroll sideways|Scroll sideways for more)\.$/, "") : label);
      if (prev) prev.disabled = track.scrollLeft < 4;
      if (next) next.disabled = atEnd;
      if (count) {
        const n = track.children.length;
        const i = atEnd ? n : Math.min(n, Math.round(track.scrollLeft / step()) + 1);
        count.textContent = i + "/" + n;
      }
    };
    const by = (d) => track.scrollBy({ left: d * step(), behavior: reduce.matches ? "auto" : "smooth" });
    prev && prev.addEventListener("click", () => by(-1));
    next && next.addEventListener("click", () => by(1));
    track.addEventListener("keydown", (e) => {
      if (e.target !== track) return;
      if (e.key === "ArrowRight") { e.preventDefault(); by(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); by(-1); }
    });
    track.addEventListener("scroll", sync, { passive: true });
    addEventListener("resize", sync);
    sync();

    let down = null, moved = false;
    track.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = { x: e.clientX, left: track.scrollLeft }; moved = false;
    });
    addEventListener("pointermove", (e) => {
      if (!down) return;
      const d = e.clientX - down.x;
      if (!moved && Math.abs(d) > 6) { moved = true; track.classList.add("is-drag"); }
      if (moved) { e.preventDefault(); track.scrollLeft = down.left - d; }
    });
    addEventListener("pointerup", () => {
      if (!down) return;
      down = null;
      if (moved) {
        track.classList.remove("is-drag");
        // settle on the nearest card
        const w = step(); track.scrollTo({ left: Math.round(track.scrollLeft / w) * w, behavior: reduce.matches ? "auto" : "smooth" });
      }
    });
    // a drag is not a click on a link inside a card
    track.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  });

  // Chat. Goes to the studio's scanner server, POST /api/studio-chat:
  // first this page's origin, then data-api-base.
  $$("[data-chat]").forEach((root) => {
    const form = $("form", root), input = $("textarea", root), send = $(".chat__send", root);
    const thread = $(".chat__thread", root), prompts = $(".chat__prompts", root), status = $("[data-chat-status]", root);
    const history = []; let busy = false;
    const clean = (s) => s.replace(/\*\*|__|`/g, "").replace(/^#+\s*/gm, "").replace(/^\s*[-*•]\s+/gm, "");
    const fill = (el, text) => {
      el.replaceChildren();
      clean(text).split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).forEach((para) => {
        const p = document.createElement("p"); p.textContent = para; el.append(p);
      });
    };
    const turn = (who, text) => {
      const li = document.createElement("li");
      li.className = "chat__turn" + (who === "You" ? " chat__turn--you" : "");
      const label = document.createElement("p"); label.className = "chat__who"; label.textContent = who;
      const body = document.createElement("div"); body.className = "chat__text";
      if (text) fill(body, text);
      li.append(label, body); thread.hidden = false; thread.append(li);
      return body;
    };
    const setBusy = (on) => { busy = on; send.disabled = on || !input.value.trim(); $$("button", prompts).forEach((b) => (b.disabled = on)); };
    const grow = () => { input.style.height = "auto"; input.style.height = input.scrollHeight + "px"; };
    const askServer = async (messages) => {
      const bases = [];
      if (/^https?:$/.test(location.protocol)) bases.push(location.origin);
      if (root.dataset.apiBase && !bases.includes(root.dataset.apiBase)) bases.push(root.dataset.apiBase);
      for (const base of bases) {
        let res;
        try {
          res = await fetch(base + "/api/studio-chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }), signal: AbortSignal.timeout(40000) });
        } catch { continue; }
        if ([404, 405, 501].includes(res.status)) continue;
        if (res.status === 429) throw { code: "rate_limited" };
        if (res.status === 503) throw { code: "unavailable" };
        if (!res.ok) throw { code: "failed" };
        const data = await res.json();
        if (!data || typeof data.text !== "string" || !data.text.trim()) throw { code: "failed" };
        return data.text;
      }
      throw { code: "unavailable" };
    };
    const ask = async (q) => {
      q = q.trim(); if (!q || busy) return;
      prompts.hidden = true;
      turn("You", q); history.push({ role: "user", content: q });
      input.value = ""; grow(); setBusy(true);
      const body = turn("Assistant", "");
      const thinking = document.createElement("p"); thinking.className = "chat__thinking"; thinking.textContent = "Thinking…"; body.append(thinking);
      try {
        const answer = await askServer(history);
        fill(body, answer); history.push({ role: "assistant", content: answer });
        status.textContent = "Assistant: " + clean(answer);
      } catch (e) {
        history.pop();
        const code = e && e.code;
        const msg = code === "rate_limited" ? "Too many questions at once. Wait a minute and ask again."
          : code === "unavailable" ? "The chat can’t answer in this view. Write to us at gf@barrierfreeweb.de and we’ll reply."
          : "The answer didn’t come through. Ask again, or write to us at gf@barrierfreeweb.de.";
        fill(body, msg); status.textContent = "Assistant: " + msg;
      } finally { setBusy(false); input.focus(); }
    };
    form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });
    input.addEventListener("input", () => { grow(); send.disabled = busy || !input.value.trim(); });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
    $$("button", prompts).forEach((b) => b.addEventListener("click", () => ask(b.textContent)));
    send.disabled = true;
  });
})();

// Services opening slides: the track scrolls natively (swipe, trackpad, the
// arrow keys once focused); the buttons step one slide and the count follows.
// Nothing moves by itself.
document.querySelectorAll("[data-slides]").forEach((root) => {
  const track = root.querySelector(".slides__track");
  const slides = [...track.children];
  const count = root.querySelector(".slides__count");
  const status = root.querySelector(".slides__status");
  let current = 0;
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const show = (i) => {
    current = (i + slides.length) % slides.length;
    track.scrollTo({ left: slides[current].offsetLeft - track.offsetLeft, behavior: reduce() ? "auto" : "smooth" });
    status.textContent = `${current + 1} of ${slides.length}: ${slides[current].textContent.trim()}`;
  };
  const sync = () => {
    current = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
    count.textContent = `${current + 1}/${slides.length}`;
  };
  let t;
  track.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(sync, 60); });
  root.querySelector("[data-slides-prev]").addEventListener("click", () => show(current - 1));
  root.querySelector("[data-slides-next]").addEventListener("click", () => show(current + 1));
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); show(current + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); show(current - 1); }
  });
  sync();
});

// Pause motion: the home wheels turn for as long as the page is open, so the
// footer button holds them (WCAG 2.2.2). The choice is kept between visits.
// The button only shows where something moves and motion is allowed.
(() => {
  const btn = document.querySelector("[data-motion-toggle]");
  if (!btn || !document.querySelector(".wheel")) return;
  const root = document.documentElement;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const set = (paused) => {
    if (paused) root.dataset.motion = "paused"; else delete root.dataset.motion;
    btn.setAttribute("aria-pressed", String(paused));
    btn.textContent = paused ? "Play motion" : "Pause motion";
  };
  let saved = null;
  try { saved = localStorage.getItem("bfw-motion"); } catch (e) {}
  set(saved === "paused");
  const show = () => { btn.hidden = still.matches; };
  show(); still.addEventListener("change", show);
  btn.addEventListener("click", () => {
    const paused = root.dataset.motion !== "paused";
    set(paused);
    try { localStorage.setItem("bfw-motion", paused ? "paused" : "on"); } catch (e) {}
  });
})();


(() => {
  const bar = document.querySelector(".bar");
  if (!bar || !document.querySelector(".hero")) return;
  const set = () => document.documentElement.style.setProperty("--bar-h", bar.offsetHeight + "px");
  set();
  new ResizeObserver(set).observe(bar);
})();
