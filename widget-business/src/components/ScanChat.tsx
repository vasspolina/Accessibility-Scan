import { chatWhen, WHEN_GAP_MS } from "../lib/chatWhen";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type FormEvent, type MutableRefObject, type ReactNode } from "react";
import { t, tf } from "../lib/strings";
import { getLang, LANG_NAMES, SUPPORTED_LANGS } from "../lib/i18n";
import { CAPS_RUN, smarten } from "../lib/typography";
import { Button } from "./Button";
import { LanguageMenu } from "./LanguageMenu";
import { BlockedNotice } from "./BlockedNotice";
import { VoiceControl } from "./VoiceControl";
import type { Lang } from "../lib/i18n";
import type { AccessibilityReport, SiteAudit } from "../api/scanClient";
import {
  addressIn,
  appendUser,
  beforeLastAnswer,
  ChatError,
  ChatUnavailableError,
  sendChatTurn,
  sourcesOf,
  textOf,
  unansweredToolUses,
  type ChatBlock,
  type ChatMessage,
  type ChatSource,
} from "../api/chatClient";
import { digestAudit, digestReport } from "../lib/reportDigest";
import { NARRATION_STEPS, narrationIndex, narrationLabel } from "../lib/scanNarration";
import { SHOWABLE, sectionForCommand, sectionLabel, type SectionKey } from "../lib/sections";
import { pickOpeningPrompts, OPENING_PROMPTS } from "../lib/openingPrompts";
import { addressToConfirm, tabSuggestion } from "../lib/chatSuggest";
import { planSteps } from "../lib/testPlan";
import {
  deleteChat,
  historyFromTurns,
  loadChats,
  newChatId,
  saveChat,
  settleTurn,
  titleOf,
  CHAT_ARCHIVE_KEY,
  type SavedChat,
} from "../lib/chatArchive";
import {
  chatUsesResult,
  deleteChatResult,
  getChatResult,
  pruneChatResults,
  putChatResult,
  type ChatResult,
} from "../lib/chatResults";
import { Icon } from "./Icon";
import { ScoreHandChecks } from "./ScoreGauge";
import {
  IMAGE_TYPES,
  MAX_IMAGE_CHARS_TOTAL,
  MAX_IMAGES_PER_CONVERSATION,
  MAX_IMAGES_PER_MESSAGE,
  imageBlock,
  imageLoad,
  imageSrc,
  readImage,
  type ChatImage,
} from "../lib/chatImages";

/**
 * The whole checker, as one conversation with an assistant.
 *
 * The person says what to check. The assistant starts the scan and says so,
 * with one line per step as the pipeline crosses it, each filled in with
 * what the report found there once it lands. Every part of the report —
 * score, findings, legal checklist, statement, VPAT, simulator, settings —
 * appears in the conversation: after a scan, when asked for, or from the
 * buttons under it. (Typing /checklist and the like still works; it is no
 * longer advertised.) There is no separate report page in this reading; the
 * form keeps that one, one button away, and stays the way to scan behind a
 * login.
 *
 * A plain assistant chat, on purpose: no glyph marks and no monospace tool
 * lines.
 *
 * Accessibility, decided rather than defaulted:
 *  - The thread is a plain ordered list, not a live region; streamed text
 *    in one is re-announced on every chunk. A finished reply is announced
 *    once, through the status region at the end.
 *  - Every message names its speaker in text. The step dots are decoration
 *    and hidden from assistive technology.
 *  - Each report block is a native <details>, open by default.
 *  - The composer is pinned to the bottom of the screen, and anything that
 *    takes focus underneath it is scrolled clear (WCAG 2.4.11).
 */

export type ScanOutcome =
  | { kind: "report"; report: AccessibilityReport }
  | { kind: "audit"; audit: SiteAudit }
  | { kind: "blocked"; message: string }
  | { kind: "error"; message: string };

/** Where a streamed chunk of a reply began, and when it arrived. The
 *  chunk fades in from that point; the mark is dropped once it has. */
type Mark = { at: number; t: number };

/** A reply while it streams may be out on the web: `searching` is set while
 *  a search runs (null until its query is known), and cleared by the next
 *  words. `sources` are the pages the finished reply cites. */
type Turn =
  | {
      id: number;
      who: "you" | "checker";
      text: string;
      /** When the reader sent it (ms); drawn as a date line over the message
       *  (chatWhen). Older saved turns have none. */
      at?: number;
      streaming?: boolean;
      marks?: Mark[];
      searching?: string | null;
      sources?: ChatSource[];
      /** A reply that failed: the error line, with Try again under it while
       *  it is the last turn. */
      failed?: boolean;
      /** A reply cut off by Stop: what had arrived, with Try again under it. */
      stopped?: boolean;
      /** Pictures the reader attached to this message; never stored in the
       *  archive (settleTurn). */
      images?: ChatImage[];
    }
  | { id: number; who: "scan"; url: string; state: "running" | "done" | "failed"; steps: string[]; seconds?: number; resultKey?: string }
  | { id: number; who: "block"; section: SectionKey; resultKey: string }
  | { id: number; who: "notice"; message: string };

/** What the rest of the widget may ask of the conversation: a re-run from
 *  the settings block or the top bar arrives as a scan in the thread, and
 *  the stop-press link can ask for the findings it points at. */
export interface ChatApi {
  rerun: (url: string, scope: "page" | "site", aiReview: boolean) => void;
  show: (key: SectionKey) => void;
  /** A question from a report block in the thread (Learn more), with the
   *  help page it came from shown as the reply's source. */
  ask: (text: string, source: ChatSource) => void;
  /** A message typed on the page that opened the scanner, sent as if typed
   *  in the box here: an address on its own is scanned, anything else is a
   *  question. */
  send: (text: string) => void;
  /** Puts the cursor in the message box. */
  focus: () => void;
}

/** Past this, the next message starts a fresh API conversation seeded with
 *  the latest report, rather than running into the server's caps (60
 *  messages, 400k characters) mid-turn. The thread on screen is kept. */
// The chat-frame demo build (`vite build --mode chat-app`, demo-chat-app.html)
// takes a placeholder in the box and tooltip words on the rail's icon
// buttons. A build-time constant, so the product bundle is unchanged.
const CHAT_APP = import.meta.env.MODE === "chat-app";
// The spark demo names the tool in its top bar; the product does not.
const SPARK = ["spark", "rows", "grid"].includes(import.meta.env.MODE);
/** The scanner page opens on five questions, the other builds on three. */
const OPENING_COUNT = SPARK ? 5 : 3;
/** The spark panel takes this long to open and shut; its stylesheet's
 *  --sp-panel-time is the same figure. */
const PANEL_MS = 350;
/** Under this width the spark panel is a drawer over a dimmed page; from it
 *  up, a column that opens over the page's left edge and leaves the
 *  conversation where it is. The stylesheet's breakpoint. */
const DRAWER_QUERY = "(max-width: 760px)";
/** Whether the wide panel was left open, so a reload finds it as it was. */
const PANEL_KEY = "a11y-chats-open";

function matches(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

/** True while the window matches the query; false where there is no
 *  matchMedia to ask. */
function useMatches(query: string): boolean {
  const [hit, setHit] = useState(() => matches(query));
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(query);
    const sync = () => setHit(list.matches);
    sync();
    list.addEventListener("change", sync);
    return () => list.removeEventListener("change", sync);
  }, [query]);
  return hit;
}

function storedPanelOpen(): boolean {
  if (!SPARK || matches(DRAWER_QUERY)) return false;
  try {
    return window.localStorage.getItem(PANEL_KEY) === "1";
  } catch {
    return false;
  }
}

const MAX_HISTORY_MESSAGES = 50;
const MAX_HISTORY_CHARS = 300_000;

let nextId = 1;

/** Paragraphs, hyphen and numbered lists, fenced code blocks, **bold**,
 *  `code` and links: the formatting the model writes. Built as elements,
 *  never as HTML: the text comes from a model, and none of it should reach
 *  a parser. A link is drawn only for an http or https address.
 *
 *  A paragraph may open with a sentence and go on as a list ("Start with
 *  these three:" then the items, one newline apart). Only all-list
 *  paragraphs used to become lists, so on production those items ran
 *  inline, hyphens and all, and backticks showed as backticks.
 *
 *  Code blocks are cut out first, because the code inside may hold blank
 *  lines and list-like lines. A block still streaming in has no closing
 *  fence yet, and is drawn as code up to the end. */
export function renderReply(text: string, marks?: Mark[]): ReactNode {
  const out: ReactNode[] = [];
  splitFences(marks?.length ? withMarks(text, marks) : text).forEach((seg, s) => {
    if (seg.code !== undefined) {
      if (seg.code.trim()) out.push(<CodeCard key={`c${s}`} code={seg.code.replace(/\n+$/, "")} />);
    } else renderProse(seg.text, `t${s}`, out);
  });
  return out;
}

/** A fenced block as a card to copy from: the assistant writes templates to
 *  fill in, such as an issue report. Copy takes the code without the streaming
 *  marks, so what pastes is what was written. */
function CodeCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code.replace(SENTINELS, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the text is on screen to select by hand.
    }
  }
  return (
    <div className="a11y-chat-copy">
      <div className="a11y-chat-copy-bar">
        <button type="button" className="a11y-btn a11y-btn-ghost a11y-btn-md a11y-chat-copy-btn" onClick={copy}>
          {copied ? t("Copied") : t("Copy")}
          <Icon name={copied ? "checkmark" : "copy"} />
        </button>
      </div>
      <pre className="a11y-chat-pre">
        <code>{fade(code, null)}</code>
      </pre>
      {/* The button's own text changing is not reliably announced; this
          mounted status region is. */}
      <span className="a11y-sr-only" role="status">
        {copied ? t("Copied to clipboard") : ""}
      </span>
    </div>
  );
}

/** How long a chunk fades in for (matches the CSS), and so how long its
 *  mark is kept. */
export const FADE_MS = 500;

/** A line for a wait, with the points coming on one by one. The sentence
 *  ends in an ellipsis; the points stand in for it, and only the words are
 *  read out. */
function waiting(label: ReactNode): ReactNode {
  return (
    <p className="a11y-chat-thinking">
      {label}
      <span className="a11y-chat-dots" aria-hidden="true">
        <span>.</span>
        <span>.</span>
        <span>.</span>
      </span>
    </p>
  );
}

/** "Searching the web for {query}" with the query set into the translated
 *  sentence, or the sentence without it while the query is still coming. */
function searchingLine(query: string | null): ReactNode {
  if (query === null) return t("Searching the web…").replace(/(…|\.{3})$/, "");
  const [before, after] = t("Searching the web for {query}…").replace(/(…|\.{3})$/, "").split("{query}");
  return urlInSentence(before, query, after);
}

/** An address set into its translated sentence. The address may break at any
 *  character (a long one must fit 320px), and that let the line break between
 *  its last letter and the full stop after it, so "Checking
 *  https://example.com." left the stop alone at the start of the next line. The
 *  last letter and the punctuation that closes on it are held together; the
 *  rest of the address still breaks. */
function urlInSentence(before: string, url: string, after: string): ReactNode {
  const close = after.match(/^\p{P}+/u)?.[0];
  if (!close || url.length < 2) {
    return (
      <>
        {before}
        <span className="a11y-chat-url">{url}</span>
        {after}
      </>
    );
  }
  return (
    <>
      {before}
      <span className="a11y-chat-url">{url.slice(0, -1)}</span>
      <span className="a11y-chat-url-end">
        <span className="a11y-chat-url">{url.slice(-1)}</span>
        {close}
      </span>
      {after.slice(close.length)}
    </>
  );
}

// A chunk's start is marked in the text with a private-use character, so
// the mark rides through the paragraph and list parsing untouched and is
// read back where the words are finally set. The character carries the
// mark's number, which keys the span so React keeps it — and its running
// animation — across the re-render each next chunk causes.
const MARK_BASE = 0xe000;
const SENTINEL = /([\uE000-\uEFFF])/;
const SENTINELS = /[\uE000-\uEFFF]/g;

/** The text with a sentinel at the start of each chunk. A mark that would
 *  land on a fence line, a blank line or inside a list marker is moved to
 *  the first word after it, so it never changes what the line is. */
function withMarks(text: string, marks: Mark[]): string {
  const at = new Map<number, number>();
  marks.forEach((m, i) => {
    const off = settle(text, m.at);
    if (off !== null && !at.has(off)) at.set(off, i);
  });
  let out = text;
  [...at.entries()]
    .sort((a, b) => b[0] - a[0])
    .forEach(([off, i]) => {
      out = out.slice(0, off) + String.fromCharCode(MARK_BASE + (i & 0xfff)) + out.slice(off);
    });
  return out;
}

const LEAD = /^\s*(?:[-•*]\s+|\d+[.)]\s+|#{1,6}\s+)?/;

function settle(text: string, off: number): number | null {
  for (;;) {
    if (off >= text.length) return null;
    const lineStart = text.lastIndexOf("\n", off - 1) + 1;
    const nl = text.indexOf("\n", off);
    const lineEnd = nl < 0 ? text.length : nl;
    const line = text.slice(lineStart, lineEnd);
    const lead = LEAD.exec(line)![0].length;
    if (FENCE.test(line) || lead === line.length) {
      off = lineEnd + 1;
      continue;
    }
    return Math.max(off, lineStart + lead);
  }
}

/** The words, with each chunk that is still arriving wrapped so it fades
 *  in. Prose is typeset (`lang`); code is not (null). */
/** Runs of capitals in prose (WCAG, ARIA, AA) set a size smaller and
 *  evenly spaced, as abbreviations are set in good typesetting:
 *  they stop shouting in the line. Words stay whole; only the run is wrapped. */
function capsWrap(text: string): ReactNode {
  const parts = text.split(CAPS_RUN);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    i % 2 ? (
      <span key={i} className="a11y-caps">
        {part}
      </span>
    ) : (
      part
    )
  );
}

function fade(text: string, lang: string | null): ReactNode {
  const set = (piece: string, prev: string): ReactNode =>
    lang === null
      ? piece
      : capsWrap(
          prev
            ? // The piece before decides whether a quote opens or closes: a
              // space before it opens, anything else closes.
              smarten((/[\s(\[\u2013\u2014]$/.test(prev) ? " " : "x") + piece, lang).slice(1)
            : smarten(piece, lang)
        );
  if (!SENTINEL.test(text)) return set(text, "");
  const parts = text.split(SENTINEL);
  const out: ReactNode[] = [];
  let prev = "";
  for (let i = 0; i < parts.length; i += 2) {
    const piece = parts[i];
    if (piece) {
      const typeset = set(piece, prev);
      out.push(
        i ? (
          <span key={parts[i - 1].charCodeAt(0)} className="a11y-chat-new">
            {typeset}
          </span>
        ) : (
          typeset
        )
      );
      prev = piece;
    }
  }
  return out;
}

type Segment = { text: string; code?: undefined } | { code: string; text?: undefined };

const FENCE = /^\s*```/;

function splitFences(text: string): Segment[] {
  const segs: Segment[] = [];
  let prose: string[] = [];
  let code: string[] | null = null;
  for (const line of text.split("\n")) {
    if (code === null) {
      if (FENCE.test(line)) {
        if (prose.length) segs.push({ text: prose.join("\n") });
        prose = [];
        code = [];
      } else prose.push(line);
    } else if (/^\s*```\s*$/.test(line)) {
      segs.push({ code: code.join("\n") });
      code = null;
    } else code.push(line);
  }
  if (code !== null) segs.push({ code: code.join("\n") });
  else if (prose.length) segs.push({ text: prose.join("\n") });
  return segs;
}

// **bold**, *emphasis*, `code`, [text](https://…), and a bare https://…
// address. A bare address stops before trailing punctuation, so a
// sentence's full stop is not swallowed into the link. Single-star
// emphasis asks for an italic, which Jokker does not have (a sloped roman
// is not one), so its words are set plain and the stars
// dropped: the statement's note showed them as "*Note: …*".
const INLINE = /(\*\*[^*]+?\*\*|(?<![\p{L}\p{N}*])\*(?![\s*])[^*\n]+?(?<![\s*])\*(?![\p{L}\p{N}*])|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>()]*[^\s<>().,;:!?'"])/gu;

function inline(line: string): ReactNode[] {
  return line.split(INLINE).map((part, i) => {
    if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{fade(part.slice(2, -2), null)}</strong>;
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*") && !part.startsWith("**")) return fade(part.slice(1, -1), getLang());
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) return <code key={i}>{fade(part.slice(1, -1), null)}</code>;
    const md = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (md) return link(md[2], md[1], i);
    if (/^https?:\/\//.test(part)) return link(part, part, i);
    return fade(part, getLang());
  });
}

function link(href: string, label: string, key: number): ReactNode {
  return (
    <a key={key} href={href.replace(SENTINELS, "")} target="_blank" rel="noopener noreferrer">
      {fade(label, null)}
      <span className="a11y-sr-only"> {t("(opens in a new tab)")}</span>
    </a>
  );
}

const BULLET = /^\s*[-•*]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;
// Headings are not asked for, but a model writes one now and then; it reads
// as a bold line rather than as hashes.
const HEADING = /^\s*#{1,6}\s+/;

function renderProse(text: string, prefix: string, out: ReactNode[]) {
  text
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .forEach((para, i) => {
      let sentences: string[] = [];
      let items: string[] = [];
      let ordered = false;
      let part = 0;
      const key = () => `${prefix}.${i}.${part++}`;
      const flushText = () => {
        if (sentences.length) out.push(<p key={key()}>{inline(sentences.join(" "))}</p>);
        sentences = [];
      };
      const flushList = () => {
        const plan = ordered ? planSteps(items) : null;
        if (plan) {
          // A test plan: one tile per step. Still an ordered list, so a
          // reader hears how many steps there are; the figure is drawn as
          // text so it is read with the step.
          out.push(
            <ol key={key()} className="a11y-chat-plan" role="list">
              {plan.map((step, j) => (
                <li key={j} className="a11y-chat-plan-step">
                  <span className="a11y-chat-plan-no">{step.number}</span>
                  <strong className="a11y-chat-plan-title">{inline(step.title)}</strong>
                  {step.body && <span className="a11y-chat-plan-text">{inline(step.body)}</span>}
                </li>
              ))}
            </ol>
          );
        } else if (items.length) {
          const lis = items.map((l, j) => <li key={j}>{inline(l.replace(ordered ? NUMBERED : BULLET, ""))}</li>);
          // A numbered list that resumes after a code block keeps its count.
          const start = ordered ? parseInt(items[0], 10) : 1;
          out.push(
            ordered ? (
              <ol key={key()} role="list" start={start > 1 ? start : undefined}>
                {lis}
              </ol>
            ) : (
              <ul key={key()}>{lis}</ul>
            )
          );
        }
        items = [];
      };
      for (const line of para.split("\n").filter((l) => l.trim())) {
        const isBullet = BULLET.test(line);
        const isNumbered = !isBullet && NUMBERED.test(line);
        if (HEADING.test(line)) {
          flushText();
          flushList();
          out.push(
            <p key={key()}>
              <strong>{inline(line.replace(HEADING, ""))}</strong>
            </p>
          );
        } else if (isBullet || isNumbered) {
          flushText();
          if (items.length && ordered !== isNumbered) flushList();
          ordered = isNumbered;
          items.push(line);
        } else if (items.length && /^\s{2,}\S/.test(line)) {
          // An indented line under a list item carries on that item (a
          // step's instruction set under its name).
          items[items.length - 1] += " " + line.trim();
        } else {
          flushList();
          sentences.push(line.trim());
        }
      }
      flushText();
      flushList();
    });
}

function outcomeLine(outcome: ScanOutcome): string {
  // Whole sentences only: a line stitched from translated fragments reads
  // wrong in every language but English.
  switch (outcome.kind) {
    case "report":
      return `${t("Scan finished.")} ${t("Score")} ${outcome.report.score}/100.`;
    case "audit":
      return t("Scan finished.");
    case "blocked":
    case "error":
      return outcome.message;
  }
}

const resultKeyOf = (o: { scannedAt: string }) => o.scannedAt;

/** The incomplete-check labels (the backend's render/incompleteChecks.ts)
 *  that belong to each step's line. A step whose check did not finish says
 *  so: "Nothing found" over a check that never ran reads as a pass. A check
 *  stands under the step that counts its findings, so form errors and the
 *  256px-tall window are under the rules and not under the phone. */
export const STEP_CHECKS: Record<string, string[]> = {
  rules: ["form errors", "256px-tall reflow"],
  "screen-reader": ["screen reader names"],
  keyboard: ["keyboard navigation", "mouse-only controls", "state changes", "open dialogs", "dialog openers"],
  "text-resize": ["text resizing"],
  phone: ["phone layout", "phone-width contrast", "320px reflow"],
};

/** Findings each step produces, by rule id. The dialog rules named here are
 *  the ones the keyboard probe raises; the static dialog-* rules come from
 *  the page rules and are counted there. */
const KEYBOARD_RULES = new Set([
  "dialog-keyboard-trap",
  "dialog-no-escape",
  "dialog-focus-not-moved",
  "dialog-focus-lost-on-close",
  "activation-stale-state",
  "forced-colors-focus-lost",
  "consent-blocks-reader",
]);
const isKeyboard = (r: string) => r.startsWith("keyboard-") || KEYBOARD_RULES.has(r);
const isTextResize = (r: string) => r.startsWith("text-");
const isPhone = (r: string) => r.startsWith("mobile-") || r === "color-contrast-mobile";

/** What the report found at one step of the scan, for its line. Counts of
 *  accessibility findings, each on exactly one line — read from the report,
 *  never guessed. */
export function stepResult(step: string, report: AccessibilityReport): string | null {
  const accessibility = report.findings.filter((f) => f.category === "accessibility");
  const count = (test: (ruleId: string) => boolean) => accessibility.filter((f) => f.ruleId && test(f.ruleId)).length;
  const unfinished = (STEP_CHECKS[step] ?? []).some((c) => report.meta.incompleteChecks?.includes(c));
  const found = (n: number) =>
    unfinished
      ? n
        ? `${n} ${t("found")}. ${t("Did not finish")}`
        : t("Did not finish")
      : n
        ? `${n} ${t("found")}`
        : t("Nothing found");
  switch (step) {
    case "load": {
      // The page's own load. renderTimeMs runs to the end of every probe,
      // and a site owner reads that figure as their site being slow.
      const phases = report.meta.renderPhaseMs;
      const ms = phases ? (phases.goto ?? 0) + (phases.subresources ?? 0) : 0;
      return ms ? `${(ms / 1000).toFixed(1)}s` : null;
    }
    case "rules":
      return found(
        accessibility.filter(
          (f) => f.source === "automated" && !(f.ruleId && (isKeyboard(f.ruleId) || isTextResize(f.ruleId) || isPhone(f.ruleId)))
        ).length
      );
    case "screen-reader":
      return report.screenReaderScript ? found(report.screenReaderScript.lines.filter((l) => l.issue).length) : null;
    case "keyboard": {
      // A walk cut short by its cap is a walk that ran: "first 400 stops",
      // not "Did not finish", unless another keyboard check really did not
      // finish. spiegel.de has more stops than the cap and read as broken.
      const cut = report.meta.tabWalkStops;
      const otherUnfinished = STEP_CHECKS.keyboard
        .filter((c) => c !== "keyboard navigation")
        .some((c) => report.meta.incompleteChecks?.includes(c));
      if (unfinished && cut && !otherUnfinished) {
        const n = count(isKeyboard);
        const first = t("first {n} Tab stops checked").replace("{n}", String(cut));
        return `${n ? `${n} ${t("found")}` : t("Nothing found")} (${first})`;
      }
      return found(count(isKeyboard));
    }
    case "text-resize":
      return found(count(isTextResize));
    case "phone":
      return found(count(isPhone));
    case "ai-review": {
      const status = report.meta.aiReviewStatus;
      if (status === "completed") return found(report.findings.filter((f) => f.source === "ai-review").length);
      // Asked for, announced, and then skipped: the line must not sit there
      // looking as if it ran.
      return status === "disabled_by_request" ? null : t("Did not run");
    }
    case "report":
      return `${t("Score")} ${report.score}/100`;
    default:
      return null;
  }
}

export function ScanChat({
  apiBase,
  loading,
  milestones,
  elapsed,
  reducedMotion,
  report,
  audit,
  onScan,
  onSignInForm,
  onReportBarrier,
  audience,
  onAudienceChange,
  barrier = null,
  onLeaveBarrier,
  renderSection,
  availableSections,
  language,
  onLanguageChange,
  hidden = false,
  apiRef,
  resultPrivate = false,
  onRestore,
}: {
  apiBase: string;
  loading: boolean;
  /** Milestone ids of the running scan, in arrival order. */
  milestones: string[];
  elapsed: number;
  reducedMotion: boolean;
  report: AccessibilityReport | null;
  audit: SiteAudit | null;
  onScan: (url: string, scope: "page" | "site", aiReview: boolean) => Promise<ScanOutcome>;
  /** Opens the scan form, the one way to scan behind a login: a password
   *  typed into the chat would pass through the model. */
  onSignInForm: () => void;
  /** Opens Report a barrier, the assistive-technology pilot's conversation.
   *  Optional: without it the panel shows no entry for it. */
  onReportBarrier?: () => void;
  /** Which reading of the report is on screen, and the switch for it in the
   *  top menu. */
  audience?: "business" | "professional";
  onAudienceChange?: (mode: "business" | "professional") => void;
  /** Report a barrier, open: it takes the conversation's place inside the chat,
   *  so the Conversations panel and the language stay beside it, and the thread
   *  underneath is kept for the way back. */
  barrier?: ReactNode;
  /** Closes Report a barrier. New chat and a past conversation call it, so
   *  they show the thread they open instead of leaving the barrier on top. */
  onLeaveBarrier?: () => void;
  renderSection: (key: SectionKey) => ReactNode;
  availableSections: SectionKey[];
  language: Lang;
  onLanguageChange: (lang: Lang) => void;
  /** Behind the form. Stays mounted, so the thread and the history survive
   *  the trip and a turn in flight lands where it belongs, but renders
   *  nothing — its blocks carry the same ids as the page reading. */
  hidden?: boolean;
  apiRef?: MutableRefObject<ChatApi | null>;
  /** The result on screen came from a scan behind a login: it describes a
   *  private page and is never stored with a conversation. */
  resultPrivate?: boolean;
  /** Puts a reopened conversation's result back on screen, without
   *  scanning again. */
  onRestore?: (result: ChatResult) => void;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  /** Pictures waiting to go with the next message, and the line that says
   *  why a file was refused. */
  const [attached, setAttached] = useState<ChatImage[]>([]);
  const [attachNote, setAttachNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  // The opening questions: drawn fresh on every load, one from each group, each
  // in a different layout.
  const [picks, setPicks] = useState(() => pickOpeningPrompts(Math.random, [], OPENING_COUNT));
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  // The demo view's Copy under a finished reply: which reply was copied.
  const [copiedId, setCopiedId] = useState<number | null>(null);
  /** Where the reader was before the conversation took them to a block:
   *  the scroll position and what had focus. While it is set, the dock
   *  offers Back, to return to where they were before the block opened. */
  const [backTo, setBackTo] = useState<{ y: number; el: HTMLElement | null } | null>(null);
  /** A block just added at the reader's request, to take focus once it is
   *  in the thread: the chip that asked for it is gone by then. */
  const focusBlock = useRef<number | null>(null);
  // The conversation in the API's shape. Append-only — see chatClient.
  const history = useRef<ChatMessage[]>([]);
  /** Stop: aborts the reply streaming in. */
  const stopRef = useRef<AbortController | null>(null);
  /** A message sent while the assistant was still thinking or a scan was
   *  running: a reply in progress is stopped, a scan is let finish, and the
   *  message goes as soon as the chat is free. */
  const queued = useRef<{ text: string; images: ChatImage[] } | null>(null);
  /** The last question sent, for Try again under a reply that failed. */
  const lastAsk = useRef<{ text: string; images: ChatImage[]; source?: ChatSource } | null>(null);
  /** Whether the reader is at the foot of the page: a streaming reply is
   *  followed down only then, so scrolling up to read stays put. */
  const atBottom = useRef(true);
  // Once the server says it has no assistant, stop asking it every turn.
  const assistantDown = useRef(false);
  // Which result the assistant has already been given, so a scan started
  // from the form reaches the conversation once and only once.
  const sharedScan = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  // Mirrors `turns` for code that runs between renders.
  const turnsRef = useRef<Turn[]>([]);
  /** The conversations panel: past threads kept in this browser
   *  (lib/chatArchive.ts), and which one is on screen. A thread gets its id
   *  with its first question, so an empty one is never listed. */
  const [chats, setChats] = useState<SavedChat[]>(() => loadChats());
  const [chatId, setChatId] = useState<string | null>(null);
  /** On a phone the panel is folded behind a toggle; on a wider screen it
   *  is always open and the toggle is not drawn. */
  const [panelOpen, setPanelOpen] = useState(storedPanelOpen);
  /** The spark panel is kept drawn while it shuts, so it moves out of view
   *  before it goes. aria-expanded follows panelOpen at once. */
  const [panelLeaving, setPanelLeaving] = useState(false);
  const panelWasOpen = useRef(panelOpen);
  const panelRef = useRef<HTMLElement>(null);
  const panelToggleRef = useRef<HTMLButtonElement>(null);
  /** A finger moving the drawer: where it went down, and whether the move
   *  has turned out sideways (true), up and down (false) or neither yet. */
  const panelDrag = useRef<{ x: number; y: number; at: number; scale: number; width: number; sideways: boolean | null } | null>(null);
  const panelIsDrawer = useMatches(DRAWER_QUERY) && SPARK;
  /** From this width New chat, Report a barrier and the two readings fit
   *  in the top bar beside the language; under it they sit in the panel. */
  const actionsOnTop = useMatches("(min-width: 840px)") && SPARK;
  // The drawer covers the page, so the page behind it takes no focus.
  const behindDrawer = panelIsDrawer && panelOpen ? { inert: "" } : {};
  // The phone's Sections drawer at the top of the screen.
  const [sectionsOpen, setSectionsOpen] = useState(false);
  /** The thread just opened from the panel: saving it again unchanged
   *  would move it to the top as if it had been added to. */
  const opened = useRef<Turn[] | null>(null);
  /** The conversation last opened from the panel, for its result arriving
   *  from IndexedDB after the reader has moved on. */
  const openingId = useRef<string | null>(null);

  const currentKey = report ? resultKeyOf(report) : audit ? resultKeyOf(audit) : null;
  // Read through refs by the async turn handlers: a turn's closure belongs
  // to the render it started in, which was before the report existed.
  const currentKeyRef = useRef(currentKey);
  currentKeyRef.current = currentKey;
  const availableRef = useRef(availableSections);
  // The spark look opens the checks by hand in a drawer under the score, so
  // its chat offers no separate section for them: no chip, no menu entry,
  // and the assistant cannot show one.
  const chatSections = SPARK ? availableSections.filter((k) => k !== "handchecks") : availableSections;
  availableRef.current = chatSections;
  const focusInput = () => rootRef.current?.querySelector<HTMLTextAreaElement>("#a11y-chat-input")?.focus();

  /** Back to the composer after a turn — unless focus has gone somewhere on
   *  purpose since: a block the reader was taken to, something they tabbed
   *  to during a minute-long scan, or the host page around the widget. */
  function returnFocus() {
    const root = rootRef.current;
    if (!root) return;
    const scope = root.getRootNode() as Document | ShadowRoot;
    if (scope instanceof ShadowRoot) {
      const outer = document.activeElement;
      if (outer && outer !== document.body && outer !== scope.host) return;
    }
    const active = scope.activeElement;
    if (active && active !== document.body && !dockRef.current?.contains(active)) return;
    focusInput();
  }

  const setAll = (next: Turn[]) => {
    turnsRef.current = next;
    setTurns(next);
  };
  const add = (turn: Turn) => setAll([...turnsRef.current, turn]);
  const patch = (id: number, change: Partial<Turn>) =>
    setAll(turnsRef.current.map((x) => (x.id === id ? ({ ...x, ...change } as Turn) : x)));

  /** Remembers where the reader is, so Back can return them there. */
  function markBack() {
    const scope = rootRef.current?.getRootNode() as Document | ShadowRoot | undefined;
    const active = scope?.activeElement as HTMLElement | null | undefined;
    // A control that is about to vanish (a chip for the section being
    // shown) is no place to come back to: the composer is.
    const el = active && !active.closest(".a11y-chat-suggest") ? active : null;
    setBackTo({ y: window.scrollY, el });
  }

  function goBack() {
    const target = backTo;
    setBackTo(null);
    if (!target) return;
    window.scrollTo({ top: target.y, behavior: "instant" as ScrollBehavior });
    if (target.el && target.el.isConnected) target.el.focus({ preventScroll: true });
    else focusInput();
  }

  // A reply streaming in is followed down, while the
  // reader is at the foot of the page; scrolled up to read, it stays put.
  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      atBottom.current = window.innerHeight + window.scrollY >= doc.scrollHeight - 120;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const followDown = () =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" as ScrollBehavior });
  useEffect(() => {
    if (atBottom.current && turns.some((x) => x.who === "checker" && x.streaming)) followDown();
  }, [turns]);

  // Keeps the thread on screen in the panel. A new conversation gets its row
  // the moment its first question is asked, streaming or not, so the open chat
  // is always in the list and marked (a scan's reply can take a minute). After
  // that, not while a reply streams: every chunk is a render, and the finished
  // reply is saved once.
  useEffect(() => {
    if (turns === opened.current) return;
    if (!turns.some((x) => x.who === "you")) return;
    if (chatId && turns.some((x) => x.who === "checker" && x.streaming)) return;
    const id = chatId ?? newChatId();
    if (!chatId) setChatId(id);
    setChats((list) => {
      const previous = list.find((c) => c.id === id);
      const kept = saveChat(list, {
        id,
        title: titleOf(turns),
        updatedAt: new Date().toISOString(),
        turns: turns.map(settleTurn),
        resultKey: storedResult.current.get(id) ?? previous?.resultKey,
      });
      void pruneChatResults(new Set(kept.map((c) => c.id)));
      return kept;
    });
  }, [turns, chatId]);

  /** Which result each conversation has stored, so it is written once and
   *  not on every turn. */
  const storedResult = useRef(new Map<string, string>());
  // Keeps the result on screen with the conversation that is about it
  // (lib/chatResults.ts), so reopening it brings the report back too.
  useEffect(() => {
    if (!chatId || !currentKey || resultPrivate) return;
    if (storedResult.current.get(chatId) === currentKey) return;
    if (!chatUsesResult(turns, sharedScan.current, currentKey)) return;
    const result: ChatResult | null = report
      ? { kind: "report", report }
      : audit
        ? { kind: "audit", audit }
        : null;
    if (!result) return;
    storedResult.current.set(chatId, currentKey);
    void putChatResult(chatId, result);
    setChats((list) =>
      list.some((c) => c.id === chatId && c.resultKey !== currentKey)
        ? saveChat(
            list,
            { ...list.find((c) => c.id === chatId)!, resultKey: currentKey }
          )
        : list
    );
  }, [turns, chatId, currentKey, report, audit, resultPrivate]);

  // Another tab of the widget saved or deleted a conversation: the panel
  // follows, so it never writes an old list back over the new one.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CHAT_ARCHIVE_KEY) setChats(loadChats());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  /** Clears the screen for a new conversation; the old one stays listed. */
  useLayoutEffect(() => {
    if (!SPARK) return;
    if (panelOpen) {
      panelWasOpen.current = true;
      setPanelLeaving(false);
      return;
    }
    if (!panelWasOpen.current) return;
    panelWasOpen.current = false;
    if (matches("(prefers-reduced-motion: reduce)")) return;
    setPanelLeaving(true);
    const done = window.setTimeout(() => setPanelLeaving(false), PANEL_MS);
    return () => window.clearTimeout(done);
  }, [panelOpen]);

  useEffect(() => {
    if (!SPARK || panelIsDrawer) return;
    try {
      window.localStorage.setItem(PANEL_KEY, panelOpen ? "1" : "0");
    } catch {
      // Private browsing: the panel opens shut next time.
    }
  }, [panelOpen, panelIsDrawer]);

  /** Whether the open panel lies over the conversation's own column, as it
   *  does in a window too narrow to hold both side by side. */
  function panelCoversChat(): boolean {
    const panel = panelRef.current;
    const dock = dockRef.current;
    if (!panel || !dock) return false;
    return panel.getBoundingClientRect().right > dock.getBoundingClientRect().left;
  }

  /** A panel left open in a wider window is not restored over the words. */
  useLayoutEffect(() => {
    if (!SPARK || !panelOpen || !panelCoversChat()) return;
    panelWasOpen.current = false;
    setPanelOpen(false);
  }, []);

  /** Choosing a conversation shuts the drawer, and the wide spark panel
   *  where it lies over the conversation; with room beside it, it stays. */
  function shutPanelAfterChoice() {
    if (SPARK && !matches(DRAWER_QUERY) && !panelCoversChat()) return;
    setPanelOpen(false);
  }

  function onPanelKeyDown(e: ReactKeyboardEvent<HTMLElement>) {
    if (e.key !== "Escape" || !panelIsDrawer || !panelOpen) return;
    e.stopPropagation();
    setPanelOpen(false);
    panelToggleRef.current?.focus();
  }

  /** The drawer follows a finger moving left and shuts when let go a third
   *  of the way out, or sooner on a quick flick. Up and down is the list's
   *  own scroll. */
  function onPanelPointerDown(e: ReactPointerEvent<HTMLElement>) {
    if (!panelIsDrawer || !panelOpen || e.pointerType === "mouse") return;
    const body = panelRef.current?.querySelector<HTMLElement>(".a11y-chats-body");
    if (!body) return;
    const width = body.getBoundingClientRect().width;
    // The phone layout is drawn scaled; a finger's distance is in screen px.
    const scale = body.offsetWidth > 0 ? width / body.offsetWidth : 1;
    panelDrag.current = { x: e.clientX, y: e.clientY, at: e.timeStamp, scale, width, sideways: null };
  }

  function onPanelPointerMove(e: ReactPointerEvent<HTMLElement>) {
    const drag = panelDrag.current;
    const panel = panelRef.current;
    if (!drag || !panel) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (drag.sideways === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      drag.sideways = Math.abs(dx) > Math.abs(dy);
      if (drag.sideways) panel.setAttribute("data-dragging", "");
    }
    if (!drag.sideways) return;
    const out = Math.max(0, -dx);
    panel.style.setProperty("--sp-drag", `${-out / drag.scale}px`);
    panel.style.setProperty("--sp-drag-part", String(Math.min(1, out / drag.width)));
  }

  function endPanelDrag(e: ReactPointerEvent<HTMLElement>, cancelled: boolean) {
    const drag = panelDrag.current;
    const panel = panelRef.current;
    panelDrag.current = null;
    if (!drag || !panel || !drag.sideways) return;
    panel.removeAttribute("data-dragging");
    panel.style.removeProperty("--sp-drag");
    panel.style.removeProperty("--sp-drag-part");
    if (cancelled) return;
    const out = Math.max(0, drag.x - e.clientX);
    const speed = out / Math.max(1, e.timeStamp - drag.at);
    if (out > drag.width / 3 || (out > 24 && speed > 0.5)) setPanelOpen(false);
  }

  function newChat() {
    opened.current = null;
    openingId.current = null;
    setChatId(null);
    setAll([]);
    history.current = [];
    sharedScan.current = null;
    setBackTo(null);
    setDraft("");
    setAttached([]);
    setAttachNote("");
    setPicks((last) => pickOpeningPrompts(Math.random, last, OPENING_COUNT));
    shutPanelAfterChoice();
    onLeaveBarrier?.();
    focusInput();
  }

  /** Puts a past conversation back on screen. Its turns take fresh ids, so
   *  they cannot meet a block id of this session's. The API history is
   *  rebuilt from its words; the latest report rides along with the next
   *  question, as after any fresh start. */
  function openChat(chat: SavedChat) {
    onLeaveBarrier?.();
    // The conversation already on screen is a choice too: the drawer shuts.
    shutPanelAfterChoice();
    if (chat.id === chatId) return;
    const restored = (chat.turns as Turn[]).map((x) => ({ ...settleTurn(x), id: nextId++ }) as Turn);
    opened.current = restored;
    openingId.current = chat.id;
    setChatId(chat.id);
    // Its report comes back with it, when it is not the one on screen
    // already. Read from IndexedDB, so it lands a moment later; by then the
    // reader may have opened another conversation, which then wins.
    if (chat.resultKey) storedResult.current.set(chat.id, chat.resultKey);
    if (chat.resultKey && chat.resultKey !== currentKeyRef.current && onRestore) {
      void getChatResult(chat.id).then((result) => {
        if (result && openingId.current === chat.id) onRestore(result);
      });
    }
    setAll(restored);
    history.current = historyFromTurns(restored);
    sharedScan.current = null;
    setBackTo(null);
    focusInput();
  }

  function removeChat(chat: SavedChat) {
    setChats((list) => deleteChat(list, chat.id));
    storedResult.current.delete(chat.id);
    void deleteChatResult(chat.id);
    if (chat.id === chatId) newChat();
  }

  useEffect(() => {
    const id = focusBlock.current;
    if (id === null) return;
    focusBlock.current = null;
    const summary = blockTarget(id);
    summary?.scrollIntoView({ block: "start" });
    summary?.focus({ preventScroll: true });
  }, [turns]);

  /** Where a block takes focus: its first heading (made focusable for the
   *  purpose), or the block itself when it has none. Blocks have no fold
   *  line. */
  function blockTarget(id: number): HTMLElement | null {
    const block = rootRef.current?.querySelector<HTMLElement>(`#a11y-chat-block-${id}`);
    if (!block) return null;
    const target = block.querySelector<HTMLElement>("h2, h3") ?? block;
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    return target;
  }

  /** Shows a section as a block, or — when it is already in the thread for
   *  this result — takes the reader to it. One block per section per
   *  result: the sections carry fixed ids, and a second copy would
   *  duplicate every one of them. */
  function showSection(
    key: SectionKey,
    {
      resultKey = currentKeyRef.current,
      // Past the available list: findings and the audit exist for every
      // result, before the render that would list them has happened.
      force = false,
      // Off when something else is already the announcement — the
      // assistant's reply in the same turn — so this does not talk over it.
      announce = true,
      // Off when the widget shows a block on its own account (after a
      // scan): taking the reader to it would pull focus out from under them.
      focusExisting = true,
      // On when the reader asked for it themselves (a chip): a new block
      // takes focus, and Back returns them to where they were.
      takeFocus = false,
    }: { resultKey?: string | null; force?: boolean; announce?: boolean; focusExisting?: boolean; takeFocus?: boolean } = {}
  ): boolean {
    if (!resultKey || !(force || availableRef.current.includes(key))) return false;
    const existing = turnsRef.current.find((x) => x.who === "block" && x.section === key && x.resultKey === resultKey);
    if (existing) {
      if (!focusExisting) return true;
      markBack();
      const summary = blockTarget(existing.id);
      summary?.scrollIntoView({ block: "start" });
      summary?.focus();
      if (announce) setAnnouncement(`${sectionLabel(key)}: ${t("shown above.")}`);
      return true;
    }
    const id = nextId++;
    if (takeFocus) {
      markBack();
      focusBlock.current = id;
    }
    add({ id, who: "block", section: key, resultKey });
    // A block that arrives in silence is invisible to a screen reader user:
    // nothing moved focus, and nothing said anything. "Above" because the
    // reader is in the composer, which every block sits above.
    if (announce) setAnnouncement(`${sectionLabel(key)}: ${t("added above.")}`);
    return true;
  }

  async function runScan(url: string, scope: "page" | "site", aiReview: boolean) {
    const turnId = nextId++;
    add({ id: turnId, who: "scan", url, state: "running", steps: [] });
    const started = Date.now();
    const outcome = await onScan(url, scope, aiReview);
    const seconds = Math.max(1, Math.round((Date.now() - started) / 1000));
    if (outcome.kind === "report" || outcome.kind === "audit") {
      const key = outcome.kind === "report" ? resultKeyOf(outcome.report) : resultKeyOf(outcome.audit);
      // The step lines freeze at what the pipeline actually reported.
      patch(turnId, { state: "done", seconds, resultKey: key, steps: [...milestonesRef.current] });
      sharedScan.current = key;
      if (outcome.kind === "report") {
        // The score and its dial are the first thing a completed scan shows,
        // straight under the scan line and before the assistant's reply. When
        // checks are missing behind it, that block says which did not run.
        // Silent, like every block the widget adds on its own account. A banner
        // that hides the page from screen readers comes first, before the
        // score: the report leads with what to fix.
        if (outcome.report.findings.some((f) => f.ruleId === "consent-blocks-reader")) {
          add({ id: nextId++, who: "block", section: "stop", resultKey: key });
        }
        showSection("score", { resultKey: key, force: true, announce: false, focusExisting: false });
      }
    } else {
      patch(turnId, { state: "failed", seconds, steps: [...milestonesRef.current] });
      if (outcome.kind === "blocked") add({ id: nextId++, who: "notice", message: outcome.message });
    }
    return outcome;
  }

  // The milestones prop at the moment a scan settles, read from a ref so
  // the closure in runScan sees the latest list rather than its own copy.
  const milestonesRef = useRef<string[]>([]);
  milestonesRef.current = milestones;

  /** The blocks a finished scan opens with: the score dial first, then the
   *  findings, then the checks to do by hand when the scan wrote any; or the
   *  audit. */
  function showResult(outcome: ScanOutcome) {
    // Silent: the reply or the outcome line before it is what gets read
    // out, and announcing the block would replace it in the same render.
    const quiet = { force: true, announce: false, focusExisting: false };
    if (outcome.kind === "report") {
      const key = resultKeyOf(outcome.report);
      // The score block is already in the thread: runScan shows it the
      // moment the scan completes. This only lands it on a path that
      // skipped that (a no-op when it is there).
      showSection("score", { ...quiet, resultKey: key });
      showSection("findings", { ...quiet, resultKey: key });
      // The checks a person makes by hand are not opened here: they are a
      // button of their own under the score.
    }
    if (outcome.kind === "audit") showSection("audit", { ...quiet, resultKey: resultKeyOf(outcome.audit) });
  }

  /** One assistant turn, and the tools it calls. Only a failed scan gets a
   *  second turn, to say what went wrong or offer another address; a
   *  finished scan and a shown section do not: the blocks speak for
   *  themselves, and the next question picks them up. */
  async function assistantTurn(messages: ChatMessage[], source?: ChatSource) {
    const turnId = nextId++;
    add({ id: turnId, who: "checker", text: "", streaming: true });
    setAnnouncement(t("Thinking…"));

    const controller = new AbortController();
    stopRef.current = controller;
    const result = await sendChatTurn(apiBase, messages, {
      onDelta: (delta) => {
        const now = Date.now();
        setAll(
          turnsRef.current.map((x) =>
            x.id === turnId && x.who === "checker"
              ? {
                  ...x,
                  text: x.text + delta,
                  marks: [...(x.marks ?? []).filter((m) => now - m.t < FADE_MS), { at: x.text.length, t: now }],
                  // Words after a search mean the search is over.
                  searching: undefined,
                }
              : x
          )
        );
      },
      onSearching: (query) => {
        patch(turnId, { searching: query });
        // Said once per search, when it starts; the query that follows is
        // shown, not announced, so the reader is not read two lines.
        if (query === null) setAnnouncement(t("Searching the web…"));
      },
    }, controller.signal).finally(() => {
      if (stopRef.current === controller) stopRef.current = null;
    });

    // An empty reply (end_turn with no content, most often right after a
    // tool result) has no thinking to protect, and the API refuses any later
    // request carrying an empty assistant message. It is left out; the
    // history ends on the user turn, and the next message joins it.
    history.current = result.content.length ? [...messages, { role: "assistant", content: result.content }] : messages;
    // Calls the route did not hand over — a second scan in one turn, or
    // input that failed its check — are answered here, or the next request
    // is refused for good.
    const unanswered = unansweredToolUses(result.content, [
      ...result.show.map((r) => r.toolUseId),
      ...(result.scan ? [result.scan.toolUseId] : []),
    ]);
    if (unanswered.length) history.current = appendUser(history.current, unanswered);
    const text = textOf(result.content);
    if (text.trim()) {
      const cited = sourcesOf(result.content);
      const sources = source ? [source, ...cited.filter((s) => s.url !== source.url)] : cited;
      patch(turnId, { text, streaming: false, searching: undefined, sources });
      // The last chunks finish fading before their marks go.
      window.setTimeout(() => patch(turnId, { marks: undefined }), FADE_MS);
      setAnnouncement(text);
    } else {
      // A turn that is only a tool call leaves no empty "Checker" behind.
      setAll(turnsRef.current.filter((x) => x.id !== turnId));
    }

    if (result.show.length) {
      let shownAny = false;
      const results: ChatBlock[] = result.show.map((req) => {
        const key = req.section as SectionKey;
        const shown = SHOWABLE.some((s) => s.key === key) && showSection(key, { announce: !text.trim(), focusExisting: !text.trim() });
        shownAny = shownAny || shown;
        return {
          type: "tool_result",
          tool_use_id: req.toolUseId,
          content: shown ? "Shown in the conversation." : "This report has no such section.",
          ...(shown ? {} : { is_error: true }),
        };
      });
      history.current = appendUser(history.current, results);
      // The assistant asked for a section this scan does not have. The
      // tool result tells the model, but no turn follows a shown section,
      // so the person would see nothing — and, if the assistant said
      // nothing either, hear "Thinking…" as the last word.
      if (!shownAny) {
        add({ id: nextId++, who: "checker", text: t("This report has no such section.") });
        if (!text.trim()) setAnnouncement(t("This report has no such section."));
      }
    } else if (!text.trim() && !result.scan) {
      // Nothing said, shown or started. Rare, but "Thinking…" cannot be
      // left standing over an empty turn.
      add({ id: nextId++, who: "checker", text: t("No reply came back. Ask again.") });
      setAnnouncement(t("No reply came back. Ask again."));
    }

    if (result.scan) {
      const outcome = await runScan(result.scan.url, result.scan.scope, result.scan.aiReview);
      const failed = outcome.kind === "blocked" || outcome.kind === "error";
      const toolResult: ChatBlock = {
        type: "tool_result",
        tool_use_id: result.scan.toolUseId,
        // A blocked scan has already put its notice on screen, with the
        // three ways in. Told that, the assistant adds a sentence; not
        // told, it wrote the same three ways out again under the notice.
        content: failed
          ? outcome.kind === "blocked"
            ? `The scan did not complete: ${outcomeLine(outcome)} The person can already see a notice with the three ways in (scan the staging site, allow the user agent A11yCheckerBot through the bot protection, or sign in with a session from the form). Do not repeat them. Reply in one short sentence, or offer to try a different address.`
            : `The scan did not complete: ${outcomeLine(outcome)}`
          : JSON.stringify(outcome.kind === "report" ? digestReport(outcome.report) : digestAudit(outcome.audit)),
        ...(failed ? { is_error: true } : {}),
      };
      // Committed before the next request, success or not: a tool call
      // without its result would make every later turn invalid.
      history.current = appendUser(history.current, [toolResult]);
      // A finished scan gets no reply: the blocks already show the score and
      // the findings. The result stays in the history, and the next question
      // joins that user turn. The exception is a request made before the
      // address ("turn a finding into a ticket", then "tinder.com"): the
      // assistant named it in the call, and answers it now, from the report.
      if (!failed) {
        showResult(outcome);
        if (result.scan.then) {
          await assistantTurn(history.current);
          return;
        }
        // Nothing else is said, so the last thing announced would still be
        // "Thinking…" from before the call.
        setAnnouncement(outcomeLine(outcome));
        return;
      }
      try {
        await assistantTurn(history.current);
      } catch (err) {
        // The scan failed and the reply about it did too: say both, in the
        // one message the failure path shows and announces.
        const why = err instanceof Error ? err.message : t("The assistant couldn't answer that. Ask again.");
        throw new ChatError(`${outcomeLine(outcome)} ${why}`, err instanceof ChatError ? err.status : undefined);
      }
    }
  }

  /** No assistant on this server: scan the address if there is one, and
   *  say plainly that nothing more is on offer. */
  async function fallbackTurn(text: string) {
    const url = addressIn(text);
    if (!url) {
      const line = t("The assistant is not available on this server. Paste an address and the scan still runs.");
      add({ id: nextId++, who: "checker", text: line });
      setAnnouncement(line);
      return;
    }
    const outcome = await runScan(url, "page", false);
    const line = outcomeLine(outcome);
    add({ id: nextId++, who: "checker", text: line });
    setAnnouncement(line);
    showResult(outcome);
  }

  /** /commands: answered here, with no assistant needed. */
  function commandTurn(text: string) {
    const key = sectionForCommand(text);
    if (key && showSection(key)) return;
    const offered = SHOWABLE.filter((s) => availableRef.current.includes(s.key)).map((s) => `/${s.command}`);
    const line = currentKeyRef.current
      ? key
        ? `${t("This report has no such section.")} ${t("Try one of these:")} ${offered.join(", ")}`
        : `${t("Try one of these:")} ${offered.join(", ")}`
      : t("Run a scan first: paste an address.");
    add({ id: nextId++, who: "checker", text: line });
    setAnnouncement(line);
  }

  /** A re-run asked for outside the thread — the settings block, the top
   *  bar. It runs as a scan turn like any other; the assistant did not start
   *  it, so the next message carries the result, as a form scan does. */
  async function rerun(url: string, scope: "page" | "site", aiReview: boolean) {
    if (busy || loading) {
      setAnnouncement(t("The assistant is still replying. Send it again in a moment."));
      return;
    }
    setBusy(true);
    try {
      const outcome = await runScan(url, scope, aiReview);
      sharedScan.current = null;
      const line = outcomeLine(outcome);
      add({ id: nextId++, who: "checker", text: line });
      setAnnouncement(line);
      showResult(outcome);
    } finally {
      setBusy(false);
      // The re-run button disables itself while the scan runs, which drops
      // focus to the page body.
      returnFocus();
    }
  }
  if (apiRef) {
    apiRef.current = {
      rerun: (url, scope, aiReview) => void rerun(url, scope, aiReview),
      show: (key) => void showSection(key, { force: true, announce: false, focusExisting: false }),
      ask: (text, source) => {
        // Mid-reply the question waits in the box, to send when the reader
        // is ready, rather than being dropped.
        if (busy || loading) {
          setDraft(text);
          focusInput();
          return;
        }
        void ask(text, source);
      },
      send: (text) => {
        if (busy || loading) {
          submit(text, []);
          return;
        }
        const url = /\s/.test(text) || text.startsWith("/") ? null : addressIn(text);
        void (url ? scanAddress(url) : dispatch(text, []));
      },
      focus: focusInput,
    };
  }

  // The last finished reply, the address it asks about, and the line Tab
  // would fill in (lib/chatSuggest).
  const lastTurn = turns[turns.length - 1];
  const lastReplyId = lastTurn && lastTurn.who === "checker" ? lastTurn.id : null;
  const replying = turns.some((x) => x.who === "checker" && x.streaming);
  const confirmAddress =
    lastTurn && lastTurn.who === "checker" && !lastTurn.streaming && lastTurn.text ? addressToConfirm(lastTurn.text) : null;
  const allPrompts = OPENING_PROMPTS.flatMap((g) => g.prompts.map((q) => t(q)));
  const suggestion =
    busy || loading
      ? null
      : tabSuggestion(draft, {
          confirmReply: confirmAddress ? tf("Yes, check {url}", { url: confirmAddress }) : null,
          prompts: allPrompts,
        });

  /** A bare address sent from the opening screen: a scan turn with no
   *  assistant in between, like a re-run. The assistant has not seen the
   *  result, so the next question carries it, as after a form scan. */
  async function scanAddress(url: string) {
    setBackTo(null);
    add({ id: nextId++, who: "you", at: Date.now(), text: url });
    setBusy(true);
    try {
      const outcome = await runScan(url, "page", true);
      sharedScan.current = null;
      const line = outcomeLine(outcome);
      add({ id: nextId++, who: "checker", text: line });
      setAnnouncement(line);
      showResult(outcome);
    } finally {
      setBusy(false);
      returnFocus();
    }
  }

  /** Files picked or pasted into the box: each read, checked and scaled
   *  (lib/chatImages.ts), up to the message's cap. A refused file says why,
   *  once, in the box and to screen readers; the others are still added. */
  async function attachFiles(files: File[]) {
    if (!files.length) return;
    const room = MAX_IMAGES_PER_MESSAGE - attached.length;
    let note = "";
    if (files.length > room) note = t("Four images at most in one message.");
    const read = await Promise.all(files.slice(0, Math.max(0, room)).map(readImage));
    const ok: ChatImage[] = [];
    for (const r of read) {
      if (typeof r !== "string") ok.push(r);
      else if (!note)
        note =
          r === "type"
            ? t("Only PNG, JPEG, GIF or WebP images.")
            : r === "size"
              ? t("That image is too large. Use one under 10 MB.")
              : t("Couldn't open that image file. Save it again as PNG or JPEG.");
    }
    if (ok.length) setAttached((list) => [...list, ...ok].slice(0, MAX_IMAGES_PER_MESSAGE));
    setAttachNote(note);
    setAnnouncement(note || (ok.length === 1 ? tf("Image added: {name}", { name: ok[0].name }) : tf("{count} images added", { count: String(ok.length) })));
  }

  function removeImage(image: ChatImage) {
    setAttached((list) => list.filter((x) => x.id !== image.id));
    setAttachNote("");
    setAnnouncement(tf("Image removed: {name}", { name: image.name }));
    focusInput();
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    const images = attached;
    if (!text && !images.length) return;
    setDraft("");
    setAttached([]);
    setAttachNote("");
    const box = rootRef.current?.querySelector<HTMLTextAreaElement>("#a11y-chat-input");
    if (box) box.style.height = "";
    submit(text, images);
  }

  /** Sent now, or held until the reply has stopped or the scan is done. */
  function submit(text: string, images: ChatImage[]) {
    if (busy || loading) {
      queued.current = { text, images };
      if (stopRef.current) stopRef.current.abort();
      else setAnnouncement(t("Your message will be sent when the scan finishes."));
      return;
    }
    void dispatch(text, images);
  }

  // The queued message goes once the reply has stopped or the scan is done.
  useEffect(() => {
    if (busy || loading || !queued.current) return;
    const next = queued.current;
    queued.current = null;
    void dispatch(next.text, next.images);
  }, [busy, loading]);

  async function dispatch(text: string, images: ChatImage[]) {
    // One box for both: on the opening screen a message that is only an address
    // scans straight away; anything else, or an address with words around it,
    // goes to the assistant. A message with a picture is always a question
    // about the picture.
    const url = images.length || /\s/.test(text) || text.startsWith("/") ? null : addressIn(text);
    if (url && turns.length === 0 && !currentKeyRef.current) {
      await scanAddress(url);
      return;
    }
    await ask(text, undefined, images);
  }

  /** One message from the reader, typed or picked from the opening prompts:
   *  both go the same way, so a prompt is exactly what typing it would be. */
  async function ask(text: string, source?: ChatSource, images: ChatImage[] = [], again = false) {
    if ((!text && !images.length) || busy || loading) return;
    // A new question moves the conversation on; there is nowhere to go back to.
    setBackTo(null);
    // Try again sends the same question: its line is already in the thread.
    if (!again) add({ id: nextId++, who: "you", at: Date.now(), text, ...(images.length ? { images } : {}) });
    lastAsk.current = { text, images, source };
    atBottom.current = true;
    followDown();
    focusInput();

    if (text.startsWith("/") && !images.length) {
      commandTurn(text);
      return;
    }

    setBusy(true);
    try {
      if (assistantDown.current) {
        await fallbackTurn(text);
        return;
      }
      // A long conversation starts over before the server's caps refuse it.
      // Nothing is edited: the old history is set aside whole, and the new
      // one opens with the latest report, below.
      // Pictures are measured on their own caps (lib/chatImages.ts), the
      // server's: one screenshot outweighs a conversation of words.
      const load = imageLoad(history.current);
      const adding = images.reduce((n, x) => n + x.data.length, 0);
      if (
        history.current.length >= MAX_HISTORY_MESSAGES ||
        JSON.stringify(history.current).length - load.chars > MAX_HISTORY_CHARS ||
        load.count + images.length > MAX_IMAGES_PER_CONVERSATION ||
        load.chars + adding > MAX_IMAGE_CHARS_TOTAL
      ) {
        history.current = [];
        sharedScan.current = null;
      }
      // A result the assistant has not seen — from the form, a re-run, or
      // before a fresh start — rides along with this message, once.
      const blocks: ChatBlock[] = [];
      const currentKey = currentKeyRef.current;
      if (currentKey && sharedScan.current !== currentKey) {
        blocks.push({
          type: "text",
          text: `The latest scan's report, which this conversation has not seen yet:\n${JSON.stringify(
            report ? digestReport(report) : digestAudit(audit!)
          )}`,
        });
        sharedScan.current = currentKey;
      }
      // Learn more names the help page it stood for, so the reply can draw
      // on it; the reader's own line stays the question alone.
      if (source) {
        blocks.push({
          type: "text",
          text: `The reader pressed Learn more on this item of the report. Its help page is ${source.url}, which is not a site to scan: explain the item in plain words, and read that page with web search if it helps.`,
        });
      }
      const before = history.current;
      // Pictures before the words, the order the model reads best.
      const sent = appendUser(before, [...blocks, ...images.map(imageBlock), ...(text ? [{ type: "text", text }] : [])]);
      try {
        await assistantTurn(sent, source);
      } catch (err) {
        // Stopped by the reader: the words so far stay.
        // The question stays in the history, so the next message joins it
        // and the assistant still knows what was asked.
        if (isAbort(err)) {
          if (history.current === before) history.current = sent;
          settleStopped();
          return;
        }
        // "No assistant" only when nothing of this turn reached one. After a
        // turn was committed — the reply after a scan — a failure is a
        // dropped connection: the history already ends in the scan's
        // result, so the next message resumes from there. Falling back here
        // scanned the same page again and switched the assistant off.
        if (err instanceof ChatUnavailableError && history.current === before) {
          assistantDown.current = true;
          setAll(turnsRef.current.filter((x) => !(x.who === "checker" && x.streaming)));
          await fallbackTurn(text);
          return;
        }
        // The failed turn leaves the history as it was before it, so
        // sending again does not stack two copies of the same question.
        if (history.current === before && blocks.length) sharedScan.current = null;
        // Too long for the server: the next message starts a new one.
        if (err instanceof ChatError && err.status === 413) {
          history.current = [];
          sharedScan.current = null;
        }
        const message = err instanceof Error ? err.message : t("The assistant couldn't answer that. Ask again.");
        setAll(
          turnsRef.current.map((x) =>
            x.who === "checker" && x.streaming ? { ...x, text: message, streaming: false, failed: true } : x
          )
        );
        setAnnouncement(message);
      }
    } finally {
      setBusy(false);
      returnFocus();
    }
  }

  function isAbort(err: unknown) {
    return err instanceof DOMException && err.name === "AbortError";
  }

  /** The reply cut off by Stop: what had arrived stays; an empty one goes. */
  function settleStopped() {
    setAll(
      turnsRef.current.flatMap((x) =>
        x.who === "checker" && x.streaming
          ? x.text.trim()
            ? [{ ...x, streaming: false, searching: undefined, marks: undefined, stopped: true }]
            : []
          : [x]
      )
    );
    setAnnouncement(t("Reply stopped."));
  }

  function stopReply() {
    stopRef.current?.abort();
  }

  /** Try again under a failed reply: the failed line goes, and the same
   *  question is sent again. */
  function retryFailed() {
    const last = lastAsk.current;
    if (!last || busy || loading) return;
    setAll(turnsRef.current.filter((x) => !(x.who === "checker" && x.failed)));
    void ask(last.text, last.source, last.images, true);
  }

  /** Try again under the last answer: it is answered afresh from the same
   *  question. Only a plain last answer: the history
   *  must end on it and it must be the thread's last turn. */
  function redoLastAnswer() {
    if (busy || loading || assistantDown.current) return false;
    const lastTurn = turnsRef.current[turnsRef.current.length - 1];
    // A stopped reply never reached the history, which ends on its question.
    const before =
      lastTurn && lastTurn.who === "checker" && lastTurn.stopped ? history.current : beforeLastAnswer(history.current);
    if (!before) return false;
    if (!lastTurn || lastTurn.who !== "checker" || lastTurn.streaming || !lastTurn.text.trim()) return false;
    setAll(turnsRef.current.slice(0, -1));
    setBusy(true);
    void (async () => {
      try {
        await assistantTurn(before);
      } catch (err) {
        // The question stays in the history, so the next message carries it.
        history.current = before;
        if (isAbort(err)) {
          settleStopped();
          return;
        }
        const message = err instanceof Error ? err.message : t("The assistant couldn't answer that. Ask again.");
        setAll(
          turnsRef.current.map((x) => (x.who === "checker" && x.streaming ? { ...x, text: message, streaming: false } : x))
        );
        setAnnouncement(message);
      } finally {
        setBusy(false);
        returnFocus();
      }
    })();
    return true;
  }

  /** A switch of language re-answers the latest reply in the new one. Otherwise
   *  the language only rides with the next question, so the reader sees German
   *  controls around an English answer and nothing to say the switch has
   *  worked. Only a plain last answer is redone: the history must end on it,
   *  and it must be the last thing in the thread, so a shown section, a scan
   *  underway or a failed turn is left as it is. Earlier answers stay in the
   *  language they were written in. */
  const answeredIn = useRef(language);
  useEffect(() => {
    if (answeredIn.current === language) return;
    answeredIn.current = language;
    if (busy || loading || assistantDown.current) return;
    const before = beforeLastAnswer(history.current);
    const lastTurn = turnsRef.current[turnsRef.current.length - 1];
    if (!before) return;
    if (!lastTurn || lastTurn.who !== "checker" || lastTurn.streaming || !lastTurn.text.trim()) return;
    setAll(turnsRef.current.slice(0, -1));
    setBusy(true);
    void (async () => {
      try {
        await assistantTurn(before);
      } catch (err) {
        // The question stays in the history, so the next message carries it.
        history.current = before;
        if (isAbort(err)) {
          settleStopped();
          return;
        }
        const message = err instanceof Error ? err.message : t("The assistant couldn't answer that. Ask again.");
        setAll(
          turnsRef.current.map((x) => (x.who === "checker" && x.streaming ? { ...x, text: message, streaming: false } : x))
        );
        setAnnouncement(message);
      } finally {
        setBusy(false);
      }
    })();
    // Runs on a switch of language only; the rest is read when it happens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  // The screen reader simulation's Show fewer sticks to the window's foot
  // while its long list scrolls. In the conversation the pinned box is there,
  // so the button stands over it: the dock's height goes to the chat as
  // --sr-collapse-foot. offsetHeight is in the widget's own px, as the CSS is.
  useEffect(() => {
    const dock = dockRef.current;
    const host = dock?.parentElement;
    if (!dock || !host || typeof ResizeObserver === "undefined") return;
    const set = () => host.style.setProperty("--sr-collapse-foot", `${dock.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(dock);
    return () => {
      ro.disconnect();
      host.style.removeProperty("--sr-collapse-foot");
    };
  }, [barrier]);

  /** WCAG 2.4.11: the pinned composer must never cover what the keyboard is on.
   *  Anything that takes focus underneath it is scrolled clear. Keyboard focus
   *  only (:focus-visible): a press focuses its control too, and scrolling on
   *  that moved the control out from under the pointer between press and
   *  release, so the click never landed. */
  function keepFocusClear(e: FocusEvent<HTMLDivElement>) {
    const dock = dockRef.current;
    const target = e.target as HTMLElement;
    if (!dock || dock.contains(target)) return;
    if (!target.matches(":focus-visible")) return;
    const covered = target.getBoundingClientRect().bottom - dock.getBoundingClientRect().top;
    if (covered > 0) window.scrollBy({ top: covered + 16, behavior: "instant" as ScrollBehavior });
  }

  // A section already in the thread for this result is not offered again:
  // its block is above, with its own fold, and the row only offers what is
  // still to see.
  const offered = SHOWABLE.filter(
    (s) =>
      chatSections.includes(s.key) &&
      !turns.some((x) => x.who === "block" && x.section === s.key && x.resultKey === currentKey)
  );
  // On the opening screen the box is the one way in, for an address or a
  // question alike.
  const prompt = currentKey
    ? t("Scan your website")
    : turns.length === 0 && !barrier
      ? t("Enter a website address, or ask a question")
      : t("Ask anything, or name a site to check");

  if (hidden) return null;

  // Switching threads mid-turn would land the reply in the wrong one.
  const switchLocked = busy || loading;

  if (CHAT_APP) {
    // The demo's own view (demo-chat-app.html), built only in the chat-app
    // mode. Small label pills stacked in the left margin, a row of fixed-width
    // tabs over a 1px rule, then two columns, each a 13px title over a rule and
    // rows between 1px rules. One face, three sizes (16, 13, 11px). The chat's
    // behaviour stays: Send only once there is text, tooltips on icon buttons,
    // Copy under a finished reply. The same state and handlers as the product's
    // view below.
    const canSend = !!draft.trim() || attached.length > 0;
    const composer = (
      <form className="g-composer" onSubmit={send} aria-label={t("New scan")}>
        {/* The label is kept for screen readers; the field shows the same
            words as its placeholder, one line tall until something is typed. */}
        <label className="a11y-sr-only" htmlFor="a11y-chat-input">
          {prompt}
        </label>
        <div className="g-field">
          <textarea
            id="a11y-chat-input"
            className="g-input"
            placeholder={prompt}
            rows={1}
            value={draft}
            autoComplete="off"
            enterKeyHint="send"
            maxLength={4000}
            onChange={(e) => {
              setDraft(e.target.value);
              e.target.style.height = "0px";
              e.target.style.height = e.target.scrollHeight + "px";
            }}
            aria-describedby={suggestion ? "a11y-chat-tabhint" : undefined}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
              if (!files.length) return;
              if (!e.clipboardData.getData("text/plain")) e.preventDefault();
              void attachFiles(files);
            }}
            onKeyDown={(e) => {
              if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && suggestion) {
                e.preventDefault();
                setDraft(suggestion);
                const el = e.currentTarget;
                requestAnimationFrame(() => {
                  el.style.height = "0px";
                  el.style.height = el.scrollHeight + "px";
                  el.setSelectionRange(el.value.length, el.value.length);
                });
                return;
              }
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="g-tools">
            {backTo && (
              <button type="button" className="g-pill g-pill-quiet" onClick={goBack}>
                {t("Back")}
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={IMAGE_TYPES.join(",")}
              multiple
              hidden
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                void attachFiles(files);
              }}
            />
            <button
              type="button"
              className="g-icon-btn"
              aria-label={t("Add an image")}
              data-tip={t("Add an image")}
              disabled={attached.length >= MAX_IMAGES_PER_MESSAGE}
              onClick={() => fileRef.current?.click()}
            >
              <Icon name="add" size={20} />
            </button>
            <VoiceControl iconOnly />
            {/* Send: a round arrow at the right that appears once there is
                something to send; Enter still submits the form without it. */}
            {canSend && (
              <button type="submit" className="g-send" aria-label={t("Send")} data-tip={t("Send")}>
                <Icon name="arrow--up" size={18} />
              </button>
            )}
          </div>
        </div>
        {attached.length > 0 && (
          <ul className="g-attached" role="list" aria-label={t("Attached images")}>
            {attached.map((img) => (
              <li key={img.id}>
                <img src={imageSrc(img)} alt={img.name} />
                <button type="button" className="g-icon-btn g-attached-remove" aria-label={tf("Remove {name}", { name: img.name })} onClick={() => removeImage(img)}>
                  <Icon name="close" size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {attachNote && <p className="g-small">{attachNote}</p>}
        {suggestion && (
          <p className="g-small g-tabhint" id="a11y-chat-tabhint">
            <span className="a11y-sr-only">{t("Press Tab to use this suggestion:")} </span>
            <kbd aria-hidden="true">Tab</kbd> {smarten(suggestion, getLang())}
          </p>
        )}
        {(addressIn(draft) || (report && report.meta.documentKind !== "pdf")) && (
          <p className="g-small">
            <button type="button" className="g-text-btn" onClick={onSignInForm}>
              {t("Scan a page behind a login")}
            </button>
          </p>
        )}
      </form>
    );

    const opening = !barrier && turns.length === 0;

    return (
      <div className="g-app" data-opening={opening ? "" : undefined}>
        {/* The left margin: the name and the ways to start, stacked pills. */}
        <nav className="g-nav" aria-label={t("Conversations")}>
          <span className="g-pill g-brand">Accessible Scan</span>
          <button type="button" className="g-pill" onClick={newChat} disabled={switchLocked} aria-current={opening ? "page" : undefined}>
            {t("New chat")}
          </button>
          {onReportBarrier && (
            <button type="button" className="g-pill" onClick={onReportBarrier} disabled={switchLocked} aria-current={barrier ? "page" : undefined}>
              {t("Report a barrier")}
            </button>
          )}
          <ChatAppLanguage value={language} onChange={onLanguageChange} />
          {/* Recent, in the margin under the pills. */}
          {chats.length > 0 && (
            <section className="g-nav-recent" aria-labelledby="g-recent-title">
              <h3 className="g-nav-title" id="g-recent-title">
                {t("Recent")}
              </h3>
              {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
              <ul className="g-list" role="list">
                {chats.map((c) => (
                  <li key={c.id} className="g-list-row" data-current={c.id === chatId ? "" : undefined}>
                    <button
                      type="button"
                      className="g-list-btn g-list-ellipsis"
                      aria-current={c.id === chatId ? "page" : undefined}
                      disabled={switchLocked && c.id !== chatId}
                      onClick={() => openChat(c)}
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      className="g-icon-btn g-list-delete"
                      aria-label={tf("Delete {title}", { title: c.title })}
                      data-tip={t("Delete")}
                      disabled={switchLocked && c.id === chatId}
                      onClick={() => removeChat(c)}
                    >
                      <Icon name="trash-can" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </nav>

        <div className="g-page" ref={rootRef} onFocus={keepFocusClear}>
          {/* The page's title is for screen readers only, and so is the
              conversation column's: the outline stays, nothing is drawn. */}
          <h2 className="a11y-sr-only" id="a11y-newscan-title">
            {t("New scan")}
          </h2>

          <div className="g-cols">
            <section className="g-col g-col-main" aria-labelledby="g-col-main-title">
              <h3 className="a11y-sr-only" id="g-col-main-title">
                {barrier ? t("Report a barrier") : t("Conversation")}
              </h3>
              {barrier ? (
                <div className="g-barrier">{barrier}</div>
              ) : (
                <>
                  {turns.length > 0 && (
                    // eslint-disable-next-line jsx-a11y/no-redundant-roles
                    <ol className="g-thread" role="list" aria-label={t("Conversation")}>
                      {turns.map((turn, i) => {
                        const prev = i > 0 ? turns[i - 1] : null;
                        const cont = !!prev && prev.who !== "you" && prev.who !== "notice" && turn.who !== "you" && turn.who !== "notice";
                        const label = (
                          <p className={cont ? "a11y-sr-only" : "g-who"}>{turn.who === "you" ? t("You") : t("Assistant")}</p>
                        );
                        const cls = `g-row${turn.who === "you" ? " g-row-you" : ""}${cont ? " g-row-cont" : ""}`;
                        if (turn.who === "you") {
                          return (
                            <li key={turn.id} className={cls}>
                              {label}
                              <div className="g-text">
                                {turn.images && turn.images.length > 0 && (
                                  <ul className="g-msg-images" role="list">
                                    {turn.images.map((img) => (
                                      <li key={img.id}>
                                        <img src={imageSrc(img)} alt={img.name} />
                                      </li>
                                    ))}
                                  </ul>
                                )}
                                {turn.text && <p>{capsWrap(smarten(turn.text, getLang()))}</p>}
                              </div>
                            </li>
                          );
                        }
                        if (turn.who === "notice") {
                          return (
                            <li key={turn.id} className={cls}>
                              <BlockedNotice message={turn.message} onSignIn={onSignInForm} />
                            </li>
                          );
                        }
                        if (turn.who === "scan") {
                          const running = turn.state === "running";
                          const steps = running ? milestones : turn.steps;
                          const current = running ? steps[steps.length - 1] : null;
                          const fresh = turn.resultKey && turn.resultKey === currentKey && report;
                          const [before, after] = t(
                            running ? "Checking {url}." : turn.state === "done" ? "Checked {url}." : "Couldn't check {url}."
                          ).split("{url}");
                          return (
                            <li key={turn.id} className={cls} data-busy={running ? "" : undefined}>
                              {label}
                              <div className="g-text">
                                <p>{urlInSentence(before, turn.url, after)}</p>
                                {steps.length > 0 && (
                                  <StepFold folded={turn.state === "done"}>
                                    <ol className="g-steps" role="list">
                                      {NARRATION_STEPS.filter((s) => steps.includes(s.id))
                                        .sort((a, b) => narrationIndex(a.id) - narrationIndex(b.id))
                                        .map((s) => {
                                          const result = fresh
                                            ? stepResult(s.id, fresh)
                                            : turn.state === "failed" && s.id === steps[steps.length - 1]
                                              ? t("Did not finish")
                                              : null;
                                          return (
                                            <li key={s.id} className="g-step" data-now={s.id === current ? "" : undefined} aria-current={s.id === current ? "step" : undefined}>
                                              {narrationLabel(s.id)}
                                              {result && <span className="g-step-result"> – {result}</span>}
                                            </li>
                                          );
                                        })}
                                    </ol>
                                  </StepFold>
                                )}
                              </div>
                            </li>
                          );
                        }
                        if (turn.who === "block") {
                          const fresh = turn.resultKey === currentKey;
                          const body = fresh ? renderSection(turn.section) : null;
                          if (turn.section === "stop" && !body) return null;
                          return (
                            <li key={turn.id} id={`a11y-chat-block-${turn.id}`} className={`${cls} g-row-block`}>
                              {fresh ? (
                                <>
                                  {turn.section === "findings" && renderSection("protable")}
                                  {body}
                                </>
                              ) : (
                                <p className="g-small">
                                  {sectionLabel(turn.section)} – {t("From an earlier scan. Scan the page again to see this section.")}
                                </p>
                              )}
                            </li>
                          );
                        }
                        // A reply from the assistant.
                        return (
                          <li key={turn.id} className={cls} aria-busy={turn.streaming ? true : undefined} data-busy={turn.streaming ? "" : undefined}>
                            {label}
                            <div className="g-text">
                              {turn.text ? renderReply(turn.text, turn.marks) : turn.searching === undefined && waiting(t("Thinking…"))}
                              {turn.streaming && turn.searching !== undefined && waiting(searchingLine(turn.searching))}
                            </div>
                            {!turn.streaming && turn.id === lastReplyId && confirmAddress && (
                              <p className="g-confirm">
                                <button type="button" className="g-pill" disabled={busy || loading} onClick={() => void ask(tf("Yes, check {url}", { url: confirmAddress }))}>
                                  {tf("Check {url}", { url: confirmAddress })}
                                </button>
                              </p>
                            )}
                            {turn.sources && turn.sources.length > 0 && (
                              <p className="g-small">
                                {t("Sources")}:{" "}
                                {turn.sources.map((s, j) => (
                                  <span key={s.url}>
                                    {j > 0 && ", "}
                                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                                      {s.title}
                                    </a>
                                  </span>
                                ))}
                              </p>
                            )}
                            {!turn.streaming && turn.text && (
                              <p className="g-small g-actions">
                                <button
                                  type="button"
                                  className="g-text-btn"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(turn.text.replace(SENTINELS, ""));
                                      setCopiedId(turn.id);
                                      setAnnouncement(t("Copied to clipboard"));
                                    } catch {
                                      /* clipboard refused: nothing copied, nothing claimed */
                                    }
                                  }}
                                >
                                  {copiedId === turn.id ? t("Copied") : t("Copy")}
                                </button>
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )}
                  <div className="g-dock" ref={dockRef}>
                    {composer}
                    {/* The report's sections under the box once a scan has run;
                        each adds its block to the thread. */}
                    {offered.length > 0 && (
                      <div className="g-tabs" role="group" aria-label={t("Show a section of the report")}>
                        {offered.map((sec) => (
                          <button key={sec.key} type="button" className="g-tab" onClick={() => showSection(sec.key, { takeFocus: true })}>
                            {sec.label()}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>

            {/* The starter questions beside the box, only before the
                conversation starts; after that the conversation takes the
                width. */}
            {opening && (
              <aside className="g-col g-col-side" aria-labelledby="g-questions-title">
                <section>
                  <h3 className="g-col-title" id="g-questions-title">
                    {t("Questions to start with")}
                  </h3>
                  {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
                  <ul className="g-list" role="list">
                    {picks.slice(0, 3).map((p) => (
                      <li key={p.group}>
                        <button type="button" className="g-list-btn" disabled={busy || loading} onClick={() => void ask(t(p.prompt))}>
                          <span className="a11y-sr-only">{t(p.group)}: </span>
                          {smarten(t(p.prompt), getLang())}
                        </button>
                      </li>
                    ))}
                    <li>
                      <button type="button" className="g-list-btn g-list-quiet" onClick={() => setPicks((last) => pickOpeningPrompts(Math.random, last))}>
                        {t("Other questions")}
                      </button>
                    </li>
                  </ul>
                </section>
              </aside>
            )}
          </div>
          <p className="a11y-sr-only" role="status">
            {announcement}
          </p>
        </div>
      </div>
    );
  }

  const panelStarts = (
    <>
      <button type="button" className="a11y-chats-new" onClick={newChat} disabled={switchLocked}>
        {t("New chat")}
      </button>
      {/* Report a barrier sits under New chat, the panel's other way to start
          something. */}
      {onReportBarrier && (
        <button
          type="button"
          className="a11y-chats-new a11y-chats-barrier"
          onClick={() => {
            shutPanelAfterChoice();
            onReportBarrier();
          }}
          disabled={switchLocked}
        >
          {t("Report a barrier")}
        </button>
      )}
    </>
  );
  const panelReadings = (
    <>
      {/* The report's two readings, in the menu: free and instant, so two
          pressed buttons, not a setting to go and find. */}
      {onAudienceChange && (
        <div className="a11y-chats-reading" role="group" aria-label={t("Report style")}>
          <button
            type="button"
            className="a11y-chats-pill"
            aria-pressed={audience !== "professional"}
            onClick={() => onAudienceChange("business")}
          >
            {t("For everyone")}
          </button>
          <button
            type="button"
            className="a11y-chats-pill"
            aria-pressed={audience === "professional"}
            onClick={() => onAudienceChange("professional")}
          >
            {t("Professional")}
          </button>
        </div>
      )}
    </>
  );
  const panelActions = (
    <>
      {panelStarts}
      {panelReadings}
    </>
  );
  const brand = SPARK && <p className="a11y-chats-brand">{t("Accessibility scan")}</p>;

  return (
    <div className="a11y-chat-layout">
      {/* The conversations panel, on the left. A second navigation beside the
          report's Sections rail, but the two never show together: this one
          lives in the chat, the rail in the form's report. */}
      <nav
        className="a11y-chats"
        aria-label={t("Conversations")}
        ref={panelRef}
        data-open={panelOpen || panelLeaving ? "" : undefined}
        data-leaving={panelLeaving ? "" : undefined}
        onKeyDown={onPanelKeyDown}
        onPointerDown={onPanelPointerDown}
        onPointerMove={onPanelPointerMove}
        onPointerUp={(e) => endPanelDrag(e, false)}
        onPointerCancel={(e) => endPanelDrag(e, true)}
      >
        <button
          type="button"
          className="a11y-chats-toggle"
          ref={panelToggleRef}
          aria-expanded={panelOpen}
          aria-controls="a11y-chats-body"
          onClick={() => setPanelOpen((open) => !open)}
        >
          <Icon name="menu" size={20} />
          {t("Conversations")}
        </button>
        {!actionsOnTop && brand}
        {/* The language, the panel's first row, over New chat. Outside the
            folding body so it stays beside the Conversations toggle on a
            phone. */}
        <div className="a11y-chats-foot" {...behindDrawer}>
          <LanguageMenu value={language} onChange={onLanguageChange} />
        </div>
        {/* On a phone the report's sections are a drawer at the top of the
            screen, not rows of pills under the box: nine pills under the box
            take half a phone's window. Drawn only under 672px, where the group
            under the box is not; a pill shows its section and shuts the
            drawer. */}
        {offered.length > 0 && (
          <div className="a11y-chats-sections" data-open={sectionsOpen ? "" : undefined} {...behindDrawer}>
            <button
              type="button"
              className="a11y-chats-toggle a11y-chats-sections-toggle"
              aria-expanded={sectionsOpen}
              aria-controls="a11y-chats-sections-body"
              onClick={() => setSectionsOpen((open) => !open)}
            >
              {t("Sections")}
              <Icon name="chevron--down" size={20} />
            </button>
            <div
              className="a11y-chats-sections-body"
              id="a11y-chats-sections-body"
              role="group"
              aria-label={t("Show a section of the report")}
              hidden={!sectionsOpen}
            >
              {offered.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className="a11y-chat-chip"
                  onClick={() => {
                    setSectionsOpen(false);
                    showSection(s.key, { takeFocus: true });
                  }}
                >
                  {s.label()}
                </button>
              ))}
            </div>
          </div>
        )}
        {/* The dimmed page behind the phone's drawer; a press on it shuts
            the drawer. The toggle and Escape do the same for a keyboard. */}
        {SPARK && <div className="a11y-chats-scrim" aria-hidden="true" onClick={() => setPanelOpen(false)} />}
        {/* In the spark build, where they fit, the two readings stay in the
            top bar, open panel or shut. New chat and Report a barrier are in
            the panel the menu button opens. */}
        {actionsOnTop && (
          <div className="a11y-chats-top">
            {brand}
            {panelReadings}
          </div>
        )}
        <div className="a11y-chats-body" id="a11y-chats-body">
        {actionsOnTop ? panelStarts : panelActions}
        {chats.length > 0 && (
          <>
            {/* The label is for screen readers only: it still names the
                list. */}
            <h2 className="a11y-chats-head a11y-sr-only" id="a11y-chats-head">
              {t("Recent")}
            </h2>
            {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
            <ul className="a11y-chats-list" role="list" aria-labelledby="a11y-chats-head">
              {chats.map((c) => (
                <li key={c.id} className="a11y-chats-row" data-current={c.id === chatId ? "" : undefined}>
                  <button
                    type="button"
                    className="a11y-chats-item"
                    aria-current={c.id === chatId ? "page" : undefined}
                    disabled={switchLocked && c.id !== chatId}
                    onClick={() => openChat(c)}
                  >
                    <span className="a11y-chats-title">{c.title}</span>
                    {/* The open conversation's small pill. aria-current already
                        says it. */}
                    {c.id === chatId && <span className="a11y-chats-open" aria-hidden="true">{t("Open")}</span>}
                  </button>
                  <button
                    type="button"
                    className="a11y-chats-delete"
                    aria-label={tf("Delete {title}", { title: c.title })}
                    disabled={switchLocked && c.id === chatId}
                    onClick={() => removeChat(c)}
                  >
                    <Icon name="trash-can" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        </div>
      </nav>
    <div className="a11y-chat" ref={rootRef} onFocus={keepFocusClear} {...behindDrawer}>
      {/* The title and the intro open an empty conversation. Once there is
          one, they would sit above it saying "New scan" over a scan that
          has run — the top bar's New scan button is the way back. */}
      <div className="a11y-newscan-head">
        {/* Kept in the markup and folded shut, so the first turn slides
            up under it instead of jumping; hidden from readers once gone. */}
        <div className="a11y-newscan-fold" data-gone={turns.length > 0 || barrier ? "" : undefined}>
          <div>
            <h2 className="a11y-sr-only" id="a11y-newscan-title">
              {t("New scan")}
            </h2>
            {/* No address field here: the box below takes an address or a
                question. */}
          </div>
        </div>
      </div>
      {barrier}
      {/* The opening questions as round pills over the box: one pill per
          question, its own words and nothing else. The group's name stays first
          in the button's name for screen readers; Report a barrier is in the
          conversations panel. They go once the conversation starts. */}
      {!barrier && turns.length === 0 && (
        <section className="a11y-prompts" aria-label={t("Questions to start with")}>
          <div className="a11y-prompt-grid">
          {picks.map((p) => (
            <div key={p.prompt} className="a11y-prompt">
              <button
                type="button"
                className="a11y-prompt-q"
                disabled={busy || loading}
                onClick={() => void ask(t(p.prompt))}
              >
                <span className="a11y-sr-only">{t(p.group)}: </span>
                <span className="a11y-prompt-ask">
                  {SPARK
                    ? smarten(t(p.prompt), getLang())
                        .split(/(?<=[.?!])\s+(?=\S)/)
                        .map((line, i) => (i ? [<br key={i} />, line] : line))
                    : smarten(t(p.prompt), getLang())}
                </span>
              </button>
            </div>
          ))}
          </div>
        </section>
      )}
      {!barrier && turns.length > 0 && (
        // role="list" said out loud: WebKit drops the list role from a list
        // drawn without markers, and the label with it.
        // eslint-disable-next-line jsx-a11y/no-redundant-roles
        <ol className="a11y-chat-thread" role="list" aria-label={t("Conversation")}>
          {turns.map((turn, i) => {
            // A date line over the reader's message: over the first stamped
            // message, then again only after a quiet gap of WHEN_GAP_MS.
            const showWhen = (at: number) => {
              for (let j = at - 1; j >= 0; j--) {
                const p = turns[j];
                if (p.who === "you" && p.at) return (turns[at] as { at: number }).at - p.at >= WHEN_GAP_MS;
              }
              return true;
            };
            // One assistant message, however many parts it lands in. A scan
            // line, the blocks it opens and the reply about them follow one
            // another as one speaker's turn: the label is said once, on the
            // first part, and the parts after it sit a line apart rather than
            // two, so it does not read as several speakers cutting in. The
            // label stays for screen readers on every part, since each is its
            // own list item.
            const prev = i > 0 ? turns[i - 1] : null;
            const cont = !!prev && prev.who !== "you" && prev.who !== "notice" && turn.who !== "you" && turn.who !== "notice";
            const contClass = cont ? " a11y-chat-cont" : "";
            const whoClass = cont ? "a11y-chat-who a11y-sr-only" : "a11y-chat-who";
            if (turn.who === "scan") {
              const running = turn.state === "running";
              const steps = running ? milestones : turn.steps;
              const current = running ? steps[steps.length - 1] : null;
              const fresh = turn.resultKey && turn.resultKey === currentKey && report;
              // One sentence per state, translated whole; the address is
              // set into it rather than stitched onto a fragment.
              const [before, after] = t(
                running ? "Checking {url}." : turn.state === "done" ? "Checked {url}." : "Couldn't check {url}."
              ).split("{url}");
              return (
                <li key={turn.id} className={`a11y-chat-turn a11y-chat-tool a11y-chat-scan-${turn.state}${contClass}`}>
                  <p className={whoClass}>{t("Assistant")}</p>
                  <div className="a11y-chat-text">
                    {/* No seconds beside the address: the step list below says
                        where the scan is, and the number was one more thing to
                        read. */}
                    <p>{urlInSentence(before, turn.url, after)}</p>
                  </div>
                  {steps.length > 0 && (
                    <StepFold folded={turn.state === "done"}>
                    <ol className="a11y-chat-steps" role="list">
                      {NARRATION_STEPS.filter((s) => steps.includes(s.id))
                        .sort((a, b) => narrationIndex(a.id) - narrationIndex(b.id))
                        .map((s) => {
                          // A scan that failed stopped at its last step: that
                          // line says so, or "Page load" stands over
                          // the failure looking as if the load went fine.
                          const result = fresh
                            ? stepResult(s.id, fresh)
                            : turn.state === "failed" && s.id === steps[steps.length - 1]
                              ? t("Did not finish")
                              : null;
                          return (
                            <li
                              key={s.id}
                              className={`a11y-chat-step${s.id === current ? " a11y-chat-step-now" : ""}`}
                              aria-current={s.id === current ? "step" : undefined}
                            >
                              {narrationLabel(s.id)}
                              {result && <span className="a11y-chat-step-result"> – {result}</span>}
                            </li>
                          );
                        })}
                    </ol>
                    </StepFold>
                  )}
                </li>
              );
            }
            if (turn.who === "block") {
              const fresh = turn.resultKey === currentKey;
              const body = fresh ? renderSection(turn.section) : null;
              // The stop-press is an alert, not a block to fold away.
              if (turn.section === "stop") {
                return body ? (
                  <li key={turn.id} className={`a11y-chat-turn a11y-chat-stop${contClass}`}>
                    {body}
                  </li>
                ) : null;
              }
              // No fold line over a block: every section carries its own
              // heading, so a line would only say it again. A block stands
              // open. One from an earlier scan is not drawn: its report is
              // gone.
              if (!fresh) return null;
              return (
                <li key={turn.id} id={`a11y-chat-block-${turn.id}`} className={`a11y-chat-turn a11y-chat-block${contClass}`}>
                  <div className="a11y-chat-blockbody">
                    {turn.section === "findings" && renderSection("protable")}
                    {/* The checks written for this page: under the score, the
                        second column beside How the score works explains them
                        over a button that opens them. */}
                    {turn.section === "score" && availableSections.includes("handchecks") ? (
                      <ScoreHandChecks.Provider
                        value={{
                          open: () => showSection("handchecks", { takeFocus: true }),
                          checks: report?.manualChecks ?? [],
                          pageUrl: report?.url,
                        }}
                      >
                        {body}
                      </ScoreHandChecks.Provider>
                    ) : (
                      body
                    )}
                  </div>
                </li>
              );
            }
            if (turn.who === "notice") {
              return (
                <li key={turn.id} className="a11y-chat-turn">
                  <BlockedNotice message={turn.message} onSignIn={onSignInForm} />
                </li>
              );
            }
            return (
              <li
                key={turn.id}
                className={`a11y-chat-turn a11y-chat-${turn.who}${contClass}`}
                aria-busy={turn.who === "checker" && turn.streaming ? true : undefined}
              >
                {/* The day and the time are the title line over the
                    exchange. */}
                {turn.who === "you" && turn.at && showWhen(i) && (
                  <p className="a11y-chat-when">
                    <time dateTime={new Date(turn.at).toISOString()}>
                      <span className="a11y-chat-when-day">{chatWhen(turn.at).day}</span> {chatWhen(turn.at).time}
                    </time>
                  </p>
                )}
                <p className={whoClass}>{turn.who === "you" ? t("You") : t("Assistant")}</p>
                <div className="a11y-chat-text">
                  {turn.who === "checker" ? (
                    <>
                      {turn.text ? renderReply(turn.text, turn.marks) : turn.searching === undefined && waiting(t("Thinking…"))}
                      {/* A search in progress, under whatever has been said so
                          far: the wait has a name, and the query once it is known. */}
                      {turn.streaming && turn.searching !== undefined && waiting(searchingLine(turn.searching))}
                      {/* "Did you mean accessibility.nl?": the address is a
                          button, and pressing it is the yes. Only under the
                          last reply, and only once it has finished. */}
                      {!turn.streaming && turn.id === lastReplyId && confirmAddress && (
                        <p className="a11y-chat-confirm">
                          <Button
                            variant="ghost"
                            disabled={busy || loading}
                            onClick={() => void ask(tf("Yes, check {url}", { url: confirmAddress }))}
                          >
                            {tf("Check {url}", { url: confirmAddress })}
                          </Button>
                        </p>
                      )}
                      {turn.sources && turn.sources.length > 0 && (
                        <p className="a11y-chat-sources">
                          {t("Sources")}:{" "}
                          {turn.sources.map((s, i) => (
                            <span key={s.url}>
                              {i > 0 && ", "}
                              <a href={s.url} target="_blank" rel="noopener noreferrer">
                                {s.title}
                              </a>
                            </span>
                          ))}
                        </p>
                      )}
                      {/* Under a finished reply: Copy, and
                          Try again on the last one; a failed reply offers
                          Try again only. */}
                      {!turn.streaming && turn.text && (turn.failed ? turn.id === lastReplyId && lastAsk.current : true) && (
                        <p className="a11y-chat-actions">
                          {turn.failed ? (
                            <Button variant="ghost" disabled={busy || loading} onClick={retryFailed}>
                              {t("Try again")}
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(turn.text.replace(SENTINELS, ""));
                                    setCopiedId(turn.id);
                                    setAnnouncement(t("Copied to clipboard"));
                                  } catch {
                                    /* clipboard refused: nothing copied, nothing claimed */
                                  }
                                }}
                              >
                                {copiedId === turn.id ? t("Copied") : t("Copy")} <Icon name="copy" />
                              </Button>
                              {turn.id === lastReplyId && (turn.stopped || beforeLastAnswer(history.current)) && (
                                <Button variant="ghost" disabled={busy || loading} onClick={() => void redoLastAnswer()}>
                                  {t("Try again")}
                                </Button>
                              )}
                            </>
                          )}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      {turn.images && turn.images.length > 0 && (
                        <ul className="a11y-chat-images" role="list">
                          {turn.images.map((img) => (
                            <li key={img.id}>
                              <img src={imageSrc(img)} alt={img.name} />
                            </li>
                          ))}
                        </ul>
                      )}
                      {turn.text && <p>{capsWrap(smarten(turn.text, getLang()))}</p>}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {!barrier && (
      <div className="a11y-chat-dock" ref={dockRef}>
        {/* An assistant's box: the prompt is a visible label at the top
            inside it, and the actions sit under the text, inside the same
            edge. It was the placeholder with a screen-reader-only label,
            and a placeholder goes the moment someone types, the one moment
            they need to see what the box is for (WCAG 3.3.2), so the
            placeholder is gone rather than saying the label twice. Enter
            sends; Shift+Enter breaks a line; the box grows with the text. */}
        <form className="a11y-chat-composer" onSubmit={send} aria-label={t("New scan")}>
          <div className="a11y-chat-box">
            <label className="a11y-chat-label" htmlFor="a11y-chat-input">
              {prompt}
            </label>
            <textarea
              id="a11y-chat-input"
              rows={1}
              value={draft}
              autoComplete="off"
              enterKeyHint="send"
              maxLength={4000}
              onChange={(e) => {
                setDraft(e.target.value);
                // Measured from 0px, not auto, so the field fits its words
                // exactly. It starts at one line on every width; the CSS
                // min-height holds that line when the field is empty.
                e.target.style.height = "0px";
                e.target.style.height = e.target.scrollHeight + "px";
              }}
              aria-describedby={suggestion ? "a11y-chat-tabhint" : undefined}
              onPaste={(e) => {
                // A screenshot pasted into the box is attached, as if picked.
                // Words pasted with it still land in the field.
                const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
                if (!files.length) return;
                if (!e.clipboardData.getData("text/plain")) e.preventDefault();
                void attachFiles(files);
              }}
              onKeyDown={(e) => {
                // Tab takes the suggestion; with none
                // showing, or once taken, Tab moves on as it always does.
                if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && suggestion) {
                  e.preventDefault();
                  setDraft(suggestion);
                  const el = e.currentTarget;
                  requestAnimationFrame(() => {
                    el.style.height = "0px";
                    el.style.height = el.scrollHeight + "px";
                    el.setSelectionRange(el.value.length, el.value.length);
                  });
                  return;
                }
                if (e.key === "Escape" && replying) {
                  e.preventDefault();
                  stopReply();
                  return;
                }
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {attached.length > 0 && (
              <ul className="a11y-chat-attached" role="list" aria-label={t("Attached images")}>
                {attached.map((img) => (
                  <li key={img.id}>
                    <img src={imageSrc(img)} alt={img.name} />
                    <button
                      type="button"
                      className="a11y-chat-attached-remove"
                      aria-label={tf("Remove {name}", { name: img.name })}
                      onClick={() => removeImage(img)}
                    >
                      <Icon name="close" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {attachNote && <p className="a11y-chat-attach-note">{attachNote}</p>}
            <div className="a11y-chat-box-row">
              <span className="a11y-chat-box-start">
                {backTo && (
                  <Button variant="ghost" onClick={goBack}>
                    <Icon name="arrow--left" />{" "}
                    <span className="a11y-chat-box-word">{t("Back")}</span>
                  </Button>
                )}
                <VoiceControl />
                {/* The file field is the control; the button opens it, so
                    it takes the box's own button style. Hidden, it is out of
                    the tab order and the accessibility tree. */}
                <input
                  ref={fileRef}
                  type="file"
                  accept={IMAGE_TYPES.join(",")}
                  multiple
                  hidden
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = "";
                    void attachFiles(files);
                  }}
                />
                <Button
                  variant="ghost"
                  disabled={attached.length >= MAX_IMAGES_PER_MESSAGE}
                  onClick={() => fileRef.current?.click()}
                >
                  <Icon name="image" />{" "}
                  <span className="a11y-chat-box-word">{t("Add an image")}</span>
                </Button>
                {/* In the box, and only while a website is being scanned: the
                    message names an address, or a website's report is open. It
                    opens the form, so the login goes to the scanner and never
                    into the chat or its model. */}
                {(addressIn(draft) || (report && report.meta.documentKind !== "pdf")) && (
                  <Button variant="ghost" onClick={onSignInForm}>
                    {/* Its icon on a phone, as the buttons beside it: the
                        words ran past the box at 375px in French. */}
                    <Icon name="login" className="a11y-chat-box-icon-phone" />
                    <span className="a11y-chat-box-word">{t("Scan a page behind a login")}</span>
                  </Button>
                )}
              </span>
              {/* The line Tab would fill in, in the row of buttons and cut to
                  one line. On a line of its own under the text it would come
                  and go as letters matched an opening question or stopped
                  matching; the box is pinned to the window's foot and grows
                  upwards, so the words being typed would jump up and down with
                  it. Here it takes the row's empty middle, so the box keeps its
                  height. Screen readers still get the whole question through
                  aria-describedby. */}
              {suggestion && (
                <p className="a11y-chat-tabhint" id="a11y-chat-tabhint">
                  <span className="a11y-sr-only">{t("Press Tab to use this suggestion:")} </span>
                  <kbd aria-hidden="true">Tab</kbd>
                  <span className="a11y-chat-tabhint-text">{smarten(suggestion, getLang())}</span>
                </p>
              )}
              {/* While a reply streams in, Send is Stop
                  (Escape in the box does the same). */}
              {/* With words typed, Send stays Send: it stops the reply
                  and sends them. */}
              {replying && !draft.trim() && !attached.length ? (
                <Button type="button" variant="primary" onClick={stopReply}>
                  <span className="a11y-chat-send-word">{t("Stop")}</span>
                  <Icon name="stop--filled--alt" size={22} className="a11y-chat-send-icon" />
                </Button>
              ) : (
                <Button type="submit" variant="primary" disabled={!draft.trim() && !attached.length}>
                  {/* On a phone the word is clipped and the arrow drawn: the
                      button keeps "Send" as its name. */}
                  <span className="a11y-chat-send-word">{t("Send")}</span>
                  <Icon name="arrow--up" size={22} className="a11y-chat-send-icon" />
                </Button>
              )}
            </div>
          </div>
          {/* The report's sections, under the box in the sticky dock, so they
              stay on screen while the thread scrolls. Each is type="button", so
              none submits the form. */}
          {offered.length > 0 && (
            <div className="a11y-chat-suggest" role="group" aria-label={t("Show a section of the report")}>
              {offered.map((s) => (
                <button key={s.key} type="button" className="a11y-chat-chip" onClick={() => showSection(s.key, { takeFocus: true })}>
                  {s.label()}
                </button>
              ))}
            </div>
          )}
        </form>
      </div>
      )}
      {/* The one place the assistant is announced from: the finished reply,
          once, or "Thinking…" while it works. Mounted from the start, so
          the first change is heard. */}
      <p className="a11y-sr-only" role="status">
        {announcement}
      </p>
    </div>
    </div>
  );
}

/** The step lines of a scan, once it is over, behind a Details toggle,
 *  so the thread reads as the
 *  conversation and the working is one click away. A running scan shows
 *  its steps; a failed one too, since its last line says where it stopped. */
function StepFold({ folded, children }: { folded: boolean; children: ReactNode }) {
  if (!folded) return <>{children}</>;
  return (
    <details className="a11y-chat-stepfold">
      <summary>
        {t("Scan steps")}
        <span className="a11y-chat-fold" aria-hidden="true">
          <span className="a11y-chat-fold-closed"><Icon name="caret--right" /></span>
          <span className="a11y-chat-fold-open"><Icon name="caret--down" /></span>
        </span>
      </summary>
      {children}
    </details>
  );
}

/** The demo view's language control: a pill in the left margin naming the
 *  chosen language, opening the four languages under it. A disclosure, as
 *  LanguageMenu is:
 *  Escape, a press outside and focus leaving close it. */
function ChatAppLanguage({ value, onChange }: { value: Lang; onChange: (lang: Lang) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !e.composedPath().includes(rootRef.current)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  return (
    <div
      className="g-lang"
      ref={rootRef}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          toggleRef.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (open && !e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={toggleRef}
        className="g-pill"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
      >
        {t("Language")}
        <span className="a11y-sr-only">, </span>
        <span className="g-lang-current" lang={value}>
          {LANG_NAMES[value]}
        </span>
      </button>
      <ul className="g-menu-list" id={listId} role="list" hidden={!open}>
        {SUPPORTED_LANGS.map((l) => (
          <li key={l}>
            <button
              type="button"
              className="g-menu-item"
              lang={l}
              aria-pressed={l === value}
              onClick={() => {
                onChange(l);
                setOpen(false);
                toggleRef.current?.focus();
              }}
            >
              {LANG_NAMES[l]}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
