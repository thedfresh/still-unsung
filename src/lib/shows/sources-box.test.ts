import { describe, expect, it } from "vitest";
import { buildSourcesBox, creditText, sourcesBoxAddresses, sourcesBoxNames, type CreditRow, type SourcesBoxLine, type SourcesBoxShow, type ViaSource } from "./sources-box";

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
  recordingLinked: false,
  tape: false,
  contributorId: null,
  contributorName: null,
  contributorSlug: null,
  via: null,
  ...over,
});

/** A public source that led us to the cited one (item 201). */
const via = (id: number, title: string, over: Partial<ViaSource> = {}): ViaSource => ({ id, kind: null, title, siteName: null, url: null, authorName: null, authorSlug: null, ...over });

/** A citation of a public source. */
const cite = (sourceId: number, title: string, aspect: string | null, over: Partial<CreditRow> = {}) =>
  base({ sourceId, sourcePublic: true, sourceTitle: title, aspect, ...over });
/** A person's own citation: they told us the fact. */
const told = (personId: number, name: string, aspect: string | null, slug: string | null = null) =>
  base({ contributorId: personId, contributorName: name, contributorSlug: slug, aspect });

const SHOW: SourcesBoxShow = { hasTime: false, hasSetlist: true, recordings: [] };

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
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Date/Venue: Test Poster"]);
    // With a setlist from a recording, the lines keep their labels.
    expect(text(buildSourcesBox(rows, { ...SHOW, recordings: [true] }))).toEqual(["Date/Venue: Test Poster", "Setlist: Circulating recording"]);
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
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false, hasTime: true }))).toEqual(["Date/Venue: Test Poster", "Time: Test Ad"]);
    expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Date/Venue: Test Poster"]);
    // A Show source that gives the time too keeps one line.
    expect(text(buildSourcesBox([cite(1, "Test Poster", null), cite(2, "Test Ad", "SHOW_TIME")], { ...SHOW, hasSetlist: false, hasTime: true }))).toEqual(["Test Poster"]);
  });

  it("names a person on the line of the fact they gave, even when another source covers it; the name links only to a page", () => {
    const rows = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE"), told(5, "Jane Teller", "SHOW_DATE"), told(6, "Sam Fixer", "SHOW_SETLIST", "sam-fixer")];
    const lines = buildSourcesBox(rows, { ...SHOW, recordings: [true] });
    expect(text(lines)).toEqual(["Date/Venue: Test Poster · From Jane Teller", "Setlist: Circulating recording · From Sam Fixer"]);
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
    expect(text(buildSourcesBox(rows, SHOW))).toEqual(["Date/Venue: Test Poster, via Jane Teller", "Setlist: Test Poster"]);
    // A second source that gives only the date is listed for the person who sent it.
    const pass = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE"), cite(2, "Test Pass", "SHOW_DATE", jane)];
    expect(text(buildSourcesBox(pass, { ...SHOW, hasSetlist: false }))).toEqual(["Date/Venue: Test Poster · Test Pass, via Jane Teller"]);
  });

  it("lists a review on the Review line", () => {
    const rows = [cite(1, "Test Base", null), cite(4, "Test Examiner", "SHOW_STATUS", { sourceKind: "review" })];
    expect(text(buildSourcesBox(rows, SHOW))).toEqual(["Date/Venue: Test Base", "Setlist: Test Base", "Review: Test Examiner"]);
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

  it("says whether a recording circulates: it does when it has a public link", () => {
    expect(text(buildSourcesBox([], { ...SHOW, recordings: [false] }))).toEqual(["Setlist: Uncirculated recording"]);
    // A cited recording, of this show or another.
    const cited = (recordingLinked: boolean) => base({ recordingId: 30, recordingPublic: true, recordingLinked, aspect: "SHOW_DATE" });
    expect(text(buildSourcesBox([cited(true)], { ...SHOW, hasSetlist: false }))).toEqual(["Date: Circulating recording"]);
    expect(text(buildSourcesBox([cited(false)], { ...SHOW, hasSetlist: false }))).toEqual(["Date: Uncirculated recording"]);
  });

  it("reads a private tape source of the setlist as a recording, with the person who sent it", () => {
    const tape = (over: Partial<CreditRow> = {}) => base({ sourceId: 31, tape: true, aspect: "SHOW_SETLIST", ...over });
    expect(text(buildSourcesBox([tape()], SHOW))).toEqual(["Setlist: Uncirculated recording"]);
    expect(text(buildSourcesBox([tape({ contributorId: 5, contributorName: "Jane Teller" })], SHOW))).toEqual(["Setlist: Uncirculated recording, via Jane Teller"]);
    expect(text(buildSourcesBox([tape()], { ...SHOW, recordings: [true] }))).toEqual(["Setlist: Circulating recording"]);
  });

  it("a circulating recording is the setlist's source with no citation; a setlist citation names the source when it came from elsewhere", () => {
    const show = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE")];
    expect(text(buildSourcesBox(show, { ...SHOW, recordings: [true, false] }))).toEqual(["Date/Venue: Test Poster", "Setlist: Circulating recording"]);
    const elsewhere = [...show, cite(2, "Test Tape List", "SHOW_SETLIST")];
    expect(text(buildSourcesBox(elsewhere, { ...SHOW, recordings: [true] }))).toEqual(["Date/Venue: Test Poster", "Setlist: Test Tape List"]);
    // A whole-show source gave the setlist too.
    expect(text(buildSourcesBox([cite(1, "Test Base", null)], { ...SHOW, recordings: [true] }))).toEqual(["Test Base"]);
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
    expect(text(lines)).toEqual(["Date/Venue: Poster on GDSets"]);
    expect(lines[0].credits[0].parts[0].href).toBe(page);
    // Images that give the same facts share one credit, as they share the page.
    const both = [image("ticket", "SHOW_DATE"), image("ticket", "SHOW_PLACE"), image("poster", "SHOW_DATE"), image("poster", "SHOW_PLACE")];
    expect(text(buildSourcesBox(both, { ...SHOW, hasSetlist: false }))).toEqual(["Date/Venue: Poster and ticket on GDSets"]);
    // One image for each fact: none covers both, so the line splits.
    const each = [image("ticket", "SHOW_DATE"), image("poster", "SHOW_PLACE")];
    expect(text(buildSourcesBox(each, { ...SHOW, hasSetlist: false }))).toEqual(["Date: Ticket on GDSets", "Venue: Poster on GDSets"]);
  });

  it("names the public person of a private source's citation, and nothing of the source", () => {
    const list = (over: Partial<CreditRow> = {}) => base({ sourceId: 22, aspect: "SHOW_SETLIST", contributorId: 4, contributorName: "Jane Doe", ...over });
    expect(text(buildSourcesBox([cite(1, "Test Book", "SHOW_DATE"), cite(1, "Test Book", "SHOW_PLACE"), list()], SHOW))).toEqual(["Date/Venue: Test Book", "Setlist: From Jane Doe"]);
    // The person is private: the citation says nothing.
    expect(buildSourcesBox([list({ contributorName: null })], SHOW)).toEqual([]);
  });

  it("gives no credit for a private place that is not a GDSets address and nothing else", () => {
    for (const place of ["https://www.gdsets.com/a.htm and a private remark", "http://www.gdsets.com/a.htm", "https://www.gdsets.com.example.org/a", "https://gdsets.com@example.org/a", "GDSets, page 4"]) {
      expect(buildSourcesBox([base({ sourceId: 20, sourceKind: "poster", place })], { ...SHOW, hasSetlist: false }), place).toEqual([]);
    }
  });

  describe("a source via a source (item 201)", () => {
    const base1 = via(40, "Test Base", { url: "https://testbase.example/show/1" });

    it("names the source first, then the one that led to it, which links to its own address", () => {
      const rows = [cite(1, "Test Book", "SHOW_DATE", { via: base1 }), cite(1, "Test Book", "SHOW_PLACE", { via: base1 }), cite(40, "Test Base", "SHOW_SETLIST")];
      const lines = buildSourcesBox(rows, SHOW);
      expect(text(lines)).toEqual(["Date/Venue: Test Book, via Test Base", "Setlist: Test Base"]);
      expect(lines[0].credits[0].parts.find((part) => part.text === "Test Base")?.href).toBe("https://testbase.example/show/1");
      // With no address of its own, the via source is plain text.
      const plain = buildSourcesBox([cite(1, "Test Book", null, { via: via(41, "Test List") })], SHOW);
      expect(text(plain)).toEqual(["Test Book, via Test List"]);
      expect(plain[0].credits[0].parts.find((part) => part.text === "Test List")?.href).toBeNull();
    });

    it("links the via source to its page for this show when the show cites it with one", () => {
      const home = via(43, "Test Base", { url: "https://testbase.example/" });
      const page = "https://testbase.example/events/19610505";
      const rows = [cite(1, "Test Book", "SHOW_DATE", { via: home }), cite(1, "Test Book", "SHOW_PLACE", { via: home }), cite(43, "Test Base", "SHOW_SETLIST", { place: page })];
      const lines = buildSourcesBox(rows, SHOW);
      expect(text(lines)).toEqual(["Date/Venue: Test Book, via Test Base", "Setlist: Test Base"]);
      expect(lines[0].credits[0].parts.find((part) => part.text === "Test Base")?.href).toBe(page);
      // A place that is no web address ("p. 12") leaves the via on its own address.
      const paper = buildSourcesBox([cite(1, "Test Book", null, { via: home }), cite(43, "Test Base", "SHOW_SETLIST", { place: "p. 12" })], SHOW);
      expect(paper[0].credits[0].parts.find((part) => part.text === "Test Base")?.href).toBe("https://testbase.example/");
    });

    it("names a via source and a person once each", () => {
      const relay = { contributorId: 7, contributorName: "Bill Relay", via: base1 };
      const rows = [cite(3, "Test Magazine", "SHOW_DATE", relay), cite(3, "Test Magazine", "SHOW_PLACE", relay)];
      expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Date/Venue: Test Magazine, via Test Base and Bill Relay"]);
    });

    it("names a blog as the via by the blog and its author", () => {
      const blog = via(42, "A Post About The Ad", { kind: "blog post", siteName: "Test Blog", authorName: "Corey Writer", url: "https://example.org/post" });
      const lines = buildSourcesBox([cite(5, "Test Examiner ad", null, { via: blog })], SHOW);
      expect(text(lines)).toEqual(["Test Examiner ad, via Test Blog (Corey Writer)"]);
      expect(lines[0].credits[0].parts.find((part) => part.text === "Test Blog")?.href).toBe("https://example.org/post");
    });

    it("leaves out a private via source: the credit reads without the via", () => {
      // The read gives no via for a private source (`loadShowCredits`).
      expect(text(buildSourcesBox([cite(1, "Test Book", null, { via: null })], SHOW))).toEqual(["Test Book"]);
    });

    it("names the via of a GDSets image, by the same rule", () => {
      const page = "https://www.gdsets.com/1980-01-01.htm";
      const image = (aspect: string, over: Partial<CreditRow> = {}) => base({ sourceId: 20, sourceKind: "poster", place: page, aspect, ...over });
      const rows = [image("SHOW_DATE", { via: base1 }), image("SHOW_PLACE", { via: base1 })];
      expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Date/Venue: Poster on GDSets, via Test Base"]);
      // GDSets itself as the via of its own image says nothing new.
      for (const gdsets of [via(30, "GDSets", { url: "https://www.gdsets.com/" }), via(30, "GDSets")])
        expect(text(buildSourcesBox([image("SHOW_DATE", { via: gdsets }), image("SHOW_PLACE")], { ...SHOW, hasSetlist: false }))).toEqual(["Date/Venue: Poster on GDSets"]);
    });

    it("a via source alone adds no line and covers no fact", () => {
      // The book gives only the date: the venue has no source, though the via source is a whole site.
      const rows = [cite(1, "Test Book", "SHOW_DATE", { via: base1 })];
      expect(text(buildSourcesBox(rows, { ...SHOW, hasSetlist: false }))).toEqual(["Date: Test Book, via Test Base"]);
      // A private source with a public via says nothing: the via is not evidence on its own.
      expect(buildSourcesBox([base({ sourceId: 9, aspect: null, via: base1 })], SHOW)).toEqual([]);
      // The setlist line stays the recording's: the via of a show citation covers no setlist.
      expect(text(buildSourcesBox([cite(1, "Test Book", "SHOW_DATE", { via: base1 }), cite(1, "Test Book", "SHOW_PLACE", { via: base1 })], { ...SHOW, recordings: [true] }))).toEqual([
        "Date/Venue: Test Book, via Test Base",
        "Setlist: Circulating recording",
      ]);
    });

    it("names the via only on the line of the facts it led to", () => {
      const rows = [cite(1, "Test Book", "SHOW_DATE", { via: base1 }), cite(1, "Test Book", "SHOW_PLACE"), cite(1, "Test Book", "SHOW_SETLIST")];
      expect(text(buildSourcesBox(rows, SHOW))).toEqual(["Date/Venue: Test Book, via Test Base", "Setlist: Test Book"]);
    });
  });

  it("gives the JSON-LD the words of each credit once", () => {
    const rows = [cite(1, "Test Poster", "SHOW_DATE"), cite(1, "Test Poster", "SHOW_PLACE"), told(5, "Jane Teller", null)];
    expect(sourcesBoxNames(buildSourcesBox(rows, SHOW))).toEqual(["Test Poster", "From Jane Teller"]);
  });

  describe("the web addresses the box links (the link check reads them)", () => {
    it("gives a public citation's place before the source's own address, and the via source's page", () => {
      const rows = [
        cite(1, "Test Book", "SHOW_DATE", { place: "https://book.example/page/12", sourceUrl: "https://book.example/" }),
        cite(1, "Test Book", "SHOW_PLACE"),
        cite(2, "Test Site", "SHOW_SETLIST", { sourceUrl: "https://site.example/home", via: via(3, "Test Base", { url: "https://base.example/" }) }),
      ];
      expect(sourcesBoxAddresses(buildSourcesBox(rows, SHOW))).toEqual(["https://book.example/page/12", "https://site.example/home", "https://base.example/"]);
    });

    it("gives the GDSets page of a private image, and nothing else of a private source", () => {
      const rows = [
        base({ sourceId: 9, sourcePublic: false, sourceKind: "poster", aspect: null, place: "https://gdsets.com/p/123" }),
        base({ sourceId: 10, sourcePublic: false, sourceKind: "ticket", aspect: null, place: "https://private.example/ticket" }),
      ];
      expect(sourcesBoxAddresses(buildSourcesBox(rows, SHOW))).toEqual(["https://gdsets.com/p/123"]);
    });

    it("leaves out a link to a page of this site", () => {
      const rows = [cite(1, "Test Book", null, { sourceUrl: "https://book.example/", contributorId: 5, contributorName: "Jane Teller", contributorSlug: "jane-teller" })];
      expect(sourcesBoxAddresses(buildSourcesBox(rows, SHOW))).toEqual(["https://book.example/"]);
    });
  });
});
