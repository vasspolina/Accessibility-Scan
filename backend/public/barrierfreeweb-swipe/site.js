// BarrierFreeWeb, card-wall landing.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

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
  const bar = $("[data-bar]");
  const onScroll = () => bar.classList.toggle("is-stuck", scrollY > 24);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // Small-screen menu.
  const menu = $("[data-menu]"), nav = $("#main-nav");
  menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") !== "true";
    menu.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("is-open")) { menu.click(); menu.focus(); }
  });

  // Hero wall: columns of cards drifting up and down. All text is the page's own.
  const wall = $("[data-wall]");
  if (wall) {
    const Q = (t, em, tint) => ({ q: true, t, em, tint });
    const T = (t, d) => ({ t, d });
    const pool = [
      Q("If everyone can’t use the door,", "is it truly an entrance?", "var(--a1)"),
      T("Text reflow", "Content resizes smoothly across all screen sizes"),
      T("Alt text", "Written descriptions of images and videos for people using screen readers"),
      Q("The European Accessibility Act", "is here.", "#ebe5fd"),
      T("Accessible components", "User interface elements with clear names, roles, and states"),
      T("Brand voice", "Tone and language that’s authentic to your company"),
      Q("Accessibility is", "a human right.", "var(--a3)"),
      T("Inclusive language", "Respectful, non-discriminatory content that addresses diverse audiences"),
      T("Robust code", "Compatible with all browsers and assistive technologies"),
      Q("Good design", "works for everyone.", "var(--a5)"),
      T("Consistent navigation", "Predictable, easy-to-understand paths through your site"),
      T("Scannable", "Short paragraphs with logical breaks and clear bullet points"),
      Q("We build interfaces", "that actually work.", "var(--a4)"),
      T("Semantic markup", "Content organized so screen readers can understand it"),
      T("Color customization", "Works with any color settings users choose"),
      T("Input assistance", "Clear instructions, error recognition, and helpful correction suggestions"),
    ];
    const heights = [200, 260, 230, 300, 210, 250];
    const tile = (it, i) => {
      const d = document.createElement("div");
      d.className = "tile" + (it.q ? " tile--quote" : "");
      d.style.setProperty("--h", heights[i % heights.length] + "px");
      if (it.q) {
        d.style.setProperty("--tint", it.tint);
        const b = document.createElement("b"); b.append(it.t + " ");
        const em = document.createElement("em"); em.textContent = it.em; b.append(em); d.append(b);
      } else {
        const b = document.createElement("b"); b.textContent = it.t;
        const s = document.createElement("span"); s.textContent = it.d;
        d.append(b, s);
      }
      return d;
    };
    const cols = 7;
    for (let c = 0; c < cols; c++) {
      const col = document.createElement("div"); col.className = "wall__col";
      const run = document.createElement("div"); run.className = "wall__run";
      run.style.setProperty("--t", 70 + (c % 3) * 18 + "s");
      const items = [];
      for (let k = 0; k < 5; k++) items.push(pool[(c * 3 + k * 2 + c) % pool.length]);
      // two copies so the drift loops without a seam
      [...items, ...items].forEach((it, i) => run.append(tile(it, i + c)));
      col.append(run); wall.append(col);
    }
    // WCAG 2.2.2: moving content gets a pause control.
    const motion = $("[data-motion]");
    const setPaused = (p) => {
      wall.classList.toggle("is-paused", p);
      motion.setAttribute("aria-pressed", String(p));
      motion.textContent = p ? "Play motion" : "Pause motion";
    };
    if (reduce.matches) motion.hidden = true;
    motion.addEventListener("click", () => setPaused(!wall.classList.contains("is-paused")));
  }

  // Request sheet.
  const sheet = $("[data-request]");
  let opener = null;
  $$("[data-open-request]").forEach((a) => a.addEventListener("click", (e) => {
    if (!sheet || typeof sheet.showModal !== "function") return; // fall back to the mailto link
    e.preventDefault(); opener = a;
    if (nav.classList.contains("is-open")) menu.click();
    sheet.showModal();
    $("#req-email", sheet).focus();
  }));
  if (sheet) {
    $("[data-close]", sheet).addEventListener("click", () => sheet.close());
    sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
    sheet.addEventListener("close", () => opener && opener.focus());
  }

  // Swipe stacks: drag the top card sideways, or use the buttons / arrow keys.
  $$("[data-deck]").forEach((deckRoot) => {
    const stack = $("[data-deck-stack]", deckRoot);
    const cards = $$(".deck__card", stack);
    const count = $("[data-deck-count]", deckRoot);
    const status = $("[data-deck-status]", deckRoot);
    const n = cards.length;
    let top = 0;
    const wide = matchMedia("(min-width: 960px)");
    const layout = (announce) => {
      if (wide.matches) {
        // a flat row: every card is in view and read in order
        stack.classList.add("is-row");
        deckRoot.removeAttribute("aria-roledescription");
        cards.forEach((c) => { c.removeAttribute("data-pos"); c.removeAttribute("aria-hidden"); c.removeAttribute("aria-roledescription"); c.style.removeProperty("--dx"); c.style.removeProperty("--rot"); });
        return;
      }
      stack.classList.remove("is-row");
      deckRoot.setAttribute("aria-roledescription", "carousel");
      cards.forEach((c) => c.setAttribute("aria-roledescription", "slide"));
      cards.forEach((c, i) => {
        const pos = (i - top + n) % n;
        c.dataset.pos = String(Math.min(pos, 3));
        c.setAttribute("aria-hidden", pos === 0 ? "false" : "true");
        c.style.removeProperty("--dx"); c.style.removeProperty("--rot");
      });
      count.textContent = `${top + 1}/${n}`;
      if (announce) status.textContent = `${top + 1} of ${n}: ${cards[top].querySelector(".deck__text").textContent}`;
    };
    const go = (dir, announce = true) => {
      const card = cards[top];
      if (!reduce.matches) {
        card.style.setProperty("--dx", dir * 140 + "%");
        card.style.setProperty("--rot", dir * 18 + "deg");
      }
      const finish = () => { top = (top + (dir > 0 ? 1 : n - 1)) % n; layout(announce); };
      reduce.matches ? finish() : setTimeout(finish, 220);
    };
    $("[data-deck-next]", deckRoot).addEventListener("click", () => go(1));
    $("[data-deck-prev]", deckRoot).addEventListener("click", () => go(-1));
    deckRoot.addEventListener("keydown", (e) => {
      if (wide.matches) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    });
    let startX = 0, dx = 0, dragging = null;
    stack.addEventListener("pointerdown", (e) => {
      const card = e.target.closest('.deck__card[data-pos="0"]');
      if (!card || e.button !== 0) return;
      dragging = card; startX = e.clientX; dx = 0;
      card.classList.add("is-drag"); card.setPointerCapture(e.pointerId);
    });
    stack.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      dx = e.clientX - startX;
      dragging.style.setProperty("--dx", dx + "px");
      dragging.style.setProperty("--rot", dx / 18 + "deg");
    });
    const end = () => {
      if (!dragging) return;
      const card = dragging; dragging = null;
      card.classList.remove("is-drag");
      if (Math.abs(dx) > 90) go(dx > 0 ? 1 : -1);
      else { card.style.removeProperty("--dx"); card.style.removeProperty("--rot"); }
    };
    stack.addEventListener("pointerup", end);
    stack.addEventListener("pointercancel", end);
    wide.addEventListener("change", () => layout(false));
    layout(false);
  });

  // Swipe rows: touch and trackpads scroll them natively; a mouse can drag them.
  $$("[data-rail]").forEach((rail) => {
    const track = $("[data-rail-track]", rail);
    if (!track) return;
    const prev = $("[data-rail-prev]", rail), next = $("[data-rail-next]", rail);
    const step = () => { const c = track.firstElementChild; return c ? c.offsetWidth + parseFloat(getComputedStyle(track).columnGap || 24) : 320; };
    const sync = () => {
      if (prev) prev.disabled = track.scrollLeft < 4;
      if (next) next.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 4;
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
