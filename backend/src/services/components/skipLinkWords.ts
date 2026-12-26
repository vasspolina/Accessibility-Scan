/**
 * The words a skip link uses, in the languages this product scans.
 *
 * One list for both readers of it. The collector and the rule each had their
 * own, and "Go to main content" was in the first and not the second: a page
 * with that link was told it had no skip link, and failed 2.4.1 for it.
 *
 * The name is matched in the page's own language, whatever language the
 * report is in. An English word alone failed "Zum Inhalt springen", "Aller au
 * contenu" and "Naar de inhoud". A language missing here fails toward a
 * false finding, which the landmark and heading checks in evaluateComponents
 * then usually clear.
 *
 * A string, because the collector runs in the page and cannot import.
 */
export const SKIP_LINK_PATTERN = [
  "\\bskip\\b|\\bjump to\\b|\\bgo (directly |straight )?to (the )?(main|content)\\b", // en
  "springen|überspringen|zum inhalt|zum hauptinhalt|direkt zum", // de
  "aller (directement )?au contenu|passer au contenu|accéder au contenu|contenu principal", // fr
  "saltar|ir al contenido|contenido principal", // es
  "salta il|salta al|vai al contenuto", // it
  "naar de inhoud|overslaan|direct naar", // nl
  "pular para|ir para o conteúdo", // pt
  "przejdź do treści|pomiń", // pl
  "hoppa till|hopp til|spring til|gå til indhold", // sv/no/da
].join("|");
