import { describe, expect, it, vi } from "vitest";
import { connectHostWindow, HOST_ASK, HOST_CLOSE, HOST_FOCUS, HOST_READY } from "../src/lib/hostWindow";

const ORIGIN = "https://studio.test";

function framed() {
  const handlers: Record<string, (e: unknown) => void> = {};
  const host = { postMessage: vi.fn() };
  const self = {
    parent: host,
    location: { origin: ORIGIN },
    addEventListener: (k: string, f: (e: unknown) => void) => void (handlers[k] = f),
    removeEventListener: (k: string) => void delete handlers[k],
  };
  return { host, self: self as unknown as Window, handlers };
}
const key = (over = {}) => ({ key: "Escape", defaultPrevented: false, composedPath: () => [], ...over });

describe("the scanner in another page's window", () => {
  it("says it is ready and passes on what was typed", () => {
    const { host, self, handlers } = framed();
    const ask = vi.fn();
    connectHostWindow(ask, () => {}, self);
    expect(host.postMessage).toHaveBeenCalledWith({ type: HOST_READY }, ORIGIN);
    handlers.message({ source: host, origin: ORIGIN, data: { type: HOST_ASK, text: " example.com " } });
    expect(ask).toHaveBeenCalledWith("example.com");
  });

  it("ignores other sites, other windows and other messages", () => {
    const { host, self, handlers } = framed();
    const ask = vi.fn();
    connectHostWindow(ask, () => {}, self);
    const data = { type: HOST_ASK, text: "example.com" };
    handlers.message({ source: host, origin: "https://other.test", data });
    handlers.message({ source: {}, origin: ORIGIN, data });
    handlers.message({ source: host, origin: ORIGIN, data: { type: "x", text: "a" } });
    handlers.message({ source: host, origin: ORIGIN, data: { type: HOST_ASK, text: "  " } });
    handlers.message({ source: host, origin: ORIGIN, data: null });
    expect(ask).not.toHaveBeenCalled();
  });

  it("shuts the window on Escape, unless something inside used the key", () => {
    const { host, self, handlers } = framed();
    connectHostWindow(() => {}, () => {}, self);
    host.postMessage.mockClear();
    handlers.keydown(key({ defaultPrevented: true }));
    handlers.keydown(key({ composedPath: () => [{ getAttribute: () => "dialog" }] }));
    expect(host.postMessage).not.toHaveBeenCalled();
    handlers.keydown(key());
    expect(host.postMessage).toHaveBeenCalledWith({ type: HOST_CLOSE }, ORIGIN);
  });

  it("gives the message box focus when the page asks", () => {
    const { host, self, handlers } = framed();
    const focus = vi.fn();
    connectHostWindow(() => {}, focus, self);
    handlers.message({ source: host, origin: ORIGIN, data: { type: HOST_FOCUS } });
    expect(focus).toHaveBeenCalledOnce();
  });

  it("does nothing on its own page", () => {
    const add = vi.fn();
    const self = { addEventListener: add } as unknown as { parent: unknown };
    self.parent = self;
    connectHostWindow(() => {}, () => {}, self as unknown as Window);
    expect(add).not.toHaveBeenCalled();
  });
});
