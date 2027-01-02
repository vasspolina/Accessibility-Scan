// Report a barrier lives in the widget scanner. Links to it that people
// already hold point at demo.html, so they are sent on.
if (location.hash === "#report-a-barrier") location.replace("/demo-classic.html#report-a-barrier");

{
const API = "";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const STEPS = [["load","Page load"],["rules","Automated rules"],["screen-reader","Screen reader"],["photograph","Screenshots"],["keyboard","Keyboard"],["text-resize","Text at 200%"],["phone","Phone width"],["ai-review","AI review"],["report","Report"]];
const SEV = {critical:["Critical","var(--crit)"],serious:["Serious","var(--ser)"],moderate:["Moderate","var(--mod)"],minor:["Minor","var(--min)"]};
const STATUS = {"failed":["Failed","var(--crit)"],"needs-review":["Needs review","var(--mod)"],"not-measured":["Not tested","var(--min)"]};
let data = null, filter = "all", busy = false, lastErr = "";

const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// The first `keep` of a list stay on screen; the rest wait behind one button.
const fold = (items, keep, label) => items.length <= keep ? items.join("") :
  items.slice(0, keep).join("") + items.slice(keep).map(h => h.replace(/^<(\w+)/, "<$1 hidden data-more")).join("") +
  `<button type="button" class="showmore">${label(items.length)}</button>`;

function normalise(v){
  v = v.trim();
  if (!v) return "";
  if (!/^https?:\/\//i.test(v)) v = "https://" + v;
  try { return new URL(v).href; } catch { return ""; }
}

function showSteps(ids){
  const st = $("steps");
  st.hidden = false; $("stage").className = "stage running";
  const img = $("stage").querySelector("img, .cap"); if (img) $("stage").querySelectorAll("img,.cap").forEach(e=>e.remove());
  st.innerHTML = STEPS.filter(s => ids.includes(s[0])).map((s,i) => `<li data-id="${s[0]}"><b>${String(i+1).padStart(2,"0")}</b>${s[1]}</li>`).join("");
  mark(ids[0]);
}
function mark(id){
  const li = [...$("steps").children]; const k = li.findIndex(e => e.dataset.id === id);
  if (k < 0) return;
  li.forEach((e,i) => e.className = i < k ? "done" : i === k ? "on" : "");
}

function listen(pid){
  if (typeof EventSource === "undefined") return () => {};
  let es; try { es = new EventSource(`${API}/api/scan/progress/${pid}`); } catch { return () => {}; }
  es.onmessage = e => {
    if (e.data === "done") return es.close();
    let id = e.data; try { const j = JSON.parse(e.data); id = j.step || j.phase || j.id || id; } catch {}
    mark(id);
  };
  es.onerror = () => es.close();
  return () => es.close();
}

async function scan(url, ai = $("ai").checked, scroll = true){
  if (busy) return null;
  busy = true; setBtn(); $("err").hidden = true;
  showSteps(STEPS.map(s=>s[0]).filter(id => ai || id !== "ai-review"));
  const pid = crypto.randomUUID ? crypto.randomUUID() : "p-" + Date.now().toString(36);
  const stop = listen(pid);
  try {
    let res, tries = 0;
    while (true) {
      tries++;
      try { res = await fetch(`${API}/api/scan`, {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({url, includeAiReview: ai, language: "en", progressId: pid})}); }
      catch (err) { if (tries < 3) { await new Promise(r => setTimeout(r, 1500*tries)); continue; } throw err; }
      if ([502,503,504].includes(res.status) && tries < 3) { await new Promise(r => setTimeout(r, 1500*tries)); continue; }
      break;
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || j.message || `The scanner answered ${res.status}. Try again in a minute.`);
    data = j; filter = "all"; render(scroll);
    return j;
  } catch (e) {
    lastErr = e instanceof TypeError ? "Couldn’t reach the scanner. Check your connection, then try again." : e.message;
    $("steps").hidden = true; $("stage").className = "stage";
    return null;
  } finally {
    stop(); busy = false; setBtn();
  }
}

function render(scroll = true){
  const d = data, s = d.summary || {};
  // stage: page screenshot, or nothing where the scan has none
  $("steps").hidden = true;
  const stage = $("stage"); stage.className = d.pagePreview ? "stage shot" : "stage";
  if (d.pagePreview) {
    const img = new Image(); img.alt = `Screenshot of ${d.url}`;
    img.src = d.pagePreview.startsWith("data:") ? d.pagePreview : "data:image/jpeg;base64," + d.pagePreview;
    stage.append(img);
    const cap = document.createElement("div"); cap.className = "cap";
    cap.innerHTML = [new URL(d.url).host, `Score ${d.score}`, plural(s.total ?? 0, "problem")].map(t => `<span>${esc(t)}</span>`).join("");
    stage.append(cap);
  }

  $("when").textContent = `${new URL(d.url).host} · scanned ${new Date(d.scannedAt).toLocaleString([], {dateStyle:"medium", timeStyle:"short"})}`;
  $("kpis").innerHTML = `<div class="kpi score"><span class="l">Score out of 100</span><div><div class="meter"><i style="width:${Math.max(0,Math.min(100,+d.score||0))}%"></i></div><span class="n">${esc(d.score)}</span></div></div>` +
    Object.entries(SEV).map(([k,[l,c]]) => `<div class="kpi${s[k] ? ` sevc" style="background:${c}` : ""}"><span class="l">${l}</span><span class="n">${esc(s[k] ?? 0)}</span></div>`).join("");

  const urgent = (s.critical || 0) + (s.serious || 0), total = s.total ?? (d.findings || []).length;
  $("verdict").textContent = !total ? "The scan found no problems. Check the page by hand too." :
    `The scan found ${plural(total, "problem")}. ` + (urgent ? `Fix the ${urgent === 1 ? "one" : urgent} marked critical or serious first.` : "None is critical or serious.");

  renderFindings();

  const mc = d.manualChecks || [];
  $("checks").hidden = !mc.length;
  $("checklist").innerHTML = mc.map(m => `<details>
    <summary><span>${esc(m.title)}</span><span class="tags">${(m.criteria||[]).map(c=>`<span class="tag">${esc(c.id)} ${esc(c.level)}</span>`).join("")}</span></summary>
    <div class="body">
      <div>${m.found?`<p>${esc(m.found)}</p>`:""}${m.why?`<p class="meta">${esc(m.why)}</p>`:""}${m.needs?`<p class="meta">${esc(m.needs)}</p>`:""}</div>
      <div><ol>${(m.steps||[]).map(t=>`<li>${esc(t)}</li>`).join("")}</ol>
      <div class="pf">${m.pass?`<div><b>Passes if</b>${esc(m.pass)}</div>`:""}${m.fail?`<div><b>Fails if</b>${esc(m.fail)}</div>`:""}</div></div>
    </div></details>`).join("");

  const lines = d.screenReaderScript?.lines || [];
  $("reader").hidden = !lines.length;
  $("script").innerHTML = fold(lines.slice(0,40).map(l => `<p><span>${esc(l.kind)}</span>${esc(l.text)}</p>`), 8, n => `Show all ${n} lines`) + (d.screenReaderScript?.truncated ? `<p><span></span>…</p>` : "");

  const cf = d.conformance;
  $("conformance").hidden = !cf;
  if (cf) {
    $("std").textContent = cf.standard;
    const parts = [["failed",cf.failed],["needs-review",cf.needsReview],["not-measured",cf.notMeasured]].filter(p=>p[1]>0);
    $("bar").innerHTML = parts.map(([k,n]) => `<div style="flex:${n};background:${STATUS[k][1]}">${n}</div>`).join("");
    $("legend").innerHTML = parts.map(([k,n]) => `<span class="sevc" style="background:${STATUS[k][1]}">${STATUS[k][0]} · ${n}</span>`).join("");
    const open = (cf.criteria||[]).filter(c => c.status !== "no-issues-found");
    const broken = open.filter(c => c.status === "failed").length;
    $("crit").innerHTML = fold([...open].sort((a,b) => (b.status === "failed") - (a.status === "failed")).map(c => `<div class="st-${esc(c.status)}">
      <div class="top"><span>${esc(c.id)} · ${esc(c.level)}</span><span class="s">${esc(STATUS[c.status]?.[0] || c.status)}${c.findingCount?` · ${esc(c.findingCount)}`:""}</span></div>
      <p>${esc(c.status==="failed" ? c.failing : c.plain)}</p><span class="nm">${esc(c.name)}</span></div>`), broken || 8, n => broken ? `Show ${n - broken} more rules to check` : `Show all ${n} rules`);
  }

  // Chapters are numbered in the order they are on screen.
  let n = 0;
  for (const sec of $("results").children) if (!sec.hidden) sec.querySelector(".num").textContent = `${++n} `;

  $("results").hidden = false;
  if (scroll) $("overview").scrollIntoView({behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
}

// Plain-language rule names and fixes, taken from the original widget (English).
const RULES = {"form-changes-page":{plain:"Form field changes the page itself",impact:"Blind people using a screen reader lose their place without being told. People using a keyboard are taken away before they have finished choosing."},"keyboard-field-skipped":{plain:"Tab key skips a form field",impact:"People who use a keyboard instead of a mouse cannot fill it in. If the field is required, they cannot send the form."},"color-contrast-state":{plain:"Text fades under the pointer",impact:"People with low vision lose the words at the moment they are about to press them."},"reflow-height-unreachable":{plain:"Pinned panel hides its buttons",impact:"People who zoom in to read cannot reach these buttons, even by scrolling."},"reflow-height-pinned":{plain:"Pinned bars fill the zoomed screen",impact:"People who zoom in see only the bars, with no room for the page."},"reflow-height-pinned-advisory":{plain:"Few lines show between pinned bars",impact:"People who zoom in see a few lines at a time. They lose their place with each scroll."},"contrast-over-image":{plain:"Text too faint on a picture",impact:"People with low vision, and anyone reading in sunlight, lose words that sit on a busy or pale background."},"form-error-silent":{plain:"Form refuses without saying why",impact:"People who miss a field press the button and nothing happens. Many give up."},"timing-meta-refresh":{plain:"The page reloads on a timer",impact:"Anyone still reading, or part way through the form, is sent back to the start with no warning."},"aria-allowed-role":{plain:"Element announced as the wrong thing",found:e=>`${e} ${e===1?"element is":"elements are"} given a role in the code that ${e===1?"its":"their"} type of element does not allow.`,impact:"Screen readers announce the wrong thing, such as a button that is really a link."},"aria-allowed-attr":{plain:"Setting the element can't use",found:e=>`${e} ${e===1?"element carries settings its":"elements carry settings their"} kind of tag is not allowed to have.`,impact:"Screen readers can announce the wrong words, or skip the element."},"aria-prohibited-attr":{plain:"A label that is never read",found:e=>`${e} ${e===1?"element carries":"elements carry"} a label the code does not allow on that kind of tag.`,impact:"Screen readers ignore the label and announce the text inside, often nothing."},"aria-required-children":{plain:"Menus or lists missing their items",found:e=>`${e} ${e===1?"control is labelled in the code as a menu or a list, but contains":"controls are labelled in the code as menus or lists, but contain"} none of the items ${e===1?"it needs":"they need"}.`,impact:"Screen readers can't work out its structure, so people can't navigate it."},"aria-required-parent":{plain:"List item outside its list",found:e=>`${e} ${e===1?"element is marked as part":"elements are marked as parts"} of a larger control, such as a tab, but ${e===1?"sits":"sit"} outside it.`,impact:"Screen readers can't say which one of how many it is, and the arrow keys have nothing to move through."},"landmark-unique":{plain:"Two page areas share one name",found:e=>`${e} ${e===1?"region shares its name with another":"regions share their names with others"}.`,impact:"Screen reader users get a list of identical entries and can't tell them apart."},"landmark-no-duplicate-banner":{plain:"More than one page header",found:()=>"The page marks more than one area as its header.",impact:"Screen readers list several headers, so nobody can tell which is the real one."},"landmark-no-duplicate-contentinfo":{plain:"More than one page footer",found:()=>"The page marks more than one area as its footer.",impact:"Screen readers list several footers, and people can't tell which is which."},"landmark-no-duplicate-main":{plain:"More than one main content area",found:()=>"More than one area is marked as the main content.",impact:"The skip link can take people to the wrong part of the page."},"landmark-banner-is-top-level":{plain:"Header nested inside another area",found:()=>"The header sits inside another region rather than beside it.",impact:"Screen reader users can't jump straight to it the way they expect."},"landmark-contentinfo-is-top-level":{plain:"Footer nested inside another area",found:()=>"The footer sits inside another region rather than beside it.",impact:"Screen reader users can't jump straight to it the way they expect."},"skip-link":{plain:"Skip link goes nowhere",found:e=>`${e} skip ${e===1?"link points":"links point"} to a part of the page that does not exist.`,impact:"Keyboard users press it and stay where they were, then tab through the whole menu anyway."},"component-skip-link-dead":{plain:"Skip link goes nowhere",found:e=>`${e} skip ${e===1?"link points":"links point"} to a part of the page that does not exist.`,impact:"Keyboard users press it and stay where they were, then tab through the whole menu anyway."},"image-redundant-alt":{plain:"Image description repeats nearby text",found:e=>`${e} ${e===1?"image repeats, in its description, the words already printed beside it":"images repeat, in their descriptions, the words already printed beside them"}.`,impact:"Screen reader users hear the same words twice."},"color-contrast":{research:"Low-contrast text is the most common failure in WebAIM's yearly check of a million homepages.",plain:"Text too faint to read",found:e=>`${e} ${e===1?"piece of text is":"pieces of text are"} too close in colour to ${e===1?"its":"their"} background.`,impact:"Bright light, a cheap screen, a dim room or weak eyesight make it hard to read."},"image-alt":{research:"Images with no description are among the most common failures in WebAIM's yearly check of a million homepages.",plain:"Images have no description",found:e=>`${e} ${e===1?"image has":"images have"} no description in the code.`,impact:"Screen reader users hear nothing for these images."},"svg-img-alt":{plain:"Icons have no description",found:e=>`${e} ${e===1?"icon marked as a picture has":"icons marked as pictures have"} no description.`,impact:"Where the icon is a control's only label, a screen reader has nothing to announce."},"input-image-alt":{plain:"Image button has no description",found:e=>`${e} ${e===1?"image used as a button has":"images used as buttons have"} no description.`,impact:"Screen reader users can't tell what the button does, so they can't finish."},"link-name":{research:"Empty links are among the most common failures in WebAIM's yearly check of a million homepages.",plain:"Links have no readable text",found:e=>`${e} ${e===1?"link has":"links have"} no words inside and no label.`,impact:`In a screen reader's list of links, it appears as the single word "link".`},"link-text-vague":{plain:'Links say only "read more"',impact:"In a screen reader's list of links, they all read the same."},"label-content-name-mismatch":{plain:"Spoken name differs from label",found:e=>`${e} ${e===1?"control shows":"controls show"} one set of words and ${e===1?"carries":"carry"} a different name in the code.`,impact:"People who work a site by voice say the words they see, and the control does not respond. Screen reader users hear a different name from the one on screen."},"button-name":{research:"Unlabelled buttons are among the most common failures in WebAIM's yearly check of a million homepages.",plain:"Buttons have no label",found:e=>`${e} ${e===1?"button has":"buttons have"} no words inside and no name in the code.`,impact:"Screen reader users can't tell what it does before pressing it."},label:{research:"Missing form labels sit near the top of WebAIM's yearly check of a million homepages. In the UK's Click-Away Pound research, most shoppers who met such a barrier left without complaining and bought elsewhere.",plain:"Form fields have no label",found:e=>`${e} form ${e===1?"field is":"fields are"} not joined to a label in the code.`,impact:"Screen reader users don't know what goes in each box."},"select-name":{plain:"A dropdown has no label",found:e=>`${e} ${e===1?"dropdown has":"dropdowns have"} no label in the code.`,impact:"People can't tell what they are choosing."},"document-title":{plain:"The page has no title",found:()=>"The page has no title, so a browser tab and a screen reader both fall back to the address.",impact:"Tabs, bookmarks, history and search results show nothing useful."},"html-has-lang":{research:"A missing document language is one of the six failures WebAIM finds most often on a million homepages.",plain:"The page declares no language",found:()=>"The page does not declare what language it is written in.",impact:"Screen readers read the page in the wrong accent."},"html-lang-valid":{plain:"The declared language is invalid",found:()=>"The page declares a language, but not one that software recognises.",impact:"People hear the words in the wrong voice, mispronounced."},"heading-order":{plain:"Headings skip levels",found:e=>`In ${e} ${e===1?"place":"places"} a heading level is skipped, such as a second-level heading followed by a fourth-level one.`,impact:"Most screen reader users navigate by headings. With levels out of order, they can't tell how the page is organised."},"page-has-heading-one":{plain:"No main heading",found:()=>"The page has no top-level heading.",impact:"Nobody can tell at a glance what the page is about."},"empty-heading":{plain:"An empty heading",found:e=>`${e} ${e===1?"heading is":"headings are"} empty, with no words in it.`,impact:"People navigating by headings land on an entry that says nothing."},"link-in-text-block":{plain:"Links marked by colour alone",found:e=>`${e} ${e===1?"link inside running text is":"links inside running text are"} marked only by colour, with no underline.`,impact:"Readers who are colour blind can't tell a link from ordinary text."},"meta-viewport":{plain:"Zooming is blocked",found:()=>"The page blocks zooming on phones.",impact:"People who need bigger text can't get it."},"meta-viewport-large":{plain:"Zoom limited to a fixed level",found:()=>"Zooming works, but the page caps it below 500%.",impact:"Anyone who needs very large text stops at the cap."},"frame-title":{plain:"An embedded frame has no title",found:e=>`${e} embedded ${e===1?"frame has":"frames have"} no title.`,impact:"Screen reader users can't tell whether the frame holds a map or a form without going into it."},"duplicate-id-active":{plain:"Two controls share one code name",found:e=>`${e} ${e===1?"code name is":"code names are"} used more than once on controls.`,impact:"Screen readers can read the wrong label, and the wrong element can respond to a click."},list:{plain:"A list not coded as one",found:e=>`${e} ${e===1?"list is":"lists are"} holding items that are not marked as list items.`,impact:"Screen reader users aren't told how many items there are, and can't skip through them."},listitem:{plain:"List items outside any list",found:e=>`${e} list ${e===1?"item sits":"items sit"} outside any list.`,impact:"Screen reader users are not told that the items belong together."},"aria-required-attr":{plain:"A control never says its state",found:e=>`${e} ${e===1?"control has":"controls have"} a state, such as checked or expanded, but never ${e===1?"says":"say"} what it is.`,impact:"Screen reader users can't tell what state it's in, or how to work it."},"aria-hidden-focus":{plain:"Keyboard stops on hidden items",found:e=>`${e} ${e===1?"element is":"elements are"} hidden from screen readers while still reachable by keyboard.`,impact:"People tabbing through land on a control their screen reader says nothing about."},"aria-dialog-name":{plain:"A pop-up with no name",found:e=>`${e} ${e===1?"pop-up has":"pop-ups have"} nothing naming ${e===1?"it":"them"}, so ${e===1?"it is":"they are"} announced as "dialog" and nothing else.`,impact:"A pop-up covers the page, and screen reader users can't hear what it is."},"nested-interactive":{plain:"A control nested inside another",found:e=>`${e} ${e===1?"control contains another control":"controls each contain another control"}.`,impact:"Screen readers announce the outer one, so the inner control is unreachable."},"presentation-role-conflict":{plain:"A working control marked as decoration",found:e=>`${e} ${e===1?"element is":"elements are"} marked to be ignored while still being reachable and usable.`,impact:"Some browsers then hide it from screen readers, and people using them never find it."},region:{plain:"Page areas unnamed in the code",found:e=>`${e} ${e===1?"block of content has":"blocks of content have"} no header, nav, main or footer around ${e===1?"it":"them"}.`,impact:"Screen reader users can't skip ahead. They have to listen to the whole page on every visit."},"landmark-one-main":{plain:"Nothing marks the main content",found:()=>"The page has no main region marking where the content starts.",impact:"Screen reader users sit through the whole menu on every page."},tabindex:{plain:"Tab order jumps around",found:e=>`${e} ${e===1?"element carries":"elements carry"} a number that puts ${e===1?"it":"them"} first when people press Tab.`,impact:"People who can't use a mouse are moved around the page out of order."},"scrollable-region-focusable":{plain:"Scrollable area unreachable by keyboard",found:e=>`${e} ${e===1?"area scrolls":"areas scroll"} but can't be reached with the keyboard.`,impact:"Without a mouse, there's no way to scroll to what's inside."},"keyboard-mouse-only":{research:"The Web Accessibility Initiative (WAI) lists blind people and people with hand tremors among those who rely on keyboard access. Speech input depends on it too.",plain:"A control the keyboard can't reach",impact:"Anyone who can't use a mouse can't use this control. If it's a Buy button or a form step, they can't finish."},"keyboard-no-visible-focus":{plain:"You can't see which item has keyboard focus",impact:"People who use a keyboard instead of a mouse can't tell where they are on the page."},"readability-dense-prose":{plain:"The writing needs university-level reading",impact:"Plain writing helps people with cognitive disabilities and anyone reading in a second language. GOV.UK writes for a reading age of about nine."},"typo-leading-for-measure":{plain:"Lines set too close together",impact:"On long lines set close together, the eye returns to the wrong line."},"reading-order-mismatch":{plain:"Tab order differs from the order on screen",impact:"Keyboard users reach things in a different order from the one they see. On a pair like Cancel and Submit, they can press the wrong one."},"forced-colors-focus-lost":{plain:"Keyboard marker vanishes in High Contrast",impact:"High Contrast is a Windows setting for people with low vision. It removes the shadows and colours this marker is drawn with, so they can't see where the keyboard is."},"forced-colors-icon-lost":{plain:"Icon button vanishes in High Contrast",impact:"High Contrast is a Windows setting for people with low vision. It removes the icon and leaves an empty box."},"keyboard-faint-focus":{plain:"Keyboard marker too faint to see",impact:"A keyboard user can't tell what they are about to activate."},"keyboard-focus-order":{plain:"Tab order jumps backwards",impact:"A keyboard user loses their place at each jump, and can pass over part of the page without knowing it."},"keyboard-focus-trap":{plain:"The keyboard gets stuck",impact:"People who use a keyboard instead of a mouse reach this point and can't go further."},"sr-filename-alt":{plain:"Image descriptions are filenames",impact:"A screen reader reads the filename aloud, digits and punctuation included."},"sr-vague-link-name":{plain:'Links named "click here"',impact:`In a screen reader's list of links, "click here" and "read more" give nothing to choose by.`},"sr-symbol-button-name":{plain:"Buttons named only with a symbol",impact:"A screen reader announces the symbol or nothing. The listener can't tell what pressing the button does."},"sr-vague-button-name":{plain:"Button names that say nothing",impact:'For the × in the corner, a listener hears only "times, button".'},"form-field-placeholder-label":{plain:"Fields labelled only by placeholders",impact:"The hint vanishes as soon as typing starts, so people can't check what goes where."},"component-form-autocomplete":{plain:"Form fields block autofill",impact:"Everyone retypes their name, email, address and phone number by hand. That is slow and error-prone with a tremor or memory loss."},"component-input-type":{plain:"Email fields typed as plain text",impact:'On phones, visitors get the generic keyboard instead of one with "@" or a number pad.'},"component-required-cue":{plain:"Required fields not visibly marked",impact:"People find out a field was required only when the form rejects them."},"component-submit-clarity":{plain:"No clearly labelled submit button",impact:'A button that says only "Go" or shows only an icon leaves people unsure how to finish. Some forms have no button.'},"component-table-no-headers":{plain:"A table with no header cells",impact:"A screen reader reads each cell with no column or row name, so the values mean nothing."},"component-nav-labels":{plain:"Navigation menus with no names",impact:'Screen reader users hear "navigation… navigation…" with no way to tell the main menu from the footer links.'},"component-skip-link":{plain:'No "skip to content" link',impact:"Keyboard users tab through the entire menu on every page."},"mobile-target-spacing":{plain:"Tap targets sit too close",found:e=>`${e} pair${e===1?"":"s"} of controls sit less than 8px apart at phone width. Each is big enough on its own.`,impact:"A finger that aims for one control and lands on its neighbour taps or buys the wrong thing."},"consent-blocks-reader":{plain:"The cookie banner blocks screen readers",found:()=>"The consent layer marks the whole page behind it as hidden for screen readers. The keyboard never gets into the layer itself.",impact:"Blind people using a screen reader hear nothing of the page and can't find the banner."},"mobile-sticky-coverage":{plain:"Pinned bars cover the phone screen",found:()=>"Pinned headers and banners hold more than a third of the screen at phone width.",impact:"The bars cover part of the page, and can hide whatever the keyboard has reached."},"mobile-horizontal-scroll":{plain:"The page scrolls sideways on phones",impact:"People have to swipe sideways to read each line."},"reflow-clipped-text":{plain:"Text cut off on narrow screens",impact:"On a small phone, or zoomed to 400%, the end of the text is hidden and can't be scrolled to."},"mobile-tap-target":{plain:"Tap targets too small",impact:"People miss the control and have to tap again. It is hardest with bigger fingers or shaky hands."},"text-spacing-clipped":{plain:"Text clipped at wider spacing",impact:"Many dyslexic readers widen spacing to read. Here the words disappear behind a fixed box."},"text-zoom-clipped":{plain:"Text clipped at larger sizes",impact:"People with weak eyesight enlarge the text. The boxes keep their size, so the words are cut off."},"text-zoom-horizontal-scroll":{plain:"Enlarged text scrolls sideways",impact:"The reader has to scroll sideways on every line."},"dark-consent-no-reject":{plain:"Cookie banner without a refuse option",impact:"Under GDPR, refusing has to be as easy as accepting. Consent collected this way can be invalid."},"dark-consent-asymmetry":{plain:'Cookie banner plays down "reject"',impact:"One option as a button and the other as plain text nudges people to agree. Regulators look for this."},"dark-preselected-optin":{plain:"Marketing opt-in ticked in advance",impact:"GDPR says a pre-ticked box isn't consent. People who miss it are signed up without agreeing."},"dark-confirmshaming":{plain:'"No thanks" worded to shame',impact:`Wording such as "No thanks, I don't want to save money" pressures people to accept.`},"dark-fake-scarcity":{plain:"Low-stock claims used as pressure",impact:"Regulators treat invented scarcity as a deceptive practice."},"dark-fake-urgency":{plain:"Deadlines used as pressure",impact:"Countdowns that reset on reload are a deceptive practice."},"dialog-close-unlabeled":{plain:"Close button with no label",impact:`Screen reader users hear only "button" and can't tell how to close the pop-up.`},"dialog-keyboard-trap":{plain:"Keyboard users can't leave a pop-up",impact:"Escape does not close it and Tab only cycles inside it, so a keyboard user can't get out. On a cookie banner, that happens before they have seen anything."},"dialog-no-escape":{plain:"Pop-up ignores the Escape key",impact:"People who use a keyboard press Escape first, and nothing happens. Tab still takes them out of the pop-up."},"dialog-focus-not-moved":{plain:"Keyboard stays behind an opened pop-up",impact:"Blind people using a screen reader are never told it opened. People using a keyboard must go through the whole page behind it first."},"hover-content-stays-open":{plain:"Hover panel ignores the Escape key",impact:"People who zoom in or use a screen magnifier cannot read what is under it. To uncover the text they must move the pointer or the keyboard away."},"dialog-focus-lost-on-close":{plain:"Keyboard starts over after a pop-up",impact:"People who use a keyboard instead of a mouse are sent back to the top of the page. Blind people using a screen reader are not told where they are."},"dialog-no-close":{plain:"No obvious close button",impact:"If clicking outside is the only way out, keyboard users get stuck behind it."},"dialog-missing-role":{plain:"Pop-up not announced as one",impact:"Screen readers don't announce it opened, and people tab straight off into the hidden page behind."},"dialog-missing-name":{plain:"Pop-up doesn't say what it's for",impact:`When it opens, a screen reader says only "dialog". The visitor can't tell what it is asking or why.`},"markup-validation":{plain:"Invalid HTML in the page",impact:"Each browser repairs it in its own way, so the page can work in one browser and break in another."},"motion-marquee":{plain:"Scrolling text that can't be paused",impact:"Text that moves is hard for everyone to read. For anyone with attention or balance problems it's unusable."},"motion-autoplay-media":{plain:"Media plays by itself",impact:"Nobody can stop it. It is disorienting, and it plays over the screen reader."},"motion-infinite-no-reduced-motion":{plain:"Animation ignores reduced-motion settings",impact:"Constant movement draws attention away from the content. For people with balance disorders it can bring on dizziness or nausea."},"typo-caps-letterspacing":{plain:"Capitals set without letter spacing",impact:"Without a little extra space, capitals run together and headings become hard to scan."},"typo-lowercase-letterspaced":{plain:"Extra space forced between letters",impact:"Extra space between lowercase letters breaks up the word shapes people read by."},"typo-negative-letterspacing":{plain:"Letters squeezed until they touch",impact:"Cramped letters blur into one another, especially at small sizes or for readers with low vision."},"typo-line-length-long":{plain:"Lines run too long",impact:"Past about 75 characters a line, the eye loses its place jumping back."},"typo-line-length-short":{plain:"Lines chopped too short",impact:"When almost every phrase breaks onto a new line, the text is harder to read."},"typo-justified-no-hyphens":{plain:"Justified text without hyphenation",impact:"Without hyphenation, justified text leaves uneven gaps between words."},"typo-font-size-small":{plain:"Body text set very small",impact:"Small text is hard to read on a phone, in poor light, at arm's length, or with imperfect eyesight."},"typo-typeface-count":{plain:"Too many typefaces",impact:"More than two or three typefaces makes the page look cluttered."},"typo-underline-nonlink":{plain:"Underlined text that isn't a link",impact:"Underlines read as links, so people click text that goes nowhere."},"typo-italic-body":{plain:"Whole passages in italics",impact:"Slanted letters are hard to read past a few words, more so with dyslexia or weak eyesight."},"typo-allcaps-block":{plain:"Long passages in ALL CAPITALS",impact:"Capitals remove the word shapes people read by. Reading them is slow and tiring, most of all for dyslexic readers."},"typo-thin-weight":{plain:"Body text in hairline weight",impact:"Thin strokes fade on cheap screens and in sunlight, even when contrast passes. People with weak eyesight miss them first."},"activation-stale-state":{plain:"A control announces its old state",impact:"A screen reader user hears “collapsed” while the section is open, or “off” while the switch is on."},"control-faint-boundary":{plain:"Control edges too faint",impact:"People with low vision, or reading in bright light, can't see where fields begin and end."},"keyboard-positive-tabindex-advisory":{plain:"Tab order set by number",impact:"Keyboard users jump across the page in an order that makes no sense."},"nav-name-inconsistent":{plain:"The same link under different names",impact:"People who learned one name don't find the link under the other."},"color-contrast-mobile":{plain:"Text too faint at phone width",impact:"On a phone in daylight, faint text is hard to read even with good eyesight."},"color-contrast-dark":{plain:"Text too faint in dark mode",impact:"People who use dark mode get the faint version."},"nav-order-inconsistent":{plain:"The menu changes its order",impact:"People who remember a position or a Tab count land on the wrong item on the next page. With a magnifier, the menu has to be searched again."}};
const FIXES = {"form-changes-page":["Let the field only take the answer, and add a button that acts on it.","If it has to act at once, say so in the label."],"keyboard-field-skipped":"Remove tabindex=\"-1\" from the field.","color-contrast-state":"Make the hover and focus colours as strong as the ordinary ones.","reflow-height-unreachable":["Let the panel scroll inside itself, or stop pinning it in a short window.","Put its buttons above the long text so they are what shows."],"reflow-height-pinned":["Stop pinning the top and bottom bars when the window is short.","Or let the header scroll away and come back when scrolling up."],"reflow-height-pinned-advisory":"Stop pinning the bars when the window is short.","contrast-over-image":["Put a solid or semi-transparent panel behind the text.","Or darken the picture where the text sits, or move the text off it."],"form-error-silent":["Say what is wrong next to each field, in words.","Mark the field as invalid, link the message to it, and send the keyboard to the first error."],"keyboard-mouse-only":["Make it a real button or link.","Test it by putting the mouse aside and pressing Tab through the page."],"keyboard-faint-focus":["Make the keyboard outline darker and thicker.","Check it against every background it lands on."],"timing-meta-refresh":["Take the automatic reload off the page.","If it has to refresh, give people a button and let them choose when."],"aria-prohibited-attr":["Put the wording inside the element itself, where it will be read.","Where that is not possible, use an element built to carry a label."],"aria-required-parent":"Move each part back inside the control it belongs to.","landmark-no-duplicate-main":["Keep one main content area per page.","Mark the others as ordinary sections."],"landmark-banner-is-top-level":"Move the site header out to the top level of the page.","svg-img-alt":["Write a short description for each icon that carries meaning.","Hide the purely decorative ones from screen readers instead."],"meta-viewport-large":["Remove the setting that blocks zooming.","Let the page enlarge to at least five times its normal size."],"aria-dialog-name":"Give the pop-up a name that says what it is for.","nested-interactive":["Take the inner control out.","Where both are needed, put them side by side instead of one inside the other."],"presentation-role-conflict":"Remove the marking that calls this decoration.","keyboard-no-visible-focus":["Show a clear outline on whatever the keyboard reaches.","Make it at least 2px thick, with 3:1 contrast against the colours around it.","Never take an outline away without putting a stronger one in its place."],"readability-dense-prose":["Shorten sentences to around fifteen to twenty words.","Swap technical words for everyday ones.","Break long paragraphs up.","Use headings and lists to carry the structure."],"reading-order-mismatch":["Make the page's underlying order match what people see.","Move the content itself rather than changing the tab order to compensate."],"forced-colors-focus-lost":["Test the page in Windows High Contrast mode.","Let the keyboard outline take the system's own colour rather than a fixed one."],"forced-colors-icon-lost":["Test the page in Windows High Contrast mode.","Give icon-only buttons a real border or text so they stay visible in that mode."],"keyboard-focus-order":["Ask your developer to make the tab order follow the order of the page.","The usual causes are styles that move content on screen only, and scripts that move the keyboard's place."],"keyboard-focus-trap":["Make sure Tab can always move on, and Escape always gets out.","Test it by putting the mouse aside and using the keyboard alone."],"sr-filename-alt":["Replace each filename with a sentence saying what the image shows.","Leave the description empty for purely decorative images, so screen readers skip them."],"sr-vague-link-name":['Name each link for its destination. "View pricing", not "click here".',"The visible words can stay short. Your developer can attach the fuller name invisibly, for screen readers only."],"sr-symbol-button-name":['Label each button with its action: "Close", "Next slide", "Search", "Play".',"The icon-only look can stay: the words go on invisibly, for screen readers only."],"sr-vague-button-name":['Label each button with its action: "Close", "Next slide", "Search", "Play".',"The icon-only look can stay: the words go on invisibly, for screen readers only."],"form-field-placeholder-label":["Give each field a visible label, joined to the field in the code.","Keep the placeholder as a format example, never as the only label."],"component-form-autocomplete":"Label each field with what it collects, so browsers and password managers can fill it in.","component-input-type":"Tell the page which fields hold an email address and which a phone number.","component-required-cue":["Mark required fields visibly, not only in the code.",'The word "required" next to the label is enough.'],"component-submit-clarity":'Give the form one clearly labelled button that says what it does, such as "Send enquiry".',"component-table-no-headers":["Mark the top row as header cells, and the first column too if the rows have names.","If the table only arranges the layout, mark it as not a data table."],"component-nav-labels":'Name each menu for what it holds, such as "Main menu" or "Footer links".',"component-skip-link":["Add a link at the top that jumps to the main content.","Show it when the keyboard reaches it."],"mobile-target-spacing":"Put a little space between buttons and links, so a thumb can't hit two at once.","consent-blocks-reader":["Send the keyboard into the banner when it opens, and keep it there until a choice is made.","Only then may the page behind it be hidden.","Or stop hiding the page: a banner at the bottom does not need it."],"mobile-sticky-coverage":["Shrink the bars pinned to the top and bottom on phones.","Leave most of the screen for the content."],"mobile-horizontal-scroll":["Let the content reflow to the width of the screen.","Look for a fixed width or an oversized image forcing the page wider."],"reflow-clipped-text":["Let long words wrap at the edge of the screen.","Remove fixed widths and no-wrap settings from the text."],"mobile-tap-target":"Make buttons and links at least as big as a fingertip, and give them room around the edge.","text-spacing-clipped":["Let boxes grow with the text inside them.","A fixed height is usually what cuts the words off."],"text-zoom-clipped":["Let containers grow when the reader enlarges the text.","Check the page at twice its normal text size."],"text-zoom-horizontal-scroll":"Let the page reflow when text is enlarged.","dark-consent-no-reject":"Put a refuse option on the cookie banner, as easy to find as the accept one.","dark-consent-asymmetry":"Give accept and refuse the same size and style.","dark-preselected-optin":"Leave marketing and sharing boxes unticked.","dark-confirmshaming":'Word the decline option plainly, such as "No thanks", with nothing that scolds.',"dark-fake-scarcity":["Show stock and demand figures only where they are true and current.","Take down any number that is not read from real data."],"dark-fake-urgency":["Run countdowns only where the deadline is real.","Take down any timer that resets itself when the page reloads."],"dialog-close-unlabeled":'Give the close button a name, such as "Close".',"dialog-keyboard-trap":["Let Tab cycle within the pop-up while it is open.","Let Escape close it and return to the page."],"dialog-no-escape":"Let the Escape key close the pop-up.","dialog-focus-not-moved":"When the pop-up opens, move the keyboard into it.","hover-content-stays-open":"Let the Escape key close the panel while the pointer or the keyboard stays where it is.","dialog-focus-lost-on-close":"When the pop-up closes, send the keyboard back to the button or link that opened it.","dialog-no-close":["Give every pop-up a visible close button.","Let Escape close it as well."],"dialog-missing-role":["Mark the pop-up as a dialog in the code.","Give it a name that says what it is for.","Keep the keyboard inside it while it is open.","Return the keyboard to whatever opened it when it closes."],"dialog-missing-name":"Give the pop-up a heading or name that says what it is for.","markup-validation":"Run the page through the W3C validator and clear what it reports.","motion-marquee":["Replace the scrolling ticker with text that stays still.","If it has to move, give people a way to pause it."],"motion-autoplay-media":["Stop audio and video starting on their own.","If something must play, keep it under three seconds or add a stop button."],"motion-infinite-no-reduced-motion":["Honour the setting people use to ask for less movement.","Animations should stop, or become a simple fade, when it is turned on."],"typo-caps-letterspacing":"Add a little space between letters in capitalised headings.","typo-lowercase-letterspaced":"Take the extra letter spacing off ordinary text.","typo-negative-letterspacing":"Stop squeezing the letters together.","typo-justified-no-hyphens":["Set the text ranged left rather than justified.","If it must be justified, turn hyphenation on."],"typo-typeface-count":["Settle on two typefaces, or three at most.","Use weight and size for variety instead of another typeface."],"typo-underline-nonlink":["Keep underlining for links only.","Use bold or italic where you want emphasis."],"typo-italic-body":"Set long passages upright, and keep italics for a phrase at a time.","typo-allcaps-block":["Set long passages in ordinary sentence case.","Keep capitals for short labels."],"typo-thin-weight":"Set body text in a regular weight.","aria-allowed-role":["Use the element built for the job.","Use a button element for a button and a navigation element for navigation."],"aria-allowed-attr":"Remove the settings that do not belong on this kind of element, or change it to one they fit.","aria-required-children":["Put the promised items inside: a list needs list items, a menu needs menu items.","If the content is not a list or a menu, take that marking off the container."],"landmark-unique":'Name each area for what it holds, such as "Main menu" or "Footer links".',"landmark-no-duplicate-banner":["Keep one site header, at the top level of the page.","Turn the others into ordinary containers."],"landmark-no-duplicate-contentinfo":["Keep one site footer, at the top level of the page.","Turn the others into ordinary containers."],"landmark-contentinfo-is-top-level":"Move the site footer out to the top level of the page.","skip-link":["Point the skip link at the main content, and check that target exists.","Make sure the keyboard lands there when the link is used."],"component-skip-link-dead":["Point the skip link at the main content, and check that target exists.","Make sure the keyboard lands there when the link is used."],"image-redundant-alt":"Leave the image's description empty when the text beside it already says the same thing.","color-contrast":["Darken the text, or lighten what sits behind it.","Ordinary text needs at least 4.5 to 1.","Large text, about 24px or 19px bold, needs 3 to 1."],"image-alt":["Describe what each meaningful image shows, not that it is a picture.","Leave the description empty for images that are purely decorative."],"input-image-alt":'Describe what the image button does, such as "Search", rather than what it looks like.',"link-name":["Put readable words inside every link.","For an icon link, add a label naming where it goes, not what it looks like.","Where the link already shows words, keep those exact words in the label."],"link-text-vague":['Write link text that makes sense on its own. "Read the 2026 fee changes", not "Read more".',"To keep the short version on screen, add the full wording as a label."],"label-content-name-mismatch":["Keep the words shown on the control inside its name in the code.","Start the name with those exact words, then add anything extra."],"button-name":["Give every button words that say what it does.","For an icon button, add a label describing the action.","Where the button already shows words, keep those exact words in the label."],label:["Give every field a visible label saying what goes in it.","Make sure clicking the label puts the cursor in its field."],"select-name":["Give the dropdown a visible label saying what it chooses.","Where there is no room for one, add a name for screen readers instead."],"document-title":"Give the page a title that describes it.","html-has-lang":"Tell the page which language it is written in.","html-lang-valid":"Correct the page's language setting to a real language code, such as en for English or de for German.","heading-order":"Use headings in order, without skipping a level.","page-has-heading-one":"Add one main heading near the top that states what the page is about.","empty-heading":"Put text in the heading, or remove the empty heading tag.","link-in-text-block":"Give in-text links a second visual cue besides colour, usually an underline.","meta-viewport":"Remove the setting that blocks zooming.","frame-title":'Give each embedded frame a name saying what it holds, such as "Location map".',"duplicate-id-active":"Give every control its own code name. No two may share one.",list:"Mark real lists up as lists, with each item inside the same list.",listitem:"Put every list item inside a list.","aria-required-attr":["Give the control the state it claims.","Say in the code whether it is checked or unchecked, open or closed.","A control that reports a value on a scale also has to state the value."],"aria-hidden-focus":"Either show it to screen readers, or stop the keyboard reaching it as well.",region:"Put every part of the page inside a named area: header, navigation, main content, footer.","landmark-one-main":"Mark the primary content of the page as its main area, and use only one per page.",tabindex:"Ask your developer to remove the numbers that set the tab order by hand.","scrollable-region-focusable":"Let the keyboard reach the scrolling area, so the arrow keys can scroll it.","keyboard-positive-tabindex-advisory":"Ask your developer to remove the numbers that set the tab order by hand.","nav-name-inconsistent":'Give each menu link one name, "Basket" or "Cart" but not both, and use it on every page.',"color-contrast-mobile":["Find the phone-width style that changes the text or background colour.","Check that pairing against the same rule: ordinary text needs at least 4.5 to 1."],"color-contrast-dark":["Check the dark palette's text and background colours the same way as the light ones.","Ordinary text needs at least 4.5 to 1 in both themes."],"nav-order-inconsistent":"Keep the menu's links in the same order on every page. A page can show fewer links, but the ones it shares with others should not move.","activation-stale-state":"Make each control announce its new state the moment it changes: open or closed, on or off.","control-faint-boundary":"Darken the borders on fields and buttons. They need at least 3 to 1 against what sits behind them. Your designer can usually fix them all with one change to the shared style."};
const steps = v => v == null ? [] : Array.isArray(v) ? v : [v];
// axe's own text, when no fix is written for the rule: drop its "Fix any/all of the following" lead-ins.
const axeSteps = t => String(t || "").split("\n").map(x => x.trim()).filter(x => x && !/^fix (any|all) of the following:?$/i.test(x));
const fixFor = f => { const w = steps(FIXES[f.ruleId]); return w.length ? w : axeSteps(f.suggestedFix); };
const titleFor = f => RULES[f.ruleId]?.plain || f.description;

// Screenshots arrive as base64 JPEG; only that alphabet goes into the src.
const shotSrc = b => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b) ? b : /^[A-Za-z0-9+/=]+$/.test(b) ? "data:image/jpeg;base64," + b : "";

// The chapters of the problems list, in plain words. The first that fits a finding takes it.
const TOPICS = [
  ["pressure", "Cookie banners and sales pressure", f => f.category === "dark-pattern" || /^dark-/.test(f.ruleId || "")],
  ["keyboard", "Keyboard and pop-ups", /^(keyboard-|tabindex$|skip-link|component-skip|scrollable-region|reading-order|forced-colors-focus|aria-hidden-focus|activation-|dialog-|aria-dialog|consent-)/],
  ["reading", "Text, colour and zoom", /^(color-contrast|contrast-|typo-|readability|link-in-text|mobile-|reflow-|meta-viewport|text-zoom|text-spacing)/],
  ["media", "Pictures and movement", /^(image-|svg-img|input-image|sr-filename|motion-|timing-|forced-colors-icon)/],
  ["controls", "Forms, links and buttons", /^(label$|select-name|form-|component-(form|input|required|submit)|aria-required-attr|control-faint|link-|button-name|sr-|label-content|nested-interactive|nav-)/],
  ["structure", "Page structure", /^(landmark|heading|page-has|empty-heading|region$|list$|listitem$|aria-|document-title|html-|frame-title|markup|duplicate-id|component-(table|nav)|presentation)/],
  ["other", "Other problems", /^/]
];
const topicOf = f => TOPICS.find(t => typeof t[2] === "function" ? t[2](f) : t[2].test(f.ruleId || ""))[0];
const RANK = {critical: 0, serious: 1, moderate: 2, minor: 3};

// What a picture shows when it is not simply the element.
const SHOWS = {container:"The element is hidden here until it opens.", focused:"This shows up when the keyboard reaches it.", top:"The top of a longer area.", covered:"Something lies over the element."};
const PHONE = /^(mobile-|reflow-|meta-viewport|color-contrast-mobile)/;
// Every problem gets a picture: the element, or the page it is on.
function pictureOf(x){
  if (x.elementScreenshot) return {own: true, src: shotSrc(x.elementScreenshot), box: x.elementBox, note: SHOWS[x.pictureShows], alt: `Screenshot of the element: ${x.elementSnippet || x.selector}`};
  const phone = PHONE.test(x.ruleId || "") && data.phonePreview, b = phone || data.pagePreview;
  if (!b) return null;
  const whole = x.selector === "html" || x.selector === "body", at = phone ? "The top of the page on a phone." : "The top of the page.";
  return {src: shotSrc(b), note: whole ? at : `${at} The element has no picture of its own.`, alt: phone ? "Screenshot of the page on a phone" : "Screenshot of the page"};
}

// The element's tag as written, for the label on its picture.
const tagOf = x => (/^<([a-z][\w-]*)/i.exec((x.elementSnippet || "").trim()) || [])[1];
// The notes whose marked words are in the code, in the order they come there.
const notesIn = (code, x) => (x.codeNotes || []).map(n => ({...n, at: code.indexOf(n.mark)})).filter(n => n.mark && n.at >= 0).sort((a,b) => a.at - b.at)
  .filter((n, i, all) => !i || n.at >= all[i-1].at + all[i-1].mark.length);
// The code with each faulty part marked, numbered where there is more than one.
function marked(code, notes){
  let out = "", pos = 0;
  notes.forEach((n, i) => {
    out += esc(code.slice(pos, n.at)) + `<mark>${esc(n.mark)}${notes.length > 1 ? `<sup>${i + 1}</sup>` : ""}</mark>`;
    pos = n.at + n.mark.length;
  });
  return out + esc(code.slice(pos));
}
// The label on the picture: the tag and the fault in two or three words.
// It sits over the outline, or under it where the element is at the top;
// where the picture is the element itself, it sits on the picture's top edge.
function pinOf(x, box){
  const tag = tagOf(x);
  if (!tag && !x.pin) return "";
  const text = `${tag ? `<code>&lt;${esc(tag.toLowerCase())}&gt;</code>` : ""}${x.pin ? ` ${esc(x.pin)}` : ""}`;
  const pc = n => `${(Math.max(0, Math.min(1, n)) * 100).toFixed(2)}%`;
  if (!box) return `<b class="pin flat">${text}</b>`;
  const side = box.x + box.width / 2 > .5 ? `right:${pc(1 - box.x - box.width)}` : `left:${pc(box.x)}`;
  const edge = box.y > .3 ? `bottom:calc(${pc(1 - box.y)} + 8px)` : `top:calc(${pc(box.y + box.height)} + 8px)`;
  return `<b class="pin" style="${side};${edge}">${text}</b>`;
}

function card(x){
  const [sl, sc] = SEV[x.severity] || [x.severity, "var(--min)"];
  const r = RULES[x.ruleId], code = x.elementSnippet || x.selector || "", st = fixFor(x);
  const pic = pictureOf(x), box = pic?.box, pc = n => `${(n * 100).toFixed(2)}%`;
  const notes = x.elementSnippet ? notesIn(code, x) : [];
  const said = new Set(notes.map(n => n.note)), meas = (x.measured || []).filter(m => !said.has(m));
  return `<article class="card">
    <div class="shot"><span class="sev sevc" style="background:${sc}">${esc(sl)}</span>
      ${pic?.src ? `<span class="pic">${pic.own && !box ? pinOf(x) : ""}<img loading="lazy" alt="${esc(pic.alt)}" src="${pic.src}">${box ? `<i style="left:${pc(box.x)};top:${pc(box.y)};width:${pc(box.width)};height:${pc(box.height)}"></i>${pinOf(x, box)}` : ""}</span>` : ""}
      ${pic?.note ? `<span class="cap">${esc(pic.note)}</span>` : ""}</div>
    <div class="code"><span class="sel">${esc(x.selector)}</span>
      ${code ? `<button type="button" class="copy" data-id="${esc(x.id)}" aria-label="Copy code for: ${esc(titleFor(x))}">Copy code</button>` : ""}
      <pre>${marked(code, notes)}</pre>
      ${notes.length ? `<${notes.length > 1 ? "ol" : "ul"} class="notes">${notes.map(n => `<li>${esc(n.note)}</li>`).join("")}</${notes.length > 1 ? "ol" : "ul"}>` : ""}</div>
    <h4>${esc(titleFor(x))}</h4>
    ${r?.impact ? `<p class="found">${esc(r.impact)}</p>` : ""}
    <details><summary>How to fix</summary><div class="fix">
      ${r?.plain && x.description ? `<p>${esc(x.description)}</p>` : ""}
      ${meas.length ? `<p class="lab">Measured on this element</p><ul class="meas">${meas.map(m => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}
      ${st.length ? `${meas.length ? `<p class="lab">Steps</p>` : ""}<ol>${st.map(t => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}
      <div class="tags">${x.ruleId?`<span class="tag">${esc(x.ruleId)}</span>`:""}${x.wcagCriterion && !/see rule/i.test(x.wcagCriterion)?`<span class="tag">WCAG ${esc(x.wcagCriterion)}</span>`:""}${x.helpUrl && /^https?:/.test(x.helpUrl)?`<a class="tag" href="${esc(x.helpUrl)}" target="_blank" rel="noopener">Rule help ↗</a>`:""}</div>
      <button type="button" class="askit" data-id="${esc(x.id)}">Ask how to fix this</button>
    </div></details>
  </article>`;
}

function renderFindings(){
  const f = data.findings || [];
  const counts = f.reduce((a,x) => (a[x.severity]=(a[x.severity]||0)+1, a), {});
  $("findings").hidden = !f.length;
  $("filters").innerHTML = [["all","All",f.length], ...Object.entries(SEV).map(([k,[l]]) => [k,l,counts[k]||0])]
    .filter(r => r[2] > 0).map(([k,l,n]) => `<button type="button" data-f="${k}" aria-pressed="${filter===k}"${filter===k && SEV[k] ? ` class="sevc" style="background:${SEV[k][1]}"` : ""}>${l}<sup>${n}</sup></button>`).join("");
  // The worst first, inside a chapter and between chapters.
  const shown = f.filter(x => filter === "all" || x.severity === filter).sort((a,b) => (RANK[a.severity] ?? 9) - (RANK[b.severity] ?? 9));
  const groups = TOPICS.map(([k,l]) => [k, l, shown.filter(x => topicOf(x) === k)]).filter(g => g[2].length)
    .sort((a,b) => (RANK[a[2][0].severity] ?? 9) - (RANK[b[2][0].severity] ?? 9));
  $("topics").hidden = groups.length < 2;
  $("topics").innerHTML = groups.map(([k,l,list]) => `<a href="#t-${k}">${l}<sup>${list.length}</sup></a>`).join("");
  $("grid").innerHTML = groups.map(([k,l,list]) => `<section class="topic" id="t-${k}" aria-labelledby="h-${k}">
    <h3 id="h-${k}">${l}<sup>${list.length}</sup></h3>
    <div class="grid">${fold(list.map(card), innerWidth < 760 ? 4 : 8, n => `Show all ${n} in ${l}`)}</div></section>`).join("");
}

// A picture is never drawn larger than it stays sharp at on this screen.
// Its label is then moved sideways where it would leave the card.
$("grid").addEventListener("load", e => {
  const i = e.target; if (i.tagName !== "IMG") return;
  i.style.width = `${Math.round(Math.min(i.naturalWidth / Math.min(devicePixelRatio || 1, 1.5), 420 * i.naturalWidth / i.naturalHeight))}px`;
  const pin = i.parentElement.querySelector(".pin:not(.flat)"); if (!pin) return;
  const r = pin.getBoundingClientRect(), c = i.closest(".shot").getBoundingClientRect();
  const dx = r.left < c.left + 8 ? c.left + 8 - r.left : r.right > c.right - 8 ? c.right - 8 - r.right : 0;
  if (dx) pin.style.transform = `translateX(${Math.round(dx)}px)`;
}, true);

// Copy buttons: a finding's code, or the code block the button sits on.
async function copy(btn, text){
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0";
    document.body.append(t); t.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {}
    t.remove();
    if (!ok) { $("said").textContent = "Couldn’t copy. Select the code and copy it by hand."; return; }
  }
  btn.dataset.l ||= btn.textContent;
  btn.textContent = "Copied"; $("said").textContent = "Code copied.";
  clearTimeout(btn.t); btn.t = setTimeout(() => { btn.textContent = btn.dataset.l; $("said").textContent = ""; }, 2000);
}
document.addEventListener("click", e => {
  const b = e.target.closest(".copy, .showmore"); if (!b) return;
  if (b.classList.contains("copy")) {
    const f = b.dataset.id && (data?.findings || []).find(x => x.id === b.dataset.id);
    return copy(b, f ? f.elementSnippet || f.selector || "" : b.parentElement.querySelector("pre")?.textContent || "");
  }
  const more = [...b.parentElement.querySelectorAll(":scope > [data-more]")];
  more.forEach(m => m.hidden = false);
  if (more[0]) { more[0].tabIndex = -1; more[0].focus({preventScroll: true}); }
  b.remove();
});

$("filters").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; filter = b.dataset.f; renderFindings(); $("filters").querySelector("[aria-pressed=true]")?.focus({preventScroll:true}); });
/* ---------- chat ---------- */
// The conversation in the API's own shape; ctx is a report the assistant hasn't seen yet.
let convo = [], ctx = null, chatBusy = false, ctrl = null;
const SECT = {score:"overview", protable:"overview", history:"overview", findings:"findings", handchecks:"checks", screenreader:"reader", checklist:"conformance", wcag22:"conformance"};
const isAddr = v => /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/\S*)?$/i.test(v.trim());
const smooth = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

function setBtn(){
  const b = $("go");
  if (chatBusy && ctrl) { b.disabled = false; b.textContent = "Stop"; return; }
  b.disabled = busy || chatBusy;
  b.textContent = busy ? "Scanning…" : chatBusy ? "Thinking…" : isAddr($("q").value) ? "Scan page" : "Send";
}

function addMsg(kind, html){
  const c = $("chat"); c.hidden = false; $("clear").hidden = false; $("asks").hidden = true;
  const el = document.createElement("div"); el.className = "msg " + kind; el.innerHTML = html;
  c.append(el);
  return el;
}
const note = (t, bad) => addMsg("note" + (bad ? " bad" : ""), esc(t));

function md(src){
  const inl = t => esc(t)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, a, h) => `<a href="${h}" target="_blank" rel="noopener">${a}</a>`);
  const L = src.split("\n"), out = [], item = /^\s*([-*]|\d+\.)\s+/, block = /^(```|#{1,6}\s|\s*([-*]|\d+\.)\s)/;
  let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^```/.test(l)) { const b = []; i++; while (i < L.length && !/^```/.test(L[i])) b.push(L[i++]); i++; out.push(`<div class="pre"><button type="button" class="copy">Copy code</button><pre><code>${esc(b.join("\n"))}</code></pre></div>`); continue; }
    if (/^#{1,6}\s/.test(l)) { out.push(`<h4>${inl(l.replace(/^#+\s/, ""))}</h4>`); i++; continue; }
    if (item.test(l)) {
      const tag = /^\s*\d+\./.test(l) ? "ol" : "ul", it = [];
      while (i < L.length && item.test(L[i])) it.push(`<li>${inl(L[i++].replace(item, ""))}</li>`);
      out.push(`<${tag}>${it.join("")}</${tag}>`); continue;
    }
    if (!l.trim()) { i++; continue; }
    const p = []; while (i < L.length && L[i].trim() && !block.test(L[i])) p.push(L[i++]);
    out.push(`<p>${inl(p.join(" "))}</p>`);
  }
  return out.join("");
}

// What the assistant is told about a report.
const summary = d => ({
  kind: "page report", url: d.url, scannedAt: d.scannedAt, score: `${d.score} out of 100`,
  issuesBySeverity: d.summary,
  findings: (d.findings || []).slice(0, 40).map(f => ({severity: f.severity, category: f.category, title: titleFor(f), found: f.description, rule: f.ruleId, criterion: f.wcagCriterion, element: f.selector, measured: (f.measured || []).join(" ").slice(0, 300) || undefined, inTheMarkup: (f.codeNotes || []).map(n => `${n.mark.slice(0, 80)}: ${n.note}`).join(" ").slice(0, 300) || undefined, whatToDo: fixFor(f).join(" ").slice(0, 400)})),
  checksToDoByHand: (d.manualChecks || []).map(m => m.title),
  conformance: d.conformance && {standard: d.conformance.standard, failed: d.conformance.failed, needsReview: d.conformance.needsReview,
    failing: (d.conformance.criteria || []).filter(c => c.status === "failed").map(c => `${c.id} ${c.name}`)}
});

// The chat takes at most 4,000 characters in one text part, so a scan the
// person ran themselves is passed along as this short brief.
function brief(d){
  const s = d.summary || {};
  let t = `For context, I scanned ${d.url}. Score ${d.score} out of 100: ${s.critical ?? 0} critical, ${s.serious ?? 0} serious, ${s.moderate ?? 0} moderate, ${s.minor ?? 0} minor. Findings:`;
  for (const f of d.findings || []) {
    const line = `\n- ${f.severity}: ${titleFor(f)} (rule ${f.ruleId}) at ${String(f.selector || "").slice(0, 80)}`;
    if (t.length + line.length > 3800) { t += "\n- and more"; break; }
    t += line;
  }
  return t;
}

async function stream(messages, onDelta, onSearch){
  ctrl = new AbortController(); setBtn();
  let res;
  try { res = await fetch(`${API}/api/chat`, {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({messages, language:"en"}), signal: ctrl.signal}); }
  catch (e) { if (e.name === "AbortError") throw e; throw new Error("Couldn’t reach the assistant. Try sending that again."); }
  if (!res.ok || !res.body) throw new Error(
    res.status === 413 ? "This conversation is too long. Clear the chat and ask again." :
    res.status === 404 || res.status === 503 ? "The assistant isn’t available right now. Paste an address and the scan still runs." :
    "The assistant couldn’t answer that. Ask again.");
  const rd = res.body.getReader(), dec = new TextDecoder();
  let buf = "", out = null;
  for (;;) {
    const {value, done} = await rd.read();
    if (done) break;
    buf += dec.decode(value, {stream: true});
    let i;
    while ((i = buf.indexOf("\n\n")) !== -1) {
      const blk = buf.slice(0, i); buf = buf.slice(i + 2);
      const ev = /^event: (.+)$/m.exec(blk)?.[1], dt = /^data: (.+)$/m.exec(blk)?.[1];
      if (!ev || !dt) continue;
      const g = JSON.parse(dt);
      if (ev === "delta") onDelta(g.text || "");
      else if (ev === "searching") onSearch(typeof g.query === "string" ? g.query : "");
      else if (ev === "done") out = {content: g.stopReason === "refusal" ? [{type:"text", text:"I can’t help with that one. Ask me something else, or name a site to check."}] : g.content || [], scan: g.scan, show: g.show || []};
      else if (ev === "error") throw new Error("The assistant stopped responding. Try sending that again.");
    }
  }
  ctrl = null;
  if (!out) throw new Error("The assistant stopped responding. Try sending that again.");
  return out;
}

async function ask(text){
  addMsg("me", esc(text));
  const base = convo.length;
  const sent = ctx;
  convo.push({role:"user", content: ctx ? [{type:"text", text: ctx}, {type:"text", text: text.slice(0, 3900)}] : text.slice(0, 3900)});
  ctx = null; chatBusy = true; setBtn();
  try {
    for (let hop = 0; hop < 4; hop++) {
      const el = addMsg("bot wait", `<span class="who">Thinking</span>`);
      let txt = "";
      const r = await stream(convo,
        d => { txt += d; el.className = "msg bot"; el.innerHTML = md(txt); },
        q => { if (!txt) el.innerHTML = `<span class="who">Searching the web${q ? ` for “${esc(q)}”` : ""}</span>`; });
      const said = r.content.filter(b => b.type === "text").map(b => b.text).join("");
      if (said.trim()) { el.className = "msg bot"; el.innerHTML = md(said); } else el.remove();
      convo.push({role:"assistant", content: r.content});

      const results = [], answered = new Set();
      for (const sh of r.show) {
        const id = SECT[sh.section], ok = !!(id && data && !$(id).hidden);
        if (ok) $(id).scrollIntoView({behavior: smooth()});
        results.push({type:"tool_result", tool_use_id: sh.toolUseId, content: ok ? "Shown on the page." : "This report has no such section.", ...(ok ? {} : {is_error: true})});
        answered.add(sh.toolUseId);
      }
      if (r.scan) {
        const u = normalise(r.scan.url);
        note(`Scanning ${u ? new URL(u).host : r.scan.url}…`);
        ctrl = null; setBtn();
        const rep = u ? await scan(u, !!r.scan.aiReview, false) : null;
        if (rep) note(`Scanned ${new URL(rep.url).host}: score ${rep.score}, ${plural(rep.summary?.total ?? 0, "problem")}. The report is below.`);
        else note(lastErr || "The scan did not complete.", true);
        results.push({type:"tool_result", tool_use_id: r.scan.toolUseId,
          content: rep ? JSON.stringify(summary(rep)) : `The scan did not complete: ${lastErr || "the address could not be read."}`, ...(rep ? {} : {is_error: true})});
        answered.add(r.scan.toolUseId);
      }
      for (const b of r.content) if (b.type === "tool_use" && !answered.has(b.id))
        results.push({type:"tool_result", tool_use_id: b.id, is_error: true, content: "The checker couldn't act on this call."});
      if (!results.length) break;
      convo.push({role:"user", content: results});
    }
  } catch (e) {
    convo.length = base;   // drop the unfinished turn so the next question starts clean
    if (sent && ctx == null) ctx = sent;
    $("chat").querySelectorAll(".msg.wait").forEach(m => m.remove());
    note(e.name === "AbortError" ? "Stopped." : e.message, e.name !== "AbortError");
  } finally {
    chatBusy = false; ctrl = null; setBtn();
  }
}

$("f").addEventListener("submit", async e => {
  e.preventDefault();
  if (chatBusy && ctrl) { ctrl.abort(); return; }
  if (busy || chatBusy) return;
  const v = $("q").value.trim();
  if (!v) { $("err").textContent = "Enter a website address, or ask a question."; $("err").hidden = false; $("q").focus(); return; }
  $("err").hidden = true; $("q").value = ""; setBtn();
  if (isAddr(v)) {
    const u = normalise(v);
    addMsg("me", esc(v));
    const rep = await scan(u);
    if (rep) { ctx = brief(rep); note(`Scanned ${new URL(rep.url).host}: score ${rep.score}, ${plural(rep.summary?.total ?? 0, "problem")}. Ask me anything about it.`); }
    else note(lastErr, true);
  } else ask(v);
});
$("q").addEventListener("input", setBtn);
$("grid").addEventListener("click", e => {
  const b = e.target.closest(".askit"); if (!b || busy || chatBusy) return;
  const f = (data?.findings || []).find(x => x.id === b.dataset.id); if (!f) return;
  $("top").scrollIntoView({behavior: smooth()});
  ask(`How do I fix this on ${new URL(data.url).host}? Problem: ${titleFor(f)}. ${f.description}\nRule: ${f.ruleId}${f.wcagCriterion && !/see rule/i.test(f.wcagCriterion) ? `, WCAG ${f.wcagCriterion}` : ""}\nElement (${f.selector}):\n${(f.elementSnippet || "").slice(0, 800)}${f.measured?.length ? `\nMeasured: ${f.measured.join(" ").slice(0, 400)}` : ""}${f.codeNotes?.length ? `\nIn the markup: ${f.codeNotes.map(n => `${n.mark.slice(0, 80)}: ${n.note}`).join(" ").slice(0, 400)}` : ""}\nShow me the corrected code for this element.`);
});
$("asks").addEventListener("click", e => { const b = e.target.closest("button"); if (!b || busy || chatBusy) return; ask(b.textContent.trim()); });
$("clear").addEventListener("click", () => {
  if (chatBusy) return;
  convo = []; ctx = data ? brief(data) : null;
  $("chat").innerHTML = ""; $("chat").hidden = true; $("clear").hidden = true; $("asks").hidden = false;
  $("q").focus();
});
document.querySelector(".try").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; $("q").value = b.dataset.u; $("f").requestSubmit(); });
$("again").addEventListener("click", () => setTimeout(() => $("q").focus(), 300));
}
