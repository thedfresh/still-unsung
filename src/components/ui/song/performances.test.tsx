import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import type { PublicPerformance, PublicPerformances, PublicShowLabel, PublicWorkShows, SongPageList } from "@/lib/data/public/work-types";
import { GAP_NOTE, NO_PERFORMANCE_LINE } from "@/lib/data/wording";
import { NO_LINK_FILTERS } from "@/lib/shows/link-filters";
import { entrySize } from "@/lib/records/entry-size";
import { songBar } from "@/lib/shows/record-bars";
import { buildShowSetlist } from "@/lib/shows/setlist";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { Performances, songDateNote, songKeyFacts } from "./performances";

// The song page by its size (HSA-664, HSA-677): the performances part and the key facts for 0, 1
// (counted), 1 (studio only), 5 and 6 rows; the list of dates with the gap at the right and the
// kind of a row that does not count. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

function show(id: number, year = 1978): PublicShowLabel {
  return {
    id,
    slug: `${year}-04-${String(id).padStart(2, "0")}-invented-hall`,
    date: { dateYear: year, dateMonth: 4, dateDay: id, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" },
    placeName: "Invented Hall",
    placeLine: [
      { name: "Invented Hall", slug: "invented-hall" },
      { name: "Testville, CA", slug: null },
    ],
    placeCertainty: "CONFIRMED",
    timeText: null,
  };
}

function row(id: number, over: Partial<PublicPerformance> = {}): PublicPerformance {
  return {
    show: show(id),
    segmentId: id * 10,
    before: { title: "Before Song", href: "/songs/before-song" },
    after: { title: "After Song", href: null },
    gap: id === 1 ? null : 2,
    kind: "played",
    showKind: null,
    mark: null,
    band: { name: "Invented Band", slug: null },
    showBand: { slug: "dinosaurs", isHunterBand: true },
    set: "Set 1",
    ...over,
  };
}

/** The show card of a row's show: a different venue for each, so each is an entry of its own. */
function card(one: PublicPerformance, over: Partial<PublicTimelineCard> = {}): PublicTimelineCard {
  return {
    id: one.show.id,
    slug: one.show.slug,
    date: one.show.date,
    timeText: null,
    placeName: `Hall ${one.show.id}`,
    placeLine: [{ name: `Hall ${one.show.id}`, slug: null }],
    placeCertainty: "CONFIRMED",
    band: { name: "Invented Band", slug: "invented-band", isHunterBand: true },
    kind: null,
    statusWords: null,
    tookPlace: true,
    statusDoubt: null,
    hasRecording: false,
    lines: buildShowSetlist([]),
    listed: true,
    ...over,
  };
}

/** The performances of `rows`, as the read gives them: counted rows are those played. */
function plays(rows: PublicPerformance[]): PublicPerformances<PublicPerformance> {
  const played = rows.filter((one) => one.kind === "played");
  return {
    total: played.length,
    first: played[0]?.show ?? null,
    last: played.at(-1)?.show ?? null,
    longestGap: played.length > 1 ? { gap: 2, from: show(1, 1976), show: show(2, 1978) } : null,
    rows,
  };
}

/** The cards of the rows' shows, as the page's read gives them. `recorded`: the shows with a recording. */
function showsOf(rows: readonly PublicPerformance[], recorded: readonly number[] = [], over: Partial<PublicTimelineCard> = {}): PublicWorkShows {
  const cards = rows.map((one) => card(one, { hasRecording: recorded.includes(one.show.id), ...over }));
  const flags = cards.map((one): ShowFlags => ({ id: one.id, year: 1978, month: 4, day: 1, group: "ad-hoc", kind: "other", spoken: false, rec: one.hasRecording, setlist: one.listed }));
  return { rows: cards, flags, span: cards.length > 0 ? { first: 1978, last: 1978 } : null };
}

/** The key facts as a reader sees them: each label with its value's words, the "?" as "?". */
function factsOf(performances: PublicPerformances<PublicPerformance>, recorded: readonly number[] = []): [string, string][] {
  return songKeyFacts(performances, showsOf(performances.rows, recorded).flags).map(({ label, value }) => {
    const box = document.createElement("div");
    box.innerHTML = renderToStaticMarkup(<>{value}</>);
    for (const words of box.querySelectorAll(".sr-only")) words.remove();
    return [label, box.textContent ?? ""];
  });
}

const rowsOf = (count: number) => Array.from({ length: count }, (_, i) => row(i + 1));

/** What the page lists, as `getPublicSongPerformances` gives it for the number of rows and the tab. */
function listOf(performances: PublicPerformances<PublicPerformance>, view: "dates" | "setlists", shows: PublicWorkShows): SongPageList {
  const size = entrySize(performances.rows.length);
  if (size === "none") return { kind: "none" };
  if (size === "one") return { kind: "one", row: performances.rows[0] };
  return size === "many" && view === "dates" ? { kind: "dates", shows } : { kind: "setlists", shows };
}

function draw(performances: PublicPerformances<PublicPerformance>, view: "dates" | "setlists" = "dates", shows = showsOf(performances.rows)): HTMLElement {
  const bar = songBar({ slug: "invented-song", rows: performances.rows.length }, view);
  const filters = bar && { bar, links: NO_LINK_FILTERS, passing: null };
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(<Performances slug="invented-song" plays={performances} list={listOf(performances, view, shows)} filters={filters} />);
  return page;
}

const heading = (page: HTMLElement) => page.querySelector("h2")?.textContent;

describe("the song page's performances, by the number of rows (HSA-664, HSA-677)", () => {
  it("none: the plain empty line under the heading, and no key facts", () => {
    const page = draw(plays([]));
    expect(heading(page)).toBe("Performances");
    expect(page.textContent).toContain(NO_PERFORMANCE_LINE);
    expect(factsOf(plays([]))).toEqual([]);
  });

  it("one counted: 'Performed once' and the feature block with the venue, then the band, the set and the songs on each side", () => {
    const one = plays([row(1)]);
    const page = draw(one);
    expect(heading(page)).toBe("Performed once");
    const block = page.querySelector("[data-feature-block]")!;
    expect(block.classList).toContain("band-dinosaurs");
    const lines = [...block.children].slice(1).map((line) => line.textContent);
    expect(lines).toEqual(["Invented Hall, Testville, CA", "Invented Band, set 1, between Before Song and After Song"]);
    expect(block.querySelector('a[href="/songs/before-song"]')).not.toBeNull();
    expect(factsOf(one)).toEqual([]);
  });

  it("one studio session only: its kind as the heading, and its type said once", () => {
    const studio = row(1, { kind: "studio session", showKind: "Studio Session", set: "Studio Session", gap: null });
    const page = draw(plays([studio]));
    expect(heading(page)).toBe("Studio session only");
    const block = page.querySelector("[data-feature-block]")!;
    expect(block.textContent).not.toMatch(/studio session/i);
    expect(block.textContent).not.toContain("Before Song");
    expect(factsOf(plays([studio]))).toEqual([]);
  });

  it("five: the setlists with the song marked, no list of dates, no filter row and no key facts", () => {
    const five = plays(rowsOf(5));
    const page = draw(five);
    expect(page.querySelector(".date-entry")).toBeNull();
    expect(page.querySelector("[data-feature-block]")).toBeNull();
    expect(page.querySelector("style")?.textContent).toContain('.card-set a[href="/songs/invented-song"]');
    expect(songBar({ slug: "invented-song", rows: 5 }, "dates")).toBeNull();
    expect(factsOf(five)).toEqual([]);
  });

  it("six: the list of dates with a 'Gap' heading and the gap of each date at the right, and the key facts", () => {
    const six = plays(rowsOf(6));
    const page = draw(six);
    expect(page.querySelectorAll(".date-entry")).toHaveLength(6);
    expect(page.querySelector(".gap-heads")?.textContent).toBe("GapGap");
    // Each gap is in its own date's line, so the two stay level when a date wraps.
    expect([...page.querySelectorAll("[data-dates] > p")].map((one) => one.querySelector("[data-gap]")?.textContent ?? null)).toEqual([null, "Gap 2", "Gap 2", "Gap 2", "Gap 2", "Gap 2"]);
    expect(page.querySelector(".date-key [data-gap-note]")?.textContent).toBe(GAP_NOTE);
    expect(factsOf(six, [2, 3])).toEqual([
      ["Setlists", "6"],
      ["With a recording", "2"],
      ["Year", "1978"],
      ["Longest gap", "2 shows"],
    ]);
  });

  it("six, 'Full setlists': the setlists with the song marked, and no list of dates", () => {
    const page = draw(plays(rowsOf(6)), "setlists");
    expect(page.querySelector(".date-entry")).toBeNull();
    expect(page.querySelector("style")?.textContent).toContain('.card-set a[href="/songs/invented-song"]');
  });

  it("marks nothing on the list of dates, which draws no setlist", () => {
    expect(draw(plays(rowsOf(6))).querySelector("style")).toBeNull();
  });

  it("shows the recording mark alone: every show of a song has a setlist", () => {
    const rows = rowsOf(6);
    const page = draw(plays(rows), "dates", showsOf(rows, [2]));
    expect(page.querySelectorAll(".set-mark")).toHaveLength(0);
    expect(page.querySelectorAll('[data-show-card="2"] [data-marks] > *')).toHaveLength(1);
    expect(page.querySelector(".date-key")?.textContent).toBe(`Key:  recording${GAP_NOTE}`);
  });

  it("a year with one entry has one 'Gap' heading", () => {
    // Year 1970 has one show; 1978 has six.
    const rows = [row(7, { show: show(7, 1970) }), ...rowsOf(6)];
    expect([...draw(plays(rows)).querySelectorAll(".gap-heads")].map((one) => one.textContent)).toEqual(["Gap", "GapGap"]);
  });

  it("the key facts leave out the rows that do not count; the list has them, and one line on both tabs says so", () => {
    // Two that count, a fragment and three quotes; shows 1, 3 and 4 have a recording.
    const rows = rowsOf(6).map((one, i) => (i < 2 ? one : { ...one, kind: i === 2 ? "fragment" : "quote", gap: null }));
    expect(factsOf(plays(rows), [1, 3, 4]).slice(0, 2)).toEqual([
      ["Setlists", "2"],
      ["With a recording", "1"],
    ]);
    for (const view of ["dates", "setlists"] as const) {
      const page = draw(plays(rows), view);
      expect(page.querySelector('[role="status"]')?.textContent).toBe("6 shows");
      expect(page.textContent).toContain("2 performances, 4 more as a fragment or quote");
    }
    expect(draw(plays(rowsOf(6))).textContent).not.toContain("performances,");
  });

  it("the years have the '?' of a doubtful first or last date", () => {
    const at = (id: number, year: number, dateCertainty = "CONFIRMED") => row(id, { show: { ...show(id, year), date: { ...show(id, year).date, dateCertainty } } as PublicShowLabel });
    const years = (rows: PublicPerformance[]) => factsOf(plays(rows)).find(([label]) => /^Years?$/.test(label))?.[1];
    const rest = [at(3, 1980), at(4, 1981), at(5, 1982), at(6, 2015)];
    expect(years([at(1, 1976), at(2, 1978), ...rest])).toBe("1976–2015");
    expect(years([at(1, 1976, "POSSIBLE"), at(2, 1978), ...rest])).toBe("1976? – 2015");
    expect(years([at(1, 1976, "POSSIBLE"), at(2, 1978), ...rest.slice(0, 3), at(6, 2015, "POSSIBLE")])).toBe("1976? – 2015?");
  });

  it("six with no counted performance: no key facts, and nothing about gaps", () => {
    const page = draw(plays(rowsOf(6).map((one) => ({ ...one, kind: "fragment", gap: null }))));
    expect(page.textContent).toContain("No performance that counts, 6 as a fragment");
    expect(page.querySelectorAll(".gap-heads, [data-gap-note]")).toHaveLength(0);
    expect(factsOf(plays(rowsOf(6).map((one) => ({ ...one, kind: "fragment", gap: null }))))).toEqual([]);
  });
});

describe("what the list of dates says by each show of a song (`songDateNote`)", () => {
  it("gives a counted row its gap, and a row that does not count its kind with no gap", () => {
    const note = songDateNote([row(1), row(2, { gap: 14 }), row(3, { kind: "fragment", gap: null })]);
    const cards = showsOf([row(1), row(2), row(3)]).rows;
    expect(note(cards[0])).toEqual({ gap: null, words: null });
    expect(note(cards[1])).toEqual({ gap: "14", words: null });
    expect(note(cards[2]).gap).toBeNull();
    expect(note(cards[2]).words).toMatch(/fragment/i);
  });

  it("says nothing more for a studio session: its type is after the band already", () => {
    const note = songDateNote([row(1, { kind: "studio session", showKind: "Studio Session", gap: null })]);
    expect(note(card(row(1)))).toEqual({ gap: null, words: null });
  });
});
