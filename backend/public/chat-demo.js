(() => {
  const API = "https://a11y-checker-v2-production.up.railway.app";
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  // The widget's own opening questions, one shown from each group.
  const GROUPS = [
    { label: "Ask about this page", prompts: [
      ["How would a screen reader announce this button? Tell me what you can inspect and what I should test with a screen reader.", "4.1.2"],
      ["Which images on this page need alt text, and what should it say in context?", "1.1.1"],
      ["Is this link clear if people hear its text on its own? Suggest clearer wording if needed.", "2.4.4"],
      ["Can people understand this error message without relying on colour? Rewrite it so they know what to do next.", "1.4.1"],
      ["What accessibility issues might an automated scan miss on this page? Give me a short manual test plan.", ""],
    ]},
    { label: "Quick checks", prompts: [
      ["Can people use a website without a mouse?", "2.1.1"],
      ["Can people close a cookie banner with a keyboard?", "2.1.2"],
      ["Is the text easy to read against its background?", "1.4.3"],
      ["Can people zoom in without losing access to content?", "1.4.10"],
      ["Can people fill in a form with a screen reader?", "1.3.1"],
      ["Can people complete checkout using only a keyboard?", "2.1.1"],
      ["Do the images have useful alt text?", "1.1.1"],
      ["Are the videos accessible without sound?", "1.2.2"],
      ["Does a menu or pop-up work with a keyboard?", "2.1.1"],
      ["Can people tell which field has an error and how to fix it?", "3.3.1"],
    ]},
    { label: "Help me", prompts: [
      ["Explain an accessibility warning in plain language", ""],
      ["Help me decide which accessibility issues to fix first", ""],
      ["Show me how to reproduce an issue", ""],
      ["Review a snippet of HTML for accessibility", ""],
      ["Turn an accessibility finding into a developer ticket", ""],
      ["Help me verify that a fix works", ""],
    ]},
    { label: "Report a barrier", prompts: [
      ["Something on a website stopped me or slowed me down. Help me report the barrier.", ""],
    ]},
  ];
  let shown = [];
  function drawCards() {
    const list = $("cards");
    list.replaceChildren();
    shown = GROUPS.map((g, i) => {
      const pool = g.prompts.length > 1 ? g.prompts.filter((p) => p !== shown[i]) : g.prompts;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const li = el("li"), b = el("button", "card");
      b.type = "button";
      b.append(el("span", "", pick[0]));
      const foot = el("small");
      foot.append(el("span", "", g.label));
      if (pick[1]) foot.append(el("span", "", "WCAG " + pick[1]));
      b.append(foot);
      b.addEventListener("click", () => send(pick[0]));
      li.append(b); list.append(li);
      return pick;
    });
  }
  $("shuffle").addEventListener("click", drawCards);
  drawCards();

  // ---- Conversation state: the history travels whole on every turn, and
  // assistant turns are kept exactly as the server returned them.
  let history = [];
  let busy = false;
  let stopper = null;
  let images = [];
  const thread = $("thread"), ask = $("ask"), sendBtn = $("send"), scroller = $("scroller");
  const say = (text) => { $("live").textContent = text; };
  const toEnd = () => { scroller.scrollTop = scroller.scrollHeight; };

  function appendUser(blocks) {
    const last = history[history.length - 1];
    if (!last || last.role !== "user") { history.push({ role: "user", content: blocks }); return; }
    const all = [...(typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content), ...blocks];
    last.content = [...all.filter((b) => b.type === "tool_result"), ...all.filter((b) => b.type !== "tool_result")];
  }

  const SPARK = '<svg class="spark" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.400 4.800-10 10-.6-5.200-4.800-9.400-10-10 5.200-.6 9.400-4.800 10-10z"/></svg>';
  function checkerTurn() {
    const turn = el("article", "turn checker busy");
    turn.innerHTML = SPARK;
    turn.prepend(el("h3", "hidden-visually", "Checker"));
    const body = el("div", "body");
    body.append(el("p", "status", "Thinking…"));
    turn.append(body);
    thread.append(turn); toEnd();
    return { turn, body };
  }
  function userTurn(text, pics) {
    const turn = el("article", "turn user");
    turn.append(el("h3", "hidden-visually", "You"));
    for (const p of pics) { const i = new Image(); i.src = p.url; i.alt = "Attached image: " + p.name; turn.append(i); }
    turn.append(el("span", "", text));
    thread.append(turn); toEnd();
  }

  // ---- A small Markdown reader for the replies. Text is escaped first;
  // only the handful of marks below become elements.
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function inline(s) {
    const codes = [];
    s = esc(s).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
         .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
         .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
  }
  function markdown(src) {
    const out = [], lines = src.replace(/\r/g, "").split("\n");
    let para = [], list = null;
    const flush = () => {
      if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; }
      if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`); list = null; }
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^```/.test(line)) {
        flush();
        const code = [];
        while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
        out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
        continue;
      }
      const h = /^(#{1,4})\s+(.*)$/.exec(line), ul = /^\s*[-*•]\s+(.*)$/.exec(line), ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
      if (h) { flush(); const n = Math.min(h[1].length + 3, 6); out.push(`<h${n}>${inline(h[2])}</h${n}>`); }
      else if (ul || ol) {
        const tag = ul ? "ul" : "ol";
        if (para.length || (list && list.tag !== tag)) flush();
        (list ||= { tag, items: [] }).items.push((ul || ol)[1]);
      }
      else if (!line.trim()) flush();
      else if (list && /^\s+\S/.test(line)) list.items[list.items.length - 1] += " " + line.trim();
      else { if (list) flush(); para.push(line.trim()); }
    }
    flush();
    return out.join("");
  }

  // ---- One streamed turn of /api/chat (server-sent events over a POST).
  async function chatTurn(onDelta, onSearching, signal) {
    let res;
    try {
      res = await fetch(API + "/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, language: $("language").value }), signal,
      });
    } catch (err) {
      if (err.name === "AbortError") throw err;
      throw new Error("Couldn't reach the assistant. Try sending that again.");
    }
    if (!res.ok || !res.body) {
      throw new Error(res.status === 413 ? "This conversation is too long to continue. Start a new chat and ask again."
        : res.status === 429 ? "Too many questions in a short time. Wait a minute, then try again."
        : res.status === 503 ? "Couldn't reach the assistant. Try sending that again."
        : "The assistant couldn't answer that.");
    }
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let buffer = "", result = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let cut;
      while ((cut = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, cut); buffer = buffer.slice(cut + 2);
        const event = /^event: (.+)$/m.exec(frame)?.[1], data = /^data: (.+)$/m.exec(frame)?.[1];
        if (!event || !data) continue;
        const p = JSON.parse(data);
        if (event === "delta") onDelta(p.text);
        else if (event === "searching") onSearching(typeof p.query === "string" ? p.query : null);
        else if (event === "done") result = {
          content: p.stopReason === "refusal" ? [{ type: "text", text: "I can't help with that one. Ask me something else, or name a site to check." }] : p.content,
          scan: p.scan, show: p.show ?? [],
        };
        else if (event === "error") throw new Error("The assistant stopped responding. Try sending that again.");
      }
    }
    if (!result) throw new Error("The assistant stopped responding. Try sending that again.");
    return result;
  }

  const SEVERITY = { critical: "Fix first", serious: "Fix soon", moderate: "Fix eventually", minor: "Minor polish" };
  const ORDER = ["critical", "serious", "moderate", "minor"];
  function groupFindings(findings) {
    const groups = new Map();
    for (const f of findings) {
      const key = f.ruleId || f.title || f.description;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(f);
    }
    return [...groups.values()].sort((a, b) => ORDER.indexOf(a[0].severity) - ORDER.indexOf(b[0].severity));
  }
  function showReport(body, report) {
    const box = el("div", "result");
    box.append(el("h2", "", report.url));
    const score = el("p", "score", String(Math.round(report.score)));
    score.append(el("span", "", " out of 100"));
    box.append(score);
    const counts = el("ul", "counts");
    for (const k of ORDER) if (report.summary[k]) counts.append(el("li", "", `${report.summary[k]} ${SEVERITY[k].toLowerCase()}`));
    if (!report.summary.total) counts.append(el("li", "", "No automated findings"));
    box.append(counts);
    for (const g of groupFindings(report.findings)) {
      const f = g[0], d = el("details"), s = el("summary", "", f.title || f.description);
      s.append(el("small", "", ` · ${SEVERITY[f.severity]} · ${g.length} ${g.length === 1 ? "place" : "places"}${/^\d/.test(f.wcagCriterion || "") ? " · WCAG " + f.wcagCriterion : ""}`));
      d.append(s);
      if (f.title) d.append(el("p", "", f.description));
      if (f.suggestedFix) d.append(el("p", "", "Fix: " + f.suggestedFix));
      const code = el("code", "", g.slice(0, 3).map((x) => x.selector).join("\n"));
      const pre = el("pre"); pre.append(code); d.append(pre);
      box.append(d);
    }
    body.append(box);
  }
  function showAudit(body, audit) {
    const box = el("div", "result");
    box.append(el("h2", "", audit.entryUrl));
    const score = el("p", "score", String(Math.round(audit.averageScore)));
    score.append(el("span", "", ` average over ${audit.pagesScanned} pages`));
    box.append(score);
    for (const p of audit.pages) {
      const d = el("details"), s = el("summary", "", p.label || p.url);
      s.append(el("small", "", p.error ? " · could not be scanned" : ` · ${Math.round(p.score)} out of 100 · ${p.findingCount} findings`));
      d.append(s, el("p", "", p.error || p.url));
      box.append(d);
    }
    body.append(box);
  }
  // What the assistant is told about a finished scan: the short form, not
  // the screenshots and transcripts.
  const digest = (r) => ({
    url: r.url, score: r.score, summary: r.summary,
    findings: groupFindings(r.findings).slice(0, 40).map((g) => ({
      title: g[0].title || g[0].description, severity: SEVERITY[g[0].severity], count: g.length,
      criterion: g[0].wcagCriterion, level: g[0].wcagLevel, fix: g[0].suggestedFix,
      elements: g.slice(0, 3).map((x) => x.selector),
    })),
    manualChecks: (r.manualChecks || []).slice(0, 12),
  });
  const digestAudit = (a) => ({
    entryUrl: a.entryUrl, pagesScanned: a.pagesScanned, pagesFailed: a.pagesFailed, averageScore: a.averageScore,
    pages: a.pages.map((p) => ({ url: p.url, score: p.score, findingCount: p.findingCount, error: p.error })),
    siteWide: (a.siteWide || []).slice(0, 20),
  });

  async function runScan(req) {
    const { turn, body } = checkerTurn();
    const site = req.scope === "site";
    req = { ...req, url: /^https?:\/\//i.test(req.url) ? req.url : "https://" + req.url };
    body.firstChild.textContent = site ? `Checking the pages of ${req.url}. This takes a few minutes…` : `Checking ${req.url}…`;
    say(body.firstChild.textContent);
    try {
      const res = await fetch(API + (site ? "/api/audit" : "/api/scan"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(site
          ? { url: req.url, maxPages: 5, language: $("language").value }
          : { url: req.url, includeAiReview: !!req.aiReview, language: $("language").value }),
        signal: stopper.signal,
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(res.status === 429 ? "You've started several checks in a short time. Wait a minute, then try again." : b.error || `The scan failed (HTTP ${res.status}). Please try again.`);
      }
      const data = await res.json();
      body.replaceChildren();
      if (site) showAudit(body, data); else showReport(body, data);
      say(site ? `Checked ${data.pagesScanned} pages.` : `Checked. Score ${Math.round(data.score)} out of 100, ${data.summary.total} findings.`);
      return { type: "tool_result", tool_use_id: req.toolUseId, content: JSON.stringify(site ? digestAudit(data) : digest(data)) };
    } catch (err) {
      const msg = err.name === "AbortError" ? "The check was stopped." : err.message;
      body.replaceChildren(el("p", "error", msg));
      say(msg);
      return { type: "tool_result", tool_use_id: req.toolUseId, content: "The scan did not complete: " + msg, is_error: true, aborted: err.name === "AbortError" };
    } finally {
      turn.classList.remove("busy"); toEnd();
    }
  }

  async function assistantTurn(depth = 0) {
    const { turn, body } = checkerTurn();
    let text = "";
    try {
      const result = await chatTurn(
        (delta) => { text += delta; body.innerHTML = markdown(text); toEnd(); },
        (query) => { if (!text) body.firstChild.textContent = query ? `Searching the web for “${query}”…` : "Searching the web…"; },
        stopper.signal
      );
      if (result.content.length) history.push({ role: "assistant", content: result.content });
      text = result.content.filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text).join("");

      // Every tool call needs its result before the next request.
      const results = [];
      for (const b of result.content) {
        if (b.type !== "tool_use" || (result.scan && b.id === result.scan.toolUseId)) continue;
        const isShow = result.show.some((s) => s.toolUseId === b.id);
        results.push({ type: "tool_result", tool_use_id: b.id, is_error: true,
          content: isShow ? "This page shows the whole result in the conversation already; there are no separate sections to open."
            : b.name === "start_scan" ? "One scan at a time. Ask for this address again once the first scan has finished."
            : "The checker couldn't act on this call." });
      }
      if (results.length) appendUser(results);

      if (text.trim()) {
        body.innerHTML = markdown(text);
        const seen = new Set(), sources = el("p", "sources");
        for (const b of result.content) for (const c of (b.type === "text" && Array.isArray(b.citations) ? b.citations : [])) {
          if (c.type !== "web_search_result_location" || !/^https?:\/\//.test(c.url || "") || seen.has(c.url)) continue;
          seen.add(c.url);
          const a = el("a", "", (c.title || "").trim() || c.url); a.href = c.url; a.target = "_blank"; a.rel = "noopener noreferrer";
          sources.append(a);
        }
        if (seen.size) body.append(sources);
        say(text);
      } else turn.remove();
      turn.classList.remove("busy");

      if (result.scan) {
        const toolResult = await runScan(result.scan);
        const { aborted, ...block } = toolResult;
        appendUser([block]);
        // A failed scan gets one more turn so the assistant can say what to try.
        if (block.is_error && !aborted && depth < 2) await assistantTurn(depth + 1);
      } else if (results.length && depth < 2) await assistantTurn(depth + 1);
      else if (!text.trim()) { const t = checkerTurn(); t.turn.classList.remove("busy"); t.body.replaceChildren(el("p", "status", "No reply came back. Ask again.")); }
    } catch (err) {
      turn.classList.remove("busy");
      const msg = err.name === "AbortError" ? "Stopped." : err.message;
      if (text.trim()) body.append(el("p", "status", msg)); else body.replaceChildren(el("p", err.name === "AbortError" ? "status" : "error", msg));
      say(msg);
    }
    toEnd();
  }

  async function send(text) {
    text = text.trim();
    if (busy || (!text && !images.length)) return;
    const pics = images; images = []; drawAttached();
    $("opening").hidden = true; thread.hidden = false; $("new-chat").hidden = false;
    userTurn(text, pics);
    appendUser([
      ...pics.map((p) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: p.data } })),
      { type: "text", text: text || "What do you see in this image, as far as accessibility goes?" },
    ]);
    ask.value = ""; grow();
    setBusy(true);
    stopper = new AbortController();
    await assistantTurn();
    setBusy(false);
    ask.focus();
  }

  const UP = '<path d="M12 19V5M5 12l7-7 7 7"/>', STOP = '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor"/>';
  function setBusy(on) {
    busy = on;
    sendBtn.setAttribute("aria-label", on ? "Stop" : "Send");
    sendBtn.querySelector("svg").innerHTML = on ? STOP : UP;
    refresh();
  }
  const refresh = () => { sendBtn.disabled = !busy && !ask.value.trim() && !images.length; };
  const grow = () => { ask.style.height = "auto"; ask.style.height = ask.scrollHeight + "px"; refresh(); };
  ask.addEventListener("input", grow);
  ask.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("composer").requestSubmit(); }
  });
  $("composer").addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) stopper?.abort(); else send(ask.value);
  });
  $("new-chat").addEventListener("click", () => {
    stopper?.abort(); history = []; thread.replaceChildren();
    thread.hidden = true; $("opening").hidden = false; $("new-chat").hidden = true;
    drawCards(); ask.focus();
  });
  $("language").addEventListener("change", (e) => { document.documentElement.lang = e.target.value; });

  // ---- Images: scaled to 1568px on the long edge and sent as JPEG.
  function drawAttached() {
    const list = $("attached");
    list.replaceChildren(...images.map((p, i) => {
      const li = el("li"), img = new Image(), x = el("button", "", "×");
      img.src = p.url; img.alt = p.name;
      x.type = "button"; x.setAttribute("aria-label", "Remove " + p.name);
      x.addEventListener("click", () => { images.splice(i, 1); drawAttached(); });
      li.append(img, x); return li;
    }));
    refresh();
  }
  async function addFiles(files) {
    for (const file of files) {
      if (images.length >= 4) { say("Four images at most in one message."); break; }
      if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type) || file.size > 10 * 1024 * 1024) { say(`${file.name} can't be added: PNG, JPEG, GIF or WebP up to 10 MB.`); continue; }
      try {
        const bmp = await createImageBitmap(file), scale = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
        const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
        const url = c.toDataURL("image/jpeg", 0.85);
        images.push({ name: file.name, url, data: url.split(",")[1] });
      } catch { say(`${file.name} could not be read.`); }
    }
    drawAttached();
  }
  $("add-image").addEventListener("click", () => $("file").click());
  $("file").addEventListener("change", (e) => { addFiles([...e.target.files]); e.target.value = ""; });
  ask.addEventListener("paste", (e) => {
    const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith("image/"));
    if (files.length) { e.preventDefault(); addFiles(files); }
  });

  // ---- Voice: dictation into the box, where the browser offers it.
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voice = $("voice");
  if (!Recognition) voice.hidden = true;
  else {
    let rec = null;
    voice.addEventListener("click", () => {
      if (rec) { rec.stop(); return; }
      rec = new Recognition();
      rec.lang = $("language").value; rec.interimResults = true; rec.continuous = true;
      const before = ask.value ? ask.value.trimEnd() + " " : "";
      rec.onresult = (e) => { ask.value = before + [...e.results].map((r) => r[0].transcript).join(""); grow(); };
      rec.onend = () => { rec = null; voice.setAttribute("aria-pressed", "false"); say("Voice off."); };
      rec.onerror = rec.onend;
      rec.start(); voice.setAttribute("aria-pressed", "true"); say("Listening.");
    });
  }

  fetch(API + "/api/pilot/wake", { method: "POST" }).catch(() => {});
  ask.focus();
})();
