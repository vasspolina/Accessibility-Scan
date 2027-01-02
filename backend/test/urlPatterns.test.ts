import { describe, it, expect } from "vitest";
import { filterUrls, pathFilter, patternError, patternsError, MAX_PATTERNS } from "../src/services/crawl/urlPatterns.js";

/**
 * The path patterns a person writes to choose a site's pages. Two things can
 * go wrong without a word: a pattern that matches nothing because it was
 * written in a richer language, and one that takes the server minutes to
 * decide. Both are pinned here.
 */

const matchesPattern = (pattern: string, path: string) => pathFilter({ include: [pattern] })(path);

describe("one pattern", () => {
  it("matches * inside one path segment", () => {
    expect(matchesPattern("/products/*", "/products/chair")).toBe(true);
    expect(matchesPattern("/products/*", "/products/chairs/oak")).toBe(false);
    expect(matchesPattern("/help/*-guide", "/help/returns-guide")).toBe(true);
    expect(matchesPattern("/help/*-guide", "/help/returns")).toBe(false);
    expect(matchesPattern("/p*t", "/pt")).toBe(true);
  });

  it("does not take a parent for one of its children", () => {
    expect(matchesPattern("/products/*", "/products")).toBe(false);
    expect(matchesPattern("/products/*", "/products/")).toBe(false);
    expect(matchesPattern("/*", "/")).toBe(false);
  });

  it("matches ** over any number of segments, none included", () => {
    for (const path of ["/blog", "/blog/", "/blog/a", "/blog/2026/12/a"]) expect(matchesPattern("/blog/**", path)).toBe(true);
    expect(matchesPattern("/blog/**", "/blogroll")).toBe(false);
    expect(matchesPattern("/**/print", "/print")).toBe(true);
    expect(matchesPattern("/**/print", "/a/b/print")).toBe(true);
    expect(matchesPattern("/**/print", "/a/print/b")).toBe(false);
    expect(matchesPattern("/a/**/b/*/c", "/a/x/b/y/b/z/c")).toBe(true);
    expect(matchesPattern("/**", "/")).toBe(true);
  });

  it("covers the whole path, not its beginning", () => {
    expect(matchesPattern("/about", "/about")).toBe(true);
    expect(matchesPattern("/about", "/about/")).toBe(true);
    expect(matchesPattern("/about", "/about/team")).toBe(false);
    expect(matchesPattern("/about", "/about-us")).toBe(false);
  });

  it("takes every other character as itself", () => {
    // Each of these means something in a regular expression.
    expect(matchesPattern("/a.b", "/axb")).toBe(false);
    expect(matchesPattern("/a+b/(c)|d$", "/a+b/(c)|d$")).toBe(true);
    expect(matchesPattern("/a+b", "/aab")).toBe(false);
  });

  it("reads an address's escapes, so a path is written as a person writes it", () => {
    expect(matchesPattern("/über-uns", "/%C3%BCber-uns")).toBe(true);
    expect(matchesPattern("/%C3%BCber-uns", "/%c3%bcber-uns")).toBe(true);
    // An escaped slash is part of a segment.
    expect(matchesPattern("/a/b", "/a%2Fb")).toBe(false);
    expect(matchesPattern("/a/*", "/a/%E0%A4%A")).toBe(true);
  });

  it("puts each piece between stars after the one before it, and keeps the last at the end", () => {
    expect(matchesPattern("/a*b*c", "/abbc")).toBe(true);
    expect(matchesPattern("/a*b*c", "/acb")).toBe(false);
    expect(matchesPattern("/*ab*ab", "/xab")).toBe(false);
    expect(matchesPattern("/ab*ba", "/aba")).toBe(false);
  });

  it("decides patterns built to be slow in the time a request can spare", () => {
    // 2,000 addresses is what an audit reads out of a sitemap, and the
    // caller names the site as well as the patterns.
    const slow = (pattern: string, path: string) => {
      expect(patternError(pattern)).toBeNull();
      const list = Array(MAX_PATTERNS).fill(pattern);
      const began = Date.now();
      const passes = pathFilter({ exclude: list, include: list });
      let passed = 0;
      for (let i = 0; i < 2000; i++) if (passes(path)) passed += 1;
      expect(passed).toBe(0);
      return Date.now() - began;
    };
    expect(slow(`/${"a*".repeat(95)}b`, `/${"a".repeat(2000)}`)).toBeLessThan(5000);
    expect(slow(`/*${"a".repeat(190)}b`, `/${"a".repeat(2000)}`)).toBeLessThan(5000);
    expect(slow(`/**${"/a".repeat(25)}/b`, "/a".repeat(50))).toBeLessThan(5000);
    expect(slow(`/**${"/*a*a*a".repeat(23)}/b`, `/${"a".repeat(39)}`.repeat(50))).toBeLessThan(5000);
  }, 30_000);
});

describe("patternError", () => {
  it("accepts the two wildcards", () => {
    for (const ok of ["/", "/products/**", "/**/print", "/help/*-guide", "/*/about"]) expect(patternError(ok)).toBeNull();
  });

  it("refuses what would match nothing, and says why", () => {
    expect(patternError("products/**")).toContain("starts with /");
    expect(patternError("https://example.com/products")).toContain("starts with /");
    expect(patternError("")).toContain("starts with /");
    expect(patternError("/blog**")).toContain("** alone between slashes");
    expect(patternError("/***")).toContain("** alone between slashes");
    for (const richer of ["/{a,b}", "/[ab]", "/shop?page=*", "/a#b"]) expect(patternError(richer)).toContain("Only * and **");
    expect(patternError(`/${"a".repeat(200)}`)).toContain("longer than 200");
  });

  it("checks both lists and their length", () => {
    expect(patternsError({ include: ["/a"], exclude: ["b"] })).toContain('"b"');
    expect(patternsError({ include: Array(MAX_PATTERNS + 1).fill("/a") })).toContain(`At most ${MAX_PATTERNS}`);
    expect(patternsError({})).toBeNull();
  });
});

describe("a set of patterns", () => {
  it("lets every page through when there are none", () => {
    expect(pathFilter({})("/a")).toBe(true);
    expect(pathFilter({ include: [], exclude: [] })("/a")).toBe(true);
  });

  it("needs one include, and no exclude", () => {
    const passes = pathFilter({ include: ["/shop/**", "/contact"], exclude: ["/shop/**/print"] });
    expect(passes("/shop/chair")).toBe(true);
    expect(passes("/contact")).toBe(true);
    expect(passes("/blog")).toBe(false);
    expect(passes("/shop/chair/print")).toBe(false);
  });

  it("picks no address too deep or too long to be a page", () => {
    const passes = pathFilter({ exclude: ["/blog"] });
    expect(passes("/a".repeat(50))).toBe(true);
    expect(passes("/a".repeat(51))).toBe(false);
    expect(passes(`/${"a".repeat(2048)}`)).toBe(false);
  });

  it("reads the path out of an address and leaves its query string alone", () => {
    const urls = ["https://a.test/shop?page=/blog", "https://a.test/blog?x=1", "not an address"];
    // The last is kept for the caller to refuse by name.
    expect(filterUrls(urls, { exclude: ["/blog"] })).toEqual([urls[0], urls[2]]);
  });
});
