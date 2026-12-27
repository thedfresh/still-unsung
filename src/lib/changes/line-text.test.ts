import { describe, expect, it } from "vitest";
import { changeDetailText, changeLineText, MAX_SHOWS_ON_LINE, pageNoteText, shareChars, type ChangeLine } from "./line-text";

const line: ChangeLine = { id: 7, state: "applied", counts: "Changed 1 show.", who: "agent@example.test", evidence: "own knowledge", at: new Date("2026-12-21T03:17:00Z"), undoes: null };

describe("changeLineText", () => {
  it("says whether an applied change is listed, and names its shows", () => {
    expect(changeLineText({ ...line, listed: true, shows: ["Show A", "Show B"] })).toBe(
      "Change 7 (applied, 2026-12-21 03:17 UTC, by agent@example.test): Changed 1 show. Evidence: own knowledge. Listed in recent changes: yes. Shows: Show A; Show B.",
    );
    expect(changeLineText({ ...line, listed: false, shows: [] })).toMatch(/Listed in recent changes: no\.$/);
  });

  it("names the first shows and counts the rest", () => {
    const shows = Array.from({ length: MAX_SHOWS_ON_LINE + 130 }, (_, index) => `Show ${index + 1}`);
    const text = changeLineText({ ...line, listed: true, shows });
    expect(text).toContain(`Show ${MAX_SHOWS_ON_LINE}; and 130 more.`);
    expect(text).not.toContain(`Show ${MAX_SHOWS_ON_LINE + 1};`);
  });

  it("gives a pending preview no listed mark and no shows", () => {
    expect(changeLineText({ ...line, state: "pending" })).toMatch(/Evidence: own knowledge\.$/);
  });
});

describe("changeDetailText", () => {
  it("puts the readout under the line", () => {
    expect(changeDetailText(line, "Changed 1 show.\nShow A", 100)).toBe(`${changeLineText(line)}\nChanged 1 show.\nShow A`);
  });

  it("cuts a long readout at the end of a line, with a note that counts what is missing", () => {
    const readout = ["first line", "second line", "third line that runs past the cut"].join("\n");
    const cut = changeDetailText(line, readout, 30);
    expect(cut).toBe(`${changeLineText(line)}\nfirst line\nsecond line\n(Cut here: ${readout.length - 22} more characters. The admin Changes page has the whole readout.)`);
    // One line longer than the room: only the note.
    expect(changeDetailText(line, "x".repeat(150), 100)).toBe(`${changeLineText(line)}\n(Cut here: 150 more characters. The admin Changes page has the whole readout.)`);
  });
});

describe("shareChars", () => {
  it("gives a short readout what it needs and shares the rest among the long ones", () => {
    expect(shareChars([600, 700, 54_000], 40_000)).toEqual([600, 700, 38_700]);
    expect(shareChars([50_000, 100, 50_000], 40_000)).toEqual([19_950, 100, 19_950]);
    expect(shareChars([10, 20], 40_000)).toEqual([10, 20]);
    expect(shareChars([], 40_000)).toEqual([]);
  });
});

describe("pageNoteText", () => {
  it("gives the pages and the whole count, and the next page while there is one", () => {
    expect(pageNoteText(1, 7, 331)).toBe('Page 1 of 7: 331 changes in all. Give "page": 2 for the next ones.');
    expect(pageNoteText(7, 7, 331)).toBe("Page 7 of 7: 331 changes in all.");
  });
});
