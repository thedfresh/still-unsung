import { describe, expect, it } from "vitest";
import type { PublicPerformance, PublicPerformances, PublicShowLabel, PublicWorkPage } from "@/lib/data/public/work-types";
import type { PublicShow } from "@/lib/data/public/show-types";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { absoluteLinks, markdownPath } from "@/lib/markdown/copy-ends";
import { LLMS_PAGES, llmsText } from "@/lib/markdown/llms-txt";
import { showCopy } from "@/lib/markdown/show-copy";
import { songCopy } from "@/lib/markdown/song-copy";
import { NO_SETLIST_LINE } from "@/lib/data/wording";
import { hunterOut, segment, set, show, song, talk } from "@/lib/shows/test-objects";

const ORIGIN = "https://example.test";
const ACCESSED = new Date("2026-12-27T12:00:00Z");

/** The copy of an invented show, with the Complete view's setlist (`talkFlag` as the page decides it). */
function copyOf(one: PublicShow, talkFlag = true, words = new Map<number, string>()): string {
  return showCopy(one, buildShowSetlist(one.sets, words, new Map(), { talkFlag }), [], [], [], ORIGIN, ACCESSED);
}

const plain = () => show({ slug: "1980-01-02-test-hall", sets: [set([segment({ id: 1, workTitle: "Test Song" }), segment({ id: 2, workTitle: "Second Song" })])] });

describe("the markdown copy of a show", () => {
  it("holds the setlist, then the license and the address to cite", () => {
    const text = copyOf(plain());
    expect(text).toContain("Test Song");
    expect(text).toContain("Second Song");
    expect(text).toContain("## Setlist");
    expect(text).toContain("License: [CC BY 4.0, except where noted]");
    expect(text).toContain("https://example.test/shows/1980-01-02-test-hall");
    expect(text).toContain('Cite as: "Robert Hunter at Test Hall, November 14, 1980." StillUnsung. https://example.test/shows/1980-01-02-test-hall. Accessed December 27, 2026.');
  });

  it("names the Verbose and the Sources view nowhere but the stage talk line", () => {
    expect(copyOf(plain())).not.toContain("view=sources");
  });

  it("keeps the early or late label and the scheduled time", () => {
    const text = copyOf(show({ timeParts: { label: "Early", clock: "8 pm" }, sets: plain().sets }));
    expect(text).toContain("(Early)");
    expect(text.split("\n")[0]).toContain("(Early)");
    expect(text).toContain("Scheduled time: 8 pm");
  });

  it("keeps the doubt that Hunter performed, unless a note explains it", () => {
    expect(copyOf(show({ hunterCertainty: "POSSIBLE", sets: plain().sets }))).toContain("It is not certain that Hunter performed at this show");
    expect(copyOf(show({ hunterAbsent: true, sets: plain().sets }))).toContain("Hunter did not perform at this show");
  });

  it("says that Hunter probably sat out a song", () => {
    const text = copyOf(show({ sets: [set([song(1, "Doubted", { lineup: [hunterOut("PROBABLE")], hunterSatOut: true })])] }));
    expect(text).toContain("(Hunter probably did not perform on this song.)");
    expect(text).toContain("Hunter probably did not perform on: Doubted");
  });

  it("keeps the doubt that a show took place", () => {
    const doubt = "not certain that this show took place";
    expect(copyOf(show({ statusDoubt: doubt, sets: plain().sets }))).toContain(`- Status: ${doubt}`);
    expect(copyOf(plain())).not.toContain("- Status:");
  });

  it("says a song is reported from someone's memory", () => {
    const one = show({ sets: [set([song(1, "Remembered", { playedCertainty: "PROBABLE" })])] });
    expect(copyOf(one)).toContain("Remembered (reported from someone's memory)");
  });

  it("prints only the talk that is flagged, and the sentence about '>' only when a song runs on", () => {
    const flagged = talk("flagged", { id: 10 });
    const quiet = talk("quiet", { id: 11, onShowPage: false });
    const one = show({ sets: [set([song(1, "A"), flagged, song(2, "B"), quiet])] });
    const text = copyOf(one, true, new Map([[10, "Words that are flagged"], [11, "Words that are not flagged"]]));
    expect(text).toContain("Words that are flagged");
    expect(text).not.toContain("Words that are not flagged");
    expect(text).not.toContain("runs into the next");
    const joined = show({ sets: [set([song(1, "A", { joinsNext: true }), song(2, "B")])] });
    expect(copyOf(joined)).toContain("runs into the next");
  });

  it("words a show with no song as the page does: the line for a show that took place, nothing for one that did not", () => {
    expect(copyOf(show({ sets: [set([])] }))).toContain(NO_SETLIST_LINE);
    const canceled = copyOf(show({ tookPlace: false, statusWords: "Canceled", sets: [] }));
    expect(canceled).not.toContain("No setlist");
    expect(canceled).not.toContain("## Setlist");
  });

  it("says who sang, and adds the page text and the notes it was given, with the show type and 'Billed as'", () => {
    const one = show({ showType: "Studio session", billedAs: "Hunter and Friends", sets: [set([song(1, "Duet", { vocals: [{ id: 5, name: "Jane Doe", personSlug: null, isHunter: false, role: "LEAD", songLead: true, partWords: null }] })])] });
    const text = showCopy(one, buildShowSetlist(one.sets), [], [], ["A page text.", "A note."], ORIGIN, ACCESSED);
    expect(text).toContain("Jane Doe; sang Duet");
    expect(text).toContain("Type: Studio session");
    expect(text).toContain("Billed as: Hunter and Friends");
    expect(text).toContain("## About this show");
    expect(text).toContain("A page text.");
    expect(text).toContain("A note.");
  });
});

/** An invented song page and its plays, enough for the copy. */
function songTexts(label: Partial<PublicShowLabel>): string {
  const base: PublicShowLabel = { id: 1, slug: "s", date: show().date, placeName: "Test Hall", placeLine: [{ name: "Test Hall", slug: null }], placeCertainty: "CONFIRMED", timeText: null, ...label };
  const row = { show: base, kind: "played", mark: null, set: "Set 1", showKind: null } as unknown as PublicPerformance;
  const plays = { total: 1, first: base, last: base, longestGap: null, rows: [row] } as unknown as PublicPerformances<PublicPerformance>;
  const work = { slug: "a-song", title: "A Song", workingTitle: false, alsoKnownAs: [], traditional: false, credits: [] } as unknown as PublicWorkPage;
  return songCopy(work, plays, [], ORIGIN, ACCESSED);
}

describe("the markdown copy of a song", () => {
  it("keeps the doubt about a place and the label of a show", () => {
    const text = songTexts({ placeCertainty: "POSSIBLE", timeText: "Late" });
    expect(text).toContain("(Late)");
    expect(text).toMatch(/Test Hall \(possible\)/);
  });
});

describe("markdown addresses and links", () => {
  it("adds .md to the page's address", () => {
    expect(markdownPath("/songs/ripple")).toBe("/songs/ripple.md");
  });

  it("makes a site link whole and leaves an outside link alone", () => {
    expect(absoluteLinks("[a](/songs/x) [b](https://other.test/y)", ORIGIN + "/")).toBe("[a](https://example.test/songs/x) [b](https://other.test/y)");
  });
});

describe("llms.txt", () => {
  it("says what the archive is and its license, and lists only the pages with content", () => {
    const text = llmsText(ORIGIN, new Set(["/", "/shows", "/songs"]));
    expect(text).toContain("# StillUnsung");
    expect(text).toContain("CC BY 4.0");
    expect(text).toContain("(https://example.test/shows)");
    expect(text).not.toContain("/places");
    expect(text).toContain("`.md`");
    expect(text).toContain("The site shows no full lyrics");
  });

  it("always lists the tapes page at its new address and name, which the list of pages with content never holds", () => {
    const text = llmsText(ORIGIN, new Set(["/shows"]));
    expect(text).toContain("- [Hunter on tape](https://example.test/tapes): ");
    expect(text).not.toContain("tapes-wanted");
  });

  it("lists Explore after the four lists, as the menu has it, with its description (HSA-667)", () => {
    const text = llmsText(ORIGIN, new Set(["/", "/explore", "/shows", "/bands"]));
    expect(text).toMatch(/\[Bands\][^\n]*\n- \[Explore\]\(https:\/\/example\.test\/explore\): The Field Guide/);
  });

  it("gives every page one line", () => {
    for (const page of LLMS_PAGES) expect(page.line.split("\n")).toHaveLength(1);
  });
});
