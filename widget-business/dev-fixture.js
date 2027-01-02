// Dev-harness fixture. Loaded by index.html (dev server only — the library
// build never sees this file). Does nothing unless the page is opened with
// ?fixture in the URL, in which case it:
//   - stubs window.fetch for /api/scan and /api/audit with canned reports,
//     so every view and state of the widget can be rendered and audited
//     without a running backend;
//   - loads axe-core (copy backend/node_modules/axe-core/axe.min.js to
//     ./axe.dev.js — gitignored) so the rendered widget can be scanned with
//     the same engine the product itself uses.
//
// Special URLs: scan anything containing "error" for the error state, or
// "blocked" for the bot-wall state.
//
// ?fixture on its own stops at the form. To render a state that only exists
// after a submit, name it — ?fixture=report, ?fixture=error, ?fixture=blocked,
// with &audience=professional and &scope=site to pick the report variant, and
// &at=score (or &at=<element-id>) to park that section at the top of the
// viewport once it exists. See the auto-run block at the foot of this file.
(function () {
  if (!location.search.includes("fixture")) return;

  var axeScript = document.createElement("script");
  axeScript.src = "/axe.dev.js";
  document.head.appendChild(axeScript);

  // A drawn placeholder, not a real capture. The first version was a 1x1
  // grey pixel, which rendered as a blank white box — next to copy like
  // "written from the actual image" that read as the product failing, and it
  // was reported as exactly that. A fixture's fake data has to look fake on
  // purpose: this one is a grey card that says SAMPLE across it.
  function sampleShot(label) {
    var c = document.createElement("canvas");
    c.width = 480; c.height = 160;
    var g = c.getContext("2d");
    g.fillStyle = "#e8e8e8"; g.fillRect(0, 0, 480, 160);
    g.fillStyle = "#c6c6c6"; g.fillRect(0, 0, 480, 28);
    for (var y = 48; y < 150; y += 22) {
      g.fillStyle = "#cfcfcf";
      g.fillRect(16, y, 300 + ((y * 7) % 120), 10);
    }
    g.fillStyle = "#8d8d8d";
    g.font = "bold 28px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText(label || "SAMPLE", 240, 100);
    return c.toDataURL("image/jpeg", 0.7).split(",")[1];
  }
  var TINY_JPEG = sampleShot("SAMPLE");

  function finding(over) {
    return Object.assign(
      {
        id: Math.random().toString(36).slice(2),
        source: "automated",
        severity: "moderate",
        category: "accessibility",
        selector: "body > main > p",
        description: "Example finding",
        suggestedFix: "Fix it like `this`.",
        ruleId: "color-contrast",
        wcagCriterion: "1.4.3",
        wcagLevel: "AA",
        helpUrl: "https://dequeuniversity.com/rules/axe/4.10/color-contrast",
      },
      over
    );
  }

  function makeReport(url) {
    var findings = [
      // The consent-banner screen-reader check, in its flag state: the
      // booking.com shape the 18 Aug 2026 EU sweep measured.
      finding({
        id: "f0-consent",
        severity: "critical",
        ruleId: "consent-blocks-reader",
        wcagCriterion: "4.1.2",
        wcagLevel: "A",
        selector: "#consent-layer",
        elementSnippet: '<div id="consent-layer" class="cookie-banner">',
        description:
          "While the cookie banner is up, 97% of the page's text is marked hidden for assistive technology, and keyboard focus never lands inside the banner.",
        suggestedFix:
          "Move focus into the banner when it opens and keep it there until a choice is made — or stop hiding the page behind it.",
        helpUrl: "https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/",
      }),
      finding({
        id: "f1",
        severity: "serious",
        selector: ".hero > a.cta",
        elementSnippet: '<a href="/pricing" class="cta">See pricing</a>',
        description: "Text has a contrast of 2.9:1, below the 4.5:1 minimum.",
        suggestedFix: "Darken the text colour until it reaches 4.5:1.",
        elementScreenshot: TINY_JPEG,
        elementBox: { x: 0.12, y: 0.34, width: 0.5, height: 0.3 },
        suggestedColour: { from: "#8a9bb0", to: "#4a617f", background: "#ffffff", ratio: 4.6, required: 4.5 },
        measured: [
          "Contrast 2.9:1. This text needs 4.5:1.",
          "Text colour #8a9bb0 on background #ffffff.",
          "Text size 12pt (16px), weight normal.",
        ],
        codeNotes: [{ mark: "See pricing", note: "Contrast 2.9:1. This text needs 4.5:1." }],
        pin: "contrast 2.9:1",
        ageNote: "Contrast this faint sits below what reduced contrast sensitivity, a common change past sixty, can reliably resolve.",
      }),
      finding({
        id: "f2",
        severity: "serious",
        selector: "footer .legal",
        elementSnippet: '<span class="legal">All rights reserved</span>',
        description: "Text has a contrast of 3.2:1, below the 4.5:1 minimum.",
        suggestedFix: "Darken the text colour until it reaches 4.5:1.",
        // A picture a fallback took: the part of the page the element is
        // folded into, with the line under it saying so.
        elementScreenshot: TINY_JPEG,
        pictureShows: "container",
      }),
      finding({
        id: "f3",
        severity: "serious",
        selector: "nav .muted",
        elementSnippet: '<a href="/about" class="muted">About</a>',
        description: "Text has a contrast of 4.1:1, below the 4.5:1 minimum.",
        suggestedFix: "Darken the text colour until it reaches 4.5:1.",
      }),
      finding({
        id: "f4",
        severity: "critical",
        ruleId: "image-alt",
        wcagCriterion: "1.1.1",
        wcagLevel: "A",
        selector: ".gallery img:nth-child(1)",
        elementSnippet: '<img src="/bike.jpg">',
        description: "Image has no alt attribute.",
        suggestedFix: "Describe the image in an alt attribute.",
        elementScreenshot: TINY_JPEG,
        elementBox: { x: 0.04, y: 0.18, width: 0.9, height: 0.7 },
        suggestedAltText: "A red bicycle leaning against a brick wall",
        measured: ["Element does not have an alt attribute.", "aria-label attribute does not exist or is empty."],
        codeNotes: [
          {
            mark: '<img src="/bike.jpg">',
            note: "No alt, aria-label, aria-labelledby or title here, so the image has no text alternative.",
          },
        ],
        pin: "no alt",
        // An AI card about this same image, folded in on the server.
        aiSupport: "Gallery photo is announced only as 'image'. A screen reader user hears nothing about the bicycle the section is selling.",
        helpUrl: "https://dequeuniversity.com/rules/axe/4.10/image-alt",
      }),
      finding({
        id: "f5",
        severity: "critical",
        ruleId: "image-alt",
        wcagCriterion: "1.1.1",
        wcagLevel: "A",
        selector: ".gallery img:nth-child(2)",
        elementSnippet: '<img src="/divider.png">',
        description: "Image has no alt attribute.",
        suggestedFix: "Describe the image in an alt attribute.",
        suggestedAltText: "",
      }),
      finding({
        id: "f6",
        severity: "minor",
        ruleId: "link-name-vague",
        wcagCriterion: "2.4.4",
        wcagLevel: "A",
        selector: ".news a.more",
        elementSnippet: '<a href="/posts/spring-opening" class="more">Read more</a>',
        description: "Link text says nothing about where it goes.",
        suggestedFix: "Name the destination in the link text.",
        // The AI fix (backend aiReview/suggestCodeFix.ts), as the scan
        // returns it when the AI review ran.
        suggestedCode: {
          before: '<a href="/posts/spring-opening" class="more">Read more</a>',
          after: '<a href="/posts/spring-opening" class="more">Read more about the spring opening</a>',
          note: "The link now names its destination, taken from its address. Check the wording matches the post.",
          model: "fixture",
        },
      }),
      finding({
        id: "f7",
        source: "ai-review",
        severity: "moderate",
        category: "design-clarity",
        ruleId: undefined,
        wcagCriterion: "N/A",
        wcagLevel: undefined,
        selector: "main p",
        title: "Body text is set very small",
        description: "Paragraph text across the page is around 12px, which many readers will struggle with.",
        suggestedFix: "Raise body text to at least 16px.",
        confidence: "high",
        helpUrl: undefined,
      }),
      // Two more notes so the kind filter has something to filter. One note
      // produced one pill, which cannot show that pressing it excludes
      // anything — the state looked right and proved nothing.
      finding({
        id: "f7b",
        source: "ai-review",
        severity: "minor",
        category: "design-clarity",
        ruleId: undefined,
        wcagCriterion: "N/A",
        wcagLevel: undefined,
        selector: ".cookie-bar",
        title: "Pinned bars cover the phone screen",
        description:
          "A cookie bar and a header are both fixed to the viewport, leaving little of the page visible on a phone.",
        suggestedFix: "Let one of the two scroll away with the page.",
        confidence: "medium",
        helpUrl: undefined,
      }),
      finding({
        id: "f7c",
        source: "ai-review",
        severity: "minor",
        category: "design-clarity",
        ruleId: undefined,
        wcagCriterion: "N/A",
        wcagLevel: undefined,
        selector: ".teaser__kicker",
        title: "Buttons look the same as plain sentences",
        description:
          "Several controls carry no border, fill or underline, so nothing marks them as things you can press.",
        suggestedFix: "Give every control a visible boundary.",
        confidence: "medium",
        helpUrl: undefined,
      }),
      finding({
        id: "f8",
        severity: "moderate",
        category: "dark-pattern",
        ruleId: "countdown-pressure",
        wcagCriterion: "N/A",
        wcagLevel: undefined,
        selector: ".offer .countdown",
        title: "A countdown pressures the visitor",
        description: "A ticking countdown implies the offer expires, and it resets on reload.",
        suggestedFix: "Remove the countdown or make it truthful.",
        helpUrl: undefined,
      }),
      finding({
        // The keyboard probe's own rule id, so the row carries the
        // "Keyboard test" mark as a scanned page's would.
        id: "f9",
        severity: "serious",
        ruleId: "keyboard-no-visible-focus",
        wcagCriterion: "2.4.7",
        wcagLevel: "AA",
        selector: ".menu button",
        elementSnippet: '<button class="menu-toggle" aria-label="Menu"></button>',
        description: "Keyboard focus is invisible on this control.",
        suggestedFix: "Restore the focus outline, or draw your own of at least 2px.",
      }),
    ];
    // &banner=off: the report with no blocking cookie banner, so the
    // report's own lead ("Start here … Fix these first.") shows instead of
    // the banner's stop-press, which outranks it.
    if (new URLSearchParams(location.search).get("banner") === "off") {
      findings = findings.filter(function (f) { return f.ruleId !== "consent-blocks-reader"; });
    }

    var srLines = [];
    var kinds = ["landmark", "heading", "link", "button", "image", "field", "list", "text"];
    for (var i = 0; i < 16; i++) {
      srLines.push({
        text:
          i === 3
            ? "button, unlabelled"
            : i === 7
              ? "link, Read more"
              : i === 12
                ? "image, bike dot jpg"
                : "Announcement " + (i + 1) + " of the page content",
        kind: kinds[i % kinds.length],
        selector: "sel-" + i,
        issue:
          i === 3
            ? "A button with no name. The listener hears only 'button'."
            : i === 7
              ? "Nine links on this page all announce 'Read more'."
              : i === 12
                ? "The file name is read out in place of a description."
                : undefined,
      });
    }

    function crit(id, name, level, status, plain, failing, count) {
      return {
        id: id,
        name: name,
        level: level,
        coverage: status === "needs-review" ? "manual" : "automated",
        plain: plain,
        failing: failing,
        status: status,
        findingCount: count,
      };
    }

    var conformance = {
      standard: "WCAG 2.1 AA",
      failed: 2,
      noIssuesFound: 25,
      needsReview: 22,
      notMeasured: 1,
      total: 50,
      failedByLevel: { A: 1, AA: 1 },
      criteria: [
        crit("1.1.1", "Non-text Content", "A", "failed", "Do images have descriptions?", "Two images have no description at all.", 2),
        crit("1.4.3", "Contrast (Minimum)", "AA", "failed", "Can the text be read against its background?", "Three places are too pale to read.", 3),
        crit("2.1.1", "Keyboard", "A", "no-issues-found", "Does everything work with a keyboard?", "", 0),
        crit("2.4.7", "Focus Visible", "AA", "no-issues-found", "Can you see where the keyboard is?", "", 0),
        crit("1.2.2", "Captions (Prerecorded)", "A", "needs-review", "Do videos have captions?", "", 0),
        // The check-fell-over state. Real reports carry which check broke;
        // the fixture names one so the row renders the way production would.
        Object.assign(
          crit("1.4.10", "Reflow", "AA", "not-measured", "Does the page work at phone width without sideways scrolling?", "", 0),
          { notMeasured: ["phone layout"] }
        ),
        crit("3.1.5", "Reading Level", "AAA", "needs-review", "Is the wording plain enough?", "", 0),
      ],
    };

    var isPdf = url.includes("pdf");
    return {
      url: url,
      scannedAt: new Date().toISOString(),
      // &score=N picks the score, to see the poster in each band.
      score: Number(new URLSearchParams(location.search).get("score")) || 62,
      summary: { critical: 2, serious: 4, moderate: 2, minor: 1, total: 9 },
      categorySummary: { accessibility: 7, designClarity: 3, darkPattern: 1 },
      findings: findings,
      screenReaderScript: { lines: srLines, truncated: true },
      conformance: conformance,
      wcag22: {
        standard: "WCAG 2.2",
        expectedFrom: "early 2027",
        alreadyFailing: 1,
        needsReview: 4,
        total: 6,
        parsingNoLongerCounts: true,
        criteria: [
          {
            id: "2.4.11",
            name: "Focus Not Obscured (Minimum)",
            level: "AA",
            coverage: "automated",
            plain: "Does the sticky header cover what you tabbed to?",
            failing: "The sticky header covers focused links beneath it.",
            status: "already-failing",
            findingCount: 2,
          },
          { id: "2.5.7", name: "Dragging Movements", level: "AA", coverage: "manual", plain: "Can every drag be done another way?", failing: "", whyManual: "Only a person can try the drag.", status: "needs-review", findingCount: 0 },
          // The check-fell-over state, renderable without a broken backend:
          // an "automated" 2.2 criterion whose evidence pass died this scan.
          { id: "2.5.8", name: "Target Size (Minimum)", level: "AA", coverage: "automated", plain: "Are tap targets big enough?", failing: "Some things you tap are under 24 pixels and packed close together.", status: "not-measured", findingCount: 0 },
          { id: "3.2.6", name: "Consistent Help", level: "A", coverage: "manual", plain: "Is help in the same place on every page?", failing: "", status: "needs-review", findingCount: 0 },
          { id: "3.3.7", name: "Redundant Entry", level: "A", coverage: "manual", plain: "Does a form ask for the same thing twice?", failing: "", status: "needs-review", findingCount: 0 },
          { id: "3.3.8", name: "Accessible Authentication", level: "AA", coverage: "manual", plain: "Can you sign in without solving a puzzle?", failing: "", status: "needs-review", findingCount: 0 },
        ],
      },
      undecidedChecks: [
        { ruleId: "color-contrast", count: 12, help: "Contrast could not be measured over an image background.", helpUrl: "https://dequeuniversity.com/rules/axe/4.10/color-contrast" },
        { ruleId: "consent-layer-unheralded", count: 1, help: "The cookie layer has no dialog role, no name, and keyboard focus never reaches it.", helpUrl: "https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/" },
        { ruleId: "media-video-captions", count: 3, help: "Video with no captions track", helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/captions-prerecorded.html" },
        { ruleId: "media-embedded-player", count: 2, help: "Video embedded from another site", helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/captions-prerecorded.html" },
        { ruleId: "interaction-key-shortcuts", count: 1, help: "The page listens for key presses everywhere", helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/character-key-shortcuts.html" },
        { ruleId: "interaction-acts-on-change", count: 2, help: "Controls that may act as soon as you set them", helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/on-input.html" },
        { ruleId: "interaction-pointer-cancellation", count: 4, help: "Controls that act the moment they are pressed", helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/pointer-cancellation.html" },
        { ruleId: "media-audio-transcript", count: 1, help: "Audio with no transcript we can see", helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/audio-only-and-video-only-prerecorded.html" },
        // The page's linked documents, with the sentences the server writes
        // (services/documents/linkedDocuments.ts). The widget words these
        // rows itself by ruleId; `help` is what the assistant's digest reads.
        { ruleId: "pdf-linked-not-checked", count: 7, help: "This page links to 9 PDF documents. The scan opened 2 and did not open 7: 7 come after the first 2, which is all a page scan opens.", helpUrl: "https://www.w3.org/WAI/WCAG21/Techniques/#pdf" },
        { ruleId: "pdf-linked-faults", count: 2, help: "The scan opened 2 linked PDF documents and 2 have faults: no tags (1), no title (1), no language set (1). They are the document's faults and are not in this page's score.", helpUrl: "https://www.w3.org/WAI/WCAG21/Techniques/#pdf" },
        { ruleId: "office-linked-not-checked", count: 1, help: "This page links to 1 Word, Excel or PowerPoint file. The scan counts these and does not open them." },
      ],
      // The checks to do by hand, as the server's builder writes them for a
      // shop page with a form, images, a video, a dialog, a menu and a
      // carousel (backend/src/services/manualChecks/). Generated from that
      // builder, not typed: regenerate it when the builder's words change.
      manualChecks: [{"id": "keyboard-order", "title": "Tab through the page in order", "criteria": [{"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "2.4.3", "name": "Focus Order", "level": "A"}, {"id": "2.1.2", "name": "No Keyboard Trap", "level": "A"}, {"id": "2.4.1", "name": "Bypass Blocks", "level": "A"}], "found": "The scan pressed Tab through this page and recorded 12 stops. It found a skip link, \"Skip to content\".", "why": "The scan compares the Tab order with the order of the code. It cannot tell whether that order makes sense to a reader.", "needs": "You need to use a keyboard. In Safari, first turn on Press Tab to highlight each item on a webpage, in Settings under Advanced.", "targets": [{"selector": "a.skip", "label": "stop 1, \"Skip to content\""}, {"selector": "header > a.logo", "label": "stop 2, \"Example Shop home\""}, {"selector": "button.menu-toggle", "label": "stop 3, \"Menu\""}, {"selector": "#q", "label": "stop 4, \"Search the shop\""}, {"selector": "#hero a.cta", "label": "stop 5, a link"}], "targetCount": 12, "steps": ["Open https://example.com/, click the address bar and put the mouse away.", "Press Tab once. The focus should be on the skip link \"Skip to content\". Press Enter, then Tab: the focus should now be in the main content.", "Keep pressing Tab to the end of the page. Each stop should be the next thing you would read.", "Press Enter or the Space bar on each control. It should work as it does with a click.", "Hold Shift and press Tab a few times. The focus should go back through the same stops.", "Count your stops. The scan recorded 12; the first five are in the list."], "pass": "Tab reaches every control you can click in the order the page reads, and never stops moving.", "fail": "The focus jumps about the page, skips a control that works with a mouse, stops moving, or goes back by different stops with Shift and Tab."}, {"id": "focus-visible", "title": "See where the focus is at each stop", "criteria": [{"id": "2.4.7", "name": "Focus Visible", "level": "AA"}, {"id": "2.4.11", "name": "Focus Not Obscured (Minimum)", "level": "AA", "newIn22": true}], "found": "The scan measured the colours of the focus indicator at each of the 12 stops it recorded.", "why": "An outline that measures enough contrast can still be hard to see on a photo, or be covered by a bar that stays fixed to the window.", "needs": "You need to use a keyboard.", "targets": [], "targetCount": 0, "steps": ["Tab through the page again and look only for the outline or highlight.", "At each stop, find the control that has the focus within a second, without searching.", "Watch the stops near the top and the foot of the window. A fixed header or footer, a cookie banner or a chat button must not cover the control that has the focus.", "If the page has a dark theme, switch to it and repeat the first two steps."], "pass": "At every stop an outline or highlight shows which control has the focus, and nothing fixed to the window covers it.", "fail": "At any stop you cannot tell where the focus is, or the control that has it is under a fixed header, footer, banner or chat button."}, {"id": "dialog-keyboard", "title": "Open and close each dialog by keyboard", "criteria": [{"id": "2.1.2", "name": "No Keyboard Trap", "level": "A"}, {"id": "2.4.3", "name": "Focus Order", "level": "A"}, {"id": "2.1.1", "name": "Keyboard", "level": "A"}], "found": "The scan found 1 control that opens a dialog and 1 dialog in the page's code. A dialog that opens on a click was not opened.", "why": "The scan opened no dialog on this page, so where the focus goes when one opens and closes is not measured.", "needs": "You need to use a keyboard.", "targets": [{"selector": "button.newsletter-open", "label": "the control \"Get the newsletter\""}, {"selector": "#newsletter-dialog", "label": "dialog 1", "detail": "Closed when the page loaded."}], "targetCount": 2, "steps": ["Press Tab until the focus is on the control \"Get the newsletter\", then press Enter.", "Press Tab once. The focus should be inside the dialog.", "Keep pressing Tab through every control in the dialog. The focus should stay inside and come round to the first control.", "Press Escape. The dialog should close.", "Press Tab once more. The focus should move on from the control that opened the dialog, not from the top of the page.", "Open the dialog again and close it with its own close button. The focus should return the same way.", "Repeat for each control and dialog in the list."], "pass": "The focus moves into the dialog when it opens and stays inside while it is open. Escape closes it, and the focus returns to the control that opened it.", "fail": "The focus stays behind when the dialog opens, Tab reaches the page behind it, Escape does nothing, or after closing the focus is at the top of the page."}, {"id": "widget-menu", "title": "Open each menu by keyboard", "criteria": [{"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "4.1.2", "name": "Name, Role, Value", "level": "A"}, {"id": "1.4.13", "name": "Content on Hover or Focus", "level": "AA"}], "found": "The scan found 1 control that opens a menu on this page.", "why": "The scan does not try to reach every item in an opened menu.", "needs": "You need a keyboard, then a mouse for the last step.", "targets": [{"selector": "button.menu-toggle", "label": "the menu control \"Menu\""}], "targetCount": 1, "steps": ["Press Tab until the focus is on the menu control \"Menu\", then press Enter or the Space bar. The menu should open.", "Move through its items with Tab or the arrow keys. Every item should take the focus in turn.", "Press Escape. The menu should close and the focus return to its control.", "Narrow the window to the width of a phone. If a menu button appears, repeat the steps with it.", "Move the mouse pointer from the menu control onto the open menu. It should stay open."], "pass": "Each menu opens and closes from the keyboard, and every item in it is reached. It stays open while the pointer is on it.", "fail": "A menu opens only on mouse hover, an item is skipped by Tab and the arrow keys, Escape does not close it, or it closes before the pointer reaches it."}, {"id": "widget-carousel", "title": "Pause and step through each carousel", "criteria": [{"id": "2.2.2", "name": "Pause, Stop, Hide", "level": "A"}, {"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "2.5.1", "name": "Pointer Gestures", "level": "A"}], "found": "The scan found 1 carousel on this page.", "why": "The scan does not wait to see whether a carousel moves by itself, and it does not swipe.", "needs": "You need a keyboard, and a touch screen or a mouse for the last step.", "targets": [{"selector": "#new > .swiper", "label": "the carousel \"New this month\""}], "targetCount": 1, "steps": ["Find the carousel \"New this month\" and watch it for ten seconds without touching anything.", "If it moves by itself, look for a pause button and press it. The movement should stop and stay stopped.", "Press Tab until the focus is on its next and previous buttons, and press Enter on each. The slide should change.", "Keep pressing Tab through the carousel. The focus should never go to a link on a slide that is off screen.", "Each slide should be reachable with a button. A swipe or a drag must not be the only way."], "pass": "A carousel that moves by itself can be paused, and every slide is reached with buttons from the keyboard. Slides off screen take no focus.", "fail": "It moves for more than five seconds with no pause, it starts again after being paused, slides change only on a swipe, or the focus goes to a slide that is off screen."}, {"id": "widget-disclosure", "title": "Open each folded section by keyboard", "criteria": [{"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "4.1.2", "name": "Name, Role, Value", "level": "A"}, {"id": "2.4.3", "name": "Focus Order", "level": "A"}], "found": "The scan found 2 controls that show or hide a section on this page. It pressed 2 and compared the state each one reports with what happened.", "why": "The scan does not check that the opened section is the next thing Tab reaches.", "needs": "You need to use a keyboard.", "targets": [{"selector": "#faq > details:nth-of-type(1) > summary", "label": "the control \"How long is delivery\""}, {"selector": "#faq > details:nth-of-type(2) > summary", "label": "the control \"Can I return a kettle\""}], "targetCount": 2, "steps": ["Press Tab until the focus is on the control \"How long is delivery\", then press Enter. Its section should open.", "Press Tab. The focus should go into the section that opened, before anything further down the page.", "Go back to the control with Shift and Tab and press Enter. The section should close.", "Repeat for each control in the list."], "pass": "Each section opens and closes with Enter or the Space bar, and its content comes next in the Tab order.", "fail": "A section opens only with a click, or the focus skips the opened content and goes on down the page."}, {"id": "form-labels", "title": "Read each form label against its field", "criteria": [{"id": "3.3.2", "name": "Labels or Instructions", "level": "A"}, {"id": "2.4.6", "name": "Headings and Labels", "level": "AA"}, {"id": "2.5.3", "name": "Label in Name", "level": "A"}], "found": "The scan found 2 forms with 5 visible fields and checked each for a label in the code.", "why": "A label in the code can still describe the wrong field or leave out the format.", "needs": "You need a mouse and a few minutes for each form.", "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}, {"selector": "header form.search", "label": "the form with the field \"Search the shop\"", "detail": "Fields: Search the shop."}], "targetCount": 2, "steps": ["In the form \"Write to us\", read the label of each field: \"Your name\", \"Email address\", \"Country\" and \"Message\".", "Each label should say what to type and stay on screen while you type. Grey text that disappears is not a label.", "Click each label. The cursor should move into its field.", "2 fields are required. Each should say so in words, or with a symbol the form explains.", "Repeat for each form in the list."], "pass": "Each field has a visible label that says what goes in it and whether it is required. Each format is written out.", "fail": "A field has only grey text inside it or the label of a different field, or a format is stated nowhere."}, {"id": "form-errors", "title": "Send each form with wrong answers", "criteria": [{"id": "3.3.1", "name": "Error Identification", "level": "A"}, {"id": "3.3.3", "name": "Error Suggestion", "level": "AA"}, {"id": "4.1.3", "name": "Status Messages", "level": "AA"}], "found": "The scan sent 1 form on this page empty, with the network blocked, and read what appeared.", "why": "The scan gives no wrong answer and cannot tell whether an error message says how to correct one.", "needs": "You need a mouse and a keyboard. Use made-up answers, and do not send a form that places an order or a booking.", "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}], "targetCount": 1, "steps": ["In the form \"Write to us\", leave every field empty and press the button that sends it.", "Each required field should get a message in words. A red border alone is not a message.", "Type anna@ in \"Email address\" and send the form again.", "The new message should name the field and say how to correct the answer.", "The answers in the other fields should still be there.", "The cursor should be in the first field with an error, or at a list of the errors."], "pass": "Each error is written beside its field or in a list that links to it, and says what is wrong and how to correct it. The other answers are kept.", "fail": "The form does nothing, an error is shown by colour alone, a message says only that the input is invalid, or the form is emptied."}, {"id": "form-keyboard", "title": "Fill in and send each form by keyboard", "criteria": [{"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "3.2.1", "name": "On Focus", "level": "A"}, {"id": "3.2.2", "name": "On Input", "level": "A"}], "found": "The scan walked this page with the Tab key and did not fill in its forms.", "why": "The scan changes a few fields at most, one at a time and with the network blocked. It does not fill in a whole form and send it.", "needs": "You need to use a keyboard. Use made-up answers, and do not send a form that places an order or a booking.", "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}, {"selector": "header form.search", "label": "the form with the field \"Search the shop\"", "detail": "Fields: Search the shop."}], "targetCount": 2, "steps": ["Click the page above the form \"Write to us\", then put the mouse away.", "Press Tab to \"Your name\", then fill in each field, with Tab to move on.", "Open \"Country\" with the Space bar or the Down arrow, move with the arrow keys and choose with Enter. The page must stay as it is while you move through the options.", "Press Enter in a text field, or Tab to the button that sends the form and press Enter. The form should be sent or show its errors.", "Moving into a field or changing a value should not load a page or open a window.", "Repeat for each form in the list."], "pass": "Every field and the send button work from the keyboard. The page changes only when you send the form.", "fail": "A field or the send button needs a mouse, or choosing an option reloads the page."}, {"id": "media-captions", "title": "Watch each video with captions on", "criteria": [{"id": "1.2.2", "name": "Captions (Prerecorded)", "level": "A"}], "found": "The scan found 2 videos with sound on this page, 0 of 1 on the page itself with a captions track, 1 embedded from another site.", "why": "The scan sees whether a captions file is attached. It does not hear the video.", "needs": "You need the sound on, and about three minutes for each video.", "targets": [{"selector": "#about > video", "label": "the video \"How we make a kettle\"", "detail": "Has no captions track."}, {"selector": "#reviews > iframe", "label": "the YouTube video \"Descaling in two minutes\"", "detail": "Embedded from YouTube: automatic captions only, says its provider."}], "targetCount": 2, "steps": ["Play the video \"How we make a kettle\" with the sound on. If nobody speaks and no sound matters, it needs no captions.", "Turn the captions on with the player's CC or subtitles button.", "Watch a minute from the middle. The captions should give the same words as the speech, at the same time.", "A change of speaker should be shown, and a sound that matters written, such as [door closes].", "1 video has automatic captions only. Read those closely at names, numbers and technical words.", "Repeat for each video in the list."], "pass": "Every video with speech has captions that match the words and show who speaks. They include the sounds that matter.", "fail": "A video with speech has no captions, or its captions are wrong in places or run behind the speech."}, {"id": "media-audio-description", "title": "Listen to each video without watching", "criteria": [{"id": "1.2.3", "name": "Audio Description or Media Alternative (Prerecorded)", "level": "A"}, {"id": "1.2.5", "name": "Audio Description (Prerecorded)", "level": "AA"}], "found": "The scan found 2 videos with sound on this page.", "why": "The scan cannot tell what a video shows that its soundtrack does not say.", "needs": "You need the sound on, and a way to cover the screen.", "targets": [{"selector": "#about > video", "label": "the video \"How we make a kettle\""}, {"selector": "#reviews > iframe", "label": "the YouTube video \"Descaling in two minutes\""}], "targetCount": 2, "steps": ["Play the video \"How we make a kettle\" and look away from the screen for two minutes.", "Watch the same two minutes. Write down what you learned from the picture alone: text on screen, a chart, a map or an action nobody names.", "If you wrote nothing down, the video needs no audio description.", "Otherwise, look beside the player for a version with audio description, or a text of the whole video that includes what is shown.", "Repeat for each video in the list."], "pass": "What the video shows is also said in its soundtrack, or the page offers a described version or a full text of the video.", "fail": "Text, charts, maps or actions on screen carry information that is never spoken, and the page offers no described version and no full text."}, {"id": "image-alt-quality", "title": "Read each image description against its image", "criteria": [{"id": "1.1.1", "name": "Non-text Content", "level": "A"}, {"id": "1.4.5", "name": "Images of Text", "level": "AA"}], "found": "4 images on this page have a description. 2 are inside a link or a button.", "why": "The scan reports a file name or a placeholder as a finding. It does not judge whether a description says what its image shows.", "needs": "You need the page open beside this list.", "targets": [{"selector": "header > a.logo > img", "label": "\"Example Shop home\"", "detail": "logo.svg, inside a link or a button"}, {"selector": "#hero > img", "label": "\"A red enamel kettle on a gas hob\"", "detail": "kettle-red-1200.jpg"}, {"selector": "#new > ul > li:nth-of-type(1) img", "label": "\"Teapot\"", "detail": "teapot-blue.jpg, inside a link or a button"}, {"selector": "#new > ul > li:nth-of-type(2) img", "label": "\"Summer sale: 20% off all kettles until 31 August\"", "detail": "banner-sale.png"}], "targetCount": 4, "steps": ["Find each image in the list on the page and read its description beside it.", "Cover the image. The description should tell you what you would have learned from it, in a sentence or less.", "For the 2 images inside a link or a button, the description should say where the link goes or what the button does.", "Where an image shows words or figures, such as a banner or a chart, those words should be in the description.", "The description should not repeat the heading or the caption beside the image word for word."], "pass": "Each description gives the information its image gives, and a linked image says where it leads. Words shown in an image are in its description.", "fail": "A description is one general word such as photo, is a list of search keywords, or says something the image does not show."}, {"id": "image-decorative", "title": "Check the images marked as decoration", "criteria": [{"id": "1.1.1", "name": "Non-text Content", "level": "A"}], "found": "2 images on this page have an empty description, which tells a screen reader to skip the image.", "why": "The scan cannot tell decoration from an image that gives information.", "needs": "You need the page open beside this list.", "targets": [{"selector": "#about > img", "label": "divider.svg"}, {"selector": "#about > figure > img", "label": "founder.jpg"}], "targetCount": 2, "steps": ["Find each image in the list on the page.", "If it is a divider, a background shape, or a photo that repeats the text beside it, the empty description is right.", "If it shows a product, a chart, or a person the text does not name, it needs a description."], "pass": "Every image with an empty description is decoration, and the page tells the same without it.", "fail": "An image that gives information, or is the only content of a link, has an empty description."}, {"id": "zoom-reflow", "title": "Read the page at 400% zoom", "criteria": [{"id": "1.4.10", "name": "Reflow", "level": "AA"}, {"id": "1.4.4", "name": "Resize Text", "level": "AA"}, {"id": "2.4.7", "name": "Focus Visible", "level": "AA"}], "found": "The scan measured this page at a width of 320 pixels and with its text at 200%. The page has 1 data table.", "why": "The scan measures what overflows and what is cut off. It does not use the page at that size.", "needs": "You need a desktop browser and a window 1280 pixels wide. The last step uses the screen magnifier built into the computer.", "targets": [], "targetCount": 0, "steps": ["Make the browser window 1280 pixels wide. A laptop screen at full width is close enough.", "Zoom in with Ctrl and the plus key (Cmd and plus on a Mac) until the browser shows 400%.", "Read the page from top to bottom. You should scroll down only, never sideways to finish a line. A data table may scroll sideways inside its own box.", "Open the menu at this size and reach its last item.", "Type into \"Your name\". The field, its label and the button that sends the form should all be reachable.", "No header, banner or button fixed to the window should cover most of it.", "Zoom back to 200%. No text should be cut off or lie over other text.", "Zoom back to 100% and turn on the screen magnifier at 400%, set to follow the keyboard focus. Press Tab through five controls. Each should come into view with its outline."], "pass": "At 400% the page is one column that scrolls in one direction, and every text and control of the page is still there. The magnifier shows each control as Tab reaches it.", "fail": "You scroll sideways to read a line, text is cut off or overlaps, a control that is there at 100% is gone, or a fixed bar covers most of the window. With the magnifier on, Tab goes to a control that stays out of view."}, {"id": "screen-reader", "title": "Use a screen reader, then voice control", "criteria": [{"id": "1.3.1", "name": "Info and Relationships", "level": "A"}, {"id": "2.4.6", "name": "Headings and Labels", "level": "AA"}, {"id": "4.1.2", "name": "Name, Role, Value", "level": "A"}, {"id": "2.4.2", "name": "Page Titled", "level": "A"}, {"id": "2.5.3", "name": "Label in Name", "level": "A"}], "found": "The scan read this page's code and found 3 headings and 4 landmarks.", "why": "The report's screen reader simulation is built from the page's code. A screen reader can read that code differently, and only a listener can say whether what is read makes sense.", "needs": "You need a screen reader: VoiceOver on a Mac (Cmd and F5) or an iPhone, NVDA on Windows, TalkBack on Android. The last step uses Voice Control on a Mac or Voice Access on Windows, and a microphone.", "targets": [{"selector": "main > h1", "label": "heading level 1, \"Kettles made to last\""}, {"selector": "#new > h2", "label": "heading level 2, \"New this month\""}, {"selector": "#contact > h2", "label": "heading level 2, \"Write to us\""}], "targetCount": 3, "steps": ["Turn the screen reader on and load the page. It should read the page's title, \"Example Shop: kettles and teapots\".", "Open the list of headings (VoiceOver: Ctrl, Option and U; NVDA: Insert and F7). It should hold 3 headings, with \"Kettles made to last\" as the main one, and read like a table of contents for the page.", "In the same list, look at the landmarks. The scan found these: header, nav, main and footer.", "Move to the field \"Your name\". You should hear its label, what kind of field it is, and whether it is required.", "Move to the image described as \"Example Shop home\" and listen to how it is read.", "Press Tab through five controls. Each should be read with a name and a kind, such as Search, button.", "Turn the screen reader off and voice control on. Say Click and then the words you see on \"Menu\", and do the same with four other controls. Each should work as it does with a click."], "pass": "The title, the headings, the images and each control are read with words that make sense without seeing the page. A control works when you say the words written on it.", "fail": "The screen reader says button or link with no name, or skips content that is on screen or reads it in a different order from the screen. With voice control on, a control does not answer to the words written on it."}],
      pagePreview: TINY_JPEG,
      // The fixture report carries a consent finding, so it also carries the
      // behind-the-banner preview that ships with one.
      pagePreviewBehindConsent: TINY_JPEG,
      meta: {
        axeVersion: "4.10.2",
        renderTimeMs: 1234,
        aiReviewTimeMs: 8000,
        aiReviewStatus: "completed",
        incompleteChecks: ["phone-layout walk"],
        // The overlay note (components/OverlayNotes.tsx). A made-up vendor
        // on a reserved domain, so the fixture names no real product; the
        // address is long on purpose, since it is the one unbroken string
        // in the notice and the reflow check should meet it at 320px.
        // &overlay=script shows the other case: script there, widget not.
        overlays: isPdf
          ? undefined
          : [
              {
                vendor: "Example Overlay",
                scriptUrl: "https://cdn.overlay-vendor.example/apps/widget/dist/js/loader.min.js",
                widgetOnPage: new URLSearchParams(location.search).get("overlay") !== "script",
              },
            ],
        documentKind: isPdf ? "pdf" : undefined,
        documentPages: isPdf ? 4 : undefined,
      },
    };
  }

  function makeAudit(url) {
    return {
      entryUrl: url,
      scannedAt: new Date().toISOString(),
      pagesScanned: 3,
      pagesFailed: 1,
      averageScore: 71,
      worstPage: { url: url + "/contact", label: "Contact", score: 54, findingCount: 12 },
      pages: [
        { url: url, label: "Home", score: 78, findingCount: 6 },
        { url: url + "/contact", label: "Contact", score: 54, findingCount: 12 },
        { url: url + "/legal", label: "Legal", score: 0, findingCount: 0, error: "The page took too long to load." },
      ],
      consistency: [
        {
          criterion: "3.2.3",
          ruleId: "nav-order-inconsistent",
          title: "The menu is in a different order on some pages",
          description: "The menu on the home page lists its links in one order, and 2 other pages list the same links in a different one. People who remember a link's place or count Tab presses to reach it land on the wrong link. With a screen magnifier, the menu has to be searched again on every page.",
          pages: ["https://example.com/", "https://example.com/about", "https://example.com/shop"],
        },
        {
          criterion: "3.2.4",
          ruleId: "nav-name-inconsistent",
          title: "The same link is called different things",
          description: "One link goes to the same place under more than one name \u2014 for example \u201cbasket\u201d on one page and \u201ccart\u201d on another. Anyone who learned the first name has to work out that the second one is the same thing.",
          pages: ["https://example.com/", "https://example.com/shop"],
        },
      ],
      // Each kind of check to do by hand, with the pages it applies to.
      manualChecks: [{"id": "keyboard-order", "title": "Tab through the page in order", "criteria": [{"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "2.4.3", "name": "Focus Order", "level": "A"}, {"id": "2.1.2", "name": "No Keyboard Trap", "level": "A"}, {"id": "2.4.1", "name": "Bypass Blocks", "level": "A"}], "found": "The scan pressed Tab through this page and recorded 12 stops. It found a skip link, \"Skip to content\".", "why": "The scan compares the Tab order with the order of the code. It cannot tell whether that order makes sense to a reader.", "needs": "You need to use a keyboard. In Safari, first turn on Press Tab to highlight each item on a webpage, in Settings under Advanced.", "targets": [{"selector": "a.skip", "label": "stop 1, \"Skip to content\""}, {"selector": "header > a.logo", "label": "stop 2, \"Example Shop home\""}, {"selector": "button.menu-toggle", "label": "stop 3, \"Menu\""}, {"selector": "#q", "label": "stop 4, \"Search the shop\""}, {"selector": "#hero a.cta", "label": "stop 5, a link"}], "targetCount": 12, "steps": ["Open https://example.com/, click the address bar and put the mouse away.", "Press Tab once. The focus should be on the skip link \"Skip to content\". Press Enter, then Tab: the focus should now be in the main content.", "Keep pressing Tab to the end of the page. Each stop should be the next thing you would read.", "Press Enter or the Space bar on each control. It should work as it does with a click.", "Hold Shift and press Tab a few times. The focus should go back through the same stops.", "Count your stops. The scan recorded 12; the first five are in the list."], "pass": "Tab reaches every control you can click in the order the page reads, and never stops moving.", "fail": "The focus jumps about the page, skips a control that works with a mouse, stops moving, or goes back by different stops with Shift and Tab.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 12, "targets": [{"selector": "a.skip", "label": "stop 1, \"Skip to content\""}, {"selector": "header > a.logo", "label": "stop 2, \"Example Shop home\""}, {"selector": "button.menu-toggle", "label": "stop 3, \"Menu\""}]}, {"url": "https://example.com/about", "targetCount": 3, "targets": [{"selector": "header > a.logo", "label": "stop 1, a link"}, {"selector": "button.menu-toggle", "label": "stop 2, \"Menu\""}, {"selector": "footer a", "label": "stop 3, a link"}]}]}, {"id": "focus-visible", "title": "See where the focus is at each stop", "criteria": [{"id": "2.4.7", "name": "Focus Visible", "level": "AA"}, {"id": "2.4.11", "name": "Focus Not Obscured (Minimum)", "level": "AA", "newIn22": true}], "found": "The scan measured the colours of the focus indicator at each of the 12 stops it recorded.", "why": "An outline that measures enough contrast can still be hard to see on a photo, or be covered by a bar that stays fixed to the window.", "needs": "You need to use a keyboard.", "targets": [], "targetCount": 0, "steps": ["Tab through the page again and look only for the outline or highlight.", "At each stop, find the control that has the focus within a second, without searching.", "Watch the stops near the top and the foot of the window. A fixed header or footer, a cookie banner or a chat button must not cover the control that has the focus.", "If the page has a dark theme, switch to it and repeat the first two steps."], "pass": "At every stop an outline or highlight shows which control has the focus, and nothing fixed to the window covers it.", "fail": "At any stop you cannot tell where the focus is, or the control that has it is under a fixed header, footer, banner or chat button.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 0, "targets": []}, {"url": "https://example.com/about", "targetCount": 0, "targets": []}]}, {"id": "dialog-keyboard", "title": "Open and close each dialog by keyboard", "criteria": [{"id": "2.1.2", "name": "No Keyboard Trap", "level": "A"}, {"id": "2.4.3", "name": "Focus Order", "level": "A"}, {"id": "2.1.1", "name": "Keyboard", "level": "A"}], "found": "The scan found 1 control that opens a dialog and 1 dialog in the page's code. A dialog that opens on a click was not opened.", "why": "The scan opened no dialog on this page, so where the focus goes when one opens and closes is not measured.", "needs": "You need to use a keyboard.", "targets": [{"selector": "button.newsletter-open", "label": "the control \"Get the newsletter\""}, {"selector": "#newsletter-dialog", "label": "dialog 1", "detail": "Closed when the page loaded."}], "targetCount": 2, "steps": ["Press Tab until the focus is on the control \"Get the newsletter\", then press Enter.", "Press Tab once. The focus should be inside the dialog.", "Keep pressing Tab through every control in the dialog. The focus should stay inside and come round to the first control.", "Press Escape. The dialog should close.", "Press Tab once more. The focus should move on from the control that opened the dialog, not from the top of the page.", "Open the dialog again and close it with its own close button. The focus should return the same way.", "Repeat for each control and dialog in the list."], "pass": "The focus moves into the dialog when it opens and stays inside while it is open. Escape closes it, and the focus returns to the control that opened it.", "fail": "The focus stays behind when the dialog opens, Tab reaches the page behind it, Escape does nothing, or after closing the focus is at the top of the page.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 2, "targets": [{"selector": "button.newsletter-open", "label": "the control \"Get the newsletter\""}, {"selector": "#newsletter-dialog", "label": "dialog 1", "detail": "Closed when the page loaded."}]}]}, {"id": "widget-menu", "title": "Open each menu by keyboard", "criteria": [{"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "4.1.2", "name": "Name, Role, Value", "level": "A"}, {"id": "1.4.13", "name": "Content on Hover or Focus", "level": "AA"}], "found": "The scan found 1 control that opens a menu on this page.", "why": "The scan does not try to reach every item in an opened menu.", "needs": "You need a keyboard, then a mouse for the last step.", "targets": [{"selector": "button.menu-toggle", "label": "the menu control \"Menu\""}], "targetCount": 1, "steps": ["Press Tab until the focus is on the menu control \"Menu\", then press Enter or the Space bar. The menu should open.", "Move through its items with Tab or the arrow keys. Every item should take the focus in turn.", "Press Escape. The menu should close and the focus return to its control.", "Narrow the window to the width of a phone. If a menu button appears, repeat the steps with it.", "Move the mouse pointer from the menu control onto the open menu. It should stay open."], "pass": "Each menu opens and closes from the keyboard, and every item in it is reached. It stays open while the pointer is on it.", "fail": "A menu opens only on mouse hover, an item is skipped by Tab and the arrow keys, Escape does not close it, or it closes before the pointer reaches it.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 1, "targets": [{"selector": "button.menu-toggle", "label": "the menu control \"Menu\""}]}, {"url": "https://example.com/about", "targetCount": 1, "targets": [{"selector": "button.menu-toggle", "label": "the menu control \"Menu\""}]}]}, {"id": "widget-carousel", "title": "Pause and step through each carousel", "criteria": [{"id": "2.2.2", "name": "Pause, Stop, Hide", "level": "A"}, {"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "2.5.1", "name": "Pointer Gestures", "level": "A"}], "found": "The scan found 1 carousel on this page.", "why": "The scan does not wait to see whether a carousel moves by itself, and it does not swipe.", "needs": "You need a keyboard, and a touch screen or a mouse for the last step.", "targets": [{"selector": "#new > .swiper", "label": "the carousel \"New this month\""}], "targetCount": 1, "steps": ["Find the carousel \"New this month\" and watch it for ten seconds without touching anything.", "If it moves by itself, look for a pause button and press it. The movement should stop and stay stopped.", "Press Tab until the focus is on its next and previous buttons, and press Enter on each. The slide should change.", "Keep pressing Tab through the carousel. The focus should never go to a link on a slide that is off screen.", "Each slide should be reachable with a button. A swipe or a drag must not be the only way."], "pass": "A carousel that moves by itself can be paused, and every slide is reached with buttons from the keyboard. Slides off screen take no focus.", "fail": "It moves for more than five seconds with no pause, it starts again after being paused, slides change only on a swipe, or the focus goes to a slide that is off screen.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 1, "targets": [{"selector": "#new > .swiper", "label": "the carousel \"New this month\""}]}]}, {"id": "widget-disclosure", "title": "Open each folded section by keyboard", "criteria": [{"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "4.1.2", "name": "Name, Role, Value", "level": "A"}, {"id": "2.4.3", "name": "Focus Order", "level": "A"}], "found": "The scan found 2 controls that show or hide a section on this page. It pressed 2 and compared the state each one reports with what happened.", "why": "The scan does not check that the opened section is the next thing Tab reaches.", "needs": "You need to use a keyboard.", "targets": [{"selector": "#faq > details:nth-of-type(1) > summary", "label": "the control \"How long is delivery\""}, {"selector": "#faq > details:nth-of-type(2) > summary", "label": "the control \"Can I return a kettle\""}], "targetCount": 2, "steps": ["Press Tab until the focus is on the control \"How long is delivery\", then press Enter. Its section should open.", "Press Tab. The focus should go into the section that opened, before anything further down the page.", "Go back to the control with Shift and Tab and press Enter. The section should close.", "Repeat for each control in the list."], "pass": "Each section opens and closes with Enter or the Space bar, and its content comes next in the Tab order.", "fail": "A section opens only with a click, or the focus skips the opened content and goes on down the page.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 2, "targets": [{"selector": "#faq > details:nth-of-type(1) > summary", "label": "the control \"How long is delivery\""}, {"selector": "#faq > details:nth-of-type(2) > summary", "label": "the control \"Can I return a kettle\""}]}]}, {"id": "form-labels", "title": "Read each form label against its field", "criteria": [{"id": "3.3.2", "name": "Labels or Instructions", "level": "A"}, {"id": "2.4.6", "name": "Headings and Labels", "level": "AA"}, {"id": "2.5.3", "name": "Label in Name", "level": "A"}], "found": "The scan found 2 forms with 5 visible fields and checked each for a label in the code.", "why": "A label in the code can still describe the wrong field or leave out the format.", "needs": "You need a mouse and a few minutes for each form.", "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}, {"selector": "header form.search", "label": "the form with the field \"Search the shop\"", "detail": "Fields: Search the shop."}], "targetCount": 2, "steps": ["In the form \"Write to us\", read the label of each field: \"Your name\", \"Email address\", \"Country\" and \"Message\".", "Each label should say what to type and stay on screen while you type. Grey text that disappears is not a label.", "Click each label. The cursor should move into its field.", "2 fields are required. Each should say so in words, or with a symbol the form explains.", "Repeat for each form in the list."], "pass": "Each field has a visible label that says what goes in it and whether it is required. Each format is written out.", "fail": "A field has only grey text inside it or the label of a different field, or a format is stated nowhere.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 2, "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}, {"selector": "header form.search", "label": "the form with the field \"Search the shop\"", "detail": "Fields: Search the shop."}]}]}, {"id": "form-errors", "title": "Send each form with wrong answers", "criteria": [{"id": "3.3.1", "name": "Error Identification", "level": "A"}, {"id": "3.3.3", "name": "Error Suggestion", "level": "AA"}, {"id": "4.1.3", "name": "Status Messages", "level": "AA"}], "found": "The scan sent 1 form on this page empty, with the network blocked, and read what appeared.", "why": "The scan gives no wrong answer and cannot tell whether an error message says how to correct one.", "needs": "You need a mouse and a keyboard. Use made-up answers, and do not send a form that places an order or a booking.", "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}], "targetCount": 1, "steps": ["In the form \"Write to us\", leave every field empty and press the button that sends it.", "Each required field should get a message in words. A red border alone is not a message.", "Type anna@ in \"Email address\" and send the form again.", "The new message should name the field and say how to correct the answer.", "The answers in the other fields should still be there.", "The cursor should be in the first field with an error, or at a list of the errors."], "pass": "Each error is written beside its field or in a list that links to it, and says what is wrong and how to correct it. The other answers are kept.", "fail": "The form does nothing, an error is shown by colour alone, a message says only that the input is invalid, or the form is emptied.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 1, "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}]}]}, {"id": "form-keyboard", "title": "Fill in and send each form by keyboard", "criteria": [{"id": "2.1.1", "name": "Keyboard", "level": "A"}, {"id": "3.2.1", "name": "On Focus", "level": "A"}, {"id": "3.2.2", "name": "On Input", "level": "A"}], "found": "The scan walked this page with the Tab key and did not fill in its forms.", "why": "The scan changes a few fields at most, one at a time and with the network blocked. It does not fill in a whole form and send it.", "needs": "You need to use a keyboard. Use made-up answers, and do not send a form that places an order or a booking.", "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}, {"selector": "header form.search", "label": "the form with the field \"Search the shop\"", "detail": "Fields: Search the shop."}], "targetCount": 2, "steps": ["Click the page above the form \"Write to us\", then put the mouse away.", "Press Tab to \"Your name\", then fill in each field, with Tab to move on.", "Open \"Country\" with the Space bar or the Down arrow, move with the arrow keys and choose with Enter. The page must stay as it is while you move through the options.", "Press Enter in a text field, or Tab to the button that sends the form and press Enter. The form should be sent or show its errors.", "Moving into a field or changing a value should not load a page or open a window.", "Repeat for each form in the list."], "pass": "Every field and the send button work from the keyboard. The page changes only when you send the form.", "fail": "A field or the send button needs a mouse, or choosing an option reloads the page.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 2, "targets": [{"selector": "form#contact-form", "label": "the form \"Write to us\"", "detail": "Fields: Your name, Email address, Country and Message. 2 are required."}, {"selector": "header form.search", "label": "the form with the field \"Search the shop\"", "detail": "Fields: Search the shop."}]}]}, {"id": "media-captions", "title": "Watch each video with captions on", "criteria": [{"id": "1.2.2", "name": "Captions (Prerecorded)", "level": "A"}], "found": "The scan found 2 videos with sound on this page, 0 of 1 on the page itself with a captions track, 1 embedded from another site.", "why": "The scan sees whether a captions file is attached. It does not hear the video.", "needs": "You need the sound on, and about three minutes for each video.", "targets": [{"selector": "#about > video", "label": "the video \"How we make a kettle\"", "detail": "Has no captions track."}, {"selector": "#reviews > iframe", "label": "the YouTube video \"Descaling in two minutes\"", "detail": "Embedded from YouTube: automatic captions only, says its provider."}], "targetCount": 2, "steps": ["Play the video \"How we make a kettle\" with the sound on. If nobody speaks and no sound matters, it needs no captions.", "Turn the captions on with the player's CC or subtitles button.", "Watch a minute from the middle. The captions should give the same words as the speech, at the same time.", "A change of speaker should be shown, and a sound that matters written, such as [door closes].", "1 video has automatic captions only. Read those closely at names, numbers and technical words.", "Repeat for each video in the list."], "pass": "Every video with speech has captions that match the words and show who speaks. They include the sounds that matter.", "fail": "A video with speech has no captions, or its captions are wrong in places or run behind the speech.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 2, "targets": [{"selector": "#about > video", "label": "the video \"How we make a kettle\"", "detail": "Has no captions track."}, {"selector": "#reviews > iframe", "label": "the YouTube video \"Descaling in two minutes\"", "detail": "Embedded from YouTube: automatic captions only, says its provider."}]}]}, {"id": "media-audio-description", "title": "Listen to each video without watching", "criteria": [{"id": "1.2.3", "name": "Audio Description or Media Alternative (Prerecorded)", "level": "A"}, {"id": "1.2.5", "name": "Audio Description (Prerecorded)", "level": "AA"}], "found": "The scan found 2 videos with sound on this page.", "why": "The scan cannot tell what a video shows that its soundtrack does not say.", "needs": "You need the sound on, and a way to cover the screen.", "targets": [{"selector": "#about > video", "label": "the video \"How we make a kettle\""}, {"selector": "#reviews > iframe", "label": "the YouTube video \"Descaling in two minutes\""}], "targetCount": 2, "steps": ["Play the video \"How we make a kettle\" and look away from the screen for two minutes.", "Watch the same two minutes. Write down what you learned from the picture alone: text on screen, a chart, a map or an action nobody names.", "If you wrote nothing down, the video needs no audio description.", "Otherwise, look beside the player for a version with audio description, or a text of the whole video that includes what is shown.", "Repeat for each video in the list."], "pass": "What the video shows is also said in its soundtrack, or the page offers a described version or a full text of the video.", "fail": "Text, charts, maps or actions on screen carry information that is never spoken, and the page offers no described version and no full text.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 2, "targets": [{"selector": "#about > video", "label": "the video \"How we make a kettle\""}, {"selector": "#reviews > iframe", "label": "the YouTube video \"Descaling in two minutes\""}]}]}, {"id": "image-alt-quality", "title": "Read each image description against its image", "criteria": [{"id": "1.1.1", "name": "Non-text Content", "level": "A"}, {"id": "1.4.5", "name": "Images of Text", "level": "AA"}], "found": "4 images on this page have a description. 2 are inside a link or a button.", "why": "The scan reports a file name or a placeholder as a finding. It does not judge whether a description says what its image shows.", "needs": "You need the page open beside this list.", "targets": [{"selector": "header > a.logo > img", "label": "\"Example Shop home\"", "detail": "logo.svg, inside a link or a button"}, {"selector": "#hero > img", "label": "\"A red enamel kettle on a gas hob\"", "detail": "kettle-red-1200.jpg"}, {"selector": "#new > ul > li:nth-of-type(1) img", "label": "\"Teapot\"", "detail": "teapot-blue.jpg, inside a link or a button"}, {"selector": "#new > ul > li:nth-of-type(2) img", "label": "\"Summer sale: 20% off all kettles until 31 August\"", "detail": "banner-sale.png"}], "targetCount": 4, "steps": ["Find each image in the list on the page and read its description beside it.", "Cover the image. The description should tell you what you would have learned from it, in a sentence or less.", "For the 2 images inside a link or a button, the description should say where the link goes or what the button does.", "Where an image shows words or figures, such as a banner or a chart, those words should be in the description.", "The description should not repeat the heading or the caption beside the image word for word."], "pass": "Each description gives the information its image gives, and a linked image says where it leads. Words shown in an image are in its description.", "fail": "A description is one general word such as photo, is a list of search keywords, or says something the image does not show.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 4, "targets": [{"selector": "header > a.logo > img", "label": "\"Example Shop home\"", "detail": "logo.svg, inside a link or a button"}, {"selector": "#hero > img", "label": "\"A red enamel kettle on a gas hob\"", "detail": "kettle-red-1200.jpg"}, {"selector": "#new > ul > li:nth-of-type(1) img", "label": "\"Teapot\"", "detail": "teapot-blue.jpg, inside a link or a button"}]}, {"url": "https://example.com/about", "targetCount": 1, "targets": [{"selector": "main > img", "label": "\"The workshop in Sheffield, 1962\"", "detail": "workshop.jpg"}]}]}, {"id": "image-decorative", "title": "Check the images marked as decoration", "criteria": [{"id": "1.1.1", "name": "Non-text Content", "level": "A"}], "found": "2 images on this page have an empty description, which tells a screen reader to skip the image.", "why": "The scan cannot tell decoration from an image that gives information.", "needs": "You need the page open beside this list.", "targets": [{"selector": "#about > img", "label": "divider.svg"}, {"selector": "#about > figure > img", "label": "founder.jpg"}], "targetCount": 2, "steps": ["Find each image in the list on the page.", "If it is a divider, a background shape, or a photo that repeats the text beside it, the empty description is right.", "If it shows a product, a chart, or a person the text does not name, it needs a description."], "pass": "Every image with an empty description is decoration, and the page tells the same without it.", "fail": "An image that gives information, or is the only content of a link, has an empty description.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 2, "targets": [{"selector": "#about > img", "label": "divider.svg"}, {"selector": "#about > figure > img", "label": "founder.jpg"}]}]}, {"id": "zoom-reflow", "title": "Read the page at 400% zoom", "criteria": [{"id": "1.4.10", "name": "Reflow", "level": "AA"}, {"id": "1.4.4", "name": "Resize Text", "level": "AA"}, {"id": "2.4.7", "name": "Focus Visible", "level": "AA"}], "found": "The scan measured this page at a width of 320 pixels and with its text at 200%. The page has 1 data table.", "why": "The scan measures what overflows and what is cut off. It does not use the page at that size.", "needs": "You need a desktop browser and a window 1280 pixels wide. The last step uses the screen magnifier built into the computer.", "targets": [], "targetCount": 0, "steps": ["Make the browser window 1280 pixels wide. A laptop screen at full width is close enough.", "Zoom in with Ctrl and the plus key (Cmd and plus on a Mac) until the browser shows 400%.", "Read the page from top to bottom. You should scroll down only, never sideways to finish a line. A data table may scroll sideways inside its own box.", "Open the menu at this size and reach its last item.", "Type into \"Your name\". The field, its label and the button that sends the form should all be reachable.", "No header, banner or button fixed to the window should cover most of it.", "Zoom back to 200%. No text should be cut off or lie over other text.", "Zoom back to 100% and turn on the screen magnifier at 400%, set to follow the keyboard focus. Press Tab through five controls. Each should come into view with its outline."], "pass": "At 400% the page is one column that scrolls in one direction, and every text and control of the page is still there. The magnifier shows each control as Tab reaches it.", "fail": "You scroll sideways to read a line, text is cut off or overlaps, a control that is there at 100% is gone, or a fixed bar covers most of the window. With the magnifier on, Tab goes to a control that stays out of view.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 0, "targets": []}, {"url": "https://example.com/about", "targetCount": 0, "targets": []}]}, {"id": "screen-reader", "title": "Use a screen reader, then voice control", "criteria": [{"id": "1.3.1", "name": "Info and Relationships", "level": "A"}, {"id": "2.4.6", "name": "Headings and Labels", "level": "AA"}, {"id": "4.1.2", "name": "Name, Role, Value", "level": "A"}, {"id": "2.4.2", "name": "Page Titled", "level": "A"}, {"id": "2.5.3", "name": "Label in Name", "level": "A"}], "found": "The scan read this page's code and found 3 headings and 4 landmarks.", "why": "The report's screen reader simulation is built from the page's code. A screen reader can read that code differently, and only a listener can say whether what is read makes sense.", "needs": "You need a screen reader: VoiceOver on a Mac (Cmd and F5) or an iPhone, NVDA on Windows, TalkBack on Android. The last step uses Voice Control on a Mac or Voice Access on Windows, and a microphone.", "targets": [{"selector": "main > h1", "label": "heading level 1, \"Kettles made to last\""}, {"selector": "#new > h2", "label": "heading level 2, \"New this month\""}, {"selector": "#contact > h2", "label": "heading level 2, \"Write to us\""}], "targetCount": 3, "steps": ["Turn the screen reader on and load the page. It should read the page's title, \"Example Shop: kettles and teapots\".", "Open the list of headings (VoiceOver: Ctrl, Option and U; NVDA: Insert and F7). It should hold 3 headings, with \"Kettles made to last\" as the main one, and read like a table of contents for the page.", "In the same list, look at the landmarks. The scan found these: header, nav, main and footer.", "Move to the field \"Your name\". You should hear its label, what kind of field it is, and whether it is required.", "Move to the image described as \"Example Shop home\" and listen to how it is read.", "Press Tab through five controls. Each should be read with a name and a kind, such as Search, button.", "Turn the screen reader off and voice control on. Say Click and then the words you see on \"Menu\", and do the same with four other controls. Each should work as it does with a click."], "pass": "The title, the headings, the images and each control are read with words that make sense without seeing the page. A control works when you say the words written on it.", "fail": "The screen reader says button or link with no name, or skips content that is on screen or reads it in a different order from the screen. With voice control on, a control does not answer to the words written on it.", "writtenFor": "https://example.com/", "pages": [{"url": "https://example.com/", "targetCount": 3, "targets": [{"selector": "main > h1", "label": "heading level 1, \"Kettles made to last\""}, {"selector": "#new > h2", "label": "heading level 2, \"New this month\""}, {"selector": "#contact > h2", "label": "heading level 2, \"Write to us\""}]}, {"url": "https://example.com/about", "targetCount": 1, "targets": [{"selector": "main > h1", "label": "heading level 1, \"About us\""}]}]}],
      siteWide: [
        { ruleId: "image-alt", title: "Images have no descriptions", severity: "critical", pageCount: 3, totalOccurrences: 9, wcagCriterion: "1.1.1" },
        { ruleId: "color-contrast", title: "Text is too pale to read", severity: "serious", pageCount: 3, totalOccurrences: 21, wcagCriterion: "1.4.3" },
      ],
      conformance: makeReport(url).conformance,
    };
  }

  // ---- The milestone stream, faked ----------------------------------------
  // The widget opens EventSource(/api/scan/progress/:id) beside the POST and
  // narrates what arrives. Here the itinerary plays on a timer inside the
  // fetch delay, so the narration is drivable — and screenshotable — with no
  // backend. ?fixture=noprogress silences it, which is the fallback path
  // (an old backend, a refused stream) kept reachable for testing.
  var RealEventSource = window.EventSource;
  var MILESTONE_SEQUENCE = [
    "load", "rules", "screen-reader", "photograph", "keyboard",
    "text-resize", "phone", "ai-review", "report",
  ];
  function FakeScanEventSource(url) {
    var self = this;
    this.url = String(url);
    this.readyState = 0;
    this.onmessage = null;
    this.onerror = null;
    var step = 0;
    this._timer = setInterval(function () {
      self.readyState = 1;
      if (step >= MILESTONE_SEQUENCE.length) return; // "done" comes with the report
      if (self.onmessage) self.onmessage({ data: MILESTONE_SEQUENCE[step] });
      step += 1;
    }, 160);
  }
  FakeScanEventSource.prototype.close = function () {
    this.readyState = 2;
    clearInterval(this._timer);
  };
  if (!location.search.includes("noprogress")) {
    window.EventSource = function (url) {
      if (/\/api\/scan\/progress\//.test(String(url))) return new FakeScanEventSource(url);
      return new RealEventSource(url);
    };
  }

  // ---- The assistant, faked ----------------------------------------------
  // Streams server-sent events the way /api/chat does, from canned logic:
  // an address starts a scan, a scan result gets a summary built from the
  // digest (or the ticket asked for before the address), a Help me question
  // with no report gets a general answer, anything else gets an answer read
  // off the digest. Not a model —
  // a stand-in good enough to drive every state of the conversation.
  // &nochat makes the server answer 503, the "no assistant" fallback.
  var chatCalls = 0;
  function chatStub(body) {
    if (location.search.includes("nochat")) {
      return Promise.resolve(new Response(JSON.stringify({ error: "chat_unavailable" }), { status: 503, headers: { "Content-Type": "application/json" } }));
    }
    var messages = (body && body.messages) || [];
    var last = messages[messages.length - 1] || {};
    var blocks = typeof last.content === "string" ? [{ type: "text", text: last.content }] : (last.content || []);
    // The scan's result only: a shown section's result can share the message
    // with the person's next words (the widget joins them, as the API wants).
    var toolResult = blocks.find(function (b) { return b.type === "tool_result" && /^toolu_fixture_\d+$/.test(b.tool_use_id); });
    var userText = blocks.filter(function (b) { return b.type === "text"; }).map(function (b) { return b.text; }).join(" ");

    var digest = null;
    messages.forEach(function (m) {
      (Array.isArray(m.content) ? m.content : []).forEach(function (b) {
        if (b.type === "tool_result" && !b.is_error) { try { digest = JSON.parse(b.content); } catch (e) {} }
      });
    });

    var text, content, scan = null, showReq = [], searchQuery = null;
    // Every word the person has typed in this conversation, for a request
    // made before the address it needs ("turn a finding into a ticket",
    // then "tinder.com"): the scan's result answers the earlier request.
    var allUserText = messages.filter(function (m) { return m.role === "user"; }).map(function (m) {
      return typeof m.content === "string" ? m.content : (m.content || []).filter(function (b) { return b.type === "text"; }).map(function (b) { return b.text; }).join(" ");
    }).join(" ");
    var wantsTicket = function (t) { return /\bticket\b/i.test(t); };
    // A ticket for one finding, from the digest's own fields: nothing the
    // report does not say.
    function ticketFor(f, url) {
      var facts = ["- Page: " + url, "- Severity: " + f.severity];
      if (f.criterion) facts.push("- WCAG: " + f.criterion + (f.level ? " (Level " + f.level + ")" : ""));
      if (f.elements && f.elements.length) facts.push("- Elements: " + f.elements.map(function (e) { return "`" + e + "`"; }).join(", "));
      facts.push("- Kind of fix: " + f.whoFixes);
      return "Here is the ticket for " + f.title + ", ready to paste into your tracker:\n\n" +
        "**" + f.title + "**\n\n" + facts.join("\n") + "\n\n" +
        "**What goes wrong**\n\n" + [f.found, f.whyItMatters].filter(Boolean).join(" ") + "\n\n" +
        "**What to change**\n\n" + (f.whatToDo || "") + "\n\n" +
        "**How to check it is fixed**\n\n1. Scan the page again and check this finding is gone\n2. Reach each element above with the Tab key and check it works with Enter or Space\n3. Listen to it with a screen reader and check it is announced by its purpose";
    }
    // The questions under Help me, answered in general when no report is in
    // the conversation, as chatPrompt.ts tells the model to: the answer
    // first, then one sentence offering to do it for a real one.
    var NO_SCAN_YET = "I haven't scanned your site in this conversation.";
    function helpAnswer(t) {
      if (wantsTicket(t)) {
        return "A ticket a developer can act on names the page, the element, what goes wrong for people, what to change and how to check the fix. Copy this and fill in the parts in brackets:\n\n" +
          "```\nTitle: [What is broken] on [page]\nPage: [address]\nElement: [selector, or where it sits on the page]\nWCAG: [criterion number and name] (Level [A or AA])\nWhat goes wrong: [what a person using a keyboard, a screen reader or zoom cannot do]\nWhat to change: [the fix, in one or two sentences]\nHow to check: [the steps that show it is fixed]\n```\n\n" +
          "Filled in, it reads like this:\n\n" +
          "```\nTitle: Email field has no label on the sign-up page\nPage: https://example.com/signup\nElement: input#email\nWCAG: 1.3.1 Info and Relationships, 4.1.2 Name, Role, Value (Level A)\nWhat goes wrong: A screen reader says \"edit text\" and nothing else, so people who cannot see the page do not know what to type.\nWhat to change: Add <label for=\"email\">Email address</label> before the field.\nHow to check: Click the words Email address and the cursor lands in the field. With a screen reader on, Tab to the field and hear \"Email address, edit text\".\n```\n\n" +
          NO_SCAN_YET + " Send me its address or paste a finding and I'll write the ticket for it.";
      }
      if (/\bwarning\b/i.test(t)) {
        return "An accessibility warning has four parts, and each answers one question:\n\n" +
          "- The rule or WCAG criterion, such as 1.4.3 Contrast (Minimum), says which requirement the element misses.\n- The element, given as a selector such as `button.cta`, says where on the page to look.\n- What was measured, such as a contrast of 3.1:1 where 4.5:1 is needed, says how far off it is.\n- The severity says how much it stops people, and so what to fix first.\n\n" +
          "Read them in that order and the warning becomes one sentence: this button's text is too faint to read for people with low vision, and the colour needs to be darker.\n\n" +
          "Paste a warning here and I'll explain it in plain words.";
      }
      if (/\bsnippet\b|\bhtml\b/i.test(t)) {
        return "Paste the HTML and I'll check it for these:\n\n" +
          "- Names: every link, button and field has words a screen reader can read out.\n- Structure: headings, lists and landmarks are real elements, in order.\n- Keyboard: everything that can be clicked can be reached with Tab and used with Enter or Space.\n- ARIA: roles and attributes are valid and match the element they sit on.\n- Images: alt text where the image carries meaning, and empty alt text where it is decoration.\n\n" +
          "I read the code only, so colour contrast and what happens on screen need the page itself. " + NO_SCAN_YET + " Send me the address and I'll scan the page as well.";
      }
      if (/reproduce/i.test(t)) {
        return "To reproduce an accessibility issue, write down what you did, with what, and what happened:\n\n" +
          "1. The page address and the element, by its words or its selector\n2. The browser and the assistive technology, such as Chrome with NVDA, or Safari with VoiceOver\n3. Each key you pressed or each thing you said, in order\n4. What you expected to happen\n5. What happened instead, in the words the screen reader spoke if it spoke\n\n" +
          "Most keyboard issues reproduce with Tab, Shift+Tab, Enter, Space and Escape alone, so start there before turning on a screen reader.\n\n" +
          NO_SCAN_YET + " Send me the address and I'll list the steps for each issue the scan finds.";
      }
      if (/verify|fix works/i.test(t)) {
        return "Check a fix the same way the problem was found, then the way people meet it:\n\n" +
          "1. Scan the page again and check the finding is gone\n2. Use the element with the keyboard alone: Tab to it, use it with Enter or Space, and leave it with Tab or Escape\n3. Turn on a screen reader and check it says what the element is and what it does\n4. Zoom to 200% and check nothing is cut off or overlaps\n5. Check the same element on the other pages that share its template\n\n" +
          NO_SCAN_YET + " Send me the address and I'll scan it again after the fix.";
      }
      if (/fix first|decide/i.test(t)) {
        return "Fix in this order:\n\n" +
          "1. Anything that stops people finishing a task: a form they cannot submit, a menu they cannot open, a checkout they cannot reach with a keyboard\n2. Anything that hides content from a screen reader: images, buttons and fields without names\n3. Text people cannot read: low contrast, text that breaks when zoomed\n4. Everything else, starting with the parts on the most visited pages\n\n" +
          "A fix in a shared template, such as the header or the footer, mends every page at once, so it goes first within each group.\n\n" +
          NO_SCAN_YET + " Send me the address and I'll rank what the scan finds.";
      }
      return null;
    }
    function sectionAsked(t) {
      var map = [
        [/law|legal|checklist|comply|compliance/i, "checklist", "legal checklist"],
        [/statement/i, "statement", "draft statement"],
        [/vpat|procurement|buyer/i, "vpat", "conformance report"],
        [/screen ?reader|sound/i, "screenreader", "screen reader preview"],
        [/colou?r ?blind|vision|simulat/i, "simulator", "vision simulator"],
        [/setting|report style/i, "settings", "settings"],
        // Needs an account, which the fixture never has: the way to see
        // what a section this scan cannot show looks like.
        [/history|since last time/i, "history", "history"],
      ];
      for (var i = 0; i < map.length; i++) if (map[i][0].test(t)) return { key: map[i][1], label: map[i][2] };
      return null;
    }
    if (toolResult) {
      if (toolResult.is_error) {
        text = "The scan did not finish. " + String(toolResult.content).replace(/^The scan did not complete: /, "");
      } else {
        var d = JSON.parse(toolResult.content);
        var first = (d.whatPeopleCantUse || []).filter(function (f) { return f.severity === "Fix first"; });
        var top0 = first[0] || (d.whatPeopleCantUse || [])[0];
        if (wantsTicket(allUserText) && top0) text = ticketFor(top0, d.url);
        else text = "The page scores " + d.score + ". " +
          (first.length
            ? "Start with " + first.slice(0, 2).map(function (f) { return "\"" + f.title + "\""; }).join(" and ") + "."
            : "Nothing is marked Fix first.") +
          " I can also show the legal checklist, a draft statement or the screen reader preview.";
      }
      content = [{ type: "text", text: text }];
    } else {
      // A Learn more question names its help page, which the note says is
      // not a site to scan; the model reads it so, and so does this stand-in.
      var addr = /not a site to scan/.test(userText)
        ? null
        : (userText.match(/\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?)/i) || [])[1];
      if (addr) addr = addr.replace(/[.,;:!?)]+$/, "");
      if (addr && !/fix|why|what|how/i.test(userText.replace(addr, ""))) {
        chatCalls += 1;
        var toolId = "toolu_fixture_" + chatCalls;
        var wantsSite = /whole site|every page|site-wide/i.test(userText);
        // No sentence before the call: the checker shows "Checking {url}"
        // itself, and chatPrompt.ts tells the model not to say it twice.
        text = "";
        var input = { url: addr, scope: wantsSite ? "site" : "page", ai_review: /ai|design/i.test(userText) };
        // A ticket asked for before the address: named in the call, so the
        // widget asks for one more reply once the scan has finished.
        if (wantsTicket(allUserText)) input.then = "write a developer ticket for a finding";
        content = [{ type: "tool_use", id: toolId, name: "start_scan", input: input }];
        scan = { toolUseId: toolId, url: input.url, scope: input.scope, aiReview: input.ai_review };
        if (input.then) scan.then = input.then;
      } else if (wantsTicket(userText) && digest && (digest.whatPeopleCantUse || []).length) {
        text = ticketFor(digest.whatPeopleCantUse[0], digest.url);
        content = [{ type: "text", text: text }];
      } else if (!digest && helpAnswer(userText)) {
        text = helpAnswer(userText);
        content = [{ type: "text", text: text }];
      } else if (/\bcode\b|write the fix/i.test(userText)) {
        // A fix the way the model writes one: steps, a fenced block with
        // blank lines in it, a numbered step after the block, a link.
        text =
          "Give each field a real label joined to it:\n\n" +
          "1. Add a `<label>` before the field\n2. Match its `for` to the field's `id`\n\n" +
          "```html\n<label for=\"email\">Email address</label>\n\n<input type=\"email\" id=\"email\" name=\"email\" autocomplete=\"email\" aria-describedby=\"email-hint email-error another-very-long-identifier-that-has-to-wrap\">\n```\n\n" +
          "3. Click the label and check the cursor lands in the field\n\n" +
          "More in [the W3C forms tutorial](https://www.w3.org/WAI/tutorials/forms/labels/).";
        content = [{ type: "text", text: text }];
      } else if (/^\s*(why|explain)\b/i.test(blocks.filter(function (b) { return b.type === "text"; }).map(function (b) { return b.text; }).pop() || "")) {
        // An answer in running prose, the way the model explains: three
        // paragraphs, a list, one more paragraph. It shows the paragraph
        // breaks (indented after a paragraph, flush after the list).
        text =
          "A field without a label is a box with no name. Someone who sees the page guesses from the words near it; a screen reader has nothing to say but \"edit text\", and the person filling it in has to guess what goes there.\n\n" +
          "Voice control has the same gap. People say the name of the field to move into it, and a field with no name cannot be called.\n\n" +
          "It also costs everyone a little. A label joined to its field makes the label itself a place to click, which is a larger target on a phone.\n\n" +
          "- Screen reader users hear the field's purpose\n- Voice control users can name it\n- Everyone gets a bigger target\n\n" +
          "The fix is one element and one attribute per field, so it is one of the cheapest on the list.";
        content = [{ type: "text", text: text }];
      } else if (/deadline|when (did|does|will)|latest|news|look (it )?up|search/i.test(userText)) {
        // A question the report cannot answer and the model is not sure of:
        // it searches first. The route tells the widget when the search
        // starts and what it asked; the text that follows cites a page.
        searchQuery = "European Accessibility Act deadline";
        text = "I looked this up. The European Accessibility Act applied to new products and services from 28 June 2025; services already on the market have until 28 June 2030.";
        content = [
          { type: "server_tool_use", id: "srvtoolu_fixture", name: "web_search", input: { query: searchQuery } },
          { type: "web_search_tool_result", tool_use_id: "srvtoolu_fixture", content: [{ type: "web_search_result", url: "https://commission.europa.eu/eaa", title: "European Accessibility Act", encrypted_content: "x", page_age: null }] },
          { type: "text", text: text, citations: [
            { type: "web_search_result_location", url: "https://commission.europa.eu/eaa", title: "European Accessibility Act", cited_text: "28 June 2025", encrypted_index: "a" },
            { type: "web_search_result_location", url: "https://eur-lex.europa.eu/eli/dir/2019/882", title: "Directive (EU) 2019/882", cited_text: "28 June 2030", encrypted_index: "b" },
          ] },
        ];
      } else if (digest && sectionAsked(userText)) {
        var section = sectionAsked(userText);
        chatCalls += 1;
        var showId = "toolu_fixture_show_" + chatCalls;
        // A message that opens with "show" gets the tool call alone, as a
        // real model often answers one: no sentence beside the block.
        // The person's own words are the last text block; a report the
        // widget attaches comes before them.
        var ownWords = blocks.filter(function (b) { return b.type === "text"; }).map(function (b) { return b.text; }).pop() || "";
        var bare = /^\s*show\b/i.test(ownWords);
        text = bare ? "" : "Here is the " + section.label + ".";
        var showUse = { type: "tool_use", id: showId, name: "show_section", input: { section: section.key } };
        content = bare ? [showUse] : [{ type: "text", text: text }, showUse];
        showReq = [{ toolUseId: showId, section: section.key }];
      } else if (digest) {
        var top = (digest.whatPeopleCantUse || [])[0];
        text = top
          ? "Start with \"" + top.title + "\". " + (top.whatToDo || "") + " It goes to " + String(top.whoFixes).toLowerCase() + "."
          : "The report has no findings to rank.";
        content = [{ type: "text", text: text }];
      } else {
        text = "Which address should I check?";
        content = [{ type: "text", text: text }];
      }
    }

    var words = text.split(/(\s+)/);
    // A search is shown before the words: named when it starts, then with
    // its query, each held long enough to be seen (ticks are 40ms).
    var before = searchQuery
      ? [JSON.stringify({ query: null })].concat(new Array(20).fill(null), [JSON.stringify({ query: searchQuery })], new Array(45).fill(null))
      : [];
    var stream = new ReadableStream({
      start: function (controller) {
        var enc = new TextEncoder();
        var i = 0;
        var tick = setInterval(function () {
          if (before.length) {
            var frame = before.shift();
            if (frame) controller.enqueue(enc.encode("event: searching\ndata: " + frame + "\n\n"));
            return;
          }
          if (i < words.length) {
            controller.enqueue(enc.encode("event: delta\ndata: " + JSON.stringify({ text: words.slice(i, i + 4).join("") }) + "\n\n"));
            i += 4;
            return;
          }
          clearInterval(tick);
          controller.enqueue(enc.encode("event: done\ndata: " + JSON.stringify({ content: content, stopReason: scan || showReq.length ? "tool_use" : "end_turn", scan: scan, show: showReq }) + "\n\n"));
          controller.close();
        }, 40);
      },
    });
    return Promise.resolve(new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } }));
  }

  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var target = typeof input === "string" ? input : input.url;
    if (/\/api\/chat$/.test(target)) {
      var chatBody = {};
      try { chatBody = JSON.parse(init && init.body ? init.body : "{}"); } catch (e) { /* ignore */ }
      return chatStub(chatBody);
    }
    // Report a barrier (BarrierReport.tsx): the pilot's routes, canned, so
    // the whole conversation can be walked through, written report and send
    // included. Marked SAMPLE so it is never taken for the model's work.
    var pilot = /\/api\/pilot(\/[a-z]+)?$/.exec(target);
    if (pilot) {
      var pb = {};
      try { pb = JSON.parse(init && init.body ? init.body : "{}"); } catch (e) { /* ignore */ }
      var json = function (o, ms) {
        return new Promise(function (resolve) {
          setTimeout(function () {
            resolve(new Response(JSON.stringify(o), { status: 200, headers: { "Content-Type": "application/json" } }));
          }, ms || 300);
        });
      };
      var route = pilot[1] || "";
      if (route === "") return json({ open: true, stores: true, mails: false }, 50);
      if (route === "/wake") return json({}, 50);
      if (route === "/page") {
        var raw = String(pb.url || "").trim();
        if (raw.split(/\s+/).length > 3) return json({ url: null, words: true });
        var u = /^https?:\/\//.test(raw) ? raw : "https://" + raw.replace(/\s+/g, "");
        return json({ url: u, words: false, reached: true, title: "SAMPLE page title" });
      }
      if (route === "/followup") {
        return json({ question: "SAMPLE follow-up: which control was it?", suggestions: ["The menu button", "The search field"] }, 800);
      }
      if (route === "/draft") {
        return json({
          model: "sample-model",
          draft: {
            title: "SAMPLE: the menu button cannot be reached with the keyboard",
            explanation: "SAMPLE. Pressing Tab skips the menu button, so the menu cannot be opened without a mouse.",
            whoItStops: "People who use only a keyboard, and people who use a switch.",
            steps: ["Open the page.", "Press Tab until you pass the logo.", "The menu button is skipped."],
            fix: "Make the menu a real button element, or give it tabindex=\"0\" and open it on Enter and Space.",
            impact: "blocked",
            wcagCriterion: "2.1.1",
          },
        }, 1500);
      }
      if (route === "/report") return json({ ok: true }, 600);
    }
    if (!/\/api\/(scan|audit)$/.test(target)) return realFetch(input, init);

    var body = {};
    try {
      body = JSON.parse(init && init.body ? init.body : "{}");
    } catch (e) { /* ignore */ }
    var url = body.url || "https://example.com";

    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        if (url.includes("error")) {
          resolve(new Response(JSON.stringify({
            error: "There is no page at that address (HTTP 404). Check the address and try again.",
            reason: { code: "page-status", host: "example.com", status: 404 },
          }), { status: 422, headers: { "Content-Type": "application/json" } }));
          return;
        }
        if (url.includes("blocked")) {
          // The backend's own shape: the English sentence, and its values as
          // `reason` for the widget to word in the reader's language.
          resolve(new Response(JSON.stringify({
            error: "example.com refused our scanner (HTTP 403). This says nothing about how accessible the site is.",
            reason: { code: "refused", host: "example.com", status: 403 },
            blocked: true,
          }), { status: 422, headers: { "Content-Type": "application/json" } }));
          return;
        }
        var payload = /audit$/.test(target) ? makeAudit(url) : makeReport(url);
        resolve(new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } }));
      }, 1500);
    });
  };

  // ---- Auto-run, so report states can be rendered without an interaction ---
  //
  // ?fixture alone stops at the form: the report only exists after a submit.
  // That is fine for driving the widget by hand, and useless for anything that
  // renders the page fresh and then looks at it — a screenshot tool, a visual
  // diff, an axe run in CI. Those all get a form, or a blank band where they
  // scrolled to a report that was never built.
  //
  //   ?fixture=report                       a finished report
  //   ?fixture=report&audience=professional the pro view
  //   ?fixture=report&scope=site            a whole-site run
  //   ?fixture=error                        the scan-failed state
  //   ?fixture=blocked                      the bot-wall state
  //
  // It drives the real form rather than seeding state, because the state
  // belongs to App and nothing outside it can set it — and because a fixture
  // that takes a different path through the code proves less than one that
  // does not.
  var params = new URLSearchParams(location.search);
  var mode = params.get("fixture");

  // Pin the audience BEFORE the app mounts. App persists the last choice in
  // localStorage, so once ?audience=professional had been opened, every later
  // ?fixture=report rendered the professional view from the stored value — the
  // report was built, just not the one the URL asked for.
  //
  // That cost real time: the business view has .a11y-score and the pro view
  // has .a11y-pro-summary, so a check keyed on the wrong one reads as "the
  // scan never ran". It looked intermittent only because the two variants were
  // being opened alternately. A fixture that inherits state from the last run
  // is not a fixture.
  try {
    localStorage.setItem(
      "a11y-audience-mode",
      params.get("audience") === "professional" ? "professional" : "business"
    );
  } catch (e) { /* private mode — the click below still covers it */ }

  if (mode === "report" || mode === "error" || mode === "blocked") {
    // The stub branches on the address, so the state is chosen by what we type.
    var address = mode === "report" ? "example.com" : "example.com/" + mode;

    waitFor(function () {
      var host = document.getElementById("a11y-widget-business-root");
      var sr = host && host.shadowRoot;
      if (!sr) return null;
      // The conversation is the default entry; these states are built through
      // the form, which is one button away.
      if (!sr.querySelector("#a11y-url-input")) {
        // By position, not by its words: the label is translated, and an
        // English-only match left every non-English state stuck at the chat.
        // The only way to the form is "Scan a page behind a login", in the
        // box's start group, shown only once the message names an address, so
        // the harness types the address into the chat box first. It is the
        // group's only direct-child button carrying the phone-only icon: Add an
        // image is a direct child too (clicking it opens a file picker), and
        // Voice control's icon is inside .a11y-voice. If this finds nothing,
        // every report state of check:reflow fails as not built.
        var toForm = sr.querySelector(".a11y-chat .a11y-chat-box-start > button:has(> .a11y-chat-box-icon-phone)");
        if (toForm) { toForm.click(); return null; }
        var chatInput = sr.querySelector("#a11y-chat-input");
        if (chatInput && !chatInput.value) {
          var setDraft = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
          setDraft.call(chatInput, address);
          chatInput.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        }
        return null;
      }
      return sr.querySelector("form.a11y-url-form") ? sr : null;
    }, function (sr) {
      // That button opens the form with its login panel open. These states
      // are public scans, so shut it before anything is typed.
      var login = sr.querySelector('.a11y-login-toggle[aria-expanded="true"]');
      if (login) login.click();
      // Options first — they have to be set before the submit that reads them.
      if (params.get("scope") === "site") click(sr, "#a11y-scope-site");
      click(sr, params.get("audience") === "professional" ? "#a11y-aud-pro" : "#a11y-aud-biz");

      var input = sr.querySelector("#a11y-url-input");
      // React tracks the previous value on the DOM node, so assigning .value
      // directly is swallowed as a no-op change. Go through the native setter
      // and then announce it.
      var setValue = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype, "value"
      ).set;
      setValue.call(input, address);
      input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));

      sr.querySelector("form.a11y-url-form").requestSubmit();

      // &at=<id> parks a section at the top of the viewport once the report
      // exists. Scrolling from outside cannot be relied on: anything that
      // renders the page fresh — a screenshot tool, a visual diff — starts at
      // the top and races this auto-run, so it captures a short page and a
      // blank band where the section had not been built yet. Doing it here
      // means the scroll happens after the report does, every time.
      var at = params.get("at");
      if (at) {
        var id = at === "score" ? "a11y-score-heading" : at;
        waitFor(function () {
          return sr.getElementById(id);
        }, function (el) {
          // The heading, not its section: a section can start above its own
          // title wherever a band is stacked in front of it.
          el.scrollIntoView({ block: "start", behavior: "instant" });
          window.scrollBy(0, -24);
        });
      }
    });
  }

  //   ?fixture=chat           the conversation: asks to check example.com
  //   ?fixture=chat&nochat    the same with no assistant on the server
  if (mode === "chat") {
    waitFor(function () {
      var host = document.getElementById("a11y-widget-business-root");
      var sr = host && host.shadowRoot;
      return sr && sr.querySelector("#a11y-chat-input") ? sr : null;
    }, function (sr) {
      var input = sr.querySelector("#a11y-chat-input");
      // The box is a textarea; the setter has to match the element.
      var setValue = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
      setValue.call(input, "Can you check example.com for me?");
      input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      setTimeout(function () { sr.querySelector("form.a11y-chat-composer").requestSubmit(); }, 50);
    });
  }

  function click(sr, selector) {
    var el = sr.querySelector(selector);
    if (el) el.click();
  }

  // Polls rather than using MutationObserver: the widget mounts once, this
  // runs once, and a wrong answer here should be a warning in the console and
  // not a hang with no explanation.
  function waitFor(read, then) {
    var waited = 0;
    var tick = setInterval(function () {
      var found = read();
      if (found) { clearInterval(tick); then(found); return; }
      waited += 50;
      if (waited >= 10000) {
        clearInterval(tick);
        console.warn(
          "[dev-fixture] gave up waiting for the widget to mount; " +
          "?fixture=" + mode + " did not run."
        );
      }
    }, 50);
  }
})();
