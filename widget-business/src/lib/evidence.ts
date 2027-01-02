import type { AccessibilityFinding } from "../api/scanClient";

/** The element's tag, read from the captured markup. */
export function tagOf(finding: Pick<AccessibilityFinding, "elementSnippet">): string | undefined {
  return finding.elementSnippet?.match(/^\s*<([a-z][a-z0-9-]*)/i)?.[1]?.toLowerCase();
}

export interface PlacedNote {
  mark: string;
  note: string;
  at: number;
}

/**
 * The server's code notes that can be shown on this snippet: each mark found
 * in it, in the order it stands there, none overlapping the one before. A
 * note whose mark is not in the snippet is left out, not shown beside code
 * that does not hold it.
 */
export function notesIn(finding: Pick<AccessibilityFinding, "elementSnippet" | "codeNotes">): PlacedNote[] {
  const code = finding.elementSnippet ?? "";
  const placed: PlacedNote[] = [];
  for (const n of finding.codeNotes ?? []) {
    if (!n.mark || !n.note) continue;
    const at = code.indexOf(n.mark);
    if (at >= 0) placed.push({ mark: n.mark, note: n.note, at });
  }
  placed.sort((a, b) => a.at - b.at);
  let end = 0;
  return placed.filter((n) => {
    if (n.at < end) return false;
    end = n.at + n.mark.length;
    return true;
  });
}

export interface CodePart {
  text: string;
  /** Set on a marked part: the note's place in the list, from 1. */
  note?: number;
}

/** The snippet cut into plain and marked parts, in order. */
export function codeParts(code: string, notes: PlacedNote[]): CodePart[] {
  const parts: CodePart[] = [];
  let pos = 0;
  notes.forEach((n, i) => {
    if (n.at > pos) parts.push({ text: code.slice(pos, n.at) });
    parts.push({ text: n.mark, note: i + 1 });
    pos = n.at + n.mark.length;
  });
  if (pos < code.length) parts.push({ text: code.slice(pos) });
  return parts;
}

/** What was measured on the element, less the lines a code note already says. */
export function measuredLines(finding: Pick<AccessibilityFinding, "measured">, notes: PlacedNote[]): string[] {
  const said = new Set(notes.map((n) => n.note));
  return (finding.measured ?? []).filter((m) => m && !said.has(m));
}
