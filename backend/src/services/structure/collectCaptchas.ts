/**
 * The CAPTCHAs a page shows. WCAG 1.1.1, which asks for a second kind for a
 * person who cannot use the first.
 *
 * Found by what names itself one: the address of the three services most
 * sites use, or the word in an image's or a field's own attributes. The word
 * in the text of an article is not one, so an image counts only where there
 * is a field to answer it in.
 *
 * Only what is on screen. A score kept in the background asks nothing of
 * anybody: reCAPTCHA's corner badge, an invisible hCaptcha or Turnstile, and
 * a hidden field set as a trap for robots are all left out. The scan never
 * presses or answers one.
 */

export interface CaptchaSignal {
  selector: string;
  kind: "service" | "image" | "field" | "button";
  /** The service that serves it, where the address or the markup says. */
  service: string | null;
  /** The image's description or the field's label. */
  name: string;
}

// Runs inside the browser page context: self-contained, no outer references.
export function collectCaptchasInPage(): CaptchaSignal[] {
  const MAX_NAMED = 6;
  const LIMIT_MS = 300;
  const started = performance.now();

  function cssPath(el: Element): string {
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length < 2) return `#${CSS.escape(el.id)}`;
    const parts: string[] = [];
    let node: Element | null = el;
    while (node && node.nodeType === 1 && (parts.length < 6 || document.querySelectorAll(parts.join(" > ")).length > 1)) {
      let selector = node.tagName.toLowerCase();
      const currentTag = node.tagName;
      const parent: Element | null = node.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((c: Element) => c.tagName === currentTag);
        if (siblings.length > 1) selector += `:nth-of-type(${siblings.indexOf(node) + 1})`;
      }
      parts.unshift(selector);
      node = parent;
    }
    return parts.join(" > ");
  }

  const WORD = /captcha/i;
  const onScreen = (el: Element, width: number, height: number) => {
    const box = el.getBoundingClientRect();
    return (
      box.width >= width &&
      box.height >= height &&
      // Parked off the side of the page, where a trap for robots is kept.
      box.right > 0 &&
      box.bottom + window.scrollY > 0 &&
      el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
    );
  };
  const labelOf = (el: Element) => {
    const own = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
    return ((own ?? el.closest("label"))?.textContent ?? "").replace(/\s+/g, " ").trim();
  };
  const says = (el: Element, ...names: string[]) => names.some((n) => WORD.test(el.getAttribute(n) ?? ""));

  const found: CaptchaSignal[] = [];
  const places: Element[] = [];
  // The image, its field and its frame are one CAPTCHA: one entry for a form,
  // or for the few boxes round it where there is no form.
  const placeOf = (el: Element): Element => {
    const form = el.closest("form");
    if (form) return form;
    let node = el;
    for (let i = 0; i < 3 && node.parentElement && !node.parentElement.matches("body, main, article"); i++) {
      node = node.parentElement;
      if (node.matches("section, fieldset, dialog, [role='dialog'], [role='group']")) break;
    }
    return node;
  };
  const add = (el: Element, signal: Omit<CaptchaSignal, "selector">) => {
    const place = placeOf(el);
    if (found.length >= MAX_NAMED || places.some((p) => p.contains(place) || place.contains(p))) return;
    places.push(place);
    found.push({ selector: cssPath(el), ...signal, name: signal.name.slice(0, 80) });
  };

  const serviceOf = (address: string): string | null =>
    /^https?:\/\/(www\.)?(google\.com|recaptcha\.net)\/recaptcha\//i.test(address)
      ? "reCAPTCHA"
      : /^https?:\/\/([\w-]+\.)*hcaptcha\.com\//i.test(address)
        ? "hCaptcha"
        : /^https?:\/\/challenges\.cloudflare\.com\//i.test(address)
          ? "Turnstile"
          : null;

  for (const frame of Array.from(document.querySelectorAll("iframe"))) {
    const address = frame.src || "";
    const service = serviceOf(address);
    if (!service && !WORD.test(address) && !says(frame, "title", "id", "name", "aria-label")) continue;
    // The badge of a score, and the picture puzzle that waits closed.
    if (/size=invisible|checkbox-invisible|frame=challenge|\/bframe/i.test(address) || frame.closest(".grecaptcha-badge")) continue;
    if (onScreen(frame, 60, 30)) add(frame, { kind: "service", service, name: frame.title.trim() });
  }

  // The same three by the box they are drawn in. Turnstile keeps its frame in
  // a closed shadow root, so the box is all there is to see of it. A button
  // with one of these classes runs the invisible kind.
  const BOXES: Array<[string, string]> = [
    [".g-recaptcha", "reCAPTCHA"],
    [".h-captcha", "hCaptcha"],
    [".cf-turnstile", "Turnstile"],
  ];
  for (const [selector, service] of BOXES) {
    for (const el of Array.from(document.querySelectorAll(selector))) {
      if (el.matches("button, input, a") || /^invisible$/i.test(el.getAttribute("data-size") ?? "")) continue;
      if (onScreen(el, 60, 30)) add(el, { kind: "service", service, name: "" });
    }
  }
  for (const input of Array.from(document.querySelectorAll("input[name='cf-turnstile-response']"))) {
    if (input.parentElement && onScreen(input.parentElement, 60, 30)) add(input.parentElement, { kind: "service", service: "Turnstile", name: "" });
  }

  const FIELD = "input:not([type]), input[type='text'], input[type='number'], input[type='tel'], textarea";
  for (const img of Array.from(document.querySelectorAll("img, canvas, [role='img']"))) {
    if (performance.now() - started > LIMIT_MS) return found;
    if (!says(img, "src", "alt", "title", "id", "name", "aria-label") || !onScreen(img, 30, 15)) continue;
    if (placeOf(img).querySelector(FIELD)) {
      add(img, { kind: "image", service: null, name: (img.getAttribute("alt") ?? img.getAttribute("aria-label") ?? "").trim() });
    }
  }
  // A button that plays the letters: a CAPTCHA made of sound has no picture.
  for (const button of Array.from(document.querySelectorAll("button, [role='button'], audio"))) {
    if (performance.now() - started > LIMIT_MS) return found;
    if (BOXES.some(([box]) => button.matches(box)) || !says(button, "aria-label", "title", "src")) continue;
    if (onScreen(button, 15, 10) && placeOf(button).querySelector(FIELD)) {
      add(button, { kind: "button", service: null, name: (button.getAttribute("aria-label") ?? button.getAttribute("title") ?? "").trim() });
    }
  }
  for (const field of Array.from(document.querySelectorAll(FIELD))) {
    if (performance.now() - started > LIMIT_MS) return found;
    const label = labelOf(field);
    if (!says(field, "id", "name", "title", "placeholder", "aria-label") && !WORD.test(label)) continue;
    if (onScreen(field, 20, 10)) add(field, { kind: "field", service: null, name: label || (field.getAttribute("aria-label") ?? "").trim() });
  }
  return found;
}
