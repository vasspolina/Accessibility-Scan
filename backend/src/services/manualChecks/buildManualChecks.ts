import type { DialogOpenerResult, DomSignals } from "../render/renderPage.js";
import type { KeyboardNavResult } from "../keyboard/analyzeKeyboard.js";
import type { FormErrorProbe } from "../interaction/openAndMeasure.js";
import type { HoverContentResult } from "../interaction/hoverContent.js";
import type { CaptionState } from "../media/captionTracks.js";
import type { StructureSignals, TypedList } from "../structure/collectStructure.js";
import type { CaptchaSignal } from "../structure/collectCaptchas.js";
import type { LanguageBlock } from "../language/collectLanguageBlocks.js";
import { languageQuestions } from "../language/languageQuestions.js";
import { groupByPicture, sharedDescriptions } from "./imagePictures.js";
import type { ManualCheck, ManualCheckTarget } from "../../types/report.js";
import { WCAG_21_AA_CRITERIA } from "../conformance/wcagCriteria.js";
import { WCAG_22_NEW_AA } from "../conformance/wcag22Readiness.js";

/**
 * The checks a person makes by hand, written for the page that was scanned.
 *
 * A scan settles what a rule can measure. The rest of an audit is a person
 * with a keyboard, a screen reader and their own judgment, and until now the
 * report's only word on that was the conformance table's "needs a person":
 * the same fifty rows for a page with three forms and a video as for a page
 * of plain text. A generic checklist is read once and not used, because most
 * of it is about things the page does not have.
 *
 * So each check here exists only when the scan saw what it is about. Forms
 * give the label, error and keyboard checks, naming those forms and their
 * fields. Video gives the captions check, naming the videos and what their
 * provider said. A dialog, a menu, tabs or a carousel each give the keyboard
 * test for that component. Images that have a description give the review
 * of those descriptions. A line that only looks like a heading, a list typed
 * by hand, words in another language and a CAPTCHA each give theirs. A page
 * with none of them gets none of them: the silence is the tailoring as much
 * as the words are.
 *
 * Four checks are about the page as a whole and are written for every page
 * with something to test: the Tab walk, the focus indicator, zoom, and a
 * screen reader pass. They are tailored by what the scan measured there (the
 * number of Tab stops, the skip link, the headings a listener should hear).
 * The screen magnifier is a step of the zoom check and voice control a step
 * of the screen reader check. As checks of their own they would stand on
 * every page and send the tester round the same controls once more.
 *
 * Pure: signals in, checks out, no browser. Nothing here is a finding. The
 * score, the counts and the conformance table never see it, and a check
 * says what the scan did measure so it does not read as a fault.
 *
 * The words follow docs/AUDIT-COPY.md: second person, present tense, the
 * short word, no claim the scan cannot back. A label or a description taken
 * from the page is quoted, because it is the page's text and not ours.
 */

export interface ManualCheckSignals {
  /** The address that was scanned, after redirects. */
  url: string;
  dom: DomSignals;
  keyboard?: Pick<KeyboardNavResult, "stops" | "truncated" | "failed">;
  /** The empty-submit test of the page's forms, where it ran. */
  formErrors?: FormErrorProbe[];
  /** What YouTube and Vimeo said about each embed's captions, by selector. */
  embedCaptions?: ReadonlyMap<string, CaptionState>;
  /** Dialogs that were open on arrival and had Escape and Tab pressed in them. */
  dialogsProbed?: number;
  /** Disclosure controls the scan pressed and put back. */
  disclosuresPressed?: number;
  /** What opened on hover or focus, and what Escape did to it. */
  hoverContent?: HoverContentResult[];
  /** Dialogs the scan opened from their controls with the keyboard. */
  dialogOpeners?: DialogOpenerResult[];
  /** Lists typed by hand and lines that look like headings. */
  structure?: StructureSignals;
  /** The page's passages, each with the nearest `lang`. */
  languageBlocks?: LanguageBlock[];
  /** CAPTCHAs on screen. */
  captchas?: CaptchaSignal[];
  /** The criteria the report already states a fault under, by element. An
   *  image whose description is a file name is a finding, not a question. The
   *  same image being too wide for a phone says nothing about its
   *  description, and once took a CAPTCHA off this list. */
  statedFaults?: ReadonlyMap<string, ReadonlySet<string>>;
}

/**
 * Every kind of check, in the order a tester would make them: the keyboard
 * first, because a control that cannot be reached blocks everything after
 * it, then the components and forms the keyboard operates, then what is
 * watched, looked at and listened to.
 */
export const MANUAL_CHECK_ORDER: readonly string[] = [
  "keyboard-order",
  "focus-visible",
  "dialog-keyboard",
  "widget-menu",
  "hover-content",
  "widget-tabs",
  "widget-carousel",
  "widget-combobox",
  "widget-slider",
  "widget-disclosure",
  "form-labels",
  "form-errors",
  "form-keyboard",
  "form-review",
  "captcha",
  "media-captions",
  "media-audio-description",
  "media-transcript",
  "image-alt-quality",
  "image-decorative",
  "headings-visual",
  "lists-typed",
  "page-language",
  "language-parts",
  "zoom-reflow",
  "screen-reader",
];

/** In the dialog check only where the scan did not already see Escape work. */
export const DIALOG_ESCAPE_STEP = "Press Escape. The dialog should close.";

/** The first few elements are listed; the count says how many there are. */
export const TARGETS_SHOWN = 8;

const ALL_CRITERIA = new Map<string, { id: string; name: string; level: "A" | "AA"; newIn22?: boolean }>([
  ...WCAG_21_AA_CRITERIA.map((c) => [c.id, { id: c.id, name: c.name, level: c.level }] as const),
  ...WCAG_22_NEW_AA.map((c) => [c.id, { id: c.id, name: c.name, level: c.level, newIn22: true }] as const),
]);

/** Criteria by number, with the name and level the conformance tables use.
 *  A number that is in neither table throws: a check must never cite a
 *  criterion this report does not know. */
function criteria(...ids: string[]): ManualCheck["criteria"] {
  return ids.map((id) => {
    const c = ALL_CRITERIA.get(id);
    if (!c) throw new Error(`manual check cites an unknown criterion: ${id}`);
    return c;
  });
}

function clean(text: string, max = 60): string {
  const one = text.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
}

/** A page's own words, quoted. */
function q(text: string, max = 60): string {
  return `"${clean(text, max).replace(/"/g, "'")}"`;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "A, B and 2 more": the first names, then how many were left out. */
function listNames(names: string[], max = 4): string {
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  if (rest > 0) return `${shown.join(", ")} and ${rest} more`;
  if (shown.length < 2) return shown.join("");
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

function fileName(src: string): string {
  if (!src) return "";
  if (src.startsWith("data:")) return "an inline image";
  const path = src.split(/[?#]/)[0];
  const last = path.split("/").filter(Boolean).pop() ?? path;
  let name = last;
  try {
    name = decodeURIComponent(last);
  } catch {
    // A file name that is not valid percent-encoding is shown as it is.
  }
  return clean(name, 48);
}

function firstTargets(all: ManualCheckTarget[]): { targets: ManualCheckTarget[]; targetCount: number } {
  return { targets: all.slice(0, TARGETS_SHOWN), targetCount: all.length };
}

/** "the form with Name, Email and Message", or the first target's label. */
function named(target: ManualCheckTarget | undefined, fallback: string): string {
  return target?.label ? target.label : fallback;
}

// ---- Forms ----------------------------------------------------------------

type Form = DomSignals["forms"][number];
type Field = Form["fields"][number];

const NOT_A_FIELD = new Set(["hidden", "submit", "button", "reset", "image"]);
const TYPED = new Set(["email", "tel", "url", "number", "date", "datetime-local", "time", "month", "week", "password"]);

/** Whether the report states a fault for this element under one of these. */
const stated = (s: ManualCheckSignals, selector: string, ...criteria: string[]) =>
  criteria.some((id) => s.statedFaults?.get(selector)?.has(id));

/** The page's forms, and its fields that sit beside a button in no form. */
const formsOf = (s: ManualCheckSignals): Form[] =>
  [...s.dom.forms, ...(s.dom.looseForms ?? [])].filter((f) => fieldsOf(f).length > 0);

function fieldsOf(form: Form): Field[] {
  return form.fields.filter((f) => f.visible && !NOT_A_FIELD.has(f.type.toLowerCase()));
}

function fieldName(field: Field): string {
  const raw = field.accessibleLabel || field.placeholder || field.title || field.name || field.type;
  // A required mark is part of the label's markup, not of the field's name.
  return clean(raw.replace(/\s*[*:]+\s*$/, ""), 32);
}

function formLabel(form: Form, probes: FormErrorProbe[] | undefined): string {
  const probed = probes?.find((p) => p.form === form.selector)?.formName?.trim();
  const names = fieldsOf(form).map(fieldName);
  if (probed) return `the form ${q(probed, 40)}`;
  return names.length === 1 ? `the form with the field ${q(names[0], 32)}` : `the form with ${listNames(names.map((n) => q(n, 32)), 3)}`;
}

function formTargets(forms: Form[], probes: FormErrorProbe[] | undefined): ManualCheckTarget[] {
  return forms.map((form) => {
    const fields = fieldsOf(form);
    const required = fields.filter((f) => f.required).length;
    return {
      selector: form.selector,
      label: formLabel(form, probes),
      detail:
        `Fields: ${listNames(fields.map(fieldName), 8)}.` +
        (required > 0 ? ` ${plural(required, "is", "are")} required.` : ""),
    };
  });
}

/** A value the field should refuse, by the kind of field. */
function wrongValueStep(fields: Field[]): string | null {
  const of = (...types: string[]) => fields.find((f) => types.includes(f.type.toLowerCase()));
  const email = of("email");
  if (email) return `Type anna@ in ${q(fieldName(email), 32)} and send the form again.`;
  const tel = of("tel");
  if (tel) return `Type letters in ${q(fieldName(tel), 32)} and send the form again.`;
  const number = of("number");
  if (number) return `Type letters in ${q(fieldName(number), 32)} and send the form again.`;
  const date = of("date", "datetime-local", "month");
  if (date) return `Type a date that does not exist, such as 31 February, in ${q(fieldName(date), 32)} and send the form again.`;
  const password = of("password");
  if (password) return `Type one letter in ${q(fieldName(password), 32)} and send the form again.`;
  const url = of("url");
  if (url) return `Type one word in ${q(fieldName(url), 32)} and send the form again.`;
  return null;
}

function formChecks(s: ManualCheckSignals): ManualCheck[] {
  const forms = formsOf(s);
  if (forms.length === 0) return [];
  const all = forms.flatMap(fieldsOf);
  const targets = formTargets(forms, s.formErrors);
  const first = targets[0];
  const firstFields = fieldsOf(forms[0]);
  const firstField = q(fieldName(firstFields[0]), 32);
  const several = forms.length > 1;
  const formsWord = plural(forms.length, "form", "forms");
  const out: ManualCheck[] = [];

  // Labels.
  const required = all.filter((f) => f.required).length;
  const grouped = all.some((f) => /^(radio|checkbox)$/i.test(f.type));
  const formatted = all.filter((f) => /^(tel|date|datetime-local|time|month|week|password|number)$/i.test(f.type));
  out.push({
    id: "form-labels",
    title: "Read each form label against its field",
    criteria: criteria("3.3.2", "2.4.6", "2.5.3"),
    found: `The scan found ${formsWord} with ${plural(all.length, "visible field", "visible fields")} and checked each for a label in the code.`,
    why: "A label in the code can still describe the wrong field or leave out the format.",
    needs: "You need a mouse and a few minutes for each form.",
    ...firstTargets(targets),
    steps: [
      `In ${named(first, "the form")}, read the label of each field: ${listNames(firstFields.map((f) => q(fieldName(f), 32)), 6)}.`,
      "Each label should say what to type and stay on screen while you type. Grey text that disappears is not a label.",
      "Click each label. The cursor should move into its field.",
      ...(required > 0
        ? [`${plural(required, "field is", "fields are")} required. Each should say so in words, or with a symbol the form explains.`]
        : []),
      ...(formatted.length > 0
        ? [`The format should be written beside ${listNames(formatted.map((f) => q(fieldName(f), 32)), 3)}, such as the order of day and month or the length of a password.`]
        : []),
      ...(grouped ? ["The question a group of radio buttons or checkboxes answers should be written above it."] : []),
      ...(several ? ["Repeat for each form in the list."] : []),
    ],
    pass: "Each field has a visible label that says what goes in it and whether it is required. Each format is written out.",
    fail: "A field has only grey text inside it or the label of a different field, or a format is stated nowhere.",
  });

  // Errors. A form of one free-text field with nothing required (a site
  // search) has no wrong answer to give, so it is left out of this one.
  const withErrors = forms.filter((f) => {
    const fields = fieldsOf(f);
    return fields.length > 1 || fields.some((x) => x.required || TYPED.has(x.type.toLowerCase()));
  });
  if (withErrors.length > 0) {
    const errTargets = formTargets(withErrors, s.formErrors);
    const probed = (s.formErrors ?? []).filter((p) => withErrors.some((f) => f.selector === p.form));
    const wrong = wrongValueStep(withErrors.flatMap(fieldsOf));
    out.push({
      id: "form-errors",
      title: "Send each form with wrong answers",
      criteria: criteria("3.3.1", "3.3.3", "4.1.3"),
      found:
        probed.length > 0
          ? `The scan sent ${plural(probed.length, "form", "forms")} on this page empty, with the network blocked, and read what appeared.`
          : `The scan found ${plural(withErrors.length, "form", "forms")} on this page that can be filled in wrongly and did not send ${withErrors.length === 1 ? "it" : "them"}.`,
      why: "The scan gives no wrong answer and cannot tell whether an error message says how to correct one.",
      needs: "You need a mouse and a keyboard. Use made-up answers, and do not send a form that places an order or a booking.",
      ...firstTargets(errTargets),
      steps: [
        `In ${named(errTargets[0], "the form")}, leave every field empty and press the button that sends it.`,
        "Each required field should get a message in words. A red border alone is not a message.",
        ...(wrong ? [wrong] : ["Fill in one field with an answer that cannot be right and send the form again."]),
        "The new message should name the field and say how to correct the answer.",
        "The answers in the other fields should still be there.",
        "The cursor should be in the first field with an error, or at a list of the errors.",
        ...(errTargets.length > 1 ? ["Repeat for each form in the list."] : []),
      ],
      pass: "Each error is written beside its field or in a list that links to it, and says what is wrong and how to correct it. The other answers are kept.",
      fail: "The form does nothing, an error is shown by colour alone, a message says only that the input is invalid, or the form is emptied.",
    });
  }

  // Keyboard.
  const selects = all.filter((f) => /^select/i.test(f.type));
  const dates = all.filter((f) => /^(date|datetime-local|month|week|time)$/i.test(f.type));
  const actsOnChange = s.dom.listeners.actsOnChange.length;
  out.push({
    id: "form-keyboard",
    title: "Fill in and send each form by keyboard",
    criteria: criteria("2.1.1", "3.2.1", "3.2.2"),
    found:
      `The scan walked this page with the Tab key and did not fill in ${several ? "its forms" : "its form"}.` +
      (actsOnChange > 0
        ? ` ${plural(actsOnChange, "control looks", "controls look")} built to act as soon as the value changes.`
        : ""),
    why: "The scan changes a few fields at most, one at a time and with the network blocked. It does not fill in a whole form and send it.",
    needs: "You need to use a keyboard. Use made-up answers, and do not send a form that places an order or a booking.",
    ...firstTargets(targets),
    steps: [
      `Click the page above ${named(first, "the form")}, then put the mouse away.`,
      `Press Tab to ${firstField}, then fill in each field, with Tab to move on.`,
      ...(grouped ? ["In a group of radio buttons use the arrow keys. Tick a checkbox with the Space bar."] : []),
      ...(selects.length > 0
        ? [`Open ${q(fieldName(selects[0]), 32)} with the Space bar or the Down arrow, move with the arrow keys and choose with Enter. The page must stay as it is while you move through the options.`]
        : []),
      ...(dates.length > 0
        ? [`Type the value into ${q(fieldName(dates[0]), 32)}. A calendar that opens must also work with the arrow keys and close with Escape.`]
        : []),
      "Press Enter in a text field, or Tab to the button that sends the form and press Enter. The form should be sent or show its errors.",
      "Moving into a field or changing a value should not load a page or open a window.",
      ...(several ? ["Repeat for each form in the list."] : []),
    ],
    pass: "Every field and the send button work from the keyboard. The page changes only when you send the form.",
    fail: "A field or the send button needs a mouse, or choosing an option reloads the page.",
  });

  // Review before sending. Only where sending the form costs money or
  // changes an account: a contact form can be sent twice.
  const final = forms.flatMap((form) => {
    const kind = commitmentOf(form);
    return kind ? [{ form, kind }] : [];
  });
  if (final.length > 0) {
    const paid = final.filter((f) => f.kind.what === "payment").length;
    const finalTargets = final.map(({ form, kind }) => ({
      ...formTargets([form], s.formErrors)[0],
      detail: `Asks for ${kind.what === "payment" ? "payment details" : "a new password"}: ${listNames(kind.fields.map(fieldName), 4)}.`,
    }));
    out.push({
      id: "form-review",
      title: "Look for a review step before sending",
      criteria: criteria("3.3.4"),
      found: `The scan found ${plural(final.length, "form", "forms")} on this page that ${final.length === 1 ? "asks" : "ask"} for ${
        paid === final.length ? "payment details" : paid === 0 ? "a new password" : "payment details or a new password"
      }, and did not fill ${final.length === 1 ? "it" : "them"} in.`,
      why: "What the page shows between the last answer and the final press appears only when the form is filled in.",
      needs: "You need made-up answers, and test payment details from the site's owner if the form takes a payment. Stop before you place a real order.",
      ...firstTargets(finalTargets),
      steps: [
        `Fill in ${named(finalTargets[0], "the form")} up to the last button, and read what that button says it does.`,
        "Look for a step that shows all your answers before the form is final. Change one answer there. The others should be kept.",
        "If there is no such step, give one wrong answer and press the button. The form should name the mistake and wait for you to correct it.",
        "If it does neither, look for a way to cancel afterwards, with the time you have to do it.",
        ...(final.length > 1 ? ["Repeat for each form in the list."] : []),
      ],
      pass: "You can read and correct your answers before the form is final. A form with no such step passes if it checks the answers for mistakes, or if what it did can be cancelled.",
      fail: "One press places the order or changes the account, with no check of the answers before it and no way to cancel after it.",
    });
  }
  return out;
}

const CARD_TOKEN = /\bcc-(number|exp|csc|name|type)/i;
const CARD_WORDS =
  /\b(card ?number|credit ?card|debit ?card|cvv|cvc|sort code|iban|bank account|kartennummer|kreditkarte|kontonummer|num[eé]ro de (la )?carte|carte bancaire|n[uú]mero de (la )?tarjeta|tarjeta de cr[eé]dito|kaartnummer|rekeningnummer|numero (della )?carta|n[uú]mero do cart[aã]o)\b/i;
const NEW_PASSWORD_WORDS =
  /\b(new|create|choose|confirm|repeat|re-?enter|neues|wiederholen|best[aä]tigen|nouveau|confirmer|r[eé]p[eé]ter|nueva|confirmar|repetir|nieuw|herhaal|nuova|conferma|nova)\b/i;

/**
 * Whether sending the form pays for something or changes an account, and
 * the fields that say so. A sign-in form has a password too, and signing in
 * commits a person to nothing, so one password field counts only when its
 * own words or its autocomplete value call it a new one.
 */
function commitmentOf(form: Form): { what: "payment" | "account"; fields: Field[] } | null {
  const fields = fieldsOf(form);
  const wordsOf = (f: Field) => [f.accessibleLabel, f.placeholder, f.title, (f.name ?? "").replace(/[_-]+|(?<=[a-z])(?=[A-Z])/g, " ")].join(" ");
  const card = fields.filter((f) => CARD_TOKEN.test(f.autocomplete ?? "") || CARD_WORDS.test(wordsOf(f)));
  if (card.length > 0) return { what: "payment", fields: card };
  const passwords = fields.filter((f) => f.type.toLowerCase() === "password");
  const fresh = passwords.filter((f) => /new-password/i.test(f.autocomplete ?? "") || NEW_PASSWORD_WORDS.test(wordsOf(f)));
  if (fresh.length > 0 || passwords.length > 1) return { what: "account", fields: fresh.length > 0 ? fresh : passwords };
  return null;
}

// ---- CAPTCHA ------------------------------------------------------------------

function captchaChecks(s: ManualCheckSignals): ManualCheck[] {
  // Whatever else is wrong with it, nothing the scan states is about a second
  // kind of CAPTCHA.
  const captchas = s.captchas ?? [];
  if (captchas.length === 0) return [];
  const targets: ManualCheckTarget[] = captchas.map((c) => ({
    selector: c.selector,
    label: c.service
      ? `the CAPTCHA (${c.service})`
      : c.kind === "image"
        ? `the CAPTCHA image${c.name ? ` ${q(c.name, 60)}` : ""}`
        : c.kind === "field" || c.kind === "button"
          ? `the CAPTCHA ${c.kind}${c.name ? ` ${q(c.name, 60)}` : ""}`
          : `the CAPTCHA${c.name ? ` ${q(c.name, 60)}` : " in a frame"}`,
  }));
  return [
    {
      id: "captcha",
      title: "Find a second kind of CAPTCHA",
      criteria: criteria("1.1.1"),
      found: `The scan found ${plural(captchas.length, "CAPTCHA", "CAPTCHAs")} on this page and did not try to answer ${captchas.length === 1 ? "it" : "them"}.`,
      why: "The scan does not press or answer a CAPTCHA, so what it offers a person who cannot see or hear it is not measured.",
      needs: "You need the sound on, and a screen reader for the last step. Use a private window, where a CAPTCHA is more likely to ask for a full answer.",
      ...firstTargets(targets),
      steps: [
        `Fill in the fields round ${named(targets[0], "the CAPTCHA")} with made-up answers and start it. Do not send the form.`,
        "Note what it asks of you, such as to read letters in a picture. One that asks only for a tick, on a second try too, needs no second kind.",
        "Look beside it for a second kind that uses a different sense, such as a sound for a CAPTCHA made of pictures. Answer the second kind without looking at the first.",
        "Turn on the screen reader and move to the CAPTCHA. You should hear what it is for and how to get the second kind.",
        ...(targets.length > 1 ? ["Repeat for each CAPTCHA in the list."] : []),
      ],
      pass: "The page offers a second kind of CAPTCHA that uses a different sense, or the only one never asks for more than a tick. A screen reader says what it is for.",
      fail: "The only CAPTCHA has to be seen or has to be heard, or a screen reader reads it without saying what it is for.",
    },
  ];
}

// ---- Audio and video -------------------------------------------------------

const AUDIO_PROVIDERS = new Set(["SoundCloud", "Spotify"]);

function mediaChecks(s: ManualCheckSignals): ManualCheck[] {
  const out: ManualCheck[] = [];
  // A muted <video> is a background loop: no sound to caption. Same rule as
  // services/media/analyzeMedia.ts, so the two never disagree about which
  // videos are in question.
  const videos = s.dom.mediaElements.filter((m) => m.tag === "video" && !m.muted);
  const audio = s.dom.mediaElements.filter((m) => m.tag === "audio");
  const videoEmbeds = s.dom.mediaEmbeds.filter((e) => !AUDIO_PROVIDERS.has(e.provider));
  const audioEmbeds = s.dom.mediaEmbeds.filter((e) => AUDIO_PROVIDERS.has(e.provider));
  const hasCaptions = (kinds: string[]) => kinds.some((k) => k === "captions" || k === "subtitles");
  const stateOf = (selector: string): CaptionState => s.embedCaptions?.get(selector) ?? "unknown";
  const EMBED_STATE: Record<CaptionState, string> = {
    human: "captions made by a person, says its provider",
    "auto-only": "automatic captions only, says its provider",
    none: "no captions, says its provider",
    unknown: "its captions could not be read from outside the player",
  };

  if (videos.length + videoEmbeds.length > 0) {
    const targets: ManualCheckTarget[] = [
      ...videos.map((v, i) => ({
        selector: v.selector,
        label: v.label ? `the video ${q(v.label)}` : `video ${i + 1} on the page`,
        detail: hasCaptions(v.trackKinds) ? "Has a captions track." : "Has no captions track.",
      })),
      ...videoEmbeds.map((e) => ({
        selector: e.selector,
        label: e.title ? `the ${e.provider} video ${q(e.title)}` : `a video from ${e.provider}`,
        detail: `Embedded from ${e.provider}: ${EMBED_STATE[stateOf(e.selector)]}.`,
      })),
    ];
    const withTrack = videos.filter((v) => hasCaptions(v.trackKinds)).length;
    const auto = videoEmbeds.filter((e) => stateOf(e.selector) === "auto-only").length;
    const total = videos.length + videoEmbeds.length;
    out.push({
      id: "media-captions",
      title: "Watch each video with captions on",
      criteria: criteria("1.2.2"),
      found:
        `The scan found ${plural(total, "video", "videos")} with sound on this page` +
        (videos.length > 0 ? `, ${withTrack} of ${videos.length} on the page itself with a captions track` : "") +
        (videoEmbeds.length > 0 ? `, ${videoEmbeds.length} embedded from another site` : "") +
        ".",
      why: "The scan sees whether a captions file is attached. It does not hear the video.",
      needs: "You need the sound on, and about three minutes for each video.",
      ...firstTargets(targets),
      steps: [
        `Play ${named(targets[0], "the first video")} with the sound on. If nobody speaks and no sound matters, it needs no captions.`,
        "Turn the captions on with the player's CC or subtitles button.",
        "Watch a minute from the middle. The captions should give the same words as the speech, at the same time.",
        "A change of speaker should be shown, and a sound that matters written, such as [door closes].",
        ...(auto > 0
          ? [`${plural(auto, "video has", "videos have")} automatic captions only. Read those closely at names, numbers and technical words.`]
          : []),
        ...(total > 1 ? ["Repeat for each video in the list."] : []),
      ],
      pass: "Every video with speech has captions that match the words and show who speaks. They include the sounds that matter.",
      fail: "A video with speech has no captions, or its captions are wrong in places or run behind the speech.",
    });
    out.push({
      id: "media-audio-description",
      title: "Listen to each video without watching",
      criteria: criteria("1.2.3", "1.2.5"),
      found: `The scan found ${plural(total, "video", "videos")} with sound on this page.`,
      why: "The scan cannot tell what a video shows that its soundtrack does not say.",
      needs: "You need the sound on, and a way to cover the screen.",
      ...firstTargets(targets.map((t) => ({ selector: t.selector, label: t.label }))),
      steps: [
        `Play ${named(targets[0], "the first video")} and look away from the screen for two minutes.`,
        "Watch the same two minutes. Write down what you learned from the picture alone: text on screen, a chart, a map or an action nobody names.",
        "If you wrote nothing down, the video needs no audio description.",
        "Otherwise, look beside the player for a version with audio description, or a text of the whole video that includes what is shown.",
        ...(total > 1 ? ["Repeat for each video in the list."] : []),
      ],
      pass: "What the video shows is also said in its soundtrack, or the page offers a described version or a full text of the video.",
      fail: "Text, charts, maps or actions on screen carry information that is never spoken, and the page offers no described version and no full text.",
    });
  }

  if (audio.length + audioEmbeds.length > 0) {
    const targets: ManualCheckTarget[] = [
      ...audio.map((a, i) => ({
        selector: a.selector,
        label: a.label ? `the audio ${q(a.label)}` : `audio player ${i + 1} on the page`,
      })),
      ...audioEmbeds.map((e) => ({
        selector: e.selector,
        label: e.title ? `the ${e.provider} player ${q(e.title)}` : `a player from ${e.provider}`,
      })),
    ];
    const total = targets.length;
    out.push({
      id: "media-transcript",
      title: "Find the transcript of each audio recording",
      criteria: criteria("1.2.1"),
      found: `The scan found ${plural(total, "audio player", "audio players")} on this page.`,
      why: "A transcript is ordinary text. Nothing in the code marks it as one.",
      needs: "You need the sound on.",
      ...firstTargets(targets),
      steps: [
        `Find ${named(targets[0], "the first audio player")} on the page.`,
        "Look beside it for the transcript, on the page or behind a link named as the transcript.",
        "Play a minute of the recording and read along. The text should give the same words, and say who speaks.",
        ...(total > 1 ? ["Repeat for each player in the list."] : []),
      ],
      pass: "Each recording has a transcript on the page or one link away that gives everything said and who says it.",
      fail: "A recording has no transcript, or its transcript is only a summary or belongs to a different recording.",
    });
  }
  return out;
}

// ---- Images -----------------------------------------------------------------

function imageChecks(s: ManualCheckSignals): ManualCheck[] {
  const out: ManualCheck[] = [];
  // One row for each distinct picture: a logo in the header and the footer,
  // or a photo served in two sizes, is one description to judge.
  const described = groupByPicture(s.dom.images.filter((img) => (img.alt ?? "").trim() && !stated(s, img.selector, "1.1.1", "2.4.4", "4.1.2")));
  if (described.length > 0) {
    const linked = described.filter((i) => i.inLink).length;
    // Different pictures with one description come first: the list shows
    // eight, and these are the ones to look at side by side.
    const shared = sharedDescriptions(described);
    const sharing = described.filter((img) => shared.has(img));
    const groups = new Set(sharing.map((img) => shared.get(img)!.key)).size;
    const targets = [...sharing, ...described.filter((img) => !shared.has(img))].map((img) => {
      const others = shared.get(img)?.others ?? 0;
      return {
        selector: img.selector,
        label: q(img.alt ?? "", 120),
        detail: [
          fileName(img.src),
          img.inLink ? "inside a link or a button" : "",
          others > 0 ? `the same description as ${others === 1 ? "a different picture" : `${others} different pictures`}` : "",
        ]
          .filter(Boolean)
          .join(", "),
      };
    });
    out.push({
      id: "image-alt-quality",
      title: "Read each image description against its image",
      criteria: criteria("1.1.1", "1.4.5"),
      found:
        `${plural(described.length, "image on this page has", "images on this page have")} a description.` +
        (linked > 0 ? ` ${plural(linked, "is", "are")} inside a link or a button.` : "") +
        (groups === 1
          ? ` ${sharing.length} different pictures have the same description, ${q(sharing[0].alt ?? "", 80)}.`
          : groups > 1
            ? ` ${sharing.length} have the same description as a different picture.`
            : ""),
      why: "The scan reports a file name or a placeholder as a finding. It does not judge whether a description says what its image shows.",
      needs: "You need the page open beside this list.",
      ...firstTargets(targets),
      steps: [
        "Find each image in the list on the page and read its description beside it.",
        "Cover the image. The description should tell you what you would have learned from it, in a sentence or less.",
        ...(sharing.length > 0
          ? ["Look at the pictures with the same description side by side. If they show different things, each needs a description of its own."]
          : []),
        ...(linked > 0
          ? [`For the ${plural(linked, "image", "images")} inside a link or a button, the description should say where the link goes or what the button does.`]
          : []),
        "Where an image shows words or figures, such as a banner or a chart, those words should be in the description.",
        "The description should not repeat the heading or the caption beside the image word for word.",
      ],
      pass: "Each description gives the information its image gives, and a linked image says where it leads. Words shown in an image are in its description.",
      fail: "A description is one general word such as photo, is a list of search keywords, or says something the image does not show.",
    });
  }

  const empty = s.dom.images.filter((img) => img.alt !== null && img.alt.trim() === "" && !stated(s, img.selector, "1.1.1", "2.4.4", "4.1.2"));
  if (empty.length > 0) {
    const linked = empty.filter((i) => i.inLink).length;
    const targets = empty.map((img) => ({
      selector: img.selector,
      label: fileName(img.src) || undefined,
      detail: img.inLink ? "inside a link or a button" : undefined,
    }));
    out.push({
      id: "image-decorative",
      title: "Check the images marked as decoration",
      criteria: criteria("1.1.1"),
      found:
        `${plural(empty.length, "image on this page has", "images on this page have")} an empty description, which tells a screen reader to skip the image.` +
        (linked > 0 ? ` ${plural(linked, "is", "are")} inside a link or a button.` : ""),
      why: "The scan cannot tell decoration from an image that gives information.",
      needs: "You need the page open beside this list.",
      ...firstTargets(targets),
      steps: [
        "Find each image in the list on the page.",
        "If it is a divider, a background shape, or a photo that repeats the text beside it, the empty description is right.",
        "If it shows a product, a chart, or a person the text does not name, it needs a description.",
        ...(linked > 0
          ? ["An image that is the only thing inside a link or a button needs a description, or the link has no name."]
          : []),
      ],
      pass: "Every image with an empty description is decoration, and the page tells the same without it.",
      fail: "An image that gives information, or is the only content of a link, has an empty description.",
    });
  }
  return out;
}

// ---- Headings, lists and language ------------------------------------------

/** "at least 12" where the pass over the page's text was cut short. */
function counted(n: number, truncated: boolean, one: string, many: string): string {
  return `${truncated ? "at least " : ""}${plural(n, one, many)}`;
}

const LIST_DETAIL: Record<TypedList["kind"], (n: number) => string> = {
  bullets: (n) => `${n} lines in a row start with a typed bullet or dash. They are in no list in the code.`,
  numbers: (n) => `${n} lines in a row start with a typed number. They are in no list in the code.`,
  letters: (n) => `${n} lines in a row start with a typed letter. They are in no list in the code.`,
  "numbers-in-bullets": (n) => `A bulleted list in the code. ${n} of its items start with a typed number.`,
};

function structureChecks(s: ManualCheckSignals): ManualCheck[] {
  const structure = s.structure;
  if (!structure) return [];
  const out: ManualCheck[] = [];
  const open = <T extends { selector: string }>(all: T[]) => all.filter((x) => !stated(s, x.selector, "1.3.1"));

  const headings = open(structure.visualHeadings);
  if (headings.length > 0) {
    // Lines the report already states a fault for are not counted either.
    const total = structure.visualHeadingCount - (structure.visualHeadings.length - headings.length);
    const targets = headings.map((h) => ({
      selector: h.selector,
      label: q(h.text, 80),
      detail: h.larger
        ? `${h.bold ? "Bold, " : ""}${h.sizePx}px, above text of ${h.bodySizePx}px.`.replace(/^./, (c) => c.toUpperCase())
        : "Bold, above text that is not.",
    }));
    out.push({
      id: "headings-visual",
      title: "Check the lines that look like headings",
      criteria: criteria("1.3.1"),
      found: `The scan found ${counted(total, structure.truncated, "short line that is", "short lines that are")} bold or larger than the text under ${total === 1 ? "it" : "them"} and ${total === 1 ? "is not a heading" : "are not headings"} in the code.`,
      why: "The scan compares the size and weight of the text. It cannot tell a heading from a price or a name set in bold.",
      needs: "You need the page open beside this list, and a screen reader for the third step.",
      ...firstTargets(targets),
      targetCount: total,
      steps: [
        `Find ${targets[0].label} on the page. If it names the text under it, it is a heading.`,
        "A line that names nothing under it, such as a price or a person's name, is not a heading and passes as it is.",
        "Open the screen reader's list of headings (VoiceOver: Ctrl, Option and U; NVDA: Insert and F7). Every line you judged to be a heading should be in it.",
        "Its level should fit the section it is in: one step below the heading of that section.",
        ...(total > 1 ? ["Repeat for each line in the list."] : []),
      ],
      pass: "Every line that works as a heading is in the screen reader's list of headings, at a level that fits its section.",
      fail: "A line that names the text under it is missing from that list, so a person who moves from heading to heading goes past it.",
    });
  }

  const lists = open(structure.typedLists);
  if (lists.length > 0) {
    const total = structure.typedListCount - (structure.typedLists.length - lists.length);
    const outside = lists.filter((l) => l.kind !== "numbers-in-bullets").length;
    const targets = lists.map((l) => ({ selector: l.selector, label: `the list that starts ${q(l.first, 60)}`, detail: LIST_DETAIL[l.kind](l.items) }));
    out.push({
      id: "lists-typed",
      title: "Check the lists typed by hand",
      criteria: criteria("1.3.1"),
      found: `The scan found ${counted(total, structure.truncated, "place", "places")} on this page where the bullets or numbers of a list are typed as text.`,
      why: "The scan sees the typed marks. It cannot tell a list from the lines of a dialogue that start with a dash.",
      needs: "You need a screen reader, and the page open beside this list.",
      ...firstTargets(targets),
      targetCount: total,
      steps: [
        `Find ${targets[0].label} on the page.`,
        ...(outside > 0 ? ["If its lines do not belong together as a list, as in a dialogue, it passes as it is."] : []),
        "Move to it with the screen reader. You should hear that it is a list and how many items it has.",
        "Where the order matters, as in steps, you should hear each item's number once and no bullet.",
        ...(total > 1 ? ["Repeat for each place in the list."] : []),
      ],
      pass: "Each list is announced as a list with its number of items, and a numbered one is announced with its numbers.",
      fail: "The lines are read as plain text with the bullet or the number as a part of it, or a numbered list is announced with bullets.",
    });
  }
  return out;
}

const LANGUAGE_NAMES = new Intl.DisplayNames(["en"], { type: "language", fallback: "code" });

function languageName(code: string): string {
  return LANGUAGE_NAMES.of(code) ?? code;
}

function languageChecks(s: ManualCheckSignals): ManualCheck[] {
  const { page, parts: all } = languageQuestions(s.languageBlocks ?? []);
  const out: ManualCheck[] = [];
  if (page) {
    const looks = languageName(page.detected);
    out.push({
      id: "page-language",
      title: "Check which language the page is marked as",
      criteria: criteria("3.1.1"),
      found: `The code marks this page as ${languageName(page.declared)} (lang=${q(page.attribute, 20)}). Of the ${page.words} words the scan read for this, ${page.matching} are in passages that look ${looks}.`,
      why: "The scan counts short common words. Which language the page is meant to be in is for a person to say.",
      needs: "You need to know the language the page is meant to be in, and a screen reader for the last step.",
      targets: [{ selector: "html", label: `lang=${q(page.attribute, 20)}`, detail: `Most of the page's words look ${looks}.` }],
      targetCount: 1,
      steps: [
        "Read a few paragraphs from different parts of the page and note the language they are in.",
        `If most of the page is in ${looks}, the html element should say lang="${page.detected}". The scan read lang=${q(page.attribute, 20)} there.`,
        "Turn on the screen reader and listen to one paragraph. It should be read with the pronunciation of the language it is written in.",
      ],
      pass: "The html element names the language most of the page is written in.",
      fail: "The html element names a different language, so a screen reader reads the page with the wrong pronunciation.",
    });
  }

  const parts = all.filter((p) => !stated(s, p.selector, "3.1.1", "3.1.2"));
  if (parts.length > 0) {
    const targets = parts.map((p) => ({
      selector: p.selector,
      label: q(p.text, 80),
      detail: `Looks ${languageName(p.detected)}. The code says ${languageName(p.declared)}.`,
    }));
    const first = parts[0];
    out.push({
      id: "language-parts",
      title: "Check the passages in another language",
      criteria: criteria("3.1.2"),
      found: `The scan found ${plural(parts.length, "passage whose words look", "passages whose words look")} like a different language from the one the code gives ${parts.length === 1 ? "it" : "them"}.`,
      why: "The scan counts short common words. It cannot tell a passage in another language from a title or a phrase that people use in both.",
      needs: "You need the page open beside this list, and a screen reader for the last step.",
      ...firstTargets(targets),
      steps: [
        `Find ${q(first.text, 60)} on the page. If it is in ${languageName(first.declared)}, or is only a name or a title, it passes as it is.`,
        `If it is in ${languageName(first.detected)}, look at it in the browser's developer tools. The element round those words should have lang="${first.detected}".`,
        "Turn on the screen reader and listen to the passage. It should be read with the pronunciation of its own language.",
        ...(parts.length > 1 ? ["Repeat for each passage in the list, with its own language."] : []),
      ],
      pass: "Each passage in another language has a lang attribute for that language, and the screen reader changes its pronunciation there.",
      fail: "A passage in another language has no lang attribute of its own, and is read with the pronunciation of the text round it.",
    });
  }
  return out;
}

// ---- Dialogs and other components -----------------------------------------

type Widget = NonNullable<DomSignals["widgets"]>[number];

function widgetTargets(widgets: Widget[], what: string): ManualCheckTarget[] {
  return widgets.map((w, i) => ({
    selector: w.selector,
    label: w.label ? `${what} ${q(w.label, 48)}` : `${what} ${i + 1}`,
  }));
}

/** What the scan did with the dialogs it opened, and what each of them did. */
function openedWords(opened: DialogOpenerResult[]): string {
  const n = opened.length;
  const inside = opened.filter((o) => o.focusMovedIn).length;
  const escaped = opened.filter((o) => o.closedByEscape).length;
  const back = opened.filter((o) => o.focusAfterClose === "opener").length;
  const start = `The scan opened ${plural(n, "dialog from its button", "dialogs from their buttons")} with the Enter key.`;
  if (n === 1) {
    return `${start} The focus ${inside ? "moved into it" : "did not move into it"}, Escape ${escaped ? "closed it" : "did not close it"}, and the focus ${back ? "went back" : "did not go back"} to the button.`;
  }
  if (inside === n && escaped === n && back === n) {
    return `${start} Each time the focus moved into the dialog, Escape closed it, and the focus went back to the button.`;
  }
  return `${start} The focus moved into ${inside} of the ${n}, Escape closed ${escaped}, and the focus went back to the button from ${back}.`;
}

function componentChecks(s: ManualCheckSignals): ManualCheck[] {
  const out: ManualCheck[] = [];
  const widgets = s.dom.widgets ?? [];
  const of = (kind: Widget["kind"]) => widgets.filter((w) => w.kind === kind);

  // Dialogs: the controls that open one, the dialogs in the code, and the
  // ones the scan opened itself. What it opened, closed and followed the
  // focus out of is measured, so the list keeps to the rest.
  const triggers = of("dialog-trigger");
  const dialogs = s.dom.dialogs;
  const opened = s.dialogOpeners ?? [];
  if (triggers.length + dialogs.length + opened.length > 0) {
    const pressed = new Set(opened.map((o) => o.openerSelector));
    const seen = new Set(opened.map((o) => o.dialogSelector));
    const triggersLeft = triggers.filter((t) => !pressed.has(t.selector));
    const left: ManualCheckTarget[] = [
      ...widgetTargets(triggersLeft, "the control"),
      ...dialogs
        .filter((d) => !seen.has(d.selector))
        .map((d, i) => ({
          selector: d.selector,
          label: `dialog ${i + 1}`,
          detail: d.visible ? "Open when the page loaded." : "Closed when the page loaded.",
        })),
    ];
    const openedTargets: ManualCheckTarget[] = opened.map((o) => ({
      selector: o.openerSelector,
      label: o.openerText ? `the control ${q(o.openerText, 48)}` : "a control with no text",
      detail: o.name ? `Opens the dialog named ${q(o.name, 60)}.` : "Opens a dialog with no name.",
    }));
    const clean = (o: DialogOpenerResult) => o.focusMovedIn && o.closedByEscape && o.focusAfterClose === "opener";
    // Everything opened and closed as it should: only what the scan does not
    // try inside a dialog is left.
    const restOnly = opened.length > 0 && left.length === 0 && opened.every(clean);
    const targets = left.length > 0 ? left : openedTargets;
    const probed = s.dialogsProbed ?? 0;
    const closed = dialogs.filter((d) => !d.visible).length;
    const inCode = [
      triggers.length > 0 ? plural(triggers.length, "control that opens a dialog", "controls that open a dialog") : "",
      dialogs.length > 0 ? plural(dialogs.length, "dialog in the page's code", "dialogs in the page's code") : "",
    ].filter(Boolean);
    const found = [
      inCode.length > 0 ? `The scan found ${inCode.join(" and ")}.` : "",
      opened.length > 0 ? openedWords(opened) : "",
      probed > 0 ? `It pressed Escape and Tab in ${plural(probed, "dialog that was", "dialogs that were")} open when the page loaded.` : "",
      opened.length > 0
        ? left.length > 0
          ? "The list holds what it did not open that way."
          : ""
        : triggers.length + closed > 0
          ? "A dialog that opens on a click was not opened."
          : "",
    ];
    out.push({
      id: "dialog-keyboard",
      title: "Open and close each dialog by keyboard",
      criteria: criteria("2.1.2", "2.4.3", "2.1.1"),
      found: found.filter(Boolean).join(" "),
      why:
        opened.length > 0
          ? "The scan opens three dialogs at most, and does not press Tab through every control inside one."
          : "The scan opened no dialog on this page, so where the focus goes when one opens and closes is not measured.",
      needs: "You need to use a keyboard.",
      ...firstTargets(targets),
      steps: restOnly
        ? [
            `Press Tab until the focus is on ${named(targets[0], "the control that opens the dialog")}, then press Enter.`,
            "Keep pressing Tab through every control in the dialog. The focus should stay inside and come round to the first control.",
            "Close the dialog with its own close button. Press Tab once more. The focus should move on from the control that opened the dialog, not from the top of the page.",
            ...(targets.length > 1 ? ["Repeat for each control in the list."] : []),
          ]
        : [
            triggersLeft.length > 0 || left.length === 0
              ? `Press Tab until the focus is on ${named(targets[0], "the control that opens the dialog")}, then press Enter.`
              : "Use the page until a dialog opens, for example with the button that opens a sign-up, a search or a basket. Open it from the keyboard.",
            "Press Tab once. The focus should be inside the dialog.",
            "Keep pressing Tab through every control in the dialog. The focus should stay inside and come round to the first control.",
            DIALOG_ESCAPE_STEP,
            "Press Tab once more. The focus should move on from the control that opened the dialog, not from the top of the page.",
            "Open the dialog again and close it with its own close button. The focus should return the same way.",
            ...(targets.length > 1 ? [left.length > 0 ? "Repeat for each control and dialog in the list." : "Repeat for each control in the list."] : []),
            ...(left.length > 0 && opened.length > 0
              ? [
                  `The scan also opened a dialog from ${listNames(openedTargets.map((t) => t.label!), 3)}. Open ${opened.length === 1 ? "it" : "each"} and press Tab through every control. The focus should stay inside.`,
                ]
              : []),
          ],
      pass: restOnly
        ? "The focus stays inside each dialog while it is open, and closing it with its own button returns the focus to the control that opened it."
        : "The focus moves into the dialog when it opens and stays inside while it is open. Escape closes it, and the focus returns to the control that opened it.",
      fail: restOnly
        ? "Tab reaches the page behind an open dialog, or after its close button the focus is at the top of the page."
        : "The focus stays behind when the dialog opens, Tab reaches the page behind it, Escape does nothing, or after closing the focus is at the top of the page.",
    });
  }

  const menus = of("menu");
  if (menus.length > 0) {
    const targets = widgetTargets(menus, "the menu control");
    out.push({
      id: "widget-menu",
      title: "Open each menu by keyboard",
      criteria: criteria("2.1.1", "4.1.2", "1.4.13"),
      found: `The scan found ${plural(menus.length, "control that opens a menu", "controls that open a menu")} on this page.`,
      why: "The scan does not try to reach every item in an opened menu.",
      needs: "You need a keyboard, then a mouse for the last step.",
      ...firstTargets(targets),
      steps: [
        `Press Tab until the focus is on ${named(targets[0], "the menu control")}, then press Enter or the Space bar. The menu should open.`,
        "Move through its items with Tab or the arrow keys. Every item should take the focus in turn.",
        "Press Escape. The menu should close and the focus return to its control.",
        "Narrow the window to the width of a phone. If a menu button appears, repeat the steps with it.",
        "Move the mouse pointer from the menu control onto the open menu. It should stay open.",
        ...(targets.length > 1 ? ["Repeat for each control in the list."] : []),
      ],
      pass: "Each menu opens and closes from the keyboard, and every item in it is reached. It stays open while the pointer is on it.",
      fail: "A menu opens only on mouse hover, an item is skipped by Tab and the arrow keys, Escape does not close it, or it closes before the pointer reaches it.",
    });
  }

  // Content that opens on hover or focus. The scan settles the Escape test
  // where it can; a button it would have had to press is left to a person,
  // and so is resting the pointer on what opened, which it does not try.
  const hover = (s.hoverContent ?? []).filter((r) => r.outcome !== "stays-open");
  const hovered = [...new Map(hover.map((r) => [r.selector, r])).values()].filter((r) => !stated(s, r.selector, "1.4.13"));
  if (hovered.length > 0) {
    const open = hovered.filter((r) => r.outcome === "undecided").length;
    const targets = hovered.map((r) => ({
      selector: r.selector,
      label: r.text ? `the control ${q(r.text, 40)}` : "a control with no text",
      detail: `Opens ${q(r.content, 60)} on ${r.trigger === "hover" ? "hover" : "focus"}.`,
    }));
    out.push({
      id: "hover-content",
      title: "Close what opens on hover or focus",
      criteria: criteria("1.4.13"),
      found:
        `The scan found ${plural(hovered.length, "control that opens", "controls that open")} something over the page on hover or focus.` +
        (open > 0 ? ` Escape did not close it on ${open === hovered.length ? (open === 1 ? "that control" : "any of them") : `${open} of them`}.` : " Escape closed it each time."),
      why: "The scan does not press a button to see whether a click closes what it opened, and does not move the pointer onto it.",
      needs: "You need a mouse and a keyboard.",
      ...firstTargets(targets),
      steps: [
        `Rest the pointer on ${named(targets[0], "the control")} until something opens.`,
        "Keep the pointer still and press Escape. What opened should close.",
        "If it stays open, click without moving the pointer. It should close and nothing else should happen.",
        "Open it again and move the pointer onto it. It should stay open for as long as the pointer is there.",
        "Move the pointer away, then press Tab until the focus is on the same control. If something opens, press Escape. It should close and the focus should stay where it is.",
        ...(targets.length > 1 ? ["Repeat for each control in the list."] : []),
      ],
      pass: "What opens can be closed without moving the pointer or the focus, and it stays open while the pointer is on it.",
      fail: "It covers part of the page until you move the pointer or the focus away, or it closes when you move the pointer onto it.",
    });
  }

  const tabs = of("tabs");
  if (tabs.length > 0) {
    const targets = widgetTargets(tabs, "the tabs");
    out.push({
      id: "widget-tabs",
      title: "Switch each set of tabs by keyboard",
      criteria: criteria("2.1.1", "4.1.2"),
      found: `The scan found ${plural(tabs.length, "set of tabs", "sets of tabs")} on this page and ran its rules inside the panels it could open.`,
      why: "The scan does not test which keys move between tabs, or whether the panel shown belongs to the chosen tab.",
      needs: "You need to use a keyboard.",
      ...firstTargets(targets),
      steps: [
        `Press Tab until the focus is in ${named(targets[0], "the tabs")}. It should land on the tab that is selected.`,
        "Press the Right and Left arrow keys. The focus should move from tab to tab.",
        "If the panel does not change as you move, press Enter or the Space bar on a tab. Its panel should show.",
        "Press Tab. The focus should move into the open panel, not on to the next tab.",
        ...(targets.length > 1 ? ["Repeat for each set of tabs in the list."] : []),
      ],
      pass: "Every tab is reached and chosen from the keyboard, and the panel shown belongs to the chosen tab. Tab moves into that panel.",
      fail: "A tab works only with a click, or the panel on screen belongs to a different tab than the one chosen.",
    });
  }

  const carousels = of("carousel");
  if (carousels.length > 0) {
    const targets = widgetTargets(carousels, "the carousel");
    out.push({
      id: "widget-carousel",
      title: "Pause and step through each carousel",
      criteria: criteria("2.2.2", "2.1.1", "2.5.1"),
      found: `The scan found ${plural(carousels.length, "carousel", "carousels")} on this page.`,
      why: "The scan does not wait to see whether a carousel moves by itself, and it does not swipe.",
      needs: "You need a keyboard, and a touch screen or a mouse for the last step.",
      ...firstTargets(targets),
      steps: [
        `Find ${named(targets[0], "the carousel")} and watch it for ten seconds without touching anything.`,
        "If it moves by itself, look for a pause button and press it. The movement should stop and stay stopped.",
        "Press Tab until the focus is on its next and previous buttons, and press Enter on each. The slide should change.",
        "Keep pressing Tab through the carousel. The focus should never go to a link on a slide that is off screen.",
        "Each slide should be reachable with a button. A swipe or a drag must not be the only way.",
        ...(targets.length > 1 ? ["Repeat for each carousel in the list."] : []),
      ],
      pass: "A carousel that moves by itself can be paused, and every slide is reached with buttons from the keyboard. Slides off screen take no focus.",
      fail: "It moves for more than five seconds with no pause, it starts again after being paused, slides change only on a swipe, or the focus goes to a slide that is off screen.",
    });
  }

  const comboboxes = of("combobox");
  if (comboboxes.length > 0) {
    const targets = widgetTargets(comboboxes, "the field");
    out.push({
      id: "widget-combobox",
      title: "Use each suggestion field by keyboard",
      criteria: criteria("2.1.1", "4.1.2", "4.1.3"),
      found: `The scan found ${plural(comboboxes.length, "field that offers suggestions", "fields that offer suggestions")} on this page and did not read what ${comboboxes.length === 1 ? "it suggests" : "they suggest"}.`,
      why: "The list of suggestions comes only after typing, and the scan does not open it.",
      needs: "You need to use a keyboard.",
      ...firstTargets(targets),
      steps: [
        `Press Tab until the cursor is in ${named(targets[0], "the field")} and type two letters.`,
        "Press the Down arrow. The focus should move into the list of suggestions, one at a time.",
        "Press Enter on a suggestion. It should be put into the field.",
        "Type two letters again and press Escape. The list should close and your letters should stay.",
        ...(targets.length > 1 ? ["Repeat for each field in the list."] : []),
      ],
      pass: "Suggestions are reached with the arrow keys and chosen with Enter. Escape closes the list and keeps what you typed.",
      fail: "A suggestion can be chosen only with a click, or the list stays open over the page after Escape.",
    });
  }

  const sliders = of("slider");
  if (sliders.length > 0) {
    const targets = widgetTargets(sliders, "the slider");
    out.push({
      id: "widget-slider",
      title: "Move each slider by keyboard",
      criteria: criteria("2.1.1", "4.1.2", "2.5.7"),
      found: `The scan found ${plural(sliders.length, "slider", "sliders")} built from the page's own code on this page.`,
      why: "The scan does not drag the slider or press keys on it.",
      needs: "You need to use a keyboard.",
      ...firstTargets(targets),
      steps: [
        `Press Tab until the focus is on ${named(targets[0], "the slider")}.`,
        "Press the Right and Left arrow keys. The value should change one step at a time, and the number shown should follow.",
        "Press Home and End. The value should go to its lowest and its highest.",
        ...(targets.length > 1 ? ["Repeat for each slider in the list."] : []),
      ],
      pass: "The slider takes the focus, the arrow keys change its value, Home and End go to its lowest and highest, and the number shown follows.",
      fail: "The slider moves only when dragged, or its value changes without the number on screen changing.",
    });
  }

  const disclosures = of("disclosure");
  if (disclosures.length > 0) {
    const targets = widgetTargets(disclosures, "the control");
    const pressed = Math.min(s.disclosuresPressed ?? 0, disclosures.length);
    out.push({
      id: "widget-disclosure",
      title: "Open each folded section by keyboard",
      criteria: criteria("2.1.1", "4.1.2", "2.4.3"),
      found:
        `The scan found ${plural(disclosures.length, "control that shows or hides a section", "controls that show or hide a section")} on this page.` +
        (pressed > 0 ? ` It pressed ${pressed} and compared the state each one reports with what happened.` : ""),
      why: "The scan does not check that the opened section is the next thing Tab reaches.",
      needs: "You need to use a keyboard.",
      ...firstTargets(targets),
      steps: [
        `Press Tab until the focus is on ${named(targets[0], "the control")}, then press Enter. Its section should open.`,
        "Press Tab. The focus should go into the section that opened, before anything further down the page.",
        "Go back to the control with Shift and Tab and press Enter. The section should close.",
        ...(targets.length > 1 ? ["Repeat for each control in the list."] : []),
      ],
      pass: "Each section opens and closes with Enter or the Space bar, and its content comes next in the Tab order.",
      fail: "A section opens only with a click, or the focus skips the opened content and goes on down the page.",
    });
  }
  return out;
}

// ---- The page as a whole ----------------------------------------------------

/** A Tab stop with no name, called by what it is. */
const STOP_KINDS: Record<string, string> = {
  a: "a link",
  button: "a button",
  input: "a field",
  select: "a list",
  textarea: "a text box",
  summary: "a folded section",
  iframe: "an embedded frame",
  video: "a video",
  audio: "an audio player",
};

function pageChecks(s: ManualCheckSignals): ManualCheck[] {
  const out: ManualCheck[] = [];
  const stops = s.keyboard?.stops ?? [];
  const walked = s.keyboard && !s.keyboard.failed && stops.length > 0;
  const hasControls = stops.length > 0 || s.dom.interactiveElements.length > 0 || formsOf(s).length > 0;
  const skip = s.dom.skipLinks.find((l) => l.text.trim().length > 0);

  if (hasControls) {
    // A stop is named by the link's or button's own words, or by its
    // field's label.
    const nameOf = new Map<string, string>([
      ...formsOf(s).flatMap((f) => fieldsOf(f).map((x) => [x.selector, fieldName(x)] as const)),
      ...s.dom.interactiveElements.map((e) => [e.selector, e.accessibleName] as const),
    ]);
    const stopTargets: ManualCheckTarget[] = stops.map((stop, i) => {
      const name = nameOf.get(stop.selector)?.trim();
      return {
        selector: stop.selector,
        label: `stop ${i + 1}, ${name ? q(name, 40) : (STOP_KINDS[stop.tag.toLowerCase()] ?? "a control")}`,
      };
    });
    const walkWords = walked
      ? `The scan pressed Tab through this page and recorded ${plural(stops.length, "stop", "stops")}` +
        (s.keyboard?.truncated ? ", then ran out of time or reached its limit, so the rest of the page was not walked." : ".")
      : "The scan's Tab walk did not finish on this page, so the keyboard order was not recorded.";
    out.push({
      id: "keyboard-order",
      title: "Tab through the page in order",
      criteria: criteria("2.1.1", "2.4.3", "2.1.2", ...(skip ? ["2.4.1"] : [])),
      found: walkWords + (skip ? ` It found a skip link, ${q(skip.text, 40)}.` : ""),
      why: "The scan compares the Tab order with the order of the code. It cannot tell whether that order makes sense to a reader.",
      needs: "You need to use a keyboard. In Safari, first turn on Press Tab to highlight each item on a webpage, in Settings under Advanced.",
      targets: stopTargets.slice(0, 5),
      targetCount: stops.length,
      steps: [
        `Open ${s.url}, click the address bar and put the mouse away.`,
        skip
          ? `Press Tab once. The focus should be on the skip link ${q(skip.text, 40)}. Press Enter, then Tab: the focus should now be in the main content.`
          : "Press Tab once and note where the focus is.",
        "Keep pressing Tab to the end of the page. Each stop should be the next thing you would read.",
        "Press Enter or the Space bar on each control. It should work as it does with a click.",
        "Hold Shift and press Tab a few times. The focus should go back through the same stops.",
        ...(walked && stops.length > 5 ? [`Count your stops. The scan recorded ${stops.length}; the first five are in the list.`] : []),
      ],
      pass: "Tab reaches every control you can click in the order the page reads, and never stops moving.",
      fail: "The focus jumps about the page, skips a control that works with a mouse, stops moving, or goes back by different stops with Shift and Tab.",
    });
    out.push({
      id: "focus-visible",
      title: "See where the focus is at each stop",
      criteria: criteria("2.4.7", "2.4.11"),
      found: walked
        ? `The scan measured the colours of the focus indicator at ${stops.length === 1 ? "the 1 stop" : `each of the ${stops.length} stops`} it recorded.`
        : "The scan's Tab walk did not finish on this page, so no focus indicator was measured.",
      why: "An outline that measures enough contrast can still be hard to see on a photo, or be covered by a bar that stays fixed to the window.",
      needs: "You need to use a keyboard.",
      targets: [],
      targetCount: 0,
      steps: [
        "Tab through the page again and look only for the outline or highlight.",
        "At each stop, find the control that has the focus within a second, without searching.",
        "Watch the stops near the top and the foot of the window. A fixed header or footer, a cookie banner or a chat button must not cover the control that has the focus.",
        "If the page has a dark theme, switch to it and repeat the first two steps.",
      ],
      pass: "At every stop an outline or highlight shows which control has the focus, and nothing fixed to the window covers it.",
      fail: "At any stop you cannot tell where the focus is, or the control that has it is under a fixed header, footer, banner or chat button.",
    });
  }

  // Zoom. Every page with something to read.
  const tables = s.dom.tables.length;
  const forms = formsOf(s);
  const menus = (s.dom.widgets ?? []).filter((w) => w.kind === "menu").length;
  out.push({
    id: "zoom-reflow",
    title: "Read the page at 400% zoom",
    criteria: criteria("1.4.10", "1.4.4", ...(hasControls ? ["2.4.7"] : [])),
    found:
      "The scan measured this page at a width of 320 pixels and with its text at 200%." +
      (tables > 0 ? ` The page has ${plural(tables, "data table", "data tables")}.` : ""),
    why: "The scan measures what overflows and what is cut off. It does not use the page at that size.",
    needs:
      "You need a desktop browser and a window 1280 pixels wide." +
      (hasControls ? " The last step uses the screen magnifier built into the computer." : ""),
    targets: [],
    targetCount: 0,
    steps: [
      "Make the browser window 1280 pixels wide. A laptop screen at full width is close enough.",
      "Zoom in with Ctrl and the plus key (Cmd and plus on a Mac) until the browser shows 400%.",
      "Read the page from top to bottom. You should scroll down only, never sideways to finish a line." +
        (tables > 0 ? " A data table may scroll sideways inside its own box." : ""),
      ...(menus > 0 ? ["Open the menu at this size and reach its last item."] : []),
      ...(forms.length > 0
        ? [`Type into ${q(fieldName(fieldsOf(forms[0])[0]), 32)}. The field, its label and the button that sends the form should all be reachable.`]
        : []),
      "No header, banner or button fixed to the window should cover most of it.",
      "Zoom back to 200%. No text should be cut off or lie over other text.",
      ...(hasControls
        ? ["Zoom back to 100% and turn on the screen magnifier at 400%, set to follow the keyboard focus. Press Tab through five controls. Each should come into view with its outline."]
        : []),
    ],
    pass:
      "At 400% the page is one column that scrolls in one direction, and every text and control of the page is still there." +
      (hasControls ? " The magnifier shows each control as Tab reaches it." : ""),
    fail:
      "You scroll sideways to read a line, text is cut off or overlaps, a control that is there at 100% is gone, or a fixed bar covers most of the window." +
      (hasControls ? " With the magnifier on, Tab goes to a control that stays out of view." : ""),
  });

  // A screen reader pass, written from what a listener should hear.
  const headings = s.dom.headingTree.filter((h) => h.text.trim().length > 0);
  const h1 = headings.find((h) => h.level === 1);
  const landmarkRoles = [...new Set(s.dom.landmarks.map((l) => l.role.toLowerCase()))];
  const firstForm = forms[0];
  const describedImage = s.dom.images.find((i) => (i.alt ?? "").trim().length > 0);
  const title = s.dom.pageTitle.trim();
  // A control to call by its words, for voice control. One the Tab walk
  // stopped at is on screen; a menu button can be hidden at this width.
  const reached = new Set(stops.map((stop) => stop.selector));
  const callable = s.dom.interactiveElements.filter(
    (e) => e.hasVisibleText && e.accessibleName.trim() && e.accessibleName.trim().length <= 40 && e.selector !== skip?.selector
  );
  const onStops = callable.filter((e) => reached.has(e.selector));
  const choice = walked ? onStops : callable;
  const spoken = choice.find((e) => e.type === "button") ?? choice[0];
  out.push({
    id: "screen-reader",
    title: spoken ? "Use a screen reader, then voice control" : "Listen to the page with a screen reader",
    criteria: criteria("1.3.1", "2.4.6", "4.1.2", "2.4.2", ...(spoken ? ["2.5.3"] : [])),
    found:
      `The scan read this page's code and found ${plural(headings.length, "heading", "headings")} and ${plural(s.dom.landmarks.length, "landmark", "landmarks")}.`,
    why: "The report's screen reader simulation is built from the page's code. A screen reader can read that code differently, and only a listener can say whether what is read makes sense.",
    needs:
      "You need a screen reader: VoiceOver on a Mac (Cmd and F5) or an iPhone, NVDA on Windows, TalkBack on Android." +
      (spoken ? " The last step uses Voice Control on a Mac or Voice Access on Windows, and a microphone." : ""),
    targets: headings.slice(0, 5).map((h) => ({ selector: h.selector, label: `heading level ${h.level}, ${q(h.text, 60)}` })),
    targetCount: headings.length,
    steps: [
      title
        ? `Turn the screen reader on and load the page. It should read the page's title, ${q(title, 80)}.`
        : "Turn the screen reader on and load the page. The scan found no page title, so note what is read first.",
      headings.length > 0
        ? `Open the list of headings (VoiceOver: Ctrl, Option and U; NVDA: Insert and F7). It should hold ${plural(headings.length, "heading", "headings")}${h1 ? `, with ${q(h1.text, 60)} as the main one` : ""}, and read like a table of contents for the page.`
        : "Open the list of headings (VoiceOver: Ctrl, Option and U; NVDA: Insert and F7). The scan found none, so check how a listener would find the main content.",
      ...(landmarkRoles.length > 0
        ? [`In the same list, look at the landmarks. The scan found these: ${listNames(landmarkRoles, 6)}.`]
        : []),
      ...(firstForm
        ? [`Move to the field ${q(fieldName(fieldsOf(firstForm)[0]), 32)}. You should hear its label, what kind of field it is, and whether it is required.`]
        : []),
      ...(describedImage ? [`Move to the image described as ${q(describedImage.alt ?? "", 60)} and listen to how it is read.`] : []),
      "Press Tab through five controls. Each should be read with a name and a kind, such as Search, button.",
      ...(spoken
        ? [`Turn the screen reader off and voice control on. Say Click and then the words you see on ${q(spoken.accessibleName, 40)}, and do the same with four other controls. Each should work as it does with a click.`]
        : []),
    ],
    pass:
      "The title, the headings, the images and each control are read with words that make sense without seeing the page." +
      (spoken ? " A control works when you say the words written on it." : ""),
    fail:
      "The screen reader says button or link with no name, or skips content that is on screen or reads it in a different order from the screen." +
      (spoken ? " With voice control on, a control does not answer to the words written on it." : ""),
  });
  return out;
}

/** The manual checks for one scanned page, in MANUAL_CHECK_ORDER. */
export function buildManualChecks(signals: ManualCheckSignals): ManualCheck[] {
  const checks = [
    ...pageChecks(signals),
    ...componentChecks(signals),
    ...formChecks(signals),
    ...captchaChecks(signals),
    ...mediaChecks(signals),
    ...imageChecks(signals),
    ...structureChecks(signals),
    ...languageChecks(signals),
  ];
  return checks.sort((a, b) => MANUAL_CHECK_ORDER.indexOf(a.id) - MANUAL_CHECK_ORDER.indexOf(b.id));
}
