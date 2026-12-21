import { describe, expect, it } from "vitest";
import { buildSourcesBox, creditText, sourcesBoxNames, type CreditRow, type SourcesBoxLine, type SourcesBoxShow } from "./sources-box";

// Invented sources and people; the rules come from the plan log of 2026-12-21 and item 200.

let nextId = 1;
const base = (over: Partial<CreditRow>): CreditRow => ({
  id: nextId++,
  aspect: null,
  sourceId: null,
  sourcePublic: false,
  sourceKind: null,
  sourceTitle: null,
  siteName: null,
  sourceUrl: null,
  authorName: null,
  authorSlug: null,
  place: null,
  recordingId: null,
  recordingPublic: false,
  recordingType: null,
  contributorId: null,
  contributorName: null,
  contributorSlug: null,
  ...over,
});

/** A citation of a public source. */
const cite = (sourceId: number, title: string, aspect: string | null, over: Partial<CreditRow> = {}) =>
  base({ sourceId, sourcePublic: true, sourceTitle: title, aspect, ...over });
/** A person's own citation: they told us the fact. */
const told = (personId: number, name: string, aspect: string | null, slug: string | null = null) =>
  base({ contributorId: personId, contributorName: name, contributorSlug: slug, aspect });

const SHOW: SourcesBoxShow = { hasTime: false, hasSetlist: true, circulating: [] };

/** Each line as "Label: credit · credit". */
function text(lines: SourcesBoxLine[]): string[] {
  return lines.map((line) => `${line.label ? `${line.label}: ` : ""}${line.credits.map(creditText).join(" · ")}`);
}

describe("buildSourcesBox", () => {
  it("one source for everything: one line, no label", () => {
    expect(text(buildSourcesBox([cite(1, "Test Base", null)], SHOW))).toEqual(["Test Base"]);
  });

  it("no source: no box", () => {
    expect(buildSourcesBox([], SHOW)).toEqual([]);
    // A private source that is not a GDSets page, and a private person, say nothing.
    expect(buildSourcesBox([base({ sourceId: 9, aspect: null }), base({ contributorId: 4, aspect: "SHOW_DATE" })], SHOW)).toEqual([]);
  });

  it("Show stays one line when one source covers the date and the venue; a pass that gives the date is not listed", () => {
    const rows = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE"), cite(2, "Test Pass", "SHOW_DATE")];
    // Cited fact by fact, the poster keeps its label: only a source of the whole show has none.
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Show: Test Poster"]);
    // With a setlist from a recording, the lines keep their labels.
    expect(text(buildSourcesBox(rows, { ...SHOW, circulating: ["AUD"] }))).toEqual(["Show: Test Poster", "Setlist: Audience recording"]);
  });

  it("Show splits into Date and Venue only when no one source covers both", () => {
    const rows = [cite(1, "Test Ticket", "SHOW_DATE"), cite(2, "Test List", "SHOW_PLACE")];
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Date: Test Ticket", "Venue: Test List"]);
  });

  it("a venue that only another source gives has its own line", () => {
    const rows = [cite(1, "Test Ticket", "SHOW_DATE"), cite(1, "Test Ticket", "SHOW_TIME"), cite(2, "Test Paper", "SHOW_PLACE")];
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false, hasTime: true }))).toEqual(["Date: Test Ticket", "Venue: Test Paper", "Time: Test Ticket"]);
  });

  it("a time from another source has its own line, only when the show has a time", () => {
    const rows = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE"), cite(2, "Test Ad", "SHOW_TIME")];
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false, hasTime: true }))).toEqual(["Show: Test Poster", "Time: Test Ad"]);
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Show: Test Poster"]);
    // A Show source that gives the time too keeps one line.
    expect(text(buildSourcesBox([cite(1, "Test Poster", null), cite(2, "Test Ad", "SHOW_TIME")], { ...SHOW, hasSetlist: false, hasTime: true }))).toEqual(["Test Poster"]);
  });

  it("names a person on the line of the fact they gave, even when another source covers it; the name links only to a page", () => {
    const rows = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE"), told(5, "Jane Teller", "SHOW_DATE"), told(6, "Sam Fixer", "SHOW_SETLIST", "sam-fixer")];
    const lines = buildSourcesBox(rows, { ...SHOW, circulating: ["SBD"] });
    expect(text(lines)).toEqual(["Show: Test Poster · From Jane Teller", "Setlist: Soundboard recording · From Sam Fixer"]);
    const parts = lines.flatMap((line) => line.credits.flatMap((credit) => credit.parts));
    expect(parts.find((part) => part.text === "Jane Teller")?.href).toBeNull();
    expect(parts.find((part) => part.text === "Sam Fixer")?.href).toBe("/people/sam-fixer");
  });

  it("names the person who sent a source with it (a secondhand report)", () => {
    const rows = [cite(3, "Test Magazine", null, { contributorId: 7, contributorName: "Bill Relay" })];
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Test Magazine, via Bill Relay"]);
    // A private person is not named: the source alone stays.
    expect(text(buildSourcesBox([cite(3, "Test Magazine", null, { contributorId: 7 })], { ...SHOW, hasSetlist: false }))).toEqual(["Test Magazine"]);
  });

  it("a person on one citation of a source does not split the source: they are named on the line of their fact", () => {
    const jane = { contributorId: 5, contributorName: "Jane Teller" };
    const rows = [cite(1, "Test Poster", "SHOW_DATE", jane), cite(1, "Test Poster", "SHOW_PLACE"), cite(1, "Test Poster", "SHOW_SETLIST")];
    expect(text(buildSourcesBox(rows, SHOW))).toEqual(["Show: Test Poster, via Jane Teller", "Setlist: Test Poster"]);
    // A second source that gives only the date is listed for the person who sent it.
    const pass = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE"), cite(2, "Test Pass", "SHOW_DATE", jane)];
    expect(text(buildSourcesBox(pass, { ...SHOW, hasSetlist: false }))).toEqual(["Show: Test Poster · Test Pass, via Jane Teller"]);
  });

  it("lists a review on the Review line", () => {
    const rows = [cite(1, "Test Base", null), cite(4, "Test Examiner", "SHOW_STATUS", { sourceKind: "review" })];
    expect(text(buildSourcesBox(rows, SHOW))).toEqual(["Show: Test Base", "Setlist: Test Base", "Review: Test Examiner"]);
  });

  it("names a blog post by the blog and its author, and links to the post", () => {
    const post = "https://example.org/2020/01/a-post";
    const rows = [cite(8, "A Post About The Show", null, { sourceKind: "blog post", siteName: "Test Blog", authorName: "Corey Writer", place: post })];
    const lines = buildSourcesBox(rows, { ...SHOW, hasSetlist: false });
    expect(text(lines)).toEqual(["Test Blog (Corey Writer)"]);
    expect(lines[0].credits[0].parts[0]).toEqual({ text: "Test Blog", href: post });
  });

  it("knows a blog post by its address when its kind is only a website, and takes the blog's name from the end of the title", () => {
    const post = "https://testblog.blogspot.com/2020/01/a-post.html";
    const website = { sourceKind: "website", authorName: "Corey Writer", sourceUrl: post };
    const lines = buildSourcesBox([cite(8, "A Post (Part One) (Test Blog)", null, website)], { ...SHOW, hasSetlist: false });
    expect(text(lines)).toEqual(["Test Blog (Corey Writer)"]);
    expect(lines[0].credits[0].parts[0].href).toBe(post);
    // Another website keeps its title, whatever ends it.
    expect(text(buildSourcesBox([cite(9, "Test Base (testbase.example)", null, { ...website, sourceUrl: "https://testbase.example/" })], { ...SHOW, hasSetlist: false }))).toEqual(["Test Base (testbase.example)"]);
  });

  it("a circulating recording is the setlist's source with no citation; a setlist citation names the source when it came from elsewhere", () => {
    const show = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE")];
    expect(text(buildSourcesBox(show, { ...SHOW, circulating: ["AUD", "AUD", null] }))).toEqual(["Show: Test Poster", "Setlist: Audience recording · Recording"]);
    const elsewhere = [...show, cite(2, "Test Tape List", "SHOW_SETLIST")];
    expect(text(buildSourcesBox(elsewhere, { ...SHOW, circulating: ["AUD"] }))).toEqual(["Show: Test Poster", "Setlist: Test Tape List"]);
    // A whole-show source gave the setlist too.
    expect(text(buildSourcesBox([cite(1, "Test Base", null)], { ...SHOW, circulating: ["AUD"] }))).toEqual(["Test Base"]);
  });

  it("credits a GDSets image by its kind and page, once a line, and no other private source", () => {
    const page = "https://www.gdsets.com/1980-01-01.htm";
    const image = (kind: string, aspect: string) => base({ sourceId: kind === "poster" ? 20 : 21, sourceKind: kind, place: page, aspect });
    const rows = [
      image("poster", "SHOW_DATE"),
      image("poster", "SHOW_PLACE"),
      image("ticket", "SHOW_DATE"),
      // The public citation of the GDSets source itself, from before the clean-up.
      cite(30, "GDSets", "SHOW_DATE", { place: page }),
      cite(30, "GDSets", "SHOW_PLACE", { place: page }),
      // A private source on another site gives nothing.
      base({ sourceId: 22, sourceKind: "poster", place: "https://example.org/x", aspect: "SHOW_DATE" }),
    ];
    // The ticket gives only the date, which the poster gives too: it is extra evidence, not listed.
    const lines = buildSourcesBox(rows, { ...SHOW, hasSetlist: false });
    expect(text(lines)).toEqual(["Show: Poster on GDSets"]);
    expect(lines[0].credits[0].parts[0].href).toBe(page);
    // Images that give the same facts share one credit, as they share the page.
    const both = [image("ticket", "SHOW_DATE"), image("ticket", "SHOW_PLACE"), image("poster", "SHOW_DATE"), image("poster", "SHOW_PLACE")];
    expect(text(buildSourcesBox(both, { ...SHOW, hasSetlist: false }))).toEqual(["Show: Poster and ticket on GDSets"]);
    // One image for each fact: none covers both, so the line splits.
    const each = [image("ticket", "SHOW_DATE"), image("poster", "SHOW_PLACE")];
    expect(text(buildSourcesBox(each, { ...SHOW, hasSetlist: false }))).toEqual(["Date: Ticket on GDSets", "Venue: Poster on GDSets"]);
  });

  it("gives no credit for a private place that is not a GDSets address and nothing else", () => {
    for (const place of ["https://www.gdsets.com/a.htm and a private remark", "http://www.gdsets.com/a.htm", "https://www.gdsets.com.example.org/a", "https://gdsets.com@example.org/a", "GDSets, page 4"]) {
      expect(buildSourcesBox([base({ sourceId: 20, sourceKind: "poster", place })], { ...SHOW, hasSetlist: false }), place).toEqual([]);
    }
  });

  it("gives the JSON-LD the words of each credit once", () => {
    const rows = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE"), told(5, "Jane Teller", null)];
    expect(sourcesBoxNames(buildSourcesBox(rows, SHOW))).toEqual(["Test Poster", "From Jane Teller"]);
  });
});
