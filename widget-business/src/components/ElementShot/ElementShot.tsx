import type { AccessibilityFinding } from "../../api/scanClient";
import { t } from "../../lib/strings";
import { tagOf } from "../../lib/evidence";

/**
 * The picture of a flagged element, with the evidence a reader needs to act on it.
 *
 * Three things the bare <img> it replaces could not do:
 *
 *  1. Say which part of the frame is the element. Captures of small elements
 *     are padded out for context (a 17px icon arrives with its neighbours), so
 *     the frame shows a neighbourhood. `box` is the element's rectangle inside
 *     it as fractions of the frame, and is drawn as a two-ring outline: black
 *     inside, white outside, so one of them shows on any photograph and both
 *     print without "background graphics" (borders and outlines always print).
 *  2. Keep the outline on the element at every size. The frame shrink-wraps the
 *     image (width: fit-content, the image sized by max-width / max-height with
 *     the other side auto) so percentages resolve against the pixels actually
 *     painted. `object-fit: contain` in a fixed box letterboxes the image, and
 *     a percentage box then lands beside the element instead of on it.
 *  3. Give a developer the handle: the selector under the picture, in the
 *     professional view, as selectable text that wraps instead of overflowing.
 *
 * The outline is decoration (aria-hidden): what it points at is already named
 * by the occurrence's label and, for developers, by the selector line.
 */
export function ElementShot({
  finding,
  showLocator = false,
  bubble,
  labelled = false,
}: {
  finding: AccessibilityFinding;
  showLocator?: boolean;
  /** The element's name, set as a speech bubble over the picture's top-left
   *  corner. Real text, before the picture in reading order; the
   *  occurrence then leaves its own label out, so the name is said once. */
  bubble?: string;
  /** Draw the label: the element's tag and the fault in two or three words.
   *  It stands on the outline (above it, or under it where the element is near
   *  the top of the picture); where the picture is the element itself it is a
   *  line over the picture. Real text, read before the picture. */
  labelled?: boolean;
}) {
  if (!finding.elementScreenshot) return null;
  // An outline round the whole picture marks nothing and reads as a double
  // frame, so the box is drawn only when it marks part of the frame.
  const box =
    finding.elementBox && !(finding.elementBox.width >= 0.9 && finding.elementBox.height >= 0.9)
      ? finding.elementBox
      : undefined;
  const shows = finding.pictureShows ? t(PICTURE_SHOWS[finding.pictureShows]) : null;
  const drawn = box && box.width > 0 && box.height > 0 ? box : undefined;
  // The picture is the element only when nothing says it shows something else.
  const tag = labelled && finding.pin && (drawn || !finding.pictureShows) ? tagOf(finding) : undefined;
  const pin =
    labelled && finding.pin && (drawn || !finding.pictureShows) ? (
      <span
        className={drawn ? "a11y-shot-pin" : "a11y-shot-pin a11y-shot-pin-flat"}
        style={drawn ? pinPlace(drawn) : undefined}
      >
        {tag && <code>{`<${tag}>`}</code>}
        {tag ? " " : ""}
        {finding.pin}
      </span>
    ) : null;
  return (
    <figure className={bubble ? "a11y-shot a11y-shot-has-bubble" : "a11y-shot"}>
      {bubble && <span className="a11y-shot-bubble">{bubble}</span>}
      {pin && !drawn && pin}
      <span className="a11y-shot-frame">
        <img
          className="a11y-shot-img"
          src={`data:image/jpeg;base64,${finding.elementScreenshot}`}
          alt=""
          decoding="async"
        />
        {drawn && (
          <span
            className="a11y-shot-box"
            aria-hidden="true"
            style={{
              left: `${drawn.x * 100}%`,
              top: `${drawn.y * 100}%`,
              width: `${drawn.width * 100}%`,
              height: `${drawn.height * 100}%`,
            }}
          />
        )}
        {pin && drawn && pin}
      </span>
      {(shows || (showLocator && finding.selector)) && (
        <figcaption className="a11y-shot-caption">
          {shows && <span className="a11y-shot-shows">{shows}</span>}
          {showLocator && finding.selector && (
            <span className="a11y-shot-locator">
              <strong>{t("Selector:")}</strong> <code>{finding.selector}</code>
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

/* Where the label stands: on the outline's upper edge, or its lower edge where
   the element is in the top third; from the outline's left edge, or its right
   edge where the element is in the right half, so the words run into the
   picture and not out of it. An outline with no room over or under it takes
   the label inside, at its top. The 8px clears the outline's two rings. */
function pinPlace(box: { x: number; y: number; width: number; height: number }): Record<string, string> {
  const pc = (n: number) => `${(Math.max(0, Math.min(1, n)) * 100).toFixed(2)}%`;
  return {
    ...(box.x + box.width / 2 > 0.5 ? { right: pc(1 - box.x - box.width) } : { left: pc(box.x) }),
    ...(box.y > 0.3
      ? { bottom: `calc(${pc(1 - box.y)} + 8px)` }
      : box.y + box.height < 0.7
        ? { top: `calc(${pc(box.y + box.height)} + 8px)` }
        : { top: `calc(${pc(box.y)} + 8px)` }),
  };
}

/* Every element the report points at is pictured. Where the element could not be photographed on its own, the backend
   took a second kind of picture and says which; this line says it to the
   reader, so a picture of a menu bar is not read as the link folded inside. */
const PICTURE_SHOWS: Record<NonNullable<AccessibilityFinding["pictureShows"]>, string> = {
  container: "Hidden when we scanned. This is the part of the page it is folded into.",
  focused: "Shown with the keyboard on it, the only time it appears.",
  top: "The top of the region this covers.",
  covered: "Something lay over it when we photographed it. The outline marks where it is.",
};
