/* The scanner page framed in a window of another page on the same site (the
   studio home page opens it that way). The page around it hands over what was
   typed there or asks for the message box to take focus, and Escape here shuts the window: a key pressed inside a frame
   never reaches the page around it. Only a parent on this origin is heard or
   told anything; on its own page, or framed by another site, none of this
   runs. */
export const HOST_ASK = "a11y-scan:ask";
export const HOST_FOCUS = "a11y-scan:focus";
export const HOST_READY = "a11y-scan:ready";
export const HOST_CLOSE = "a11y-scan:close";

export function connectHostWindow(onAsk: (text: string) => void, onFocus: () => void, self: Window = window): () => void {
  const host = self.parent;
  if (!host || host === self) return () => {};
  const origin = self.location.origin;

  const onMessage = (e: MessageEvent) => {
    if (e.source !== host || e.origin !== origin) return;
    const data = e.data as { type?: unknown; text?: unknown } | null;
    if (data?.type === HOST_FOCUS) {
      onFocus();
      return;
    }
    if (!data || data.type !== HOST_ASK || typeof data.text !== "string") return;
    const text = data.text.trim().slice(0, 4000);
    if (text) onAsk(text);
  };
  // A menu, a panel or a dialog that shuts on Escape keeps the key: it stops
  // the event or marks it handled, and a dialog is in the event's path.
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    const inDialog = e.composedPath().some((n) => (n as Element).getAttribute?.("role") === "dialog");
    if (!inDialog) host.postMessage({ type: HOST_CLOSE }, origin);
  };
  self.addEventListener("message", onMessage);
  self.addEventListener("keydown", onKey);
  host.postMessage({ type: HOST_READY }, origin);
  return () => {
    self.removeEventListener("message", onMessage);
    self.removeEventListener("keydown", onKey);
  };
}
