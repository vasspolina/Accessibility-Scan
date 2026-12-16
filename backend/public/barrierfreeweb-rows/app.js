(function () {
  "use strict";

  /* Menu and search: two disclosures in the bar. One open at a time; Escape closes and returns focus. */
  var menuButton = document.querySelector("[data-menu-button]");
  var menu = document.querySelector("[data-menu]");
  var menuLabel = document.querySelector("[data-menu-label]");
  var caret = menuButton && menuButton.querySelector(".bar__caret");
  var searchButton = document.querySelector("[data-search-button]");
  var search = document.querySelector("[data-search]");
  var searchInput = search && search.querySelector("input");

  function setMenu(open) {
    if (!menu) return;
    menu.hidden = !open;
    menuButton.setAttribute("aria-expanded", String(open));
    menuLabel.textContent = open ? "Close" : "Menu";
    caret.textContent = open ? "▲" : "▼";
    if (open) setSearch(false);
  }
  function setSearch(open) {
    if (!search) return;
    search.hidden = !open;
    searchButton.setAttribute("aria-expanded", String(open));
    if (open) {
      setMenu(false);
      searchInput.focus();
    }
  }
  if (menuButton) menuButton.addEventListener("click", function () { setMenu(menu.hidden); });
  if (searchButton) searchButton.addEventListener("click", function () { setSearch(search.hidden); });
  if (menu) menu.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (menu && !menu.hidden) { setMenu(false); menuButton.focus(); }
    else if (search && !search.hidden) { setSearch(false); searchButton.focus(); }
  });
  document.addEventListener("click", function (e) {
    if (menu && !menu.hidden && !menu.contains(e.target) && !menuButton.contains(e.target)) setMenu(false);
    if (search && !search.hidden && !search.contains(e.target) && !searchButton.contains(e.target)) setSearch(false);
  });

  /* The index on the home page: three facets, the search word, a count, and rows shown 20 at a time. */
  var index = document.querySelector("[data-index]");
  if (!index) return;

  var form = index.querySelector("[data-filters]");
  var list = index.querySelector("[data-rows]");
  var rows = Array.prototype.slice.call(list.children);
  var countEl = index.querySelector("[data-count]");
  var clearButton = index.querySelector("[data-clear]");
  var moreButton = index.querySelector("[data-more]");
  var STEP = 20;
  var shown = STEP;
  var KEYS = ["page", "kind", "section"];
  var state = { page: "", kind: "", section: "", q: "" };

  function readUrl() {
    var params = new URLSearchParams(location.search);
    KEYS.forEach(function (k) {
      var v = params.get(k) || "";
      var input = form.querySelector('input[name="' + k + '"][value="' + CSS.escape(v) + '"]');
      state[k] = input ? v : "";
      (input || form.querySelector('input[name="' + k + '"][value=""]')).checked = true;
    });
    state.q = (params.get("q") || "").trim();
    if (searchInput) searchInput.value = state.q;
  }

  function writeUrl() {
    var params = new URLSearchParams();
    KEYS.concat("q").forEach(function (k) { if (state[k]) params.set(k, state[k]); });
    var qs = params.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + "#index");
  }

  function matches(row) {
    if (state.page && row.dataset.page !== state.page) return false;
    if (state.kind && row.dataset.kind !== state.kind) return false;
    if (state.section && row.dataset.section !== state.section) return false;
    if (state.q && row.textContent.toLowerCase().indexOf(state.q.toLowerCase()) === -1) return false;
    return true;
  }

  function render(focusFrom) {
    var hits = rows.filter(matches);
    var previous = "";
    rows.forEach(function (row) { row.hidden = true; row.classList.remove("row--first"); });
    hits.slice(0, shown).forEach(function (row) {
      row.hidden = false;
      if (row.dataset.page !== previous) row.classList.add("row--first");
      previous = row.dataset.page;
    });
    var n = hits.length;
    var text = n + (n === 1 ? " entry" : " entries");
    if (state.q) text += " for “" + state.q + "”";
    countEl.textContent = text;
    clearButton.hidden = !(state.page || state.kind || state.section || state.q);
    var left = n - Math.min(shown, n);
    moreButton.hidden = left <= 0;
    moreButton.textContent = "Load more (" + left + ")";
    if (typeof focusFrom === "number" && hits[focusFrom]) hits[focusFrom].querySelector("a").focus();
  }

  form.addEventListener("change", function (e) {
    if (!e.target.name) return;
    state[e.target.name] = e.target.value;
    shown = STEP;
    writeUrl();
    render();
  });
  form.addEventListener("submit", function (e) { e.preventDefault(); });

  clearButton.addEventListener("click", function () {
    KEYS.forEach(function (k) {
      state[k] = "";
      form.querySelector('input[name="' + k + '"][value=""]').checked = true;
    });
    state.q = "";
    if (searchInput) searchInput.value = "";
    shown = STEP;
    writeUrl();
    render();
    countEl.setAttribute("tabindex", "-1");
    countEl.focus();
  });

  moreButton.addEventListener("click", function () {
    var from = shown;
    shown += STEP;
    render(from);
  });

  /* (more) opens the rest of a facet's options. A checked option stays visible either way. */
  Array.prototype.forEach.call(form.querySelectorAll(".facet__more"), function (button) {
    var facet = button.closest(".facet");
    var extras = facet.querySelectorAll("[data-extra]");
    function set(open) {
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open ? "(less)" : "(more)";
      Array.prototype.forEach.call(extras, function (li) {
        li.hidden = !open && !li.querySelector("input").checked;
      });
    }
    button.addEventListener("click", function () { set(button.getAttribute("aria-expanded") !== "true"); });
    facet.addEventListener("change", function () { set(button.getAttribute("aria-expanded") === "true"); });
    set(false);
  });

  /* On this page the bar's search filters the index in place. */
  if (search) {
    search.addEventListener("submit", function (e) {
      e.preventDefault();
      state.q = searchInput.value.trim();
      shown = STEP;
      writeUrl();
      render();
      setSearch(false);
      index.scrollIntoView();
      countEl.setAttribute("tabindex", "-1");
      countEl.focus({ preventScroll: true });
    });
  }

  readUrl();
  Array.prototype.forEach.call(form.querySelectorAll(".facet"), function (f) {
    f.dispatchEvent(new Event("change"));
  });
  render();
})();
