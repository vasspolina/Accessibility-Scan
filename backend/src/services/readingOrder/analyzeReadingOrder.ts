import { randomUUID } from "node:crypto";
import type { ReadingOrderSignals } from "../render/renderPage.js";
import type { AccessibilityFinding } from "../../types/report.js";

// Visual order versus source order — WCAG 2.4.3 Focus Order (Level A).
//
// CSS can move things on screen without moving them in the document, and
// assistive technology follows the document. So a row can read left to right
// while the Tab key walks it right to left, and nothing about the page looks
// wrong until somebody tries to use it without a mouse.
//
// The detection lives in renderPage.collectReadingOrder, which starts from
// the CSS features that can cause it rather than from geometry, and only
// reports controls that share a visual row. The reasoning for both of those
// constraints, and the sites that forced them, is documented there.
//
// This criterion has been the last big Level A gap in the report for a while.
// It was deferred twice for being too false-positive-prone, on the assumption
// that it had to be solved by comparing positions. It did not.

const FOCUS_ORDER_URL = "https://www.w3.org/WAI/WCAG21/Understanding/focus-order.html";

export function evaluateReadingOrder(signals: ReadingOrderSignals): AccessibilityFinding[] {
  return (signals?.reorderedRows ?? []).map((row) => ({
    id: randomUUID(),
    source: "automated" as const,
    // Serious rather than critical: everything is still reachable, and the
    // damage is confusion and misplaced clicks rather than a blocked task.
    // The pair this most often applies to is a Cancel and a Submit button
    // swapped, where the cost of confusion is not small.
    severity: "serious" as const,
    category: "accessibility" as const,
    wcagCriterion: "2.4.3",
    wcagLevel: "A" as const,
    selector: row.selector,
    description: `On screen "${row.firstOnScreen}" comes first on this row, but in the page's code "${row.firstInDom}" does. CSS (${row.reason}) reorders them on screen only. The Tab key and screen readers follow the code, so they reach "${row.firstInDom}" first.`,
    suggestedFix: `Put the elements in the page's code in the order they should be read, and remove ${row.reason}. If the order has to change at different screen widths, the CSS reading-flow property makes the Tab key and screen readers follow the order on screen. Not every browser supports it yet, so for now keep the order on screen and in the code the same.`,
    ruleId: "reading-order-mismatch",
    helpUrl: FOCUS_ORDER_URL,
  }));
}
