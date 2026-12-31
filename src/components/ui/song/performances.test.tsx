import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import type { PublicPerformance, PublicPerformances, PublicShowLabel } from "@/lib/data/public/work-types";
import { NO_PERFORMANCE_LINE } from "@/lib/data/wording";
import { NO_LINK_FILTERS } from "@/lib/shows/link-filters";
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
    hasRecording: false,
    mark: null,
    band: { name: "Invented Band", slug: null },
    showBand: { slug: "dinosaurs", isHunterBand: true },
    set: "Set 1",
    ...over,
  };
}

/** The show card of a row's show: a different venue for each, so each is an entry of its own. */
function card(one: PublicPerformance): PublicTimelineCard {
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
    listed: false,
  };
}

/** The performances of `rows`, as the read gives them: counted rows are those played. */
function plays(rows: PublicPerformance[]): PublicPerformances {
  const played = rows.filter((one) => one.kind === "played");
  const cards = rows.map(card);
  const flags = cards.map((one): ShowFlags => ({ id: one.id, year: 1978, month: 4, day: 1, group: "ad-hoc", kind: "other", spoken: false, rec: false, setlist: false }));
  return {
    total: played.length,
    first: played[0]?.show ?? null,
    last: played.at(-1)?.show ?? null,
    longestGap: played.length > 1 ? { gap: 2, from: show(1, 1976), show: show(2, 1978) } : null,
    rows,
    shows: { rows: cards, flags, span: cards.length > 0 ? { first: 1978, last: 1978 } : null },
  };
}

const rowsOf = (count: number) => Array.from({ length: count }, (_, i) => row(i + 1));

function draw(performances: PublicPerformances, view: "dates" | "setlists" = "dates"): HTMLElement {
  const bar = songBar({ slug: "invented-song", rows: performances.rows.length }, view);
  const filters = bar && { bar, links: NO_LINK_FILTERS, passing: null };
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(<Performances slug="invented-song" plays={performances} view={view} filters={filters} />);
  return page;
}

const heading = (page: HTMLElement) => page.querySelector("h2")?.textContent;

describe("the song page's performances, by the number of rows (HSA-664, HSA-677)", () => {
  it("none: the plain empty line under the heading, and no key facts", () => {
    const page = draw(plays([]));
    expect(heading(page)).toBe("Performances");
    expect(page.textContent).toContain(NO_PERFORMANCE_LINE);
    expect(songKeyFacts(plays([]))).toEqual([]);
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
    expect(songKeyFacts(one)).toEqual([]);
  });

  it("one studio session only: its kind as the heading, and its type said once", () => {
    const studio = row(1, { kind: "studio session", showKind: "Studio Session", set: "Studio Session", gap: null });
    const page = draw(plays([studio]));
    expect(heading(page)).toBe("Studio session only");
    const block = page.querySelector("[data-feature-block]")!;
    expect(block.textContent).not.toMatch(/studio session/i);
    expect(block.textContent).not.toContain("Before Song");
    expect(songKeyFacts(plays([studio]))).toEqual([]);
  });

  it("five: the setlists with the song marked, no list of dates, no filter row and no key facts", () => {
    const five = plays(rowsOf(5));
    const page = draw(five);
    expect(page.querySelector(".date-entry")).toBeNull();
    expect(page.querySelector("[data-feature-block]")).toBeNull();
    expect(page.querySelector("style")?.textContent).toContain('.card-set a[href="/songs/invented-song"]');
    expect(songBar({ slug: "invented-song", rows: 5 }, "dates")).toBeNull();
    expect(songKeyFacts(five)).toEqual([]);
  });

  it("six: the list of dates with a 'Gap' heading and the gap of each date at the right, and the key facts", () => {
    const six = plays(rowsOf(6));
    const page = draw(six);
    expect(page.querySelectorAll(".date-entry")).toHaveLength(6);
    expect(page.querySelector(".gap-heads")?.textContent).toContain("Gap");
    expect([...page.querySelectorAll("[data-gaps] p")].map((one) => one.textContent)).toEqual(["", "Gap 2", "Gap 2", "Gap 2", "Gap 2", "Gap 2"]);
    const facts = songKeyFacts(six);
    expect(facts.map((fact) => fact.label)).toEqual(["Documented performances", "First", "Last", "Longest gap, 1976 to 1978"]);
    expect(facts[0].value).toBe("6");
    expect(facts[3].value).toBe("2 shows");
  });

  it("six, 'Full setlists': the setlists with the song marked, and no list of dates", () => {
    const page = draw(plays(rowsOf(6)), "setlists");
    expect(page.querySelector(".date-entry")).toBeNull();
    expect(page.querySelector("style")?.textContent).toContain('.card-set a[href="/songs/invented-song"]');
  });

  it("six with no counted performance: no key facts", () => {
    expect(songKeyFacts(plays(rowsOf(6).map((one) => ({ ...one, kind: "fragment", gap: null }))))).toEqual([]);
  });
});

describe("what the list of dates says by each show of a song (`songDateNote`)", () => {
  it("gives a counted row its gap, and a row that does not count its kind with no gap", () => {
    const note = songDateNote([row(1), row(2, { gap: 14 }), row(3, { kind: "fragment", gap: null })]);
    const cards = plays([row(1), row(2), row(3)]).shows.rows;
    expect(note(cards[0])).toEqual({ gap: null, words: null });
    expect(note(cards[1])).toEqual({ gap: "14", words: null });
    expect(note(cards[2]).gap).toBeNull();
    expect(note(cards[2]).words).toMatch(/fragment/i);
  });

  it("says nothing more for a studio session: its type is after the band already", () => {
    const note = songDateNote([row(1, { kind: "studio session", showKind: "Studio Session", gap: null })]);
    expect(note(plays([row(1)]).shows.rows[0])).toEqual({ gap: null, words: null });
  });

  it("keeps the gap of the counted row when the same show also has a fragment", () => {
    const note = songDateNote([row(2, { kind: "fragment", gap: null }), row(2, { gap: 3 })]);
    expect(note(plays([row(2)]).shows.rows[0])).toEqual({ gap: "3", words: null });
  });
});
