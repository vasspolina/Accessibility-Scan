import { describe, expect, it } from "vitest";
import { chatWhen } from "../src/lib/chatWhen";

const now = new Date(2026, 10, 29, 15, 0).getTime(); // Sunday 29 Nov 2026

describe("chatWhen", () => {
  it("says Today and Yesterday", () => {
    expect(chatWhen(new Date(2026, 10, 29, 11, 3).getTime(), now, "en").day).toBe("Today");
    expect(chatWhen(new Date(2026, 10, 28, 23, 0).getTime(), now, "en").day).toBe("Yesterday");
    expect(chatWhen(new Date(2026, 10, 29, 9, 0).getTime(), now, "de").day).toBe("Heute");
  });
  it("names the weekday within the week", () => {
    expect(chatWhen(new Date(2026, 10, 26, 11, 3).getTime(), now, "en")).toEqual({ day: "Thursday", time: "11:03 AM" });
  });
  it("gives the date past a week, the year only when it differs", () => {
    expect(chatWhen(new Date(2026, 10, 2, 9, 0).getTime(), now, "en").day).toBe("November 2");
    expect(chatWhen(new Date(2025, 0, 5, 9, 0).getTime(), now, "en").day).toBe("January 5, 2025");
  });
});
