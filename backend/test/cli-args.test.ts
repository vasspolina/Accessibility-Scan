import { describe, it, expect, vi } from "vitest";
import { parseArgs } from "../src/cli.js";

/**
 * The argument parser, tested for one failure mode above all others: an
 * option that quietly does nothing.
 *
 * A CI gate that silently stops gating is worse than no gate, because the
 * green build is read as evidence. Every case below is a way that used to
 * happen.
 */

const ok = (argv: string[]) => {
  const r = parseArgs(argv);
  if ("error" in r) throw new Error(`unexpected error: ${r.error}`);
  return r;
};
const err = (argv: string[]) => {
  const r = parseArgs(argv);
  return "error" in r ? r.error : null;
};

describe("a threshold never goes missing quietly", () => {
  it("refuses an option with nothing after it", () => {
    // `--baseline $FILE` with the variable unset is exactly this, and it
    // used to print "no thresholds set" and exit 0.
    expect(err(["https://x.test", "--baseline"])).toContain("--baseline needs a value");
    expect(err(["https://x.test", "--json"])).toContain("--json needs a value");
  });

  it("refuses an option swallowing the next flag as its value", () => {
    expect(err(["https://x.test", "--baseline", "--quiet"])).toContain("--baseline needs a value");
  });

  it("refuses an option given an empty string", () => {
    expect(err(["https://x.test", "--baseline", ""])).toContain("--baseline needs a value");
  });

  it("refuses --max-new without the baseline it counts against", () => {
    // On its own it was a threshold that applied to nothing.
    expect(err(["https://x.test", "--max-new", "5"])).toContain("--baseline");
    expect(ok(["https://x.test", "--max-new", "5", "--baseline", "b.json"]).maxNew).toBe(5);
  });

  it("still accepts the ordinary shapes", () => {
    expect(ok(["https://x.test"]).url).toBe("https://x.test");
    expect(ok(["https://x.test", "--min-score", "80"]).minScore).toBe(80);
    expect(ok(["https://x.test", "--fail-on", "serious"]).failOn).toBe("serious");
    expect(ok(["--quiet", "--ai", "https://x.test"]).quiet).toBe(true);
    expect(ok(["https://x.test", "--write-baseline"]).writeBaseline).toBe(true);
  });

  it("still rejects the values it always rejected", () => {
    expect(err(["https://x.test", "--min-score", "101"])).toContain("0 to 100");
    expect(err(["https://x.test", "--fail-on", "catastrophic"])).toContain("--fail-on takes one of");
    expect(err(["https://x.test", "--nonsense"])).toContain("Unknown option");
    expect(err([])).toContain("Give a URL to scan");
  });

  it("takes several addresses since the command scans more than one page", () => {
    // It used to refuse a second address. The first is still `url`, for a
    // run of one.
    const r = ok(["https://a.test", "https://b.test"]);
    expect(r.url).toBe("https://a.test");
    expect(r.urls).toEqual(["https://a.test", "https://b.test"]);
  });
});

describe("choosing a sitemap's pages", () => {
  const MAP = ["--sitemap", "https://x.test/sitemap.xml"];

  it("takes each option as often as it is given", () => {
    const r = ok([...MAP, "--include", "/shop/**", "--include", "/contact", "--exclude", "/**/print"]);
    expect([r.include, r.exclude]).toEqual([["/shop/**", "/contact"], ["/**/print"]]);
  });

  it("refuses them where they would filter nothing", () => {
    expect(err(["https://x.test", "--include", "/shop/**"])).toContain("--sitemap");
    expect(err(["https://x.test", "--exclude", "/shop/**"])).toContain("--sitemap");
  });

  it("refuses a pattern that could match nothing", () => {
    expect(err([...MAP, "--exclude", "blog/**"])).toContain("starts with /");
    expect(err([...MAP, "--exclude"])).toContain("--exclude needs a value");
  });
});

describe("signing in", () => {
  const NAMES = ["A11Y_COOKIES", "A11Y_USERNAME", "A11Y_PASSWORD"] as const;
  const withEnv = (env: Partial<Record<(typeof NAMES)[number], string>>, check: () => void) => {
    for (const name of NAMES) vi.stubEnv(name, env[name]);
    try {
      check();
    } finally {
      vi.unstubAllEnvs();
    }
  };

  it("takes the account from the environment", () => {
    withEnv({ A11Y_USERNAME: "me", A11Y_PASSWORD: "hunter2" }, () => {
      const r = ok(["https://x.test/account", "--login-url", "https://x.test/login", "--username-selector", "#user"]);
      expect(r.signIn?.auth).toEqual({ kind: "form", loginUrl: "https://x.test/login", username: "me", password: "hunter2", usernameSelector: "#user" });
    });
  });

  it("does not scan signed out when half of the sign-in is there", () => {
    withEnv({}, () => expect(err(["https://x.test", "--login-url", "https://x.test/login"])).toContain("A11Y_PASSWORD"));
    withEnv({ A11Y_COOKIES: "" }, () => expect(err(["https://x.test"])).toContain("A11Y_COOKIES is set and empty"));
  });

  it("has no option for a secret, and does not print one it is given", () => {
    withEnv({}, () => {
      for (const argv of [["--password", "hunter2"], ["--password=hunter2"], ["--cookies=sid=hunter2"], ["--token=hunter2"]]) {
        const message = err(["https://x.test", ...argv]);
        expect(message).toContain(argv[0].split("=")[0]);
        expect(message).not.toContain("hunter2");
      }
      expect(err(["https://x.test", "--password", "hunter2"])).toContain("read from the environment");
    });
  });
});
