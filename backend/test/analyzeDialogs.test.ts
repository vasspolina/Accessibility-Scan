import { describe, it, expect } from "vitest";
import { evaluateDialogs } from "../src/services/dialog/analyzeDialogs.js";
import type { DialogKeyboardResult, DialogOpenerResult, DomSignals } from "../src/services/render/renderPage.js";

type Dialog = DomSignals["dialogs"][number];

function dialog(overrides: Partial<Dialog> = {}): Dialog {
  return {
    selector: "div.modal",
    role: "dialog",
    isNativeDialog: false,
    hasAccessibleName: true,
    ariaModal: true,
    looksLikeModalOverlay: true,
    closeControl: { present: true, hasAccessibleName: true },
    hasFocusInside: true,
    visible: true,
    ...overrides,
  };
}

const rules = (ds: Dialog[]) => evaluateDialogs(ds).map((f) => f.ruleId);

describe("evaluateDialogs", () => {
  it("returns nothing when there are no dialogs", () => {
    expect(evaluateDialogs([])).toEqual([]);
  });

  it("returns nothing for a well-built, fully-labelled dialog", () => {
    expect(evaluateDialogs([dialog()])).toEqual([]);
  });

  it("flags an unlabelled close button as a serious accessibility issue", () => {
    const findings = evaluateDialogs([
      dialog({ closeControl: { present: true, hasAccessibleName: false } }),
    ]);
    const f = findings.find((x) => x.ruleId === "dialog-close-unlabeled");
    expect(f).toBeDefined();
    expect(f!.severity).toBe("serious");
    expect(f!.category).toBe("accessibility");
    expect(f!.wcagCriterion).toBe("4.1.2");
    expect(f!.helpUrl).toContain("dialog-modal");
  });

  it("does not flag a close button that has a real label", () => {
    expect(rules([dialog({ closeControl: { present: true, hasAccessibleName: true } })])).not.toContain(
      "dialog-close-unlabeled"
    );
  });

  it("flags an overlay that isn't marked up as a dialog (design-clarity)", () => {
    const findings = evaluateDialogs([
      dialog({ role: "", isNativeDialog: false, looksLikeModalOverlay: true, hasAccessibleName: false, closeControl: { present: true, hasAccessibleName: true } }),
    ]);
    const f = findings.find((x) => x.ruleId === "dialog-missing-role");
    expect(f).toBeDefined();
    expect(f!.category).toBe("design-clarity");
  });

  it("does not flag a role=dialog overlay for missing-role", () => {
    expect(rules([dialog({ role: "dialog" })])).not.toContain("dialog-missing-role");
  });

  it("flags a marked dialog with no accessible name", () => {
    const findings = evaluateDialogs([dialog({ role: "dialog", hasAccessibleName: false })]);
    const f = findings.find((x) => x.ruleId === "dialog-missing-name");
    expect(f).toBeDefined();
    expect(f!.wcagCriterion).toBe("4.1.2");
  });

  it("flags a pop-up with no identifiable close control", () => {
    expect(rules([dialog({ closeControl: null })])).toContain("dialog-no-close");
  });

  it("groups multiple offenders into one finding per rule with a count", () => {
    const findings = evaluateDialogs([
      dialog({ selector: "div.a", closeControl: { present: true, hasAccessibleName: false } }),
      dialog({ selector: "div.b", closeControl: { present: true, hasAccessibleName: false } }),
    ]);
    const close = findings.filter((f) => f.ruleId === "dialog-close-unlabeled");
    expect(close).toHaveLength(1);
    expect(close[0].description).toContain("2 pop-ups");
  });
});

describe("evaluateDialogs: what a real keyboard did to an open modal", () => {
  const probe = (o: Partial<DialogKeyboardResult> = {}): DialogKeyboardResult => ({
    selector: "#dlg",
    role: "dialog",
    focusMovedIn: true,
    closedByEscape: true,
    focusEscapes: true,
    focusLostAfterClose: false,
    ...o,
  });
  const ids = (p: DialogKeyboardResult) => evaluateDialogs([], [p]).map((f) => f.ruleId);

  it("says nothing about a modal that does everything right", () => {
    expect(ids(probe())).toEqual([]);
  });

  it("claims a keyboard trap only when Escape failed AND focus could not leave", () => {
    const findings = evaluateDialogs([], [probe({ closedByEscape: false, focusEscapes: false })]);
    const trap = findings.find((f) => f.ruleId === "dialog-keyboard-trap");
    expect(trap).toBeDefined();
    expect(trap!.severity).toBe("critical");
    expect(trap!.wcagCriterion).toBe("2.1.2");
    expect(trap!.wcagLevel).toBe("A");
  });

  it("does not claim a trap when Escape failed but focus could still leave", () => {
    // The distinction the whole probe exists to draw. Ignoring Escape is bad
    // manners; being unable to leave is a Level A failure. Reporting the
    // first as the second would be inventing a legal duty out of guidance.
    const found = ids(probe({ closedByEscape: false, focusEscapes: true }));
    expect(found).toContain("dialog-no-escape");
    expect(found).not.toContain("dialog-keyboard-trap");
    const noEscape = evaluateDialogs([], [probe({ closedByEscape: false, focusEscapes: true })])[0];
    expect(noEscape.wcagCriterion).toBeUndefined();
  });

  it("reports only the trap, not the lesser complaints about the same element", () => {
    expect(
      ids(probe({ closedByEscape: false, focusEscapes: false, focusMovedIn: false }))
    ).toEqual(["dialog-keyboard-trap"]);
  });

  it("flags a modal that appeared without taking focus", () => {
    expect(ids(probe({ focusMovedIn: false }))).toContain("dialog-focus-not-moved");
  });

  it("flags focus being dropped when the modal closes", () => {
    expect(ids(probe({ focusLostAfterClose: true }))).toContain("dialog-focus-lost-on-close");
  });

  it("does not complain about lost focus when the modal never closed", () => {
    // focusLostAfterClose is only meaningful once it actually closed.
    expect(
      ids(probe({ closedByEscape: false, focusEscapes: true, focusLostAfterClose: true }))
    ).not.toContain("dialog-focus-lost-on-close");
  });
});

describe("evaluateDialogs: dialogs that were never on screen", () => {
  // A page commonly ships several [role="dialog"] elements that stay hidden
  // until something opens them. Reporting those as pop-ups the visitor met
  // gave a finding nobody could place — no picture is possible, and "Dialog"
  // is the whole label.
  const hidden = (o: Partial<Dialog> = {}) => dialog({ visible: false, ...o });

  it("does not judge the close button of a dialog it never saw", () => {
    // A hidden dialog may well grow a close button when it opens — plenty are
    // built that way — so calling it closable or not is guessing at markup
    // that does not exist yet.
    expect(rules([hidden({ closeControl: null })])).not.toContain("dialog-no-close");
    expect(rules([dialog({ closeControl: null })])).toContain("dialog-no-close");
  });

  it("still reports a missing name on a hidden dialog", () => {
    // A name is in the markup whether or not the dialog is on screen, so this
    // one can be judged without seeing it.
    expect(rules([hidden({ hasAccessibleName: false })])).toContain("dialog-missing-name");
  });

  it("names a visible dialog rather than a hidden one, so it can be pictured", () => {
    const findings = evaluateDialogs([
      hidden({ selector: "#hidden-template", hasAccessibleName: false }),
      dialog({ selector: "#the-cookie-banner", hasAccessibleName: false }),
    ]);
    const f = findings.find((x) => x.ruleId === "dialog-missing-name");
    expect(f!.selector).toBe("#the-cookie-banner");
  });

  it("falls back to the first when none were visible", () => {
    const findings = evaluateDialogs([hidden({ selector: "#only-one", hasAccessibleName: false })]);
    expect(findings.find((x) => x.ruleId === "dialog-missing-name")!.selector).toBe("#only-one");
  });
});

describe("a pop-up whose own button closes it from the keyboard", () => {
  const base: DialogKeyboardResult = {
    selector: "#cookie",
    role: "dialog",
    focusMovedIn: true,
    closedByEscape: false,
    focusEscapes: true,
    focusLostAfterClose: false,
    keyboardExit: "Cookies weigeren",
  };

  it("is not a keyboard trap, though Escape fails and Tab cycles inside it", () => {
    // accessibility.nl: Tab stayed in the banner and Escape did nothing, but
    // "Cookies weigeren" closed it with Enter. That is a way out.
    const findings = evaluateDialogs([], [base]);
    expect(findings.map((f) => f.ruleId)).toEqual(["dialog-no-escape"]);
    expect(findings[0].description).toContain("Cookies weigeren");
  });

  it("still reports focus lost after that button closed it", () => {
    const ids = evaluateDialogs([], [{ ...base, focusLostAfterClose: true }]).map((f) => f.ruleId);
    expect(ids).toContain("dialog-focus-lost-on-close");
    expect(ids).not.toContain("dialog-keyboard-trap");
  });
});

describe("dialogs the scan opened from their controls", () => {
  const opened: DialogOpenerResult = {
    openerSelector: "#create",
    openerText: "Create account",
    dialogSelector: "#modal",
    name: "Create account",
    brokenLabelledBy: [],
    focusMovedIn: true,
    closedByEscape: true,
    focusAfterClose: "opener",
  };
  const ids = (r: DialogOpenerResult) => evaluateDialogs([], [], [r]).map((f) => f.ruleId);

  it("says nothing about one that is named, takes focus and gives it back", () => {
    expect(ids(opened)).toEqual([]);
  });

  it("names a dialog whose aria-labelledby points at a missing id", () => {
    const f = evaluateDialogs([], [], [{ ...opened, name: "", brokenLabelledBy: ["modal-title"] }]);
    expect(f.map((x) => x.ruleId)).toEqual(["dialog-missing-name"]);
    expect(f[0].description).toContain('"modal-title"');
    expect(f[0].description).toContain("Create account");
    expect(f[0].wcagCriterion).toBe("4.1.2");
  });

  it("reports focus that falls to the page on close, against 2.4.3", () => {
    const f = evaluateDialogs([], [], [{ ...opened, focusAfterClose: "body" }]);
    expect(f.map((x) => x.ruleId)).toEqual(["dialog-focus-lost-on-close"]);
    expect(f[0].wcagCriterion).toBe("2.4.3");
  });

  it("leaves focus that went somewhere other than the body alone", () => {
    expect(ids({ ...opened, focusAfterClose: "elsewhere" })).toEqual([]);
  });

  it("does not repeat a name finding the load-time rule already makes", () => {
    const found = evaluateDialogs(
      [dialog({ selector: "#modal", hasAccessibleName: false, visible: false })],
      [],
      [{ ...opened, name: "" }]
    ).filter((f) => f.ruleId === "dialog-missing-name");
    expect(found).toHaveLength(1);
  });
});
