/**
 * The names of the checks a scan can fail to finish.
 *
 * renderPage puts them in the report's incompleteChecks, buildConformance
 * turns them into "not measured" rows, and the widget prints them. They used
 * to be strings typed by hand in each place, and "256px-tall reflow" reached
 * the report without reaching the table: 1.4.10 read "no issues found" on a
 * page where half of its test never ran. The list is the type, so a name used
 * in one place and missing from another no longer compiles.
 */
export const INCOMPLETE_CHECKS = [
  "keyboard navigation",
  "mouse-only controls",
  "phone layout",
  "text resizing",
  "display preferences",
  "reading order",
  "reading level",
  "control boundaries",
  "state changes",
  "dark-scheme contrast",
  "phone-width contrast",
  "screen reader names",
  "320px reflow",
  "256px-tall reflow",
  "open dialogs",
  "dialog openers",
  "form errors",
] as const;

export type IncompleteCheck = (typeof INCOMPLETE_CHECKS)[number];
