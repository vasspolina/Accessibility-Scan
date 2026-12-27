// Which of a site's pages an audit may pick, as path patterns a person writes.
//
// The language has two wildcards and nothing else:
//
//   *    any run of characters inside one path segment: /products/*,
//        /help/*-guide
//   **   any number of whole segments, none included: /blog/** is /blog and
//        everything under it, /**/print is every page named print
//
// A pattern covers the whole path, starts with a slash, and is compared with
// upper and lower case kept apart, as a path is. The query string is not
// looked at.
//
// No regular expression is built from what the person wrote: "/*a*a*a*a*b"
// as one takes minutes over a path of a hundred letters. Both matchers below
// place each piece of a pattern at the first spot it fits and never take one
// back, so their worst case is a pattern's length times a path's.

export interface UrlPatterns {
  /** Only pages matching one of these. Empty or absent means every page. */
  include?: string[];
  /** Never pages matching one of these. Exclude wins over include. */
  exclude?: string[];
}

// Both limits are chosen, not measured: more patterns than this is a list of
// pages, and a list of pages has its own option.
export const MAX_PATTERNS = 20;
export const MAX_PATTERN_LENGTH = 200;
// The longest path that is matched. 2,048 characters is the most the sitemap
// protocol allows an address. Fifty segments is chosen: an address that deep
// is a calendar or a filter linking to itself without end. With both, the
// slowest 40 patterns and 2,000 addresses tried took 1.4 seconds on a laptop
// (25 Dec 2026). At a hundred segments they took 3.8, and the server answers
// nobody else meanwhile.
const MAX_PATH_LENGTH = 2048;
const MAX_PATH_SEGMENTS = 50;

/**
 * Why a pattern cannot be used, or null when it can.
 *
 * A pattern written in a richer language than this one (a class, a brace
 * list, a whole address) would match nothing. As an exclude that is silent:
 * the pages it was meant to keep out are scanned. So it is refused by name.
 */
export function patternError(pattern: string): string | null {
  const quoted = `"${pattern.slice(0, 80)}"`;
  if (!pattern.startsWith("/")) return `The pattern ${quoted} must be a path that starts with /, such as /products/**.`;
  if (pattern.length > MAX_PATTERN_LENGTH) return `The pattern ${quoted} is longer than ${MAX_PATTERN_LENGTH} characters.`;
  if (/[?#[\]{}]/.test(pattern)) {
    return `The pattern ${quoted} has a character patterns do not use. Only * and ** are wildcards, and the query string is not matched.`;
  }
  if (pattern.split("/").some((segment) => segment.includes("**") && segment !== "**")) {
    return `The pattern ${quoted} must have ** alone between slashes, as in /blog/**.`;
  }
  return null;
}

/** The first problem in a set of patterns, or null. */
export function patternsError(patterns: UrlPatterns): string | null {
  for (const list of [patterns.include, patterns.exclude]) {
    if (!list) continue;
    if (list.length > MAX_PATTERNS) return `At most ${MAX_PATTERNS} patterns can be given.`;
    for (const pattern of list) {
      const problem = patternError(pattern);
      if (problem) return problem;
    }
  }
  return null;
}

export function hasPatterns(patterns: UrlPatterns): boolean {
  return Boolean(patterns.include?.length || patterns.exclude?.length);
}

/** One segment of a pattern, taken apart once. "**" is null: any run of
 *  whole segments. A segment with no star is its one piece. */
type PatternSegment = { pieces: string[] } | null;

function compile(pattern: string): PatternSegment[] {
  return segmentsOf(pattern).map((segment) => (segment === "**" ? null : { pieces: segment.split("*") }));
}

/** Whether a segment fits a pattern segment, where * is any run of
 *  characters. The first and last pieces are held to the ends, and each one
 *  between goes at the first place it is found: a later place could only
 *  leave less room for the rest. */
function segmentMatches(pieces: string[], segment: string): boolean {
  if (pieces.length === 1) return pieces[0] === segment;
  const first = pieces[0];
  const last = pieces[pieces.length - 1];
  const end = segment.length - last.length;
  let from = first.length;
  if (from > end || !segment.startsWith(first) || !segment.endsWith(last)) return false;
  for (let i = 1; i < pieces.length - 1; i++) {
    const at = segment.indexOf(pieces[i], from);
    if (at === -1 || at + pieces[i].length > end) return false;
    from = at + pieces[i].length;
  }
  return true;
}

/** The same one level up: segments against segments, where ** is any run of
 *  them. On a mismatch it goes back to the last ** only and lets that take
 *  one segment more. */
function segmentsMatch(pattern: PatternSegment[], path: string[]): boolean {
  let p = 0;
  let i = 0;
  let runAt = -1;
  let runTook = 0;
  while (i < path.length) {
    const next = p < pattern.length ? pattern[p] : undefined;
    if (next === null) {
      runAt = p;
      runTook = i;
      p += 1;
    } else if (next && segmentMatches(next.pieces, path[i])) {
      p += 1;
      i += 1;
    } else if (runAt !== -1) {
      runTook += 1;
      i = runTook;
      p = runAt + 1;
    } else {
      return false;
    }
  }
  while (p < pattern.length && pattern[p] === null) p += 1;
  return p === pattern.length;
}

/** A path's segments with their escapes read, so "/über-uns" as a person
 *  writes it matches "/%C3%BCber-uns" as an address carries it. Split before
 *  reading: an escaped slash is part of a segment, not a break between two.
 *  Empty segments go, so /about and /about/ are one page here as they are in
 *  the crawl. */
function segmentsOf(path: string): string[] {
  return path
    .split("/")
    .filter(Boolean)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });
}

/**
 * The patterns as a question to ask of each path: may this page be picked?
 * It may when it is in one of the includes, if there are any, and in none of
 * the excludes. A path past the limits above may not, since which of the two
 * it is in was never looked at.
 */
export function pathFilter(patterns: UrlPatterns): (path: string) => boolean {
  if (!hasPatterns(patterns)) return () => true;
  const include = (patterns.include ?? []).map(compile);
  const exclude = (patterns.exclude ?? []).map(compile);
  return (path) => {
    if (path.length > MAX_PATH_LENGTH) return false;
    const segments = segmentsOf(path);
    if (segments.length > MAX_PATH_SEGMENTS) return false;
    const matches = (pattern: PatternSegment[]) => segmentsMatch(pattern, segments);
    if (exclude.some(matches)) return false;
    return !include.length || include.some(matches);
  };
}

/** The addresses the patterns let through, in their order. One that cannot
 *  be read is left for the caller to refuse by name, not dropped here in
 *  silence. */
export function filterUrls(urls: string[], patterns: UrlPatterns): string[] {
  const passes = pathFilter(patterns);
  return urls.filter((url) => !URL.canParse(url) || passes(new URL(url).pathname));
}
