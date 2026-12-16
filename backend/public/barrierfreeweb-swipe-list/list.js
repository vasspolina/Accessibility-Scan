// BarrierFreeWeb, accessibility page as a filtered list.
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

  // Filters: one choice per column; the list shows the entries that match both.
  const form = $("[data-filters]");
  const groups = $$("[data-section]", $("[data-list]"));
  const count = $("[data-count]"), empty = $("[data-empty]");
  const choice = (name) => (form.elements[name] && form.elements[name].value) || "";

  const apply = () => {
    const section = choice("section"), kind = choice("kind");
    let total = 0;
    groups.forEach((g) => {
      let first = true, shown = 0;
      $$(".row", g).forEach((row) => {
        const on = (!section || g.dataset.section === section) && (!kind || row.dataset.kind === kind);
        row.hidden = !on;
        row.classList.toggle("is-first", on && first);
        if (on) { first = false; shown++; }
      });
      g.hidden = shown === 0;
      total += shown;
    });
    count.textContent = total === 1 ? "1 entry" : `${total} entries`;
    empty.hidden = total > 0;
  };

  if (form) {
    form.addEventListener("change", apply);
    form.addEventListener("submit", (e) => e.preventDefault());
    $("[data-reset]").addEventListener("click", () => {
      form.reset(); apply(); form.elements.section[0].focus();
    });

    // (more) shows the rest of a column; an open column draws its rule.
    $$(".filter", form).forEach((col, i) => {
      const extra = $$(".is-more", col);
      if (!extra.length) return;
      const ul = $("ul", col);
      ul.id = ul.id || `filter-list-${i}`;
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter__more";
      btn.setAttribute("aria-expanded", "false");
      btn.textContent = "(more)";
      li.append(btn);
      ul.insertBefore(li, extra[0]);
      btn.addEventListener("click", () => {
        const open = !col.classList.contains("is-more-open");
        col.classList.toggle("is-more-open", open);
        btn.setAttribute("aria-expanded", String(open));
        btn.textContent = open ? "(less)" : "(more)";
        ul.append(li);
        if (!open) ul.insertBefore(li, extra[0]);
        form.classList.toggle("is-open", $$(".filter.is-more-open", form).length > 0);
      });
    });
    apply();
  }

  // An entry opens beside the list; the arrow moves to the next one shown.
  const aside = $("[data-aside]");
  if (!aside || typeof aside.showModal !== "function") return;
  const term = $("[data-aside-term]"), meta = $("[data-aside-meta]"), desc = $("[data-aside-desc]");
  const lede = $("[data-aside-lede]"), where = $("[data-aside-where]"), pos = $("[data-aside-pos]");
  let current = null, opener = null;

  const openable = () => $$(".row[data-open]").filter((r) => !r.hidden && !r.closest(".group").hidden);

  const show = (row) => {
    if (current) current.classList.remove("is-current");
    current = row;
    row.classList.add("is-current");
    const group = row.closest(".group");
    const list = openable();
    term.textContent = $(".row__term", row).textContent.trim();
    meta.textContent = $(".row__kind", row).textContent.trim();
    where.textContent = $(".group__name", group).textContent.trim();
    desc.replaceChildren(...$$(".row__desc > *", row).map((n) => n.cloneNode(true)));
    lede.replaceChildren(...$$(".group__lede", group).map((n) => {
      const p = document.createElement("p"); p.textContent = n.textContent; return p;
    }));
    pos.textContent = `${list.indexOf(row) + 1} of ${list.length}`;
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
