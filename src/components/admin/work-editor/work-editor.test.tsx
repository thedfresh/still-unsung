import { address, edge, resetAddress } from "@/components/admin/editor-edge-mocks";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { countLine, panelReads, PLACES } from "@/components/admin/show-editor/show-editor-screen";
import { SongPerformance } from "@/components/admin/show-editor/song-performance";
import { WorkEditor } from "@/components/admin/work-editor/work-editor";
import type { IndexSteps } from "@/lib/data/index-steps";
import type { WorkPerformance } from "@/lib/data/shows/work-performances";
import { openSongPerformance } from "@/lib/shows/segment-panel";
import { editSegment, editSegmentDetails, editShowOfRows } from "@/lib/shows/test-objects";
import type { WorkEditData } from "@/lib/works/edit-types";

// HSA-437, HSA-404, HSA-472: the work editor tells its frame what the page reads: the pills, the
// neighbours, the public page and the sections. It replaces the browser tests of the work's header.
// The counts behind the pills are in `tests/db/counting.test.ts`; the save is in
// `tests/db/work-editor.test.ts`.

afterEach(cleanup);
beforeAll(() => {
  // jsdom has no native dialog: History opens in the shared modal.
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

function data(over: Partial<WorkEditData> = {}): WorkEditData {
  return {
    id: 12,
    rev: 1,
    title: "Invented Song",
    draft: {
      fields: {
        pageText: "",
        publicMark: true,
        title: "Invented Song",
        titleStatus: "KNOWN",
        workKindId: 1,
        traditional: false,
        defaultDelivery: "",
        writtenForBandId: null,
        writtenForBandLabel: "",
        writtenForPersonId: null,
        writtenForPersonLabel: "",
        writtenForCertainty: "CONFIRMED",
        date: { year: "", month: "", day: "", endYear: "", endMonth: "", endDay: "", asWritten: "", certainty: "CONFIRMED" },
        placeWrittenId: null,
        placeWrittenLabel: "",
        timeWritten: "",
        displayVersionId: null,
      },
      names: [],
      credits: [],
      singers: [],
      appearances: [],
      notes: [],
      citations: [],
      externalIds: [],
      references: [],
    },
    suiteStructure: null,
    suiteParts: [],
    partOf: [],
    playedAt: { shows: 1, first: null, last: null },
    playedAtHref: "/admin/shows?work=12",
    performances: [],
    publicHref: "/songs/invented-song",
    versions: [],
    creditVersions: [],
    creditPassages: [],
    workKinds: [{ id: 1, label: "Song" }],
    creditRoles: [],
    linkSystems: [],
    referenceKinds: [],
    aspects: [],
    oldAddresses: [],
    backlinks: [],
    changes: [],
    ...over,
  } as WorkEditData;
}

const STEPS: IndexSteps = { previous: { href: "/admin/works/11", label: "Invented Earlier" }, next: { href: "/admin/works/13", label: "Invented Later" } };
const show = (over: Partial<WorkEditData> = {}, steps = STEPS) => render(<WorkEditor data={data(over)} recent={[]} kept={null} steps={steps} />);
/** The one-line summary under the name in the list card (HSA-527). */
const summary = () => (document.querySelector("[data-list-header]")?.lastElementChild as HTMLElement).textContent;
/** The kind line above the name in the list card. */
const kindLine = () => document.querySelector("[data-list-header] > p")?.textContent;

describe("the header of a work", () => {
  it("names the kind, the work, and the shows that played it: a public work says nothing of it", () => {
    show();
    expect(kindLine()).toBe("Song");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Invented Song");
    expect(summary()).toBe("Played at 1 show");
  });

  it("names the whole work's credits in the kind line: Song · by Robert Hunter (HSA-535)", () => {
    const credit = (id: number, personLabel: string, over: Record<string, unknown> = {}) => ({ key: `c${id}`, id, rev: 1, removed: false, personId: id, personLabel, roleId: 1, versionId: null, passageId: null, kind: "AS_CREDITED", certainty: "CONFIRMED", ...over });
    show({ draft: { ...data().draft, credits: [credit(1, "Robert Hunter"), credit(2, "Invented Versionwriter", { versionId: 4 })] } });
    expect(kindLine()).toBe("Song · by Robert Hunter");
  });

  it("names each credit, singer, source and other name by what it is, never by its number (HSA-538)", () => {
    const credit = (id: number, personLabel: string, roleId: number) => ({ key: `c${id}`, id, rev: 1, removed: false, personId: id, personLabel, roleId, versionId: null, passageId: null, kind: "AS_CREDITED", certainty: "CONFIRMED" });
    show({
      creditRoles: [
        { id: 1, label: "Lyrics" },
        { id: 2, label: "Music" },
      ],
      draft: {
        ...data().draft,
        names: [{ text: "Invented Other Title", mark: "search" }],
        credits: [credit(1, "Robert Hunter", 1), credit(2, "Robert Hunter", 1), credit(3, "Jerry Garcia", 2)],
        singers: [{ key: "s1", id: 7, rev: 1, removed: false, personId: 3, personLabel: "Jerry Garcia" }],
        appearances: [{ key: "a1", id: 4, rev: 1, removed: false, sourceId: 11, sourceLabel: "Invented Album", sourceKind: "album", versionId: null, place: "Track 3" }],
      },
    });
    expect(screen.getByRole("combobox", { name: "Role of Jerry Garcia (music)" })).toBeTruthy();
    // Two credits that read alike get a word that tells them apart.
    expect(screen.getByRole("combobox", { name: "Role of Robert Hunter (lyrics) no. 1" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Role of Robert Hunter (lyrics) no. 2" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "More for Jerry Garcia" })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: /^Where in Invented Album/ }) as HTMLInputElement).value).toBe("Track 3");
    expect((screen.getByRole("textbox", { name: 'Spelling of the name "Invented Other Title"' }) as HTMLInputElement).value).toBe("Invented Other Title");
    expect(screen.getByRole("combobox", { name: 'Use of the name "Invented Other Title"' })).toBeTruthy();
  });

  it("says Private for a work readers do not see, and counts shows in the plural", () => {
    show({ playedAt: { shows: 0, first: null, last: null }, publicHref: null, draft: { ...data().draft, fields: { ...data().draft.fields, publicMark: false } } });
    expect(summary()).toBe("Private · Played at 0 shows");
  });

  it("gives the years of the first and last show after the count (HSA-535)", () => {
    show({ playedAt: { shows: 9, first: 1978, last: 1985 } });
    expect(summary()).toBe("Played at 9 shows · 1978–1985");
  });

  it("takes Hunter's gold for its list card's header (HSA-527)", () => {
    show();
    const header = document.querySelector("[data-list-header]") as HTMLElement;
    expect(header.className).toContain("bg-band-bg");
    expect(header.closest("section")?.className).not.toMatch(/\bband-[a-z]/);
  });

  it("links the songs before and after in the index the page gives", () => {
    show();
    const nav = screen.getByRole("navigation", { name: "Songs in this list" });
    expect(within(nav).getByRole("link", { name: "← Previous song: Invented Earlier" }).getAttribute("href")).toBe("/admin/works/11");
    expect(within(nav).getByRole("link", { name: "Next → song: Invented Later" }).getAttribute("href")).toBe("/admin/works/13");
  });

  it("says so at the first and the last song", () => {
    show({}, { previous: null, next: null });
    expect(screen.getByText("No earlier song: this is the first.")).toBeTruthy();
    expect(screen.getByText("No later song: this is the last.")).toBeTruthy();
  });

  it("makes the neighbour links wait once a field changes", () => {
    show();
    fireEvent.change(screen.getByRole("textbox", { name: /^Title/ }), { target: { value: "Invented Song, Changed" } });
    expect(screen.getByRole("link", { name: "Next → song: Invented Later" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("has the Lyrics side of the switch, and no jump bar", () => {
    show();
    expect(screen.getByRole("link", { name: "Lyrics and versions" }).getAttribute("href")).toBe("/admin/works/12/lyrics");
    expect(within(screen.getByRole("navigation", { name: "Work or lyrics" })).getByRole("link", { name: "Lyrics" }).getAttribute("href")).toBe("/admin/works/12/lyrics");
    expect(screen.queryByRole("navigation", { name: "Sections of this record" })).toBeNull();
  });
});

describe("every performance of a song, with its segment panel beside the list (HSA-535)", () => {
  const STANDARD = { id: 3, label: "Standard version" };
  panelReads(edge);
  /** Nine performances, oldest first; the sixth and seventh are the song's two rows of show 1 (segments 30 and 32). */
  const PERFORMANCES: WorkPerformance[] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({
    segmentId: n === 6 ? 30 : n === 7 ? 32 : 100 + n,
    showId: n === 6 || n === 7 ? 1 : 200 + n,
    date: n === 7 ? "1978-03-06 L" : `1978-03-0${n}`,
    place: `Invented Hall ${n}`,
    band: "Comfort",
    stripe: "",
    runsInto: n === 6 ? "Invented Next" : null,
    version: n === 2 || n === 6 || n === 7 ? { id: STANDARD.id, places: [PLACES.VERSE_1.id, PLACES.CHORUS.id, PLACES.VERSE_2.id] } : null,
    squares: n === 6 || n === 7 ? ["notSung", "notSung", "notSung"] : n === 2 ? ["sung", "notHeard", "notSung"] : null,
    // The header leaves out a private show, a fragment, and the song's second row at show 1.
    tag: n === 4 ? "private" : n === 8 ? "fragment" : n === 7 ? "not counted" : null,
    showHref: `/admin/shows/${200 + n}?work=12&row=seg-${n}`,
  }));
  const SHOW = editShowOfRows("TOOK_PLACE", [
    editSegment({ id: 30, sortKey: "a", number: "1", workId: 12, workTitle: "Invented Song", details: { ...editSegmentDetails(), wordsVersion: STANDARD } }),
    editSegment({ id: 31, sortKey: "b", number: "2", workId: 5, workTitle: "Invented Next" }),
    editSegment({ id: 32, sortKey: "c", number: "3", workId: 12, workTitle: "Invented Song", details: { ...editSegmentDetails(), wordsVersion: STANDARD } }),
  ]);
  const href = (segmentId: number) => `/admin/works/12?q=invented&play=${segmentId}`;
  /** The song's page with `?play=<segmentId>`, as the page draws it: the list, and the performance's panel with its show's draft. */
  const page = (segmentId: number | null, keptShows: number[] = [], performances = PERFORMANCES) => {
    address.query = segmentId === null ? "q=invented" : `q=invented&play=${segmentId}`;
    const open = openSongPerformance(performances, segmentId, href);
    const rowsOfShow = open ? performances.filter((one) => one.showId === open.performance.showId) : [];
    const performance = open && {
      segmentId: open.performance.segmentId,
      panel: <SongPerformance key={open.performance.showId} show={SHOW} kept={null} recent={[]} workId={12} workTitle="Invented Song" rows={rowsOfShow} {...open} />,
    };
    return <WorkEditor data={data({ performances })} recent={[]} kept={null} steps={STEPS} performance={performance} keptShows={keptShows} />;
  };
  const rows = () => within(screen.getByRole("list", { name: "Every performance of Invented Song" })).getAllByRole("link");
  const selected = () => rows().findIndex((row) => row.getAttribute("aria-current") === "true");
  /** The indexes of the rows with the changed dot. */
  const marked = () => rows().flatMap((row, at) => (row.querySelector("[data-unsaved]") ? [at] : []));
  /** Each square's state in one row. */
  const squaresOf = (at: number) => [...rows()[at].querySelectorAll("[data-state]")].map((square) => square.getAttribute("data-state"));

  afterEach(resetAddress);

  it("lists the nine, oldest first, each a link that opens it beside the list, with its squares in words", () => {
    render(page(null));
    expect(rows()).toHaveLength(9);
    expect(rows().map((row) => row.textContent?.slice(0, 10))).toEqual(["1978-03-01", "1978-03-02", "1978-03-03", "1978-03-04", "1978-03-05", "1978-03-06", "1978-03-06", "1978-03-08", "1978-03-09"]);
    expect(rows()[5].getAttribute("href")).toBe(href(30));
    expect(rows()[5].textContent).toContain("> runs into Invented Next");
    expect(rows()[1].textContent).toContain("Words sung: 1 sung, 1 not heard, 1 not sung.");
    expect(rows()[0].textContent).toContain("No version");
    // No performance is open: "About this song" is the selected row, and the panel shows the song's cards.
    expect(selected()).toBe(-1);
    expect(screen.getByRole("link", { name: /About this song/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("region", { name: "Credits" })).toBeTruthy();
  });

  it("opens a performance's segment panel in the song's panel; Earlier and Later step, and the selected row follows", async () => {
    const view = render(page(30));
    expect(screen.getByText("Performance 6 of 9 · Comfort")).toBeTruthy();
    expect(selected()).toBe(5);
    expect(screen.getByRole("link", { name: "open the show" }).getAttribute("href")).toBe(PERFORMANCES[5].showHref);
    // The segment panel's cards, on the performance's row, with no second header.
    expect([...document.querySelectorAll("#segment-panel [data-card] h2")].map((heading) => heading.textContent)).toEqual(["How it was played", "Words sung", "Notes", "Sources · 0"]);
    expect(document.getElementById("segment-panel-title")).toBeNull();
    expect(await screen.findByRole("button", { name: "Verse 1: Not sung" })).toBeTruthy();
    // The About row takes the song back, with the index's params.
    expect(screen.getByRole("link", { name: /About this song/ }).getAttribute("href")).toBe("/admin/works/12?q=invented");
    expect(screen.getByRole("link", { name: "Earlier performance: 1978-03-05 · Invented Hall 5" }).getAttribute("href")).toBe(href(105));
    const later = screen.getByRole("link", { name: "Later performance: 1978-03-06 L · Invented Hall 7" });
    expect(later.getAttribute("href")).toBe(href(32));
    // Later: the address names the next performance, here the song's other row of the same show.
    view.rerender(page(32));
    expect(screen.getByText("Performance 7 of 9 · Comfort")).toBeTruthy();
    expect(selected()).toBe(6);
    expect(screen.getByRole("link", { name: /^Earlier performance: 1978-03-06 ·/ }).getAttribute("href")).toBe(href(30));
  });

  it("closes an open cite form when Later steps to the song's other row of the same show, and adds nothing (HSA-539)", () => {
    const view = render(page(30));
    fireEvent.click(within(document.getElementById("segment-sources")!.closest<HTMLElement>("[data-card]")!).getByRole("button", { name: /^Cite / }));
    expect(document.querySelector("[data-cite-panel]")).not.toBeNull();
    view.rerender(page(32));
    expect(screen.getByText("Performance 7 of 9 · Comfort")).toBeTruthy();
    expect(document.querySelector("[data-cite-panel]")).toBeNull();
    expect(countLine()).toBe("No unsaved changes");
  });

  it("puts a change made in the panel into the show's draft, counted in the panel's save bar", async () => {
    render(page(30));
    expect(countLine()).toBe("No unsaved changes");
    fireEvent.click(await screen.findByRole("button", { name: "Chorus: Not sung" }));
    expect(screen.getByRole("button", { name: "Chorus: Sung" })).toBeTruthy();
    expect(countLine()).toBe("1 unsaved change");
  });

  it("marks each row whose show keeps a draft, while another show's panel is open", async () => {
    // Show 203 (the third row) keeps a draft; show 1's panel is open, with no change yet.
    render(page(30, [203]));
    expect(marked()).toEqual([2]);
    expect(rows()[2].querySelector("[data-unsaved]")?.getAttribute("title")).toBe("Unsaved changes in this show");
    expect(rows()[2].textContent).toContain("Unsaved changes in this show.");
    // A change in show 1's panel marks both of the song's rows at show 1 at once.
    fireEvent.click(await screen.findByRole("button", { name: "Chorus: Not sung" }));
    expect(marked()).toEqual([2, 5, 6]);
  });

  it("shows the song's own save bar beside an open performance while the song has unsaved changes", () => {
    const view = render(page(null));
    fireEvent.change(screen.getByRole("textbox", { name: /^Title/ }), { target: { value: "Invented Song, Changed" } });
    view.rerender(page(30));
    const songBar = screen.getByRole("group", { name: "Changes to this song" });
    expect(within(songBar).getByRole("region", { name: "Unsaved changes" }).textContent).toContain("1 unsaved change");
    // With no change to the song, the list card has no save bar.
    cleanup();
    render(page(30));
    expect(screen.queryByRole("group", { name: "Changes to this song" })).toBeNull();
  });

  it("counts every row in the list's heading and the panel, and tags each row the header's count leaves out", () => {
    render(page(30));
    expect(screen.getByRole("heading", { name: "Every performance · 9" })).toBeTruthy();
    expect(screen.getByText("Performance 6 of 9 · Comfort")).toBeTruthy();
    const tags = rows().map((row) => row.querySelector("[data-tag]")?.textContent ?? null);
    expect(tags).toEqual([null, null, null, "private", null, null, "not counted", "fragment", null]);
    expect(rows()[3].querySelector("[data-tag]")?.getAttribute("title")).toBe("Not in Played at: readers do not see this show.");
  });

  it("draws the open row's squares from the show's draft, so they match the switches before a save", async () => {
    render(page(30));
    expect(squaresOf(5)).toEqual(["notSung", "notSung", "notSung"]);
    fireEvent.click(await screen.findByRole("button", { name: "Chorus: Not sung" }));
    expect(squaresOf(5)).toEqual(["notSung", "sung", "notSung"]);
    // The song's other row at the same show keeps its own squares.
    expect(squaresOf(6)).toEqual(["notSung", "notSung", "notSung"]);
  });

  it("fits 30 places in the row as words, and marks a portion out of the version's order", () => {
    const many: WorkPerformance[] = [
      { ...PERFORMANCES[0], squares: Array.from({ length: 30 }, (_, at) => (at < 12 ? "sung" : "notSung")) },
      { ...PERFORMANCES[1], squares: Array.from({ length: 20 }, () => "sung") },
      { ...PERFORMANCES[2], squares: "order" },
    ];
    render(page(null, [], many));
    expect(rows()[0].querySelector("[data-squares]")?.textContent).toBe("12 of 30 sung");
    expect(rows()[0].querySelectorAll("[data-state]")).toHaveLength(0);
    // Up to 20 places show as squares, which shrink to share the column.
    expect(rows()[1].querySelectorAll("[data-state]")).toHaveLength(20);
    expect(rows()[1].querySelector("[data-state]")?.className).toContain("min-w-0");
    expect(rows()[2].querySelector("[data-squares]")?.textContent).toBe("order");
    expect(rows()[2].textContent).toContain("Words sung: the passages leave the version's order.");
  });
});

describe("the cards of a work (HSA-527)", () => {
  const cards = () => Array.from(document.querySelectorAll("[data-card] h2"));

  it("are open, each with its title in a tinted strip, and no group or one-line summary is left", () => {
    show({ draft: { ...data().draft, credits: [{ key: "c1", id: 1, rev: 1, removed: false, personId: 5, personLabel: "Robert Hunter", roleId: 1, versionId: null, passageId: null, kind: "AS_CREDITED", certainty: "CONFIRMED" }] } });
    expect(cards().map((heading) => heading.textContent)).toEqual([
      "The work",
      "Written for",
      "When and where it was written",
      "Other names",
      "Credits",
      "Default singers",
      "Appears on",
      "Page text and visibility",
      "Notes and mentions",
      "Outside IDs",
      "Facts kept elsewhere",
    ]);
    expect(document.querySelector("[data-record-group]")).toBeNull();
    expect(screen.queryByText("Credits: Robert Hunter")).toBeNull();
    // The strip's note counts the rows; the fields show at once.
    expect(within(screen.getByRole("region", { name: "Credits" })).getByText("1 credit")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /^Title/ })).toBeTruthy();
  });

  it("tints each strip by kind of information: page text as notes, outside IDs as sources", () => {
    show();
    expect(screen.getByRole("region", { name: "Page text and visibility" }).getAttribute("data-card")).toBe("notes");
    expect(screen.getByRole("region", { name: "Outside IDs" }).getAttribute("data-card")).toBe("sources");
    expect(screen.getByRole("region", { name: "The work" }).getAttribute("data-card")).toBe("facts");
  });

  it("puts each label above its field, not in a column on the left", () => {
    show();
    const title = screen.getByRole("textbox", { name: "Title" });
    const line = title.closest("[class*='grid-cols-[var(']");
    expect(line).toBeNull();
  });

  it("opens History from the ⋯ menu, as a box of the past changes with Undo", () => {
    show({ changes: [{ changesetId: 41, when: "2026-12-01", summary: "Title changed", action: "changed" }] });
    fireEvent.click(screen.getByRole("button", { name: "More for this work" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "History" }));
    const box = screen.getByRole("dialog", { name: "History of this work" });
    expect(within(box).getByText(/Title changed/)).toBeTruthy();
    expect(within(box).getByRole("link", { name: /^Undo ?change 41$/ }).getAttribute("href")).toBe("/admin/changes/41/undo");
  });

  it("holds Public page in the ⋯ menu only when readers see the work", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "More for this work" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Cite the whole work…", "Public page", "History", "Copy reference", "Merge into another work…", "Delete this work…"]);
    cleanup();
    show({ publicHref: null });
    fireEvent.click(screen.getByRole("button", { name: "More for this work" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).not.toContain("Public page");
  });
});
