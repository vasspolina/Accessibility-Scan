import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CHROME_KEYS } from "../src/lib/strings";
import { STEP_CHECKS } from "../src/components/ScanChat";
import { STRINGS_DE } from "../src/lib/strings.de";
import { STRINGS_ES } from "../src/lib/strings.es";
import { STRINGS_FR } from "../src/lib/strings.fr";

/**
 * The names of the checks a scan can fail to finish.
 *
 * The backend sends them in English and the report prints them, so a name
 * with no string here is an English phrase in a German report. The list is
 * read from the backend's own file: a copy kept here is what let two names
 * reach the report without one.
 */
const source = fs.readFileSync(path.resolve(__dirname, "../../backend/src/services/render/incompleteChecks.ts"), "utf8");
const list = /INCOMPLETE_CHECKS = \[([\s\S]*?)\] as const/.exec(source)?.[1] ?? "";
const NAMES = [...list.matchAll(/^\s*"([^"]+)",?/gm)].map((m) => m[1]);

describe("the names of unfinished checks", () => {
  it("are read from the backend's list", () => {
    // An empty list would pass everything below.
    expect(NAMES.length).toBeGreaterThan(10);
    expect(NAMES).toContain("keyboard navigation");
  });

  it.each(NAMES)("has a string in each language: %s", (name) => {
    expect(CHROME_KEYS as readonly string[]).toContain(name);
    for (const [lang, strings] of Object.entries({ de: STRINGS_DE, es: STRINGS_ES, fr: STRINGS_FR })) {
      expect((strings as Record<string, string>)[name], `${name} in ${lang}`).toBeTruthy();
    }
  });

  it("are spelt the same under the scan's steps", () => {
    for (const name of Object.values(STEP_CHECKS).flat()) expect(NAMES).toContain(name);
  });
});
