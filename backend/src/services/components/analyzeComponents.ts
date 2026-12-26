import { randomUUID } from "node:crypto";
import type { DomSignals } from "../render/renderPage.js";
import type { AccessibilityFinding } from "../../types/report.js";
import { SKIP_LINK_PATTERN } from "./skipLinkWords.js";

// Component-level design suggestions for the common building blocks of a
// site — sign-up / contact / login forms and navigation menus. Grounded in
// the W3C WAI-ARIA Authoring Practices (APG) and the relevant WCAG success
// criteria, these go beyond "is it broken" (axe's job) to "here's a better,
// more usable way to build this". Reported as design-clarity suggestions so
// they inform without moving the compliance score.

type Field = DomSignals["forms"][number]["fields"][number];

// Maps a field's name/label/type to the autocomplete token that WCAG 1.3.5
// (Identify Input Purpose) expects, so browsers and password managers can
// autofill it. Only the common, high-confidence ones — we never guess.
const AUTOCOMPLETE_HINTS: Array<{ test: RegExp; token: string; label: string }> = [
  { test: /\b(e[-\s]?mail)\b/i, token: "email", label: "email address" },
  { test: /\bfirst\s*name|given\s*name|fname\b/i, token: "given-name", label: "first name" },
  { test: /\blast\s*name|surname|family\s*name|lname\b/i, token: "family-name", label: "last name" },
  { test: /\bfull\s*name|your\s*name|\bname\b/i, token: "name", label: "full name" },
  { test: /phone|\btel\b|mobile/i, token: "tel", label: "phone number" },
  { test: /\b(zip|postal)\b/i, token: "postal-code", label: "postal code" },
  { test: /\b(street|address\s*line\s*1|address1)\b/i, token: "address-line1", label: "street address" },
  { test: /\bcity|town\b/i, token: "address-level2", label: "city" },
  { test: /\bcountry\b/i, token: "country-name", label: "country" },
  { test: /\borganization|company\b/i, token: "organization", label: "company" },
];

// The same fields in German, French, Spanish, Italian and Dutch. A German form
// with Vorname, Nachname and PLZ read "no issues found" on 1.3.5, because the
// list above is English. The finding is scored, so these are matched against
// the whole name or the whole label and never inside a longer one: "Ort" is a
// city on its own and a venue in "Ort der Veranstaltung", and "Nombre" is a
// person's name on its own and a product's in "Nombre del producto".
const AUTOCOMPLETE_WORDS: Array<{ words: string[]; token: string; label: string }> = [
  { words: ["e-mail-adresse", "emailadresse", "adresse e-mail", "adresse mail", "courriel", "correo", "correo electrónico", "indirizzo e-mail", "indirizzo email", "e-mailadres"], token: "email", label: "email address" },
  { words: ["vorname", "prénom", "prenom", "voornaam"], token: "given-name", label: "first name" },
  { words: ["nachname", "familienname", "nom de famille", "apellido", "apellidos", "cognome", "achternaam"], token: "family-name", label: "last name" },
  { words: ["vor- und nachname", "vollständiger name", "nom complet", "nombre", "nombre completo", "nome e cognome", "nome completo", "volledige naam"], token: "name", label: "full name" },
  { words: ["telefon", "telefonnummer", "handynummer", "mobilnummer", "teléfono", "telefono", "número de teléfono", "numero di telefono", "telefoon", "telefoonnummer"], token: "tel", label: "phone number" },
  { words: ["plz", "postleitzahl", "código postal", "codigo postal", "codice postale", "postcode"], token: "postal-code", label: "postal code" },
  { words: ["straße", "strasse", "straße und hausnummer", "straße, hausnummer", "calle", "rue", "indirizzo", "straat", "straat en huisnummer"], token: "address-line1", label: "street address" },
  { words: ["ort", "wohnort", "stadt", "ville", "ciudad", "città", "citta", "plaats", "woonplaats"], token: "address-level2", label: "city" },
];

/** A label or a field name with its decoration off: the asterisk, the colon, "(optional)". */
function bareWords(s: string | null): string {
  return (s ?? "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[*:_[\].]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fieldPurpose(field: Field): { token: string; label: string } | null {
  const haystack = `${field.name ?? ""} ${field.accessibleLabel ?? ""}`;
  if (!haystack.trim()) return null;
  for (const hint of AUTOCOMPLETE_HINTS) {
    if (hint.test.test(haystack)) return { token: hint.token, label: hint.label };
  }
  const whole = [bareWords(field.accessibleLabel), bareWords(field.name)].filter(Boolean);
  for (const hint of AUTOCOMPLETE_WORDS) {
    if (whole.some((w) => hint.words.includes(w))) return { token: hint.token, label: hint.label };
  }
  return null;
}

// A place on its own is a search: a shop finder asks for a town or a postcode
// that need not be the visitor's. With a name, an email or a street beside it,
// it is the visitor's address, which is what 1.3.5 is about.
const PLACE_TOKENS = new Set(["postal-code", "address-level2", "country-name"]);

function looksLike(field: Field, re: RegExp): boolean {
  return re.test(`${field.name ?? ""} ${field.accessibleLabel ?? ""}`);
}

function makeFinding(
  ruleId: string,
  selector: string,
  description: string,
  suggestedFix: string,
  helpUrl: string,
  // Most of this layer is advice about clarity. A few of its rules are about
  // whether somebody can get through the page at all, and those belong with
  // the findings that count.
  category: AccessibilityFinding["category"] = "design-clarity",
  // Without these, an accessibility-category finding never reaches its
  // conformance row: normalizeCriterionId(undefined) drops it, and the row
  // reads "no-issues-found" while its failure sits in the findings list.
  // That is how 2.4.1 shipped as a row that could never fail.
  wcagCriterion?: string,
  wcagLevel?: AccessibilityFinding["wcagLevel"]
): AccessibilityFinding {
  return {
    id: randomUUID(),
    source: "automated",
    severity: "minor",
    category,
    wcagCriterion,
    wcagLevel,
    selector,
    description,
    suggestedFix,
    ruleId,
    helpUrl,
  };
}

// Link text that reads the same wherever it points. A screen-reader user can
// pull up a list of every link on the page, and a list of nine "Read more"s
// is a list of nine identical, useless entries.
//
// Deliberately whole-string matches, not substrings: "Read more about the
// 2026 fee changes" is a perfectly good link, and only a bare "Read more"
// isn't. Arrows and ellipses are here because they are common as "link text"
// and say even less than the words do.
const VAGUE_LINK_TEXT = new RegExp(
  "^(read\\s*more|more|learn\\s*more|click\\s*here|here|find\\s*out\\s*more|see\\s*more|view\\s*more|details|more\\s*details|continue|continue\\s*reading|go|link|this\\s*link|full\\s*story|read\\s*on|next|previous" +
    "|mehr|mehr\\s*erfahren|mehr\\s*lesen|weiterlesen|weiter|hier|hier\\s*klicken|mehr\\s*dazu|mehr\\s*infos|erfahren\\s*sie\\s*mehr|zum\\s*artikel" + // de
    "|en\\s*savoir\\s*plus|lire\\s*la\\s*suite|lire\\s*plus|cliquez\\s*ici|ici|plus\\s*d'infos|plus\\s*d'informations|voir\\s*plus|suite|continuer|détails" + // fr
    "|lees\\s*meer|meer|meer\\s*lezen|klik\\s*hier|meer\\s*info|meer\\s*informatie|verder\\s*lezen|bekijk\\s*meer|verder" + // nl
    "|leer\\s*más|más|más\\s*información|haz\\s*clic\\s*aquí|clic\\s*aquí|aquí|ver\\s*más|seguir\\s*leyendo|continuar|detalles" + // es
    "|leggi\\s*di\\s*più|scopri\\s*di\\s*più|clicca\\s*qui|qui|per\\s*saperne\\s*di\\s*più|maggiori\\s*informazioni|vedi\\s*di\\s*più|continua|dettagli|altro" + // it
    "|leia\\s*mais|saiba\\s*mais|clique\\s*aqui|aqui|ver\\s*mais|mais\\s*informações|mais|detalhes" + // pt
    "|czytaj\\s*więcej|więcej|kliknij\\s*tutaj|tutaj|dowiedz\\s*się\\s*więcej|zobacz\\s*więcej|dalej|szczegóły|więcej\\s*informacji" + // pl
    "|läs\\s*mer|mer|klicka\\s*här|här|mer\\s*info|mer\\s*information|se\\s*mer|fortsätt|visa\\s*mer" + // sv
    "|læs\\s*mere|mere|klik\\s*her|her|mere\\s*info|se\\s*mere|fortsæt|vis\\s*mere" + // da
    "|…|\\.\\.\\.|>|>>|→|»)$",
  "i"
);

// Nothing to say about a link that says nothing yet — axe's link-name rule
// already reports those, and reporting them twice helps nobody.
function hasName(name: string): boolean {
  return name.trim().length > 0;
}

function looksVague(name: string): boolean {
  const text = name.trim().replace(/\s+/g, " ");
  if (VAGUE_LINK_TEXT.test(text)) return true;
  // A bare URL read aloud character by character is worse than no text.
  if (/^https?:\/\//i.test(text)) return true;
  return false;
}

/**
 * Pure and deterministic — one grouped suggestion per rule, consistent with
 * the typography/motion layers.
 */
/**
 * Form error messages that are visible but not programmatically tied to a
 * field — the renderer measures isAssociatedWithField on every one, and until
 * now nothing deterministic read it: the signal fed only the AI layer, so
 * 3.3.1's coverage silently dropped to zero whenever the AI was off. An
 * undecided row, not a finding: an error visible at load may be a template
 * placeholder, so a person confirms before anyone is told to fix it.
 */
export function formErrorAssociationUndecided(
  forms: DomSignals["forms"]
): Array<{ ruleId: string; count: number; help: string; helpUrl: string }> {
  const unassociated = forms
    .flatMap((f) => f.errorMessages)
    .filter((m) => !m.isAssociatedWithField && m.text.trim().length > 0);
  if (unassociated.length === 0) return [];
  return [
    {
      ruleId: "form-error-association",
      count: unassociated.length,
      help: "Form error messages that are not tied to their field in the code",
      helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/error-identification.html",
    },
  ];
}

export function evaluateComponents(dom: DomSignals): AccessibilityFinding[] {
  const findings: AccessibilityFinding[] = [];

  // A data table with no header cell anywhere (WCAG 1.3.1). Two rows and
  // two columns of text with no <th> is the commonest table fault there
  // is, and nothing carded it: axe's table rules check headers that exist,
  // not their absence. Layout tables are left out: by their role upstream,
  // and here by what they hold. A table round another table, a form control
  // or a cell's worth of headings, lists or paragraphs is a page grid, and
  // a scored 1.3.1 on it was a false one. A one-row or one-column grid is
  // not a table in the sense that matters.
  const headerless = (dom.tables ?? []).filter(
    (t) => !t.hasHeaderCells && !t.holdsLayout && t.rows >= 2 && t.cols >= 2 && t.textCells >= 3
  );
  if (headerless.length > 0) {
    const t = headerless[0];
    // One card for the fault, on the first table, with the count beside it.
    const others = headerless.length - 1;
    findings.push(
      makeFinding(
        "component-table-no-headers",
        t.selector,
        `A table of ${t.rows} rows and ${t.cols} columns has no header cells. A screen reader reads each cell as a bare value with no column or row name attached.${others > 0 ? ` ${others === 1 ? "One more table" : `${others} more tables`} on this page ${others === 1 ? "has" : "have"} none either.` : ""}`,
        `Mark the header row's cells as <th scope="col">, and the first column's cells as <th scope="row"> if the rows have names. If the table is only used for layout, give it role="presentation".`,
        "https://www.w3.org/WAI/WCAG21/Understanding/info-and-relationships.html",
        "accessibility",
        "1.3.1",
        "A"
      )
    );
  }
  const allFields = dom.forms.flatMap((f) => f.fields);

  // 0. Fields labelled only by their placeholder (WCAG 3.3.2). Scoped with
  //    care to the case every other check provably misses: axe's label rule
  //    ACCEPTS a placeholder or a title as a name, so a placeholder-only
  //    form is clean on both its rows — while the placeholder vanishes the
  //    moment you type, the one moment you need the label. Fields with no
  //    label of any kind are left to axe, which already cards them; carding
  //    them here too would be two cards for one fault. hasProgrammaticLabel
  //    was collected by the render from the day it landed, and this is its
  //    first reader.
  const placeholderOnly = allFields.filter(
    (f) =>
      f.visible &&
      !f.hasProgrammaticLabel &&
      !f.title &&
      // Visible adjacent text is a label 3.3.2 accepts, however unwired.
      // The re-audit caught this rule failing Level A on forms whose labels
      // were on screen the whole time.
      !f.hasAdjacentText &&
      (f.placeholder ?? "").trim()
  );
  if (placeholderOnly.length > 0) {
    const worst = placeholderOnly[0];
    findings.push(
      makeFinding(
        "form-field-placeholder-label",
        worst.selector,
        `${placeholderOnly.length === 1 ? "A form field relies" : `${placeholderOnly.length} form fields rely`} on placeholder text as ${placeholderOnly.length === 1 ? "its" : "their"} only label. For example, "${(worst.placeholder ?? "").trim().slice(0, 40)}". The placeholder disappears as soon as typing starts, which is when people need to be reminded what the field asks for.`,
        `Give each field a visible <label> tied to it with for/id. Keep the placeholder for an example of the format if you like.`,
        "https://www.w3.org/WAI/WCAG21/Understanding/labels-or-instructions.html",
        "accessibility",
        "3.3.2",
        "A"
      )
    );
  }

  // 1. Personal-detail fields missing an autocomplete attribute (WCAG 1.3.5).
  // Only controls a person types their own details into. A checkbox
  // labelled "Email me product news", a radio "Phone" and a hidden
  // email_template were each read as a personal-detail field with no
  // autocomplete: a false 1.3.5 failure on a control the criterion is not
  // about.
  const NOT_TEXT_ENTRY = new Set(["checkbox", "radio", "hidden", "submit", "button", "image", "reset", "file", "range", "color"]);
  const textEntryFields = allFields.filter(
    (f) => f.visible !== false && !NOT_TEXT_ENTRY.has((f.type ?? "").toLowerCase())
  );
  const missingAutocomplete = dom.forms.flatMap((form) => {
    const purposes = form.fields.filter((f) => textEntryFields.includes(f)).map((f) => ({ f, purpose: fieldPurpose(f) }));
    const aboutThePerson = purposes.some(({ purpose }) => purpose && !PLACE_TOKENS.has(purpose.token));
    return purposes
      .filter(({ f, purpose }) => purpose && !f.autocomplete && (aboutThePerson || !PLACE_TOKENS.has(purpose.token)))
      .map(({ f }) => f);
  });
  if (missingAutocomplete.length > 0) {
    const worst = missingAutocomplete[0];
    const purpose = fieldPurpose(worst)!;
    findings.push(
      makeFinding(
        "component-form-autocomplete",
        worst.selector,
        `Form fields that collect personal details (${missingAutocomplete.length} field${missingAutocomplete.length === 1 ? "" : "s"}, e.g. the ${purpose.label} field) are not labelled with what they collect. Browsers and password managers then can't offer to fill them in.`,
        `Add the matching autocomplete token to each field. For example, autocomplete="${purpose.token}" on the ${purpose.label} field. Browsers can then fill these fields in.`,
        "https://www.w3.org/WAI/WCAG21/Understanding/identify-input-purpose.html",
        // The comment on makeFinding names this exact defect, and this call
        // shipped with it anyway: detected precisely, filed as design-clarity,
        // and the 1.3.5 row read "no issues found" while the failure sat one
        // section down. It is the criterion's textbook failure — an identity
        // field with no autocomplete token — so it counts.
        "accessibility",
        "1.3.5",
        "AA"
      )
    );
  }

  // 2. Email/phone fields using type="text" instead of the semantic input
  //    type — the phone/email keyboard never appears on mobile, and built-in
  //    validation is lost.
  const wrongInputType = textEntryFields.filter(
    (f) =>
      (looksLike(f, /\b(e[-\s]?mail)\b/i) && f.type !== "email") ||
      (looksLike(f, /phone|\btel\b|mobile/i) && f.type !== "tel")
  );
  if (wrongInputType.length > 0) {
    findings.push(
      makeFinding(
        "component-input-type",
        wrongInputType[0].selector,
        `Email or phone fields are set as plain text boxes (${wrongInputType.length} field${wrongInputType.length === 1 ? "" : "s"}) instead of the matching type. On phones that means the generic keyboard, not one with "@" or a number pad.`,
        'Use type="email" for email fields and type="tel" for phone fields. Mobile devices then show the right keyboard, and the browser can validate the format.',
        "https://www.w3.org/WAI/tutorials/forms/"
      )
    );
  }

  // 3. Required fields that give no visible/programmatic "required" cue at
  //    all (no required attribute AND label doesn't say so). We only flag
  //    when a form has some required fields, to avoid guessing.
  const anyRequired = allFields.some((f) => f.required);
  if (anyRequired) {
    const unmarkedRequired = allFields.filter(
      (f) =>
        f.required &&
        !/\*|\(required\)|\brequired\b|\bpflichtfeld\b|\berforderlich\b|\bobligatoire\b|\brequis\b|\bverplicht\b|\bobligatorio\b|\bobbligatorio\b|\bobrigatório\b|\bwymagane\b|\bobligatorisk\b|\bpåkrævet\b/i.test(
          f.accessibleLabel ?? ""
        )
    );
    if (unmarkedRequired.length > 0) {
      findings.push(
        makeFinding(
          "component-required-cue",
          unmarkedRequired[0].selector,
          `${unmarkedRequired.length} required field${unmarkedRequired.length === 1 ? " is" : "s are"} marked required only in code, with nothing in the visible label to say so. Visitors don't find out a field was mandatory until the form rejects them.`,
          'Add a visible cue to the label of each required field, in addition to the required attribute. "Email (required)" works, or an asterisk with a "* required" key.',
          "https://www.w3.org/WAI/tutorials/forms/validation/"
        )
      );
    }
  }

  // 4. A submit-style form with no clearly-labelled submit control among the
  //    interactive elements — heuristic: there's a form, but no button/link
  //    whose accessible name reads like a submit action.
  if (dom.forms.length > 0) {
    const submitRe =
      /\b(submit|sign\s*up|sign\s*in|log\s*in|register|subscribe|send|continue|create account|get started|join|senden|absenden|abschicken|anmelden|registrieren|envoyer|valider|s'inscrire|connexion|versturen|verzenden|aanmelden|enviar|registrarse|invia|iscriviti|wyślij|zarejestruj|skicka|registrera|tilmeld)\b/i;
    // <input type="submit"> and <input type="image"> are submit controls
    // and are never in interactiveElements (links and <button> only), so a
    // form that had one was told it had no submit button.
    const hasSubmit =
      dom.interactiveElements.some((el) => el.type === "button" && submitRe.test(el.accessibleName)) ||
      allFields.some((f) => f.type === "submit" || f.type === "image");
    if (!hasSubmit && allFields.length >= 2) {
      const firstForm = dom.forms[0];
      findings.push(
        makeFinding(
          "component-submit-clarity",
          firstForm.selector,
          "This form doesn't appear to have a clearly labelled submit button. A button that says only \"Go\" or shows only an icon leaves people unsure how to complete the form. So does a form you can only submit by pressing Enter, with no visible button.",
          'Give the form a real <button type="submit"> with text that names the action: "Create account", "Send message". Avoid a generic "Submit" or an icon alone.',
          "https://www.w3.org/WAI/ARIA/apg/patterns/button/"
        )
      );
    }
  }

  // 5. Navigation menus: multiple nav landmarks that aren't individually
  //    labelled, so a screen-reader user hears "navigation… navigation…"
  //    with no way to tell them apart (APG landmark guidance).
  const navs = dom.landmarks.filter((l) => l.role === "nav" || l.role === "navigation");
  const unlabelledNavs = navs.filter((n) => !n.label);
  if (navs.length > 1 && unlabelledNavs.length > 0) {
    findings.push(
      makeFinding(
        "component-nav-labels",
        unlabelledNavs[0].selector,
        `The page has ${navs.length} separate navigation menus, and ${unlabelledNavs.length} of them have no label. A screen reader user hears each one announced only as "navigation". They can't tell the main menu from the footer links or breadcrumbs.`,
        'Give each navigation an aria-label that names its purpose, such as aria-label="Main menu" or aria-label="Footer links", so a screen reader announces "Main menu navigation" instead of "navigation".',
        "https://www.w3.org/WAI/ARIA/apg/patterns/landmarks/examples/navigation.html",
        "accessibility"
      )
    );
  }

  // 6. No skip link: a keyboard user has to Tab through the whole menu on
  //    every page before reaching the content (WCAG 2.4.1 Bypass Blocks).
  //    Heuristic: none of the first several links is a "skip to…" anchor.
  const SKIP_LINK_RE = new RegExp(SKIP_LINK_PATTERN, "i");
  // A skip link whose target does not exist (WCAG 2.4.1). axe's rule looks
  // only at skip links hidden offscreen; a visible one aiming at a missing
  // id was "inapplicable" to it, measured on a ground-truth page.
  for (const l of (dom.skipLinks ?? []).filter((l) => !l.targetExists)) {
    findings.push(
      makeFinding(
        "component-skip-link-dead",
        l.selector,
        `The skip link "${l.text}" points at "${l.href}", and nothing on the page has that id. Activating it does nothing.`,
        `Give the main content an id and point the skip link at it, for example href="#main-content" on a link and id="main-content" on the main area. Make the target focusable if it is not a landmark.`,
        "https://www.w3.org/WAI/WCAG21/Understanding/bypass-blocks.html",
        "accessibility",
        "2.4.1",
        "A"
      )
    );
    break;
  }
  const earlyLinks = dom.interactiveElements.filter((el) => el.type === "link").slice(0, 6);
  const hasSkipLink = earlyLinks.some(
    (el) => SKIP_LINK_RE.test(el.accessibleName) && (el.href?.startsWith("#") ?? false)
  );
  // A skip link is one sufficient technique for 2.4.1, not the only one: a
  // main landmark is another (ARIA11), and axe's own bypass rule accepts it.
  // A page that conforms via its landmark must not be told it "Fails 2.4.1" —
  // that is a false failure on a Level A row. The advice is still worth
  // giving, so the finding survives as design-clarity: true for keyboard
  // users without assistive technology, who cannot jump to a landmark.
  // Headings are a third (H69), and axe's bypass rule accepts any heading
  // as well. Until 18 Dec 2026 the headingTree was in hand and not read, so
  // a page with no main landmark and a heading over every section was told
  // it fails 2.4.1.
  const hasMainLandmark = dom.landmarks.some((l) => l.role === "main");
  const hasHeadings = (dom.headingTree ?? []).length > 0;
  if (navs.length > 0 && earlyLinks.length > 0 && !hasSkipLink) {
    findings.push(
      hasMainLandmark || hasHeadings
        ? makeFinding(
            "component-skip-link",
            navs[0].selector,
            hasMainLandmark
              ? "There's no \"skip to main content\" link. The page marks where its main content starts, and screen readers can jump there, so this passes WCAG 2.4.1 (Bypass Blocks). A sighted keyboard user has no shortcut and tabs through the menu on every page."
              : "There's no \"skip to main content\" link. The page has headings, and screen readers can jump from one to the next past the menu, so this passes WCAG 2.4.1 (Bypass Blocks). A sighted keyboard user has no shortcut and tabs through the menu on every page.",
            'Add a skip link as the first thing the Tab key reaches. Point it at #main-content and keep it visually hidden until the Tab key lands on it.',
            "https://www.w3.org/WAI/WCAG21/Understanding/bypass-blocks.html"
          )
        : makeFinding(
            "component-skip-link",
            navs[0].selector,
            "There's no \"skip to main content\" link, nothing in the code marks where the main content starts, and the page has no headings to jump between. Keyboard and screen-reader users have to tab through the whole navigation menu on every page before they reach the content.",
            'Add a skip link as the first thing the Tab key reaches. Point it at #main-content and keep it visually hidden until the Tab key lands on it.',
            "https://www.w3.org/WAI/WCAG21/Understanding/bypass-blocks.html",
            "accessibility",
            "2.4.1",
            "A"
          )
    );
  }

  // 7. Links whose text says nothing about where they go. axe only catches
  //    links with no name at all, so a page full of "Read more" passes every
  //    automated check.
  //    Filed under 2.4.9 Link Purpose (Link Only), Level AAA, not 2.4.4.
  //    linkTexts carries the link's own words and nothing round them, and
  //    2.4.4 is met when the purpose is clear from those words together with
  //    the sentence, list item, table cell or preceding heading they sit in
  //    (H80: "Read more" under a card's heading passes). Judged on its words
  //    alone, a link can fail only 2.4.9, so until the enclosing context is
  //    collected this is shown, and not scored, like every AAA finding. It
  //    was 2.4.4 Level A to 18 Dec 2026, which carded twelve "Read more"s
  //    under their headings as Level A failures worth 24 points.
  //    Reads linkTexts rather than interactiveElements: that list stops at 60
  //    because it goes to Claude, and on a nav-heavy page the body's "Read
  //    more" links fall outside it entirely.
  const vagueLinks = dom.linkTexts.filter((l) => hasName(l.text) && looksVague(l.text));
  // One finding per link, capped — the widget groups findings that share a
  // ruleId into a single card listing each element, the same way axe's
  // link-name findings are presented.
  for (const link of vagueLinks.slice(0, 12)) {
    const text = link.text.trim().replace(/\s+/g, " ");
    findings.push({
      id: randomUUID(),
      source: "automated",
      severity: "moderate",
      category: "accessibility",
      selector: link.selector,
      ruleId: "link-text-vague",
      wcagCriterion: "2.4.9",
      wcagLevel: "AAA",
      description: `This link reads only “${text}”, so on its own it gives no clue where it goes. In a list of links, which is how many screen-reader users choose one, that is all they hear.`,
      suggestedFix:
        "Write link text that makes sense read on its own: “Read the 2026 fee changes” rather than “Read more”. Where the design needs the short version, keep the visible text and add the full wording with aria-label.",
      helpUrl: "https://www.w3.org/WAI/WCAG21/Understanding/link-purpose-link-only.html",
      // Carries the destination, which is the only thing telling these links
      // apart — nine identical “Read more”s is precisely the problem.
      elementSnippet: `<a href="${link.href}">${text}</a>`,
    });
  }

  return findings;
}
