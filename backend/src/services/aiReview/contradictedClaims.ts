import type { AccessibilityFinding } from "../../types/report.js";
import { evaluateKeyboardNav } from "../keyboard/analyzeKeyboard.js";
import type { RenderResult } from "../render/renderPage.js";

/**
 * Claims that something is missing, held to what the scan measured.
 *
 * Models invent the same faults again and again: no alt text, no label, no
 * page language, no skip link, no focus ring. Nearly all of them say that a
 * thing is absent, and a thing that was measured on the page is not absent.
 * So each rule here pairs one such claim with the signal that settles it.
 *
 * The page has to prove the claim false. Everything short of that keeps the
 * finding:
 *
 *  - Only the title is read as the claim, and only a title that says nothing
 *    else. "Photo has no alt text" is one claim. "Photo has no useful alt
 *    text" is a judgement, and "no label, only a placeholder" is two claims.
 *  - The finding has to point at the measured element itself, or be about the
 *    page as a whole. A title about several elements is not settled by one.
 *  - A name is proof only when it says something. A filename, "image" or "×"
 *    leaves the finding standing, whatever its title got wrong.
 *  - What a screen reader is told says nothing about what is on screen, so a
 *    label claim that speaks of what people see is left alone.
 */

/** The parts of a render the rules read. */
export type MeasuredPage = Pick<
  RenderResult,
  "domSignals" | "screenReaderNames" | "axe" | "keyboardNav" | "readability"
>;

type Claim = Pick<AccessibilityFinding, "selector" | "title" | "description" | "category" | "wcagCriterion">;

// ---- What a title says --------------------------------------------------

/** A second clause: the title claims more than one thing, or qualifies it. */
const SECOND_CLAUSE =
  /[,;:()]|\s[-\u2013\u2014]\s|\b(and|or|but|only|just|that|which|who|while|when|until|unless|except|if|so|though|although)\b/i;

const MANY =
  /\b(images|photos|pictures|illustrations|icons|logos|thumbnails|links|buttons|controls|fields|inputs|boxes|checkboxes|menus|frames|iframes|embeds|players|videos|clips|tables|dialogs|pop-?ups|items|cards|tabs|elements|both|all|several|some|many|most|multiple|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/i;

const LACKS =
  "(?:has|have|with|gives?|shows?|offers?)\\s+no|lacks?(?:\\s+an?|\\s+any)?|(?:is|are)\\s+missing(?:\\s+an?|\\s+its|\\s+any)?" +
  "|(?:does\\s+not|doesn'?t|do\\s+not|don'?t)\\s+have(?:\\s+an?|\\s+any)?|without(?:\\s+an?|\\s+any)?|(?:has|have)\\s+(?:an?\\s+)?(?:empty|blank)";
const NONE = "(?:there(?:'s|\\s+is|\\s+are)\\s+)?(?:no|missing|empty)";
const UNSET =
  "(?:(?:is|are)\\s+)?(?:missing|absent|empty|blank|not\\s+(?:set|declared|defined|specified|given|provided|present|there))";
const HEARD = "(?:\\s+(?:at\\s+all|in\\s+the\\s+code|(?:for|to)\\s+(?:a\\s+)?screen\\s+readers?(?:\\s+users?)?))?";
const PLACE = "(?:\\s+(?:on|in|for|from|at|near|under|above|below|inside)\\s+.+)?";

const PAGE = "(?:page|document|site|website)";
const THE_PAGE = `(?:the\\s+|this\\s+|your\\s+)?(?:[\\w-]+\\s+)?(?:${PAGE}|browser\\s+tab)`;
const ON_THE_PAGE = `(?:\\s+(?:on|in|for|at|from)\\s+(?:the\\s+|this\\s+)?(?:(?:top|start|beginning)\\s+of\\s+(?:the\\s+|this\\s+)?)?(?:${PAGE}|code|html))?`;

/** Whether the title says, and says only, that one element lacks the noun. */
function elementLacks(title: string, noun: string): boolean {
  return (
    new RegExp(`\\b(?:${LACKS})\\s+(?:${noun})${HEARD}$`, "i").test(title) ||
    new RegExp(`^${NONE}\\s+(?:${noun})${PLACE}$`, "i").test(title) ||
    new RegExp(`(?:^|\\s)(?:${noun})\\s+${UNSET}${PLACE}$`, "i").test(title)
  );
}

/** The same for the page as a whole. A place named in the title that is not
 *  the page ("no headings in the FAQ") is a claim about that place. */
function pageLacks(title: string, noun: string): boolean {
  return (
    new RegExp(`^${THE_PAGE}\\s+(?:${LACKS})\\s+(?:${noun})${HEARD}$`, "i").test(title) ||
    new RegExp(`^${NONE}\\s+(?:${noun})${ON_THE_PAGE}$`, "i").test(title) ||
    new RegExp(`^(?:the\\s+)?(?:${PAGE}\\s+)?(?:${noun})\\s+${UNSET}${ON_THE_PAGE}$`, "i").test(title)
  );
}

const ALT = "alt(?:ernative)?(?:\\s+text)?(?:\\s+attribute|\\s+description)?|text\\s+alternative";
const NAME = "(?:(?:accessible|programmatic|form|field|button|link|text|spoken|screen\\s+reader)\\s+)*(?:name|label)";
const CONTROL_TEXT = "(?:link\\s+|button\\s+)?(?:text|words)";
const H1 =
  "main\\s+heading|<?h1>?(?:\\s+heading)?|(?:top|first)[-\\s]level\\s+heading|level[-\\s](?:1|one)\\s+heading|heading\\s+level\\s+(?:1|one)";
const SKIP_LINK =
  "skip(?:[-\\s](?:to[-\\s])?(?:main[-\\s])?(?:content|navigation|nav|menu))?[-\\s]link|(?:link|way)\\s+to\\s+skip\\s+.+";
const LANG =
  "(?:(?:declared|page|document|set)\\s+)*(?:language|lang)(?:\\s+(?:attribute|tag|code|setting|declaration))?(?:\\s+(?:set|declared|defined|specified))?";
const FOCUS = "(?:visible\\s+)?(?:keyboard\\s+)?focus\\s+(?:indicator|ring|outline|styles?|state|highlight|mark(?:er)?)";

const UNNAMED = new RegExp(`\\b(?:is|are)\\s+(?:unlabell?ed|unnamed|nameless)${HEARD}$|^(?:an?\\s+|the\\s+)?(?:unlabell?ed|unnamed)\\s`, "i");
/** "Search is announced as just 'button'": the kind is heard and no name. */
const KIND_ALONE =
  /^(?=.*\b(?:announced|heard|hears?|reads?(?:\s+out)?|says?)\b)(?=.*\b(?:only|just)\b).*["'\u201c\u2018](?:button|link|image|graphic|edit|edit field|text field|check ?box)["'\u201d\u2019]$/i;

/** The finding speaks of what is on screen, which names and labels in the
 *  code say nothing about. A placeholder is there to be seen, too. */
const ABOUT_SIGHT = /\b(visibl[ey]|visually|sighted|on[-\s]screen|placeholder|gr[ae]y(ed)?|disappears?|vanish(es)?)\b/i;
/** A picture that needs more than a name: "Sales chart" is alt text, and a
 *  claim that the figures in it are nowhere in words can still be true. */
const NEEDS_MORE = /\b(charts?|graphs?|diagrams?|plots?|maps?|infographics?)\b/i;
/** "Missing headers" can mean some of them, where "no headers" means none. */
const MAYBE_SOME = /\bmissing\b/i;
/** The name that is missing may be the group's and not the element's own. */
const ABOUT_A_GROUP = /\b(group|set|section|form|list|fieldset|panel|region|legend|choices|options)\b/i;
/** Criteria that a name only a screen reader hears does satisfy. 2.4.6 and
 *  3.3.2 are about labels people see, so they are not here. */
const MET_BY_A_NAME = new Set(["1.1.1", "1.3.1", "2.4.4", "4.1.2"]);

// ---- What the page says -------------------------------------------------

const SAYS_NOTHING = new Set([
  "alt", "button", "description", "document", "embed", "field", "frame", "graphic", "heading", "icon", "iframe",
  "image", "img", "index", "input", "label", "link", "logo", "none", "null", "page", "photo", "picture", "text",
  "title", "undefined", "untitled", "untitled document", "untitled page", "video",
]);

/** The name when it holds words that say something, else undefined. */
function realName(name: string | null | undefined): string | undefined {
  const s = (name ?? "").replace(/\s+/g, " ").trim();
  if (!/\p{L}{2,}/u.test(s) || SAYS_NOTHING.has(s.toLowerCase())) return undefined;
  if (/\.(jpe?g|png|gif|webp|svg|avif|bmp)\b/i.test(s) || /^(?=.*[_\d])[\w-]+$/.test(s)) return undefined;
  return s;
}

type LineKind = MeasuredPage["screenReaderNames"]["lines"][number]["kind"];

/** The name the screen-reader walk read on this element: the words between
 *  the curly quotes in its line. */
function heardName(page: MeasuredPage, selector: string, kinds: LineKind[]): string | undefined {
  const line = page.screenReaderNames.lines.find((l) => l.selector === selector && kinds.includes(l.kind));
  return line && /\u201c([\s\S]*)\u201d/.exec(line.text)?.[1];
}

/** Axe ran these rules and neither failed nor left open a single element. Its
 *  selectors are written differently from ours, so an element cannot be looked
 *  up in its results. None anywhere is what can be known. */
function axeFoundNone(page: MeasuredPage, rules: string[]): boolean {
  return ![...page.axe.violations, ...(page.axe.incomplete ?? [])].some(
    (r) => rules.includes(r.id) && r.nodes.length > 0
  );
}

function imageHasAlt(page: MeasuredPage, selector: string): boolean {
  return Boolean(realName(page.domSignals.images.find((i) => i.selector === selector)?.alt));
}

function controlHasName(page: MeasuredPage, selector: string): boolean {
  const control = page.domSignals.interactiveElements.find((e) => e.selector === selector);
  // No text of its own and a name all the same: aria-label or aria-labelledby.
  if (control && !control.hasVisibleText && realName(control.accessibleName)) return true;
  // Otherwise the name was read from the text, aria-hidden parts included, so
  // axe has to agree that it is one.
  return (
    Boolean(realName(heardName(page, selector, ["link", "button"]))) &&
    axeFoundNone(page, ["button-name", "link-name", "aria-command-name", "input-button-name"])
  );
}

function fieldHasLabel(page: MeasuredPage, selector: string): boolean {
  const field = page.domSignals.forms.flatMap((f) => f.fields).find((f) => f.selector === selector);
  if (!field?.hasProgrammaticLabel) return false;
  // With an empty aria-label the walk falls back to the placeholder, and a
  // placeholder is not a label.
  const heard = heardName(page, selector, ["field"])?.replace(/\u2026$/, "");
  const fromPlaceholder = heard && (field.placeholder ?? "").replace(/\s+/g, " ").trim().startsWith(heard);
  return (
    Boolean(realName(field.accessibleLabel) ?? (fromPlaceholder ? undefined : realName(heard))) &&
    // A label wrapped round a select reads the options as its text; axe does not.
    axeFoundNone(page, ["label", "select-name", "aria-input-field-name"])
  );
}

function frameHasTitle(page: MeasuredPage, selector: string): boolean {
  return Boolean(
    realName(heardName(page, selector, ["frame"])) ??
      realName(page.domSignals.mediaEmbeds.find((e) => e.selector === selector)?.title)
  );
}

function dialogHasName(page: MeasuredPage, selector: string): boolean {
  return page.domSignals.dialogs.some((d) => d.selector === selector && d.hasAccessibleName);
}

const headings = (page: MeasuredPage) =>
  page.screenReaderNames.lines
    .filter((l) => l.kind === "heading")
    .map((l) => ({
      level: Number(/^heading level (\d)/.exec(l.text)?.[1]),
      name: realName(/\u201c([\s\S]*)\u201d/.exec(l.text)?.[1]),
    }));

/** A landmark that is in the document and that the walk announced, so not one
 *  inside something hidden. */
function hasLandmark(page: MeasuredPage, roles: string[]): boolean {
  return page.domSignals.landmarks.some(
    (l) =>
      roles.includes(l.role.toLowerCase()) &&
      page.screenReaderNames.lines.some((line) => line.kind === "landmark" && line.selector === l.selector)
  );
}

/** Every heading was read, they start at level 1, and none goes down by more
 *  than one level at a time. */
function headingLevelsHold(page: MeasuredPage): boolean {
  const levels = headings(page).map((h) => h.level);
  return (
    !page.screenReaderNames.truncated &&
    levels.length > 1 &&
    levels[0] === 1 &&
    levels.every((level, i) => i === 0 || level <= levels[i - 1] + 1) &&
    axeFoundNone(page, ["heading-order"])
  );
}

const SKIPS_TO = /main|content|navigation|\bnav\b|\bmenu|inhalt|contenu|conten[iu]|conteúdo|inhoud|treści|innehåll|innhold|indhold/i;

function skipLinkWorks(page: MeasuredPage): boolean {
  return page.domSignals.skipLinks.some(
    (s) =>
      s.targetExists &&
      SKIPS_TO.test(s.text) &&
      (page.keyboardNav.stops.some((stop) => stop.selector === s.selector) ||
        page.screenReaderNames.lines.some((l) => l.selector === s.selector))
  );
}

/** The Tab walk stopped here and saw a focus mark. The keyboard check decides
 *  what counts as one; it reports from two stops up, so it is given two. */
function focusShows(stop: MeasuredPage["keyboardNav"]["stops"][number]): boolean {
  return (
    stop.unfocused !== null &&
    evaluateKeyboardNav({ stops: [stop, stop], mouseOnly: [], reachedEnd: true }).length === 0
  );
}

function focusShowsAt(page: MeasuredPage, a: Asked): boolean {
  const { stops, reachedEnd, failed, truncated } = page.keyboardNav;
  const here = stops.filter((s) => s.selector === a.selector);
  if (here.length > 0 && !a.many) return here.every(focusShows);
  // About more than one stop: settled only by a walk that saw all of them.
  if (!reachedEnd || failed || truncated) return false;
  const inside = a.wholePage ? stops : stops.filter((s) => s.selector.startsWith(`${a.selector} > `));
  return inside.length > 0 && inside.every(focusShows);
}

// ---- The rules ----------------------------------------------------------

interface Asked {
  title: string;
  /** Title and description together, for the guards. */
  text: string;
  selector: string;
  criterion: string;
  /** The finding is about the page: its selector or its title says so. */
  wholePage: boolean;
  many: boolean;
}

const RULES: Array<{ claim: string; disproved: (a: Asked, page: MeasuredPage) => boolean }> = [
  {
    claim: "an image has no alt text",
    disproved: (a, page) => {
      if (NEEDS_MORE.test(a.title) || !elementLacks(a.title, ALT) || !imageHasAlt(page, a.selector)) return false;
      // Several images: every one of them has to have it. Forty is where the
      // list of images stops.
      const { images } = page.domSignals;
      return !a.many || (images.length < 40 && images.every((i) => realName(i.alt)));
    },
  },
  {
    claim: "an element has no name or label",
    disproved: (a, page) => {
      if (a.many || ABOUT_A_GROUP.test(a.title)) return false;
      const named = (noun: string) => elementLacks(a.title, noun) || UNNAMED.test(a.title);
      const heardAlone = KIND_ALONE.test(a.title);
      const canBeSettled = heardAlone || (MET_BY_A_NAME.has(a.criterion) && !ABOUT_SIGHT.test(a.text));
      if (!canBeSettled) return false;
      return (
        ((heardAlone || named(`${NAME}|${CONTROL_TEXT}`)) && controlHasName(page, a.selector)) ||
        ((heardAlone || named(NAME)) && fieldHasLabel(page, a.selector)) ||
        ((heardAlone || (named(`${NAME}|description`) && !NEEDS_MORE.test(a.title))) && imageHasAlt(page, a.selector)) ||
        (named(`${NAME}|title`) && dialogHasName(page, a.selector))
      );
    },
  },
  {
    claim: "a frame has no title",
    disproved: (a, page) =>
      !a.many &&
      /\b(i?frame|embed)\b/i.test(a.title) &&
      !ABOUT_SIGHT.test(a.text) &&
      elementLacks(a.title, `${NAME}|title`) &&
      frameHasTitle(page, a.selector),
  },
  {
    claim: "the page has no title",
    disproved: (a, page) =>
      // To an owner "title" can also mean the heading at the top.
      pageLacks(a.title, "(?:(?:page|document|browser|tab)\\s+)*title") &&
      !ABOUT_SIGHT.test(a.text) &&
      !/\bheadings?\b|\bh1\b/i.test(a.text) &&
      Boolean(realName(page.domSignals.pageTitle)),
  },
  {
    claim: "the page has no language",
    disproved: (a, page) =>
      (pageLacks(a.title, LANG) ||
        new RegExp(
          `^${THE_PAGE}\\s+(?:does\\s+not|doesn'?t|never)\\s+(?:declare|state|say|set|specify|name)\\s+(?:its|the|a|what|which)\\s+language(?:\\s+it(?:'s|\\s+is)\\s+(?:written\\s+)?in)?$`,
          "i"
        ).test(a.title)) &&
      !page.readability.failed &&
      /^[a-z]{2,3}(-|$)/i.test(page.readability.lang),
  },
  {
    claim: "the page has no headings",
    disproved: (a, page) =>
      // Two, because one heading over a whole page is close to none.
      a.wholePage &&
      !MAYBE_SOME.test(a.title) &&
      pageLacks(a.title, "headings") &&
      !ABOUT_SIGHT.test(a.text) &&
      headings(page).filter((h) => h.name).length > 1,
  },
  {
    claim: "the page has no main heading",
    disproved: (a, page) =>
      a.wholePage &&
      pageLacks(a.title, H1) &&
      // A level 1 heading that is only the logo is a fair thing to object to.
      !ABOUT_SIGHT.test(a.text) &&
      !/\b(logo|brand|hidden|(site|company|business)('s)? name)\b/i.test(a.text) &&
      headings(page).some((h) => h.level === 1 && h.name),
  },
  {
    claim: "heading levels are skipped",
    disproved: (a, page) =>
      /\bheadings?\b/i.test(a.title) &&
      /\b(skips?|skipped|jumps?)\b/i.test(a.title) &&
      /\blevels?\b|\bh[1-6]\b/i.test(a.title) &&
      !ABOUT_SIGHT.test(a.text) &&
      headingLevelsHold(page),
  },
  {
    claim: "the page has no skip link",
    disproved: (a, page) => pageLacks(a.title, SKIP_LINK) && !ABOUT_SIGHT.test(a.text) && skipLinkWorks(page),
  },
  {
    claim: "the page has no landmarks",
    disproved: (a, page) => {
      if (!a.wholePage) return false;
      const main = hasLandmark(page, ["main"]);
      const nav = hasLandmark(page, ["nav", "navigation"]);
      return (
        (pageLacks(a.title, "<?main>?\\s+(?:landmark|region|element)") && main) ||
        (pageLacks(a.title, "<?nav(?:igation)?>?\\s+(?:landmark|region|element)") && nav) ||
        (!MAYBE_SOME.test(a.title) && pageLacks(a.title, "landmarks|landmark\\s+regions") && (main || nav))
      );
    },
  },
  {
    claim: "a table has no header cells",
    disproved: (a, page) =>
      // "No row headers" is another claim: the header cells may be columns.
      !a.many &&
      !MAYBE_SOME.test(a.title) &&
      elementLacks(a.title, "(?:table\\s+)?headers?|(?:header|heading)\\s+cells?") &&
      page.domSignals.tables.some((t) => t.selector === a.selector && t.hasHeaderCells),
  },
  {
    claim: "a table has no caption",
    disproved: (a, page) =>
      !a.many && elementLacks(a.title, "(?:table\\s+)?caption") && Boolean(realName(heardName(page, a.selector, ["table"]))),
  },
  {
    claim: "a video has no captions",
    disproved: (a, page) =>
      !a.many &&
      elementLacks(a.title, "(?:closed\\s+)?(?:captions?|subtitles?)(?:\\s+track)?") &&
      page.domSignals.mediaElements.some(
        (m) => m.selector === a.selector && m.trackKinds.some((k) => k === "captions" || k === "subtitles")
      ),
  },
  {
    claim: "playing media has no pause control",
    disproved: (a, page) =>
      !a.many &&
      // Named, or the claim may be about the carousel the video sits in.
      /\b(video|audio|film|clip|player|media)\b/i.test(a.title) &&
      (elementLacks(a.title, "(?:pause|stop)(?:\\s+(?:button|control))?|(?:playback|player)\\s+controls|way\\s+to\\s+(?:pause|stop)(?:\\s+it)?") ||
        /\b(?:cannot|can't|can\s+not)\s+be\s+(?:paused|stopped)$/i.test(a.title)) &&
      // The browser's own controls, which hold a pause button.
      page.domSignals.mediaElements.some((m) => m.selector === a.selector && m.hasControls),
  },
  {
    claim: "a control cannot be reached with the keyboard",
    disproved: (a, page) =>
      // Reached, and nothing more: whether Enter works there is another claim.
      // The title has to name the control, or it may be about something the
      // control opens.
      !a.many &&
      /\bkeyboard\b|\btab(?:bing)?\b/i.test(a.title) &&
      // "Does not show focus" is about the focus mark, so the word alone is
      // not enough.
      /\b(?:cannot|can't|can\s+not|not|isn't|never)\b.*\b(?:reach(?:ed|able|es)?|focusable|tabbable|(?:gets?|receives?|takes?)\s+(?:keyboard\s+)?focus)\b/i.test(a.title) &&
      /\b(?:button|link|field|input|box|check ?box)\b/i.test(a.title) &&
      !/\b(?:under|inside|behind|within|after|of|menu|panel|list)\b/i.test(a.title) &&
      page.keyboardNav.stops.some((s) => s.selector === a.selector) &&
      !page.keyboardNav.mouseOnly.some((m) => m.selector === a.selector),
  },
  {
    claim: "keyboard focus is not shown",
    disproved: (a, page) =>
      (elementLacks(a.title, FOCUS) || /\bfocus\s+(?:is|stays|remains)\s+(?:not\s+visible|invisible)$/i.test(a.title)) &&
      focusShowsAt(page, a),
  },
];

/** Every claim there is a rule for. */
export const SETTLED_CLAIMS: readonly string[] = RULES.map((r) => r.claim);

/**
 * The claim this finding makes that the page disproves, in words for the log,
 * or null. Pure. AI accessibility findings only: a note on the design is about
 * what is on screen, which none of these signals settle.
 */
export function contradictionFor(finding: Claim, page: MeasuredPage): string | null {
  if (finding.category !== "accessibility") return null;
  // An older answer can come without a title. Its first sentence is the claim.
  const claim = finding.title?.trim() || finding.description.split(/(?<=[.!?])\s/)[0];
  const title = claim.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();
  if (SECOND_CLAUSE.test(title) && !KIND_ALONE.test(title)) return null;

  const selector = finding.selector.trim();
  const asked: Asked = {
    title,
    text: `${title}. ${finding.description}`,
    selector,
    criterion: finding.wcagCriterion ?? "",
    wholePage: selector === "body" || selector === "html" || new RegExp(`\\b${PAGE}\\b`, "i").test(title),
    many: MANY.test(title),
  };
  return RULES.find((r) => r.disproved(asked, page))?.claim ?? null;
}
