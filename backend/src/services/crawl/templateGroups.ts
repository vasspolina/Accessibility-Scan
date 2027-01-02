// Tells a site's kinds of page apart by the shape of their addresses.
//
// Ten articles are one template scanned ten times: the second one repeats
// the first one's faults, and the form, the product page and the search
// results behind other addresses are never seen. An address usually gives
// its template away (/blog/some-title, /product/1234), so the crawl puts
// addresses of one shape in one group and takes one page from each group
// before it takes a second from any (see selectPagesToAudit).
//
// A guess, and used only where a wrong one is cheap. Two templates read as
// one, or one read as two, changes which page is scanned first. No page is
// ever refused for its group.

/** A slug of this many words is a title ("how-to-bake-bread"), so the words
 *  say nothing about the template. */
const TITLE_WORDS = 4;
/** The same for a slug with few hyphens to count. Well past the length of a
 *  page's name in one long word ("barrierefreiheitserklaerung" is 27). */
const TITLE_LENGTH = 40;
/** This many different names under one parent are a list of like things
 *  (products, services, authors). Chosen, not measured, and low on purpose:
 *  grouping too much only sends a page to a later round, while grouping too
 *  little spends the audit on one template. */
const LIST_LENGTH = 4;

const LANGUAGE = /^[a-z]{2}(-[a-z]{2})?$/i;
const DATE = /^\d{4}-\d{1,2}(-\d{1,2})?$/;
const HEX_ID = /^(?=.*\d)[0-9a-f-]{8,}$/i;

/** What one path segment looks like, as a placeholder or as itself. */
function segmentShape(raw: string): string {
  let segment = raw;
  try {
    segment = decodeURIComponent(raw);
  } catch {
    // Read as written.
  }
  segment = segment.toLowerCase().replace(/\.[a-z][a-z0-9]{1,4}$/, "");
  if (/^\d+$/.test(segment)) return "{number}";
  if (DATE.test(segment)) return "{date}";
  if (HEX_ID.test(segment)) return "{id}";
  // A year or an id inside a name: annual-report-2024, em3341, chair-10482.
  if (/\d{4,}/.test(segment)) return "{id}";
  const words = segment.split(/[-_]+/).filter(Boolean);
  if (words.length >= TITLE_WORDS || segment.length >= TITLE_LENGTH) return "{title}";
  return segment;
}

function addTo(sets: Map<string, Set<string>>, key: string, value: string): void {
  const set = sets.get(key);
  if (set) set.add(value);
  else sets.set(key, new Set([value]));
}

/**
 * The group of each address, in the order given.
 *
 * `isPageName` says that a segment is a page's own name (contact, about-us),
 * and such a page is never folded into a list: /company/contact beside
 * /company/team and five more is still the contact page.
 */
export function templateGroups(urls: URL[], isPageName: (segment: string) => boolean = () => false): string[] {
  const pages = urls.map((url) => {
    const raw = url.pathname.split("/").filter(Boolean);
    // /en/contact and /de/contact are one template in two languages.
    if (raw.length && LANGUAGE.test(raw[0])) raw.shift();
    // The names in the query string and not their values: ?category=chairs
    // and ?category=tables are one listing.
    const query = [...new Set(url.searchParams.keys())].sort().join("&");
    return { raw, shape: raw.map(segmentShape), query };
  });

  // From the second segment on. The pages directly under a site's address
  // are its different kinds (/about, /pricing, /contact), however many there
  // are, so a count says nothing about them.
  const depth = pages.reduce((most, page) => Math.max(most, page.shape.length), 0);
  for (let level = 1; level < depth; level++) {
    const parentOf = (page: (typeof pages)[number]) => page.shape.slice(0, level).join("/");
    // The name as written and not its shape, or every title in a list would
    // count as one name with the pages of all of them under it.
    const nameOf = (page: (typeof pages)[number]) => `${parentOf(page)}/${page.raw[level]}`;
    // What stands under each name. A name with a list of its own is a
    // section: gov.uk has /government/people and /government/publications
    // among a dozen others, and those are different templates.
    const under = new Map<string, Set<string>>();
    for (const page of pages) {
      if (page.raw.length > level + 1) addTo(under, nameOf(page), page.raw[level + 1]);
    }
    const items = pages.filter(
      (page) =>
        page.shape.length > level &&
        !isPageName(page.raw[level]) &&
        (under.get(nameOf(page))?.size ?? 0) < LIST_LENGTH
    );
    const names = new Map<string, Set<string>>();
    for (const page of items) addTo(names, parentOf(page), page.raw[level]);
    const lists = new Set([...names].filter(([, set]) => set.size >= LIST_LENGTH).map(([parent]) => parent));
    for (const page of items) if (lists.has(parentOf(page))) page.shape[level] = "{item}";
  }

  return pages.map((page) => `/${page.shape.join("/")}${page.query ? `?${page.query}` : ""}`);
}
