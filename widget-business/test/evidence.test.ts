import { describe, expect, it } from "vitest";
import { codeParts, measuredLines, notesIn, tagOf } from "../src/lib/evidence";

describe("a finding's evidence, as the widget shows it", () => {
  it("reads the tag from the captured markup", () => {
    expect(tagOf({ elementSnippet: ' <A href="/x">Go</a>' })).toBe("a");
    expect(tagOf({ elementSnippet: "plain words" })).toBeUndefined();
    expect(tagOf({})).toBeUndefined();
  });

  it("places each note where its mark stands, in the code's order", () => {
    const notes = notesIn({
      elementSnippet: '<a href="" tabindex="3">Go</a>',
      codeNotes: [
        { mark: 'tabindex="3"', note: "second" },
        { mark: 'href=""', note: "first" },
      ],
    });
    expect(notes.map((n) => n.note)).toEqual(["first", "second"]);
    expect(codeParts('<a href="" tabindex="3">Go</a>', notes)).toEqual([
      { text: "<a " },
      { text: 'href=""', note: 1 },
      { text: " " },
      { text: 'tabindex="3"', note: 2 },
      { text: ">Go</a>" },
    ]);
  });

  it("the parts join back to the code unchanged", () => {
    const code = '<img src="/bike.jpg">';
    const notes = notesIn({ elementSnippet: code, codeNotes: [{ mark: code, note: "n" }] });
    expect(codeParts(code, notes).map((p) => p.text).join("")).toBe(code);
    expect(codeParts(code, []).map((p) => p.text).join("")).toBe(code);
  });

  it("leaves out a note whose mark is not in the code, and one that overlaps the note before", () => {
    const notes = notesIn({
      elementSnippet: '<a href="/x">Go</a>',
      codeNotes: [
        { mark: "<button>", note: "not here" },
        { mark: '<a href="/x">', note: "kept" },
        { mark: 'href="/x"', note: "inside the first" },
      ],
    });
    expect(notes.map((n) => n.note)).toEqual(["kept"]);
    expect(notesIn({ codeNotes: [{ mark: "x", note: "no code" }] })).toEqual([]);
  });

  it("does not repeat a measured line a code note already says", () => {
    const notes = notesIn({
      elementSnippet: "<span>Sale</span>",
      codeNotes: [{ mark: "Sale", note: "Contrast 2.9:1. This text needs 4.5:1." }],
    });
    const finding = { measured: ["Contrast 2.9:1. This text needs 4.5:1.", "Text colour #999 on background #fff."] };
    expect(measuredLines(finding, notes)).toEqual(["Text colour #999 on background #fff."]);
    expect(measuredLines(finding, [])).toHaveLength(2);
    expect(measuredLines({}, [])).toEqual([]);
  });
});
