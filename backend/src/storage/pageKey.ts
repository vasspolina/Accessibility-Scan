/**
 * Which page an address names, for comparing one scan with an earlier one.
 *
 * The same rule as the widget's historyKey (widget-business/src/lib/
 * scanHistory.ts), so "since last time" pairs the same two scans whether it
 * is answered from the browser or from here:
 *
 *   the fragment goes: it names a place on the page, not another page;
 *   a trailing slash goes: /about/ and /about are one page;
 *   the query stays: ?id=2 and ?id=3 are often two pages. A tracking
 *   parameter therefore starts a history of its own, which costs a
 *   comparison. Dropping the query would invent one between two products.
 *
 * An address that does not parse is its own key, as originOf treats it.
 */
export function pageKey(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
    return u.toString();
  } catch {
    return url;
  }
}
