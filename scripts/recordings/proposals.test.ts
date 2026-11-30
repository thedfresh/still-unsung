import { describe, expect, it } from "vitest";
import { bestCopy, dateAgrees, is24Bit, lengthFromFiles, tidyName, placeBySetlist, proposeForShow, sourceTypeOf, splitOldDescription, tidySource, type ArchiveItem } from "./proposals.ts";

// Invented items only: no network in tests.
const item = (identifier: string, more: Partial<ArchiveItem> = {}): ArchiveItem => ({ identifier, exists: true, foundBy: "old link", date: "1990-01-02", ...more });

describe("sourceTypeOf", () => {
  it("reads the identifier's tag first, then the source and lineage", () => {
    expect(sourceTypeOf(item("tt1990-01-02.sbd.test"))).toBe("SBD");
    expect(sourceTypeOf(item("tt1990-01-02.test", { source: "Audience: two mics > cassette" }))).toBe("Aud");
    expect(sourceTypeOf(item("tt1990-01-02.test", { source: "pre-FM reel" }))).toBe("FM");
    expect(sourceTypeOf(item("tt1990-01-02.matrix.test"))).toBe("Matrix");
    expect(sourceTypeOf(item("tt1990-01-02.test"))).toBeNull();
  });
});

describe("bestCopy", () => {
  it("prefers the 16-bit copy, then the most recent transfer", () => {
    const old16 = item("tt.sbd.flac16", { addeddate: "2005-01-01" });
    const new24 = item("tt.sbd.flac24", { addeddate: "2020-01-01" });
    const new16 = item("tt.sbd.other", { addeddate: "2015-01-01" });
    expect(is24Bit(new24)).toBe(true);
    expect(bestCopy([old16, new24, new16]).identifier).toBe("tt.sbd.other");
  });
});

describe("dateAgrees", () => {
  it("matches the day, and a partial show date matches any day inside it", () => {
    expect(dateAgrees("1990-01-02", "1990-01-02")).toBe(true);
    expect(dateAgrees("1990-01-03", "1990-01-02")).toBe(false);
    expect(dateAgrees("1990-01-02", "1990-01")).toBe(true);
    expect(dateAgrees(undefined, "1990-01-02")).toBe(false);
  });
});

describe("descriptions in one form (user, 2026-11-30)", () => {
  it("tidies a source line and drops one that only names the type", () => {
    expect(tidySource("sbd>?>cass")).toBe("SBD > ? > cass");
    expect(tidySource("Test Mics -> Test Deck")).toBe("Test Mics > Test Deck");
    expect(tidySource("Audience")).toBeNull();
    expect(tidySource("SBD")).toBeNull();
    expect(tidySource("sbd second gen > dat")).toBe("SBD second gen > DAT");
    expect(tidySource("pre-fm reel")).toBe("pre-FM reel");
  });
  it("sends the old site's remarks to the note and its source details to the description", () => {
    expect(splitOldDescription("exceptionally nice soundboard (early & late)")).toEqual({ source: null, remark: "exceptionally nice soundboard (early & late)" });
    expect(splitOldDescription("Test Field Kit")).toEqual({ source: "Test Field Kit", remark: null });
    expect(splitOldDescription("AUD")).toEqual({ source: null, remark: null });
  });
  it("prefers the archive's own source line, and keeps the old remark as the note", () => {
    const proposal = proposeForShow({ eventId: 1, date: "1990-01-02", label: "x", oldTypes: [], videos: [], items: [item("tt.sbd.a", { source: "sbd>dat", oldDescription: "very nice, includes soundcheck" })] });
    expect(proposal.recordings[0]).toMatchObject({ description: "SBD > DAT", note: "very nice, includes soundcheck" });
  });
});

describe("names, capitals and length (user, 2026-11-30)", () => {
  it("puts a name written in capitals or lower case into normal case", () => {
    expect(tidyName("TEST TAPERSON")).toBe("Test Taperson");
    expect(tidyName("test mctaper")).toBe("Test McTaper");
    expect(tidyName("Test von Taper")).toBe("Test von Taper");
    expect(tidyName("unknown")).toBeNull();
  });
  it("puts a source line in capitals into lower case, keeping abbreviations and model codes", () => {
    expect(tidySource("AUDIENCE RECORDING > AKG C480B > DAT")).toBe("audience recording > AKG C480B > DAT");
    expect(tidySource("Test Mic > DAT")).toBe("Test Mic > DAT");
  });
  it("sums one audio format's track lengths", () => {
    expect(lengthFromFiles([{ format: "Flac", length: "100.5" }, { format: "Flac", length: "200" }, { format: "VBR MP3", length: "05:00" }])).toBe(301);
    expect(lengthFromFiles([{ format: "VBR MP3", length: "01:30" }])).toBe(90);
    expect(lengthFromFiles([{ format: "Text" }])).toBeNull();
  });
  it("takes the old site's taper and length when the archive has none", () => {
    const proposal = proposeForShow({ eventId: 1, date: "1990-01-02", label: "x", oldTypes: [], videos: [], items: [item("tt.sbd.a", { oldTaper: "TEST TAPERSON", oldLengthMinutes: 42 })] });
    expect(proposal.recordings[0]).toMatchObject({ taper: "Test Taperson", lengthMinutes: 42 });
    const timed = proposeForShow({ eventId: 1, date: "1990-01-02", label: "x", oldTypes: [], videos: [], items: [item("tt.sbd.a", { lengthSeconds: 3000, oldLengthMinutes: 42 })] });
    expect(timed.recordings[0].lengthMinutes).toBe(50);
  });
});

describe("reported recordings (user, 2026-11-30)", () => {
  it("brings in a recording known only from a report, with no link and its text as the note", () => {
    const proposal = proposeForShow({ eventId: 1, date: "1990-01-02", label: "x", oldTypes: [], items: [], videos: [], reported: [{ type: "SBD", text: "test soundboard reported but does not circulate", inCirculation: false }] });
    expect(proposal.group).toBe("clean");
    expect(proposal.recordings[0]).toMatchObject({ type: "SBD", link: null, inCirculation: false, note: "test soundboard reported but does not circulate" });
  });
});

describe("existing links (user, 2026-11-30)", () => {
  const show = { eventId: 1, date: "1990-01-02", label: "1990-01-02", videos: [] };
  it("brings in an old link with a matching date, taking the old site's type when the archive's notes give none", () => {
    const proposal = proposeForShow({ ...show, oldTypes: ["Aud"], items: [item("tt1990-01-02.unlabeled")] });
    expect(proposal.group).toBe("clean");
    expect(proposal.recordings[0]).toMatchObject({ type: "Aud", fromOldLink: true });
  });
  it("brings in an old video whose title has the show's year, and asks about one that does not", () => {
    expect(proposeForShow({ ...show, oldTypes: [], items: [], videos: [{ id: "v1", title: "Test Band 1990", exists: true }] }).group).toBe("clean");
    expect(proposeForShow({ ...show, oldTypes: [], items: [], videos: [{ id: "v2", title: "Test Band live", exists: true }] }).group).toBe("needs a look");
  });
});

describe("placeBySetlist (a date with two shows)", () => {
  const setlists = new Map([[1, ["Song One", "Song Two"]], [2, ["Song Three", "Song Four"]]]);
  it("places an item at each show whose setlist its tracks hold", () => {
    expect(placeBySetlist(["d1t01 Song One", "Song Two"], setlists)).toEqual([1]);
    expect(placeBySetlist(["Song One", "Song Two", "Song Three", "Song Four"], setlists)).toEqual([1, 2]);
    expect(placeBySetlist(["Tuning"], setlists)).toEqual([]);
  });
  it("sends a placed item only to its shows, with no question", () => {
    const placed = proposeForShow({ eventId: 2, date: "1990-01-02", label: "late", oldTypes: [], videos: [], sharesDate: true, timeOfDay: "late", items: [item("tt.sbd.x", { placedAt: [1, 2] })] });
    expect(placed.group).toBe("clean");
    const elsewhere = proposeForShow({ eventId: 2, date: "1990-01-02", label: "late", oldTypes: [], videos: [], sharesDate: true, timeOfDay: "late", items: [item("tt.sbd.x", { placedAt: [1] })] });
    expect(elsewhere.recordings).toEqual([]);
  });
});

describe("proposeForShow: sources and shows", () => {
  const show = { eventId: 1, date: "1990-01-02", label: "1990-01-02", oldTypes: [], videos: [] };

  it("keeps different source types clean, and sends two sources of one type to a person", () => {
    const mixed = proposeForShow({ ...show, items: [item("tt.sbd.a"), item("tt.aud.b", { taper: "Test Taper" }), item("tt.aud.c", { foundBy: "date search", taper: "Test Taper" })] });
    expect(mixed.group).toBe("clean");
    expect(mixed.recordings.map((r) => r.type)).toEqual(["SBD", "Aud"]);
    expect(mixed.reasons.join()).toMatch(/no old link names/);
    // A taper named on one copy and "unknown" on another may be one source: a person decides.
    const twoAud = proposeForShow({ ...show, items: [item("tt.aud.a", { taper: "unknown" }), item("tt.aud.b", { taper: "Test Taper" })] });
    expect(twoAud.group).toBe("needs a look");
    expect(twoAud.reasons.join()).toMatch(/2 Aud sources: they may be copies/);
  });

  it("gives an item marked early or late only to that show on a shared date", () => {
    const early = proposeForShow({ ...show, sharesDate: true, timeOfDay: "early", items: [item("tt.early.sbd.a"), item("tt.late.sbd.b")] });
    expect(early.recordings.map((r) => r.link?.value)).toEqual(["tt.early.sbd.a"]);
    expect(early.group).toBe("clean");
    const unmarked = proposeForShow({ ...show, sharesDate: true, timeOfDay: "late", items: [item("tt.sbd.c")] });
    expect(unmarked.group).toBe("needs a look");
  });
});

describe("proposeForShow", () => {
  const show = { eventId: 1, date: "1990-01-02", label: "1990-01-02 · Test Hall", oldTypes: ["SBD"], videos: [] };

  it("makes one source with its copies a clean proposal, linked to the best copy", () => {
    const proposal = proposeForShow({ ...show, items: [item("tt.sbd.flac24", { addeddate: "2020" }), item("tt.sbd.flac16", { addeddate: "2010" })] });
    expect(proposal.group).toBe("clean");
    expect(proposal.recordings).toEqual([{ type: "SBD", taper: null, link: { system: "Live Music Archive", value: "tt.sbd.flac16" }, copies: ["tt.sbd.flac24"], fromOldLink: true, inCirculation: true, lengthMinutes: null, description: null, note: null }]);
  });

  it("sends a show to 'needs a look' for a dead link, a wrong date, an unnamed item, two sources or a video", () => {
    const proposal = proposeForShow({
      ...show,
      items: [item("tt.sbd.a"), item("tt.aud.b", { taper: "Test Taper" }), item("tt.gone", { exists: false }), item("tt.sbd.c", { date: "1991-05-05" }), item("tt.sbd.d", { foundBy: "date search" })],
      videos: [{ id: "abc", title: "Test video", exists: true }],
    });
    expect(proposal.group).toBe("needs a look");
    expect(proposal.reasons.join(" | ")).toMatch(/no longer exists.*dated 1991-05-05.*no old link names.*YouTube video abc/);
    expect(proposal.recordings.map((r) => `${r.type}:${r.link?.value}`)).toEqual(["SBD:tt.sbd.a", "Aud:tt.aud.b", "Video:abc"]);
  });
});
