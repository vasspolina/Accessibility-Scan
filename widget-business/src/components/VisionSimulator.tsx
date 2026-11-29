import { useState } from "react";
import { t, tf } from "../lib/strings";

// Shows the owner their own page as some of their visitors see it. Reading
// "contrast is too low" is abstract; watching your call-to-action vanish into
// its background is not — and that shift from compliance language to lived
// experience is what actually gets things fixed.
//
// One screenshot, re-filtered in the browser. No server round-trip per
// condition, and nothing leaves the page.
//
// The colour matrices are the standard Machado/Oliveira/Fernandes
// dichromacy simulation coefficients, the same ones Chrome DevTools and
// Firefox use for their vision-deficiency emulation. Worth being precise
// about: these approximate the *most common* form of each condition, and
// severity varies between individuals. The panel says so rather than
// implying it reproduces any particular person's sight.

// The English text below is each string's translation key: t() runs on it
// at render time, so a language switch mid-session re-renders every one.
interface Condition {
  id: string;
  label: string;
  // Share of the population, where there's a well-established figure.
  prevalence?: string;
  note: string;
  // The screenshot's alt text, a whole sentence per condition. Lowercasing
  // the label into a shared sentence only works in English: German keeps its
  // nouns capitalised, and "with no colour vision" is not "ohne Farbsehen".
  alt: string;
  // An SVG feColorMatrix, a CSS filter, or both.
  matrix?: string;
  cssFilter?: string;
}

/* The normal-vision note claims "as most visitors see it", which is false
   when the stage shows the page with its cookie banner set aside. That view
   says nothing then: a line explaining the set-aside banner was deleted as
   over-explaining (user's word, 28 Nov 2026). */
function noteFor(c: Condition, behindConsent: boolean): string {
  if (c.id === "none" && behindConsent) return "";
  return t(c.note);
}

const CONDITIONS: Condition[] = [
  {
    id: "none",
    label: "Normal vision",
    note: "Your page as most visitors see it.",
    alt: "Top of {url} simulated as seen with normal vision",
  },
  {
    id: "deuteranopia",
    label: "Deuteranopia",
    prevalence: "~6% of men",
    note: "Reduced sensitivity to green, the most common form of colour blindness. Red and green become hard to tell apart.",
    alt: "Top of {url} simulated as seen with deuteranopia",
    matrix: "0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0",
  },
  {
    id: "protanopia",
    label: "Protanopia",
    prevalence: "~1% of men",
    note: "Reduced sensitivity to red. Reds darken and can disappear against dark backgrounds.",
    alt: "Top of {url} simulated as seen with protanopia",
    matrix: "0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0",
  },
  {
    id: "tritanopia",
    label: "Tritanopia",
    prevalence: "rare",
    note: "Reduced sensitivity to blue. Blues and yellows become hard to tell apart.",
    alt: "Top of {url} simulated as seen with tritanopia",
    matrix: "1.256 -0.077 -0.179 0 0  -0.078 0.931 0.148 0 0  0.005 0.691 0.304 0 0  0 0 0 1 0",
  },
  {
    id: "achromatopsia",
    label: "No colour vision",
    prevalence: "very rare",
    note: "No colour. Anything that relies on colour alone disappears.",
    alt: "Top of {url} simulated as seen with no colour vision",
    cssFilter: "grayscale(1)",
  },
  {
    id: "lowvision",
    label: "Low vision",
    prevalence: "~1 in 30 people",
    note: "Reduced sharpness of sight, more common than blindness. Small text and thin type blur.",
    alt: "Top of {url} simulated as seen with low vision",
    cssFilter: "blur(2.2px)",
  },
  {
    id: "cataracts",
    label: "Cataracts",
    prevalence: "common over 60",
    note: "Clouded vision and faded contrast. Low-contrast text becomes unreadable first.",
    alt: "Top of {url} simulated as seen with cataracts",
    cssFilter: "blur(1.6px) contrast(0.68) brightness(1.12)",
  },
];

export function VisionSimulator({
  pagePreview,
  url,
  behindConsent = false,
}: {
  pagePreview: string;
  url: string;
  // True when the stage shows the page with its cookie banner hidden — the
  // simulations are then about the page, not the wall, and the normal-vision
  // note says so rather than claiming this is what visitors land on.
  behindConsent?: boolean;
}) {
  const [active, setActive] = useState(CONDITIONS[0]);

  return (
    <section className="a11y-section a11y-sim" aria-labelledby="a11y-sim-heading">
      <h2 className="a11y-section-title" id="a11y-sim-heading" data-nav-label={t("Vision conditions")}>{t("How your page looks with different vision conditions")}</h2>
      <div className="a11y-sim-controls" role="group" aria-label={t("Vision condition")}>
        {CONDITIONS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`a11y-sim-btn${active.id === c.id ? " a11y-sim-btn-active" : ""}`}
            aria-pressed={active.id === c.id}
            onClick={() => setActive(c)}
          >
            {t(c.label)}
          </button>
        ))}
      </div>

      {/* Under the buttons, in the serif (user's instruction, 29 Nov 2026,
          "change to serrriff and put underneath this buttons"). */}
      <p className="a11y-section-desc a11y-sim-desc">
        {t(
          "Switch views to see which text, images, and controls become harder to see."
        )}
      </p>

      {/* aria-pressed changing on the button pressed is the only feedback a
          screen reader gets by default — the note that actually explains the
          condition, which is the whole point of this control, is a plain
          paragraph nothing announces. */}
      <span className="a11y-sr-only" role="status">
        {t(active.label)}. {active.prevalence ? <>{t(active.prevalence)}. </> : null}{noteFor(active, behindConsent)}
      </span>

      {/* One hidden SVG holding every colour matrix; the image references the
          active one by id. Cheaper than rebuilding a filter on each change,
          and keeps the matrices declarative. */}
      <svg className="a11y-sim-defs" aria-hidden="true" focusable="false">
        <defs>
          {CONDITIONS.filter((c) => c.matrix).map((c) => (
            <filter key={c.id} id={`a11y-sim-${c.id}`} colorInterpolationFilters="linearRGB">
              <feColorMatrix type="matrix" values={c.matrix} />
            </filter>
          ))}
        </defs>
      </svg>

      <div className="a11y-sim-frame">
        <img
          className="a11y-sim-img"
          src={`data:image/jpeg;base64,${pagePreview}`}
          alt={tf(active.alt, { url })}
          style={{
            filter: active.matrix
              ? `url(#a11y-sim-${active.id})`
              : (active.cssFilter ?? "none"),
          }}
        />
      </div>
      {/* The note sits under the picture (user's instruction, 22 Nov 2026,
          "move text underneath below the image"), so the buttons and the
          picture they change stand together on one screen. The prevalence
          leads it: a fact about the chosen condition, said where the
          condition is explained. */}
      {(active.prevalence || noteFor(active, behindConsent)) && (
        <p className="a11y-sim-note">
          {active.prevalence && <strong>{t(active.prevalence)}. </strong>}
          {noteFor(active, behindConsent)}
        </p>
      )}
    </section>
  );
}
