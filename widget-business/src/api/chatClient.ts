/**
 * The widget's side of /api/chat.
 *
 * The conversation lives here, in the shape the API takes it, and travels
 * whole on every turn. Assistant turns are stored as the exact blocks the
 * server returned and never edited afterwards: the API ties thinking blocks
 * to the conversation that produced them, so the history is append-only.
 * The blocks are opaque to the widget for the same reason — it reads the
 * text out of them for display and touches nothing else.
 */

import { t } from "../lib/strings";
import { getLang } from "../lib/i18n";

export type ChatBlock = Record<string, unknown> & { type: string };
export type ChatMessage = { role: "user" | "assistant"; content: string | ChatBlock[] };

export interface ScanRequest {
  toolUseId: string;
  url: string;
  scope: "page" | "site";
  aiReview: boolean;
  /** What the person asked for before giving the address (a ticket, a
   *  fix): the assistant replies once the scan finishes. Absent when they
   *  only wanted the page checked. */
  then?: string;
}

/** The assistant asked for a section of the report to be shown in the
 *  thread. The section key is one of lib/sections.ts's. */
export interface ShowRequest {
  toolUseId: string;
  section: string;
}

export interface ChatTurnResult {
  content: ChatBlock[];
  scan: ScanRequest | null;
  show: ShowRequest[];
}

/** What the widget hears while a turn streams: the reply's text as it
 *  comes, and a web search as it starts (no query yet) and as its query
 *  arrives. */
export interface ChatTurnListener {
  onDelta: (text: string) => void;
  onSearching?: (query: string | null) => void;
}

/** A page the assistant drew on, from the citations the API attaches to
 *  the text it wrote from a web search. */
export interface ChatSource {
  url: string;
  title: string;
}

/** The server has no assistant: no API key, or the route is absent on an
 *  older backend. The widget falls back to scanning the address it was
 *  given, and says so. */
export class ChatUnavailableError extends Error {}

export class ChatError extends Error {
  /** The HTTP status when the server answered with one; 413 means the
   *  conversation has outgrown the server's caps. */
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/** Display text of an assistant turn: its text blocks, in order. */
export function textOf(content: ChatMessage["content"]): string {
  if (typeof content === "string") return content;
  return content
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("");
}

/** The web pages an assistant turn cites, each once, in the order they are
 *  first cited. Only web search citations count; a title that is missing
 *  falls back to the address, so every source has a name to show. */
export function sourcesOf(content: ChatBlock[]): ChatSource[] {
  const seen = new Set<string>();
  const out: ChatSource[] = [];
  for (const block of content) {
    if (block.type !== "text" || !Array.isArray(block.citations)) continue;
    for (const c of block.citations as Array<Record<string, unknown>>) {
      if (c.type !== "web_search_result_location" || typeof c.url !== "string" || !/^https?:\/\//.test(c.url)) continue;
      if (seen.has(c.url)) continue;
      seen.add(c.url);
      out.push({ url: c.url, title: typeof c.title === "string" && c.title.trim() ? c.title.trim() : c.url });
    }
  }
  return out;
}

export async function sendChatTurn(
  apiBase: string,
  messages: ChatMessage[],
  listener: ChatTurnListener | ((text: string) => void),
  signal?: AbortSignal
): Promise<ChatTurnResult> {
  const on: ChatTurnListener = typeof listener === "function" ? { onDelta: listener } : listener;
  let response: Response;
  try {
    response = await fetch(`${apiBase.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // The reader's Language choice: the assistant answers in it whatever
      // language the question is typed in.
      body: JSON.stringify({ messages, language: getLang() }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    // A dropped connection is not the server saying it has no assistant:
    // the next message asks again.
    throw new ChatError(t("Couldn't reach the assistant. Try sending that again."));
  }

  // Only the server's own word switches the assistant off: the route is
  // absent on an older backend, or it answered 503 with its own body. A bare
  // 503 from the proxy during a redeploy is a blip, not an answer — taking
  // it as one switched the whole session to the fallback for good.
  if (response.status === 404) throw new ChatUnavailableError("No assistant on this server.");
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => ({}) as { error?: string });
    if (response.status === 503 && body.error === "chat_unavailable") {
      throw new ChatUnavailableError("No assistant on this server.");
    }
    // The server's wording is English and written for developers; the
    // person reads the widget's own, in their language.
    throw new ChatError(
      response.status === 413
        ? t("This conversation is too long to continue. Send your question again to start a new one.")
        : response.status === 503
          ? t("Couldn't reach the assistant. Try sending that again.")
          : t("The assistant couldn't answer that. Ask again."),
      response.status
    );
  }

  // Server-sent events over a POST, so EventSource cannot be used; the
  // frames are parsed by hand. Each frame is "event: x\ndata: {...}".
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: ChatTurnResult | null = null;

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary: number;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const event = /^event: (.+)$/m.exec(frame)?.[1];
      const data = /^data: (.+)$/m.exec(frame)?.[1];
      if (!event || !data) continue;
      const payload = JSON.parse(data);
      if (event === "delta") on.onDelta(payload.text);
      else if (event === "searching") on.onSearching?.(typeof payload.query === "string" ? payload.query : null);
      else if (event === "done") {
        // A refusal comes back as one canned English block the server wrote
        // in place of the model's; it carries no thinking to preserve, so it
        // is replaced with the same sentence in the reader's language.
        const content =
          payload.stopReason === "refusal"
            ? [{ type: "text", text: t("I can't help with that one. Ask me something else, or name a site to check.") }]
            : payload.content;
        result = { content, scan: payload.scan, show: payload.show ?? [] };
      }
      else if (event === "error") throw new ChatError(t("The assistant stopped responding. Try sending that again."));
    }
  }

  if (!result) throw new ChatError(t("The assistant stopped responding. Try sending that again."));
  return result;
}

/** The history to answer again after a switch of language: everything up
 *  to the latest answer, so it ends on the person's turn. Null when the
 *  history does not end on a finished answer: nothing yet, a turn still
 *  waiting on a tool result, or an answer that called a tool (a scan or a
 *  section), which asking again would run a second time. The answer is
 *  dropped whole, never edited, so the history stays valid for the API. */
export function beforeLastAnswer(history: ChatMessage[]): ChatMessage[] | null {
  const last = history[history.length - 1];
  if (history.length < 2 || !last || last.role !== "assistant") return null;
  if (history[history.length - 2].role !== "user") return null;
  if (Array.isArray(last.content) && last.content.some((b) => b.type === "tool_use")) return null;
  if (!textOf(last.content).trim()) return null;
  return history.slice(0, -1);
}

/** The history with blocks added as the person's turn. Joined to a user
 *  message already at the end rather than following it: tool results must
 *  sit in the one message right after the assistant turn that called the
 *  tools, ahead of anything else in it. Only the trailing user message is
 *  ever rebuilt — assistant turns are never touched. */
export function appendUser(history: ChatMessage[], blocks: ChatBlock[]): ChatMessage[] {
  const last = history[history.length - 1];
  if (!last || last.role !== "user") return [...history, { role: "user", content: blocks }];
  const earlier: ChatBlock[] = typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content;
  const all = [...earlier, ...blocks];
  const results = all.filter((b) => b.type === "tool_result");
  const rest = all.filter((b) => b.type !== "tool_result");
  return [...history.slice(0, -1), { role: "user", content: [...results, ...rest] }];
}

/** Error results for every tool call in an assistant turn that nothing
 *  else will answer: a second start_scan in one turn, or a call whose input
 *  failed the server's check. Every tool_use needs its tool_result before
 *  the next request, or every later request is refused — and the history
 *  is append-only, so the gap could never be closed afterwards. */
export function unansweredToolUses(content: ChatBlock[], answered: Iterable<string>): ChatBlock[] {
  const done = new Set(answered);
  return content
    .filter((b) => b.type === "tool_use" && typeof b.id === "string" && !done.has(b.id))
    .map((b) => ({
      type: "tool_result",
      tool_use_id: b.id as string,
      is_error: true,
      content:
        b.name === "start_scan"
          ? "One scan at a time. Ask for this address again once the first scan has finished."
          : "The checker couldn't act on this call.",
    }));
}

/** A best-guess address from free text, for when there is no assistant to
 *  ask. Deliberately narrow: a word with a dot and a known shape. */
export function addressIn(text: string): string | null {
  const match = text.match(/\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?)/i);
  if (match) return match[1].replace(/[.,;:!?)]+$/, "");
  return spacedAddress(text);
}

const ENDINGS = new Set(
  "com org net io co dev app ai eu nl de fr es it be at ch uk se no dk fi pl pt ie us ca au nz".split(" ")
);
const SECOND_LEVEL = new Set(["co", "com", "org", "net", "ac", "gov", "edu"]);

/** An address typed with spaces for dots — "example com", "bbc co uk" —
 *  when that is the whole message. Kept to the whole message on purpose:
 *  "check my site nl" is not an address, and scanning a guess is worse than
 *  asking. Spelling is the assistant's to correct ("acessobility nl"); with
 *  no assistant, a misspelled name scans as typed and the scan says it
 *  could not be reached. */
function spacedAddress(text: string): string | null {
  const words = text.trim().toLowerCase().split(/\s+/);
  if (words.length < 2 || words.length > 3 || !words.every((w) => /^[a-z0-9-]+$/.test(w))) return null;
  const ending = words[words.length - 1];
  if (!ENDINGS.has(ending)) return null;
  if (words.length === 3 && !SECOND_LEVEL.has(words[1])) return null;
  return words.join(".");
}
