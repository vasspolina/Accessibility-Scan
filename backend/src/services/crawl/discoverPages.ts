// Finds the handful of pages worth auditing on a site.
//
// This is deliberately NOT a general web crawler. Scanning a page costs ~15s
// of a headless browser, so the goal is a small, representative sample rather
// than coverage: the entry page plus the pages a visitor is most likely to
// reach from it. Depth 1 gets that for almost every small-business site, and
// the page types that matter (contact, about, products, checkout) are nearly
// always one click from the home page.
//
// The candidates are the entry page's links and, after them, the addresses
// in the site's own sitemap (crawl/sitemap.ts). The sitemap adds the pages a
// home page does not link to; it does not raise the number scanned.
//
// Same-origin only. Following off-site links would scan somebody else's
// property without their consent, and bill this service for it.

import { templateGroups } from "./templateGroups.js";

export interface DiscoveredPage {
  url: string;
  // Link text that led here — used to label the page in the report when its
  // <title> turns out to be unhelpful.
  label: string;
}

// Paths that add nothing to an accessibility audit but are commonly linked:
// binaries we can't render as pages, and endpoints that would either log the
// scanner out or fire a side effect.
const SKIP_EXTENSIONS =
  /\.(pdf|zip|docx?|xlsx?|pptx?|csv|jpe?g|png|gif|webp|svg|avif|mp4|webm|mp3|wav|dmg|exe|rss|xml)$/i;
const SKIP_PATH =
  /\/(logout|signout|sign-out|log-out|cart|basket|checkout\/(complete|success)|wp-admin|admin|api)(\/|$)/i;

// Signed in, the crawl acts as the customer, and a GET link can still end
// their session or change their account (plenty of sites sign out on GET
// /logout, and some cancel or delete from a confirmation link). With cookies
// the customer gave us, following one would sign THEM out. So a signed-in
// crawl also skips anything whose address or words read as signing out,
// deleting, cancelling or unsubscribing, in the four report languages.
const SIGNED_IN_SKIP =
  /log[-_ ]?out|log[-_ ]?off|sign[-_ ]?out|sign[-_ ]?off|abmeld|ausloggen|d[ée]connex|se[-_ ]d[ée]connecter|cerrar[-_ ]sesi[oó]n|salir|delete|remove|deactivat|close[-_ ]account|cancel|unsubscribe|l[oö]schen|k[uü]ndig|supprim|r[ée]silier|eliminar|borrar|darse[-_ ]de[-_ ]baja|revoke|reset/i;

/** Pure check of one candidate link for a signed-in crawl; exported for tests. */
export function unsafeWhenSignedIn(url: URL, text: string): boolean {
  return SIGNED_IN_SKIP.test(`${url.pathname} ${url.search}`) || SIGNED_IN_SKIP.test(text);
}

/**
 * Picks up to `limit` same-origin pages from the links found on the entry
 * page, including the entry page itself as the first result.
 *
 * The order is by importance, and one page of each kind comes before a
 * second page of any: with ten places and a home page that links to thirty
 * articles, one article is scanned and the other places go to pages built
 * from other templates. Kinds are told apart by the shape of the address
 * (templateGroups.ts). When there is room for every page, all are taken.
 *
 * Pure and deterministic given the same input, so the selection can be
 * unit-tested without a browser.
 */
export function selectPagesToAudit(
  entryUrl: string,
  links: Array<{ href: string; text: string; fromSitemap?: boolean }>,
  limit: number,
  // The site's robots rules, when it has any. They apply to the pages the
  // scanner picks for itself and never to the entry page: that address was
  // typed by a person, which is a visit, and robots.txt is about crawlers.
  isAllowed?: (pathAndQuery: string) => boolean,
  // Told how many candidates the rules took out, so the audit can say so.
  onExcluded?: (url: string) => void,
  // The crawl runs signed in: skip links that sign out or change the account.
  signedIn = false,
  // The caller's own include and exclude patterns, asked once for each
  // candidate and before robots.txt, so what robots.txt took out is counted
  // among the pages the caller wanted. Never asked about the entry page.
  inScope?: (pathname: string) => boolean
): DiscoveredPage[] {
  let entry: URL;
  try {
    entry = new URL(entryUrl);
  } catch {
    return [];
  }

  const pages: DiscoveredPage[] = [{ url: normalize(entry).toString(), label: "Home page" }];
  const seen = new Set([normalize(entry).toString()]);

  // Ranked, not first-come: a nav menu's link order is arbitrary, but the
  // pages a business most needs audited are predictable — the ones where a
  // visitor makes contact, buys something, or reads terms. A blocked contact
  // form costs more than a blocked blog post.
  const ranked = [...links]
    .map((link) => ({ link, score: link.fromSitemap ? sitemapImportance(link.href) : pageImportance(link) }))
    .sort((a, b) => b.score - a.score);

  const candidates: Array<{ url: URL; normalized: string; label: string }> = [];
  for (const { link } of ranked) {
    let url: URL;
    try {
      url = new URL(link.href, entry);
    } catch {
      continue;
    }

    if (url.origin !== entry.origin) continue;
    if (!/^https?:$/.test(url.protocol)) continue;
    if (SKIP_EXTENSIONS.test(url.pathname)) continue;
    if (SKIP_PATH.test(url.pathname)) continue;
    if (signedIn && unsafeWhenSignedIn(url, link.text)) continue;

    const normalized = normalize(url).toString();
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    if (inScope && !inScope(url.pathname)) continue;

    const label = link.text.replace(/\s+/g, " ").trim().slice(0, 60);
    candidates.push({ url, normalized, label: label || url.pathname });
  }

  // The entry page is a page of its kind too, so it counts as that kind's
  // first.
  const [entryGroup, ...groups] = templateGroups([entry, ...candidates.map((c) => c.url)], isPageName);
  const taken = new Map([[entryGroup, 1]]);
  let waiting = candidates.map((candidate, i) => ({ candidate, group: groups[i] }));
  for (let round = 1; waiting.length && pages.length < limit; round++) {
    const nextRound: typeof waiting = [];
    for (const item of waiting) {
      if (pages.length >= limit) break;
      const count = taken.get(item.group) ?? 0;
      if (count >= round) {
        nextRound.push(item);
        continue;
      }
      const { url, normalized, label } = item.candidate;
      // Asked when a page's turn comes and not before: a sitemap can hold
      // two thousand addresses and only a handful are wanted.
      if (isAllowed && !isAllowed(`${url.pathname}${url.search}`)) {
        onExcluded?.(normalized);
        continue;
      }
      taken.set(item.group, count + 1);
      pages.push({ url: normalized, label });
    }
    waiting = nextRound;
  }

  return pages;
}

// Strips the fragment and any trailing slash so "/about", "/about/" and
// "/about#team" don't get scanned as three separate pages. The query string is
// kept — on plenty of sites it selects genuinely different content.
function normalize(url: URL): URL {
  const copy = new URL(url.toString());
  copy.hash = "";
  if (copy.pathname.length > 1 && copy.pathname.endsWith("/")) {
    copy.pathname = copy.pathname.replace(/\/+$/, "");
  }
  return copy;
}

// The kinds of page worth auditing first, by consequence to the business:
// somewhere a visitor transacts or makes contact, over somewhere they browse.
// "once" marks what a site has one of. Products, services and articles come
// in lists, so a name such as product-7 is an item and not a page's name.
const PAGE_KINDS: Array<[words: string, score: number, once?: "once"]> = [
  ["contact|enquir|inquir|support|help", 100, "once"],
  ["book|reserv|appointment|register|sign[- ]?up|join", 95],
  ["shop|product|store|pricing|price|plan|buy", 90],
  ["about|team|who[- ]we[- ]are", 80, "once"],
  ["service|what[- ]we[- ]do|solution", 75],
  ["accessib|terms|privacy|legal", 70, "once"],
  ["news|blog|article|event", 40],
];

// A page known only from the sitemap has no link text, so its address is all
// there is to rank it by, and an address alone misleads. Measured on two
// real sitemaps. On gov.uk, ranked like a link, the pages picked beside the
// home page were a research paper ("...supporting-research..."), an internal
// manual ("enquiry-manual") and two more, each on a keyword inside a long
// slug. On wordpress.org it was /facebook, /facebook-2 and /facebook-3, on
// the "book" in them.
//
// So a sitemap page takes a kind only where its address is itself the page's
// name: one short segment such as /contact or /about-us (or the same under a
// language code, /en/contact-us), with the keyword at the start of a word.
// Every other sitemap page ranks under any link a visitor can see on the
// entry page: in each round of the selection it comes after them, so it is
// scanned only when the kinds of page the entry page links to run out.
const SITEMAP_FILL = 5;
function sitemapImportance(href: string): number {
  let segments: string[];
  try {
    segments = new URL(href).pathname.split("/").filter(Boolean);
  } catch {
    return SITEMAP_FILL;
  }
  if (segments.length === 2 && /^[a-z]{2}(-[a-z]{2})?$/i.test(segments[0])) segments = segments.slice(1);
  if (segments.length !== 1) return SITEMAP_FILL;
  return kindNamedBy(segments[0])?.[1] ?? SITEMAP_FILL;
}

// The kind a segment names, when the segment is short enough to be a page's
// name and has the keyword at the start of a word.
function kindNamedBy(segment: string): (typeof PAGE_KINDS)[number] | undefined {
  const words = segment
    .replace(/\.[a-z0-9]+$/i, "")
    .toLowerCase()
    .split(/[-_]+/);
  if (words.length > 3) return undefined;
  const name = words.join(" ");
  return PAGE_KINDS.find(([kind]) => new RegExp(`\\b(?:${kind})`).test(name));
}

function isPageName(segment: string): boolean {
  return kindNamedBy(segment)?.[2] === "once";
}

// Higher is more worth auditing.
function pageImportance(link: { href: string; text: string }): number {
  const haystack = `${link.href} ${link.text}`.toLowerCase();
  for (const [kind, score] of PAGE_KINDS) {
    if (new RegExp(kind).test(haystack)) return score;
  }
  // Deep paths tend to be individual articles — one is a useful sample, but
  // they shouldn't crowd out the top-level pages.
  const depth = (link.href.match(/\//g) ?? []).length;
  return depth > 4 ? 10 : 50;
}
