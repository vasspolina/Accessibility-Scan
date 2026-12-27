import sharp from "sharp";
import type { CDPSession, ElementHandle, Locator, Page } from "playwright";

// Pictures in the report hold two pixels for each CSS pixel, the way a phone
// or a recent laptop draws the page, so the words in them are sharp. Chromium
// draws the piece it is asked for at that scale (`clip.scale`): the page is
// not resized, no media query changes, and nothing measured moves.
//
// Setting the device pixel ratio instead does not work here. Playwright puts
// its own back on every screenshot, and the pictures came out at one.
const SHARP_SCALE = 2;
// Above this many CSS pixels (about three screens at 1280x900) a picture is
// taken at one pixel per CSS pixel. At two, a section 8,000px tall would be 40
// million pixels, about 160MB decoded, for a picture cut to its top.
const SHARP_MAX_AREA = 3_500_000;
// The longest side a picture is sent at. The report draws it up to about
// 690px wide, and never larger than it stays sharp at.
const SHOT_MAX_PX = 960;
const SHOT_QUALITY = 76;
const RAW_QUALITY = 90;

export type ClipRect = { x: number; y: number; width: number; height: number };

const sessions = new WeakMap<Page, Promise<CDPSession>>();
function sessionFor(page: Page): Promise<CDPSession> {
  let session = sessions.get(page);
  if (!session) {
    session = page.context().newCDPSession(page);
    sessions.set(page, session);
  }
  return session;
}

/**
 * Photographs a rectangle of the page, given in CSS pixels from the top left
 * of what is on screen. `scale` in the result is how many pixels of the
 * picture make one CSS pixel. Throws on a timeout or a failed capture.
 */
export async function shootRect(page: Page, rect: ClipRect, timeout: number): Promise<{ raw: Buffer; scale: number }> {
  const scale = rect.width * rect.height <= SHARP_MAX_AREA ? SHARP_SCALE : 1;
  let timer: NodeJS.Timeout | undefined;
  const work = (async () => {
    const cdp = await sessionFor(page);
    // Entrance animations go to their end state, as Playwright's own
    // screenshots do, so nothing is caught halfway through a fade.
    const at = await page.evaluate(() => {
      for (const a of document.getAnimations()) {
        try {
          if (a.effect && a.effect.getComputedTiming().endTime !== Infinity) a.finish();
        } catch {
          // An animation with no end, or one already gone.
        }
      }
      return {
        x: window.scrollX,
        y: window.scrollY,
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      };
    });
    const outside =
      rect.x < 0 || rect.y < 0 || rect.x + rect.width > at.width + 1 || rect.y + rect.height > at.height + 1;
    const { data } = await cdp.send("Page.captureScreenshot", {
      format: "jpeg",
      quality: RAW_QUALITY,
      captureBeyondViewport: outside,
      clip: { x: rect.x + at.x, y: rect.y + at.y, width: rect.width, height: rect.height, scale },
    });
    return { raw: Buffer.from(data, "base64"), scale };
  })();
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Screenshot timed out")), timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    work.catch(() => {});
  }
}

/** Photographs what is on screen. Null when the capture fails. */
export async function shootView(page: Page): Promise<Buffer | null> {
  const view = page.viewportSize();
  if (!view) return null;
  return shootRect(page, { x: 0, y: 0, ...view }, 5_000)
    .then((shot) => shot.raw)
    .catch(() => null);
}

/** Scrolls one element into view and photographs it. Throws when it cannot. */
export async function shootElement(
  page: Page,
  target: Locator | ElementHandle<Node>,
  timeout: number
): Promise<{ raw: Buffer; scale: number }> {
  await target.scrollIntoViewIfNeeded({ timeout });
  const box = await target.boundingBox();
  if (!box) throw new Error("The element has no box");
  return shootRect(page, box, timeout);
}

/** Fits a picture to the size and weight the report sends. Never enlarges.
 *  4:4:4 keeps the edges of coloured words, which the default halves. */
export function encodeShot(image: ReturnType<typeof sharp>): Promise<Buffer> {
  return image
    .resize({ width: SHOT_MAX_PX, height: SHOT_MAX_PX, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: SHOT_QUALITY, chromaSubsampling: "4:4:4" })
    .toBuffer();
}
