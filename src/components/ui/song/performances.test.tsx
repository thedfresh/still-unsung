import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { yearChart } from "@/lib/data/counting/year-chart";
import type { PublicPerformance, PublicPerformances, PublicShowLabel } from "@/lib/data/public/work-types";
import { GAP_NOTE, NO_PERFORMANCE_LINE } from "@/lib/data/wording";
import { Performances, songKeyFacts } from "./performances";
import { YearChartBars } from "./year-chart";

// The song page by its size (HSA-664): the performances part and the key facts for 0, 1 (counted),
// 1 (studio only), 5 and 6 rows, the columns a table leaves out, and the year chart's HTML. The
// island is the table itself here (`island`), drawn with the plain browser's router parts. All
// names are invented.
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

/** The performances of `rows`, as the read gives them: counted rows are those played. */
function plays(rows: PublicPerformance[]): PublicPerformances {
  const played = rows.filter((one) => one.kind === "played");
  return {
    total: played.length,
    first: played[0]?.show ?? null,
    last: played.at(-1)?.show ?? null,
    longestGap: played.length > 1 ? { gap: 2, from: show(1, 1976), show: show(2, 1978) } : null,
    rows,
    yearChart: null,
  };
}

const rowsOf = (count: number) => Array.from({ length: count }, (_, i) => row(i + 1));

function draw(performances: PublicPerformances): HTMLElement {
  const page = document.createElement("div");
  page.innerHTML = renderToStaticMarkup(<Performances plays={performances} />);
  return page;
}

const heading = (page: HTMLElement) => page.querySelector("h2")?.textContent;

describe("the song page's performances, by the number of rows (HSA-664)", () => {
  it("none: the plain empty line, no table and no key facts", () => {
    const page = draw(plays([]));
    expect(heading(page)).toBe("Performances");
    expect(page.textContent).toContain(NO_PERFORMANCE_LINE);
    expect(page.querySelector("table")).toBeNull();
    expect(page.textContent).not.toContain(GAP_NOTE);
    expect(songKeyFacts(plays([]))).toEqual([]);
  });

  it("one counted: 'Performed once' and the feature block with the venue, then the band, the set and the songs on each side", () => {
    const one = plays([row(1)]);
    const page = draw(one);
    expect(heading(page)).toBe("Performed once");
    expect(page.querySelector("table")).toBeNull();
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
    // Only the band: the songs on each side say nothing for a session.
    expect(block.textContent).not.toContain("Before Song");
    expect(songKeyFacts(plays([studio]))).toEqual([]);
  });

  it("five: the table with no key facts and no gap", () => {
    const five = plays(rowsOf(5));
    const page = draw(five);
    expect(heading(page)).toBe("Performances");
    expect(page.querySelectorAll("tbody tr")).toHaveLength(5);
    expect(page.querySelector("[data-feature-block]")).toBeNull();
    expect(page.querySelector("thead")?.textContent).not.toContain("Gap");
    expect(page.textContent).not.toContain(GAP_NOTE);
    expect(songKeyFacts(five)).toEqual([]);
  });

  it("six: the table and the key facts, the count once as a bare figure, the gap with its unit and its years", () => {
    const six = plays(rowsOf(6));
    expect(draw(six).querySelectorAll("tbody tr")).toHaveLength(6);
    const facts = songKeyFacts(six);
    expect(facts.map((fact) => fact.label)).toEqual(["Documented performances", "First", "Last", "Longest gap, 1976 to 1978"]);
    expect(facts[0].value).toBe("6");
    expect(facts[3].value).toBe("2 shows");
  });

  it("six with no counted performance: no key facts", () => {
    expect(songKeyFacts(plays(rowsOf(6).map((one) => ({ ...one, kind: "fragment", gap: null }))))).toEqual([]);
  });
});

describe("the performances table's columns", () => {
  it("leaves out a column with no value in any row, and the gap line goes with the Gap column", () => {
    const page = draw(plays(rowsOf(6).map((one) => ({ ...one, before: null, gap: null }))));
    const headings = [...page.querySelectorAll("thead th")].map((th) => th.textContent ?? "");
    expect(headings.some((text) => text.includes("Previous song"))).toBe(false);
    expect(headings.some((text) => text.includes("Gap"))).toBe(false);
    expect(headings.some((text) => text.includes("Next song"))).toBe(true);
    expect(page.textContent).not.toContain(GAP_NOTE);
    expect(draw(plays(rowsOf(6))).textContent).toContain(GAP_NOTE);
  });

  it("gives a phone row its date and band, its venue, then the set and the song before, with no labels", () => {
    const tr = draw(plays(rowsOf(2))).querySelector("tbody tr")!;
    expect(tr.hasAttribute("data-compact")).toBe(true);
    const at = (place: string) => [...tr.querySelectorAll(`[data-phone="${place}"]`)].map((cell) => cell.textContent);
    expect(at("count")).toEqual(["Invented Band"]);
    expect(at("line")).toEqual(["Invented Hall, Testville, CA", "Set 1 · after Before Song"]);
  });

  it("says a studio session once in its row: after the band, not again as the set", () => {
    const studio = row(2, { kind: "studio session", showKind: "Studio Session", set: "Studio Session", gap: null });
    const page = draw(plays([row(1), studio]));
    const cells = page.querySelectorAll("tbody tr")[1].textContent ?? "";
    expect(cells.match(/studio session/gi)).toHaveLength(1);
  });
});

describe("the year chart's HTML", () => {
  const chart = yearChart(Array.from({ length: 24 }, (_, i) => ({ year: 1970 + (i % 12), group: i < 12 ? "comfort" : "robert-hunter" })))!;

  it("draws one bar a year, stacked in the band colours, with the highest count named; no script", () => {
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(<YearChartBars chart={chart} />);
    const figure = page.querySelector("[data-year-chart]")!;
    expect(figure.querySelectorAll("[title]")).toHaveLength(55);
    expect(figure.querySelector(".band-comfort.bg-band-bar")).not.toBeNull();
    expect(figure.querySelector("script")).toBeNull();
    // A screen reader reads the name and each year with a performance; the bars are hidden from it.
    expect(figure.getAttribute("aria-labelledby")).toBe("year-chart-name");
    expect(figure.querySelector("figcaption")?.textContent).toBe("Performances by year, 1961 to 2015");
    expect(figure.querySelector('[aria-hidden="true"] [title="1970: 2 performances"]')).not.toBeNull();
    const years = [...figure.querySelectorAll("ul li")].map((li) => li.textContent);
    expect(years).toHaveLength(12);
    expect(years[0]).toBe("1970: 2 performances (Solo 1, Comfort 1)");
    expect(figure.querySelector('[aria-hidden="true"] span.absolute')?.textContent).toBe(String(chart.highest));
  });
});
