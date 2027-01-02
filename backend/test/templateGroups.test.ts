import { describe, it, expect } from "vitest";
import { templateGroups } from "../src/services/crawl/templateGroups.js";
import { selectPagesToAudit } from "../src/services/crawl/discoverPages.js";
import { parseRobotsTxt } from "../src/services/crawl/sitemap.js";

const groups = (...paths: string[]) => templateGroups(paths.map((p) => new URL(p, "https://a.test")));
const same = (...paths: string[]) => new Set(groups(...paths)).size === 1;

describe("templateGroups", () => {
  it("puts numbers, dates, ids and long titles in one place each", () => {
    expect(same("/product/1", "/product/20431")).toBe(true);
    expect(same("/2026/12/24/a-first-post-of-ours", "/2025/01/02/the-second-post-of-ours")).toBe(true);
    expect(same("/archive/2026-12-24", "/archive/2026-11")).toBe(true);
    expect(same("/o/3f2b8c1e-0d4a-4b7e-9c55-1a2b3c4d5e6f", "/o/77aa01bc99ff")).toBe(true);
    expect(same("/how-to-bake-good-bread", "/why-we-moved-our-shop")).toBe(true);
    expect(same("/manual/em3341", "/manual/em20010")).toBe(true);
    expect(same("/a/report-2025.html", "/a/report-2026.html")).toBe(true);
  });

  it("keeps a site's top pages apart, however many there are", () => {
    const top = ["/", "/about", "/contact", "/pricing", "/blog", "/careers", "/faq", "/terms"];
    expect(new Set(groups(...top)).size).toBe(top.length);
  });

  it("reads four names under one parent as a list, and three as pages", () => {
    expect(same("/shop/chair", "/shop/table", "/shop/lamp", "/shop/sofa")).toBe(true);
    expect(new Set(groups("/shop/chair", "/shop/table", "/shop/lamp")).size).toBe(3);
  });

  it("reads a list as one whatever its names look like", () => {
    // Under gov.uk's /government/publications, measured, there are titles,
    // names with a year in them and names of three words.
    expect(same("/p/new-hall-prison-action-plan", "/p/information-march-2015", "/p/officer-recruitment", "/p/102")).toBe(true);
    // The same list when each entry has a page or two of its own.
    const g = groups(..."abcdef".split("").flatMap((n) => [`/p/a-title-of-some-length-${n}`, `/p/a-title-of-some-length-${n}/annex`]), "/p/short");
    expect(new Set(g)).toEqual(new Set(["/p/{item}", "/p/{item}/annex"]));
  });

  it("follows a list down to the pages under each of its items", () => {
    const g = groups("/shop/chair/reviews", "/shop/table/reviews", "/shop/lamp/reviews", "/shop/sofa/reviews", "/shop/chair");
    expect(new Set(g.slice(0, 4)).size).toBe(1);
    expect(g[4]).not.toBe(g[0]);
  });

  it("keeps sections apart when each has a list of its own", () => {
    // gov.uk's sitemap, measured: people and publications are two templates
    // under one parent with more than four names in it.
    const sections = ["people", "publications", "news", "organisations", "statistics"];
    const g = groups(...sections.flatMap((s) => ["a", "b", "c", "d"].map((n) => `/government/${s}/${n}`)));
    expect(new Set(g).size).toBe(sections.length);
  });

  it("does not fold a page with its own name into a list", () => {
    const urls = ["/company/history", "/company/press", "/company/offices", "/company/jobs", "/company/contact"].map(
      (p) => new URL(p, "https://a.test")
    );
    const g = templateGroups(urls, (segment) => segment === "contact");
    expect(new Set(g.slice(0, 4)).size).toBe(1);
    expect(g[4]).toBe("/company/contact");
  });

  it("reads one page in two languages as one template", () => {
    expect(same("/en/contact", "/de/contact", "/pt-br/contact", "/contact")).toBe(true);
  });

  it("groups a listing by the names in its query string, not their values", () => {
    expect(same("/shop?category=chairs", "/shop?category=tables")).toBe(true);
    expect(same("/shop", "/shop?category=tables")).toBe(false);
    expect(same("/shop?a=1&b=2", "/shop?b=3&a=4")).toBe(true);
  });
});

describe("selectPagesToAudit, with more pages than places", () => {
  const ENTRY = "https://example.com/";
  const link = (href: string, text = "") => ({ href, text });
  const mapped = (href: string) => ({ href: `https://example.com${href}`, text: "", fromSitemap: true });
  const paths = (pages: Array<{ url: string }>) => pages.map((p) => new URL(p.url).pathname);
  const articles = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta"].map((n) => link(`/news/${n}`, n));

  it("takes one article and then other kinds of page, not ten articles", () => {
    const pages = selectPagesToAudit(ENTRY, [...articles, mapped("/search"), mapped("/tools/map"), mapped("/shop/chair")], 5);
    expect(paths(pages)).toEqual(["/", "/news/alpha", "/search", "/tools/map", "/shop/chair"]);
  });

  it("keeps the order by importance inside the first round, then starts a second", () => {
    const pages = selectPagesToAudit(ENTRY, [...articles, link("/about", "About"), link("/contact", "Contact")], 6);
    expect(paths(pages)).toEqual(["/", "/contact", "/about", "/news/alpha", "/news/beta", "/news/gamma"]);
  });

  it("takes every page when there is room for all of them", () => {
    const pages = selectPagesToAudit(ENTRY, [...articles, link("/about", "About")], 20);
    expect(pages).toHaveLength(10);
  });

  it("counts the entry page as the first of its kind", () => {
    const pages = selectPagesToAudit("https://example.com/news/start", [...articles, mapped("/search")], 3);
    expect(paths(pages)).toEqual(["/news/start", "/search", "/news/alpha"]);
  });

  it("goes to the next page of a kind when robots.txt refuses the first", () => {
    const rules = parseRobotsTxt("User-agent: *\nDisallow: /news/alpha\n");
    const excluded: string[] = [];
    const pages = selectPagesToAudit(ENTRY, [...articles, mapped("/search")], 3, (p) => rules.isAllowed(p), (u) => excluded.push(u));
    expect(paths(pages)).toEqual(["/", "/news/beta", "/search"]);
    expect(excluded).toEqual(["https://example.com/news/alpha"]);
  });

  it("keeps a contact page that stands in a list of like names", () => {
    const company = ["history", "press", "offices", "jobs", "contact"].map((n) => link(`/company/${n}`, n));
    const pages = selectPagesToAudit(ENTRY, [...company, mapped("/search")], 4);
    expect(paths(pages)).toEqual(["/", "/company/contact", "/company/history", "/search"]);
  });

  it("asks the caller's patterns once for each page and never for the entry", () => {
    const asked: string[] = [];
    const pages = selectPagesToAudit(ENTRY, [...articles, link("/news/alpha#top", "again"), link("/about", "About")], 3, undefined, undefined, false, (path) => {
      asked.push(path);
      return path.startsWith("/news/");
    });
    expect(paths(pages)).toEqual(["/", "/news/alpha", "/news/beta"]);
    expect(asked).toHaveLength(9);
    expect(asked).not.toContain("/");
  });

  it("leaves only the entry page when the patterns pass nothing", () => {
    expect(selectPagesToAudit(ENTRY, articles, 5, undefined, undefined, false, () => false)).toEqual([
      { url: "https://example.com/", label: "Home page" },
    ]);
  });
});
