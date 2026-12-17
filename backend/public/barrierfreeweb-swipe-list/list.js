// BarrierFreeWeb, the pages as ruled lists: menu, section filters, an entry
// opened beside the list, and the home page's chat.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;

  // Theme toggle (same storage key as the other studio pages).
  const themeBtn = $("[data-theme-toggle]");
  if (themeBtn) {
    const isDark = () => root.dataset.theme === "dark" ||
      (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
    const label = () => { themeBtn.textContent = isDark() ? "Light mode" : "Dark mode"; };
    themeBtn.hidden = false; label();
    themeBtn.addEventListener("click", () => {
      const next = isDark() ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem("bfw-theme", next); } catch (e) {}
      label();
    });
  }

  // Menu: one button in the top line opens the page list below it.
  const menuBtn = $("[data-menu]"), menu = $("#menu"), menuWord = $("[data-menu-word]");
  const tri = menuBtn && $(".tri", menuBtn);
  const setMenu = (open) => {
    menu.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuWord.textContent = open ? "Close" : "Menu";
    tri.innerHTML = open ? "&#9650;" : "&#9660;";
  };
  if (menuBtn && menu) {
    menuBtn.addEventListener("click", () => setMenu(menu.hidden));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !menu.hidden) { setMenu(false); menuBtn.focus(); }
    });
    document.addEventListener("click", (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !menuBtn.contains(e.target)) setMenu(false);
    });
    menu.addEventListener("focusout", (e) => {
      if (!menu.hidden && e.relatedTarget && !menu.contains(e.relatedTarget) && e.relatedTarget !== menuBtn) setMenu(false);
    });
  }

  // Filters: the section titles. Pressing one shows only that section;
  // pressing it again shows every section.
  $$("[data-filters]").forEach((box) => {
    const list = box.nextElementSibling && box.nextElementSibling.matches("[data-list]") ? box.nextElementSibling : null;
    if (!list) return;
    const btns = $$("[data-filter-value]", box);
    const groups = $$(".group", list);
    const apply = (value) => {
      btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filterValue === value)));
      groups.forEach((g) => { g.hidden = !!value && g.dataset.section !== value; });
    };
    btns.forEach((b) => b.addEventListener("click", () => {
      apply(b.getAttribute("aria-pressed") === "true" ? "" : b.dataset.filterValue);
    }));
    box.hidden = false;
  });

  // Chat on the home page. Goes to the studio's scanner server,
  // POST /api/studio-chat: first this page's origin, then data-api-base.
  $$("[data-chat]").forEach((box) => {
    const form = $("form", box), input = $("textarea", box), send = $(".chat__send", box);
    const thread = $(".chat__thread", box), prompts = $(".chat__prompts", box), status = $("[data-chat-status]", box);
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
      li.className = "chat__turn";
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
      if (box.dataset.apiBase && !bases.includes(box.dataset.apiBase)) bases.push(box.dataset.apiBase);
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

  // An entry opens beside the list; the arrow moves to the next one shown.
  const aside = $("[data-aside]");
  if (!aside || typeof aside.showModal !== "function") return;
  const term = $("[data-aside-term]"), desc = $("[data-aside-desc]");
  const lede = $("[data-aside-lede]"), where = $("[data-aside-where]");
  let current = null, opener = null;

  const openable = () => $$(".row[data-open]").filter((r) => !r.hidden && !r.closest(".group").hidden);

  const show = (row) => {
    if (current) current.classList.remove("is-current");
    current = row;
    row.classList.add("is-current");
    const group = row.closest(".group");
    term.textContent = $(".row__term", row).textContent.trim();
    where.textContent = $(".group__name", group).textContent.trim();
    desc.replaceChildren(...$$(".row__desc > *", row).map((n) => n.cloneNode(true)));
    desc.classList.toggle("is-long", desc.textContent.length > 240);
    lede.replaceChildren(...$$(".group__lede", group).map((n) => {
      const p = document.createElement("p"); p.textContent = n.textContent; return p;
    }));
    if (!aside.open) {
      aside.showModal();
      root.classList.add("has-aside");
    }
    aside.scrollTop = 0;
    requestAnimationFrame(() => row.scrollIntoView({ block: "nearest" }));
  };

  const close = () => { if (aside.open) aside.close(); };
  aside.addEventListener("close", () => {
    root.classList.remove("has-aside");
    if (current) current.classList.remove("is-current");
    const back = current && $(".row__open", current);
    current = null;
    (back || opener) && (back || opener).focus();
  });

  $$("[data-open-row]").forEach((btn) => btn.addEventListener("click", () => {
    opener = btn;
    show(btn.closest(".row"));
  }));
  $("[data-aside-close]").addEventListener("click", close);
  $("[data-aside-next]").addEventListener("click", () => {
    const list = openable();
    if (!current || !list.length) return;
    show(list[(list.indexOf(current) + 1) % list.length]);
  });
  // A click on the dimmed page beside the entry closes it.
  aside.addEventListener("click", (e) => {
    if (e.target !== aside) return;
    const r = aside.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
})();
