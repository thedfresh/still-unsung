import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DateList } from "@/components/ui/list/date-list";
import { bandViewHref, bandViewOf } from "@/lib/bands/band-views";
import type { PublicBandMember, PublicBandPage } from "@/lib/data/public/band-types";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import type { PublicSet } from "@/lib/data/public/show-types";
import { buildShowSetlist, hasSetlist } from "@/lib/shows/setlist";
import { NO_LINK_FILTERS } from "@/lib/shows/link-filters";
import { bandBar } from "@/lib/shows/record-bars";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { set, song } from "@/lib/shows/test-objects";
import { BandMembers } from "./band-sections";
import { BandShows } from "./band-shows";

// The band page's list of dates and its two tabs (HSA-675; plan log, 2026-12-30, "One design: the
// list of dates on band and place pages"; drawings `Comfort`, `ComfortSetlists`). Invented shows
// of an invented band at invented places.

vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
afterEach(cleanup);

const CLUB = [
  { name: "Invented Club", slug: "invented-club" },
  { name: "Testville", slug: null },
];
const BARN = [{ name: "Invented Barn", slug: "invented-barn" }];
const BAND = { name: "Invented Band", slug: "invented-band", isHunterBand: true };

/** An invented show of the band at the club on a day of May 1978, with no setlist, unless `over` says otherwise. */
function card(id: number, day: number, over: Partial<PublicTimelineCard> & { sets?: PublicSet[] } = {}): PublicTimelineCard {
  const { sets = [], ...rest } = over;
  return {
    id,
    slug: `1978-05-${String(day).padStart(2, "0")}-${id}`,
    date: { dateYear: 1978, dateMonth: 5, dateDay: day, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" },
    timeText: null,
    placeName: "Invented Club",
    placeLine: CLUB,
    placeCertainty: "CONFIRMED",
    band: BAND,
    kind: null,
    statusWords: null,
    tookPlace: true,
    statusDoubt: null,
    hasRecording: false,
    lines: buildShowSetlist(sets),
    listed: hasSetlist(sets),
    ...rest,
  };
}

/** The facts of a card, as the pill row reads them. */
const flagOf = (one: PublicTimelineCard): ShowFlags => ({ id: one.id, year: 1978, month: 5, day: one.date.dateDay, group: "ad-hoc", kind: "other", spoken: false, rec: one.hasRecording, setlist: one.listed });

const SETLIST = [set([song(1, "Invented Song", { workSlug: "invented-song" })])];

/** Seven shows: three in a row at the club (one with a setlist, one at midnight), then the barn, then the club twice more. */
const CARDS = [
  card(1, 11),
  card(2, 12, { timeText: "Midnight", sets: SETLIST, hasRecording: true }),
  card(3, 13, { timeText: "Afternoon" }),
  card(4, 14, { placeLine: BARN, placeName: "Invented Barn", kind: "Studio Session" }),
  card(5, 15),
  card(6, 16),
  card(7, 17),
];

/** A band page with these shows, as the band page's sections read it. */
const band = (cards: PublicTimelineCard[]) => ({ slug: "invented-band", shows: { rows: cards, flags: cards.map(flagOf), span: { first: 1978, last: 1978 } } }) as unknown as PublicBandPage;

describe("the list of dates", () => {
  it("puts shows in a row at one venue in one entry, each date on its own line, with the band's colour on the left edge", () => {
    const page = render(<DateList cards={CARDS} />).container;
    const entries = [...page.querySelectorAll("li.date-entry")];
    expect(entries.map((one) => one.querySelectorAll("[data-dates] > p").length)).toEqual([3, 1, 3]);
    for (const one of entries) expect(one.className).toContain("band-stripe");
    // The venue once per entry, beside the dates; the kind of show after it.
    expect(entries[0].querySelectorAll("[data-place]")).toHaveLength(1);
    expect(entries[1].querySelector("[data-place]")?.textContent).toBe("Invented Barn Studio session");
    // One heading for the year, with its count.
    expect(within(page).getByRole("heading", { level: 2 }).textContent).toBe("1978");
    expect(page.textContent).toContain("7 shows");
  });

  it("lets a screen reader hear each date with its venue, and the marks for a setlist and a recording", () => {
    const page = render(<DateList cards={CARDS} />).container;
    const link = within(page).getByRole("link", { name: /^1978-05-12/ });
    expect(link.textContent).toBe("1978-05-12 Midnight, Invented Club, Testville");
    const line = link.closest("p")!;
    expect(within(line).getAllByRole("img").map((one) => one.getAttribute("aria-label"))).toEqual(["Has a setlist", "Has a recording"]);
    // The marks come before the date.
    expect(line.firstElementChild?.hasAttribute("data-marks")).toBe(true);
  });

  it("has one fixed width for the date column, so every venue starts at the same point", () => {
    const css = readFileSync(join(__dirname, "../../../app/globals.css"), "utf8");
    const rule = /\.date-entry \{([^}]*)\}/.exec(css)?.[1] ?? "";
    // One width at every screen size: never a width that follows the content.
    expect(rule.match(/grid-cols-\[[^\]]*\]/g)).toEqual(["grid-cols-[11.25rem_minmax(0,1fr)]"]);
  });

  it("draws a range of dates as two parts, so it wraps after \"to\" and never inside a date", () => {
    const range = card(8, 17, { date: { ...card(8, 17).date, dateEndYear: 1978, dateEndMonth: 5, dateEndDay: 19 } });
    const link = within(render(<DateList cards={[range]} />).container).getByRole("link", { name: /^1978-05-17/ });
    expect([...link.querySelectorAll("[data-day]")].map((part) => part.textContent)).toEqual(["1978-05-17 to", "1978-05-19"]);
    expect(link.textContent).toBe("1978-05-17 to 1978-05-19, Invented Club, Testville");
  });

  it("has no song counts", () => {
    const page = render(<DateList cards={CARDS} />).container;
    expect(page.textContent).not.toMatch(/\d+\s+songs?\b/i);
  });
});

describe("the band page's tabs", () => {
  it("reads each tab from its own address", () => {
    expect(bandViewHref("/bands/invented-band", "dates")).toBe("/bands/invented-band");
    expect(bandViewHref("/bands/invented-band", "setlists")).toBe("/bands/invented-band?view=setlists");
    expect(bandViewOf(new URLSearchParams("view=setlists"))).toBe("setlists");
    expect(bandViewOf({ view: "other" })).toBe("dates");
    expect(bandViewOf({})).toBe("dates");
  });

  it("the Shows tab is the list of dates, with no filter bar", () => {
    const page = render(<BandShows band={band(CARDS)} view="dates" tabbed filters={null} />).container;
    expect(page.querySelectorAll("li.date-entry").length).toBeGreaterThan(0);
    expect(within(page).queryByRole("search")).toBeNull();
  });

  it("the Full setlists tab has the filter bar, with no Band pill, over rows that leave the band out", () => {
    const page = render(<BandShows band={band(CARDS)} view="setlists" tabbed filters={{ bar: bandBar({ slug: "invented-band", totalShows: 7 }, "setlists")!, links: NO_LINK_FILTERS, passing: null }} />).container;
    const bar = within(page).getByRole("search");
    expect(within(bar).queryByRole("button", { name: "Band" })).toBeNull();
    expect([...bar.querySelectorAll("button[data-pill], button")].map((one) => one.textContent?.trim()).filter(Boolean)).toEqual(expect.arrayContaining(["Dates", "Place", "Song", "Has a setlist", "Has a recording"]));
    expect(within(bar).queryByRole("button", { name: "Band or player" })).toBeNull();
    expect(page.querySelectorAll("li.show-line").length).toBeGreaterThan(0);
    expect(page.querySelector("[data-card-band] b")).toBeNull();
    expect(page.textContent).not.toMatch(/\d+\s+songs?\b/i);
  });

  it("a band with a few shows has its setlists on the page, with no filter bar", () => {
    const page = render(<BandShows band={band(CARDS.slice(0, 3))} view="dates" tabbed={false} filters={null} />).container;
    expect(page.querySelectorAll("li.show-line").length).toBeGreaterThan(0);
    expect(page.querySelector("li.date-entry")).toBeNull();
    expect(within(page).queryByRole("search")).toBeNull();
  });
});

describe("the members", () => {
  it("are a block in columns: two on a phone, three on a wide screen", () => {
    const member = (id: number, name: string): PublicBandMember => ({
      id,
      person: { id, slug: null, name },
      instruments: ["guitar"],
      sings: false,
      date: { dateYear: 1977, dateMonth: 5, dateDay: null, dateEndYear: 1978, dateEndMonth: 6, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" },
      certainty: "CONFIRMED",
    });
    const page = render(<BandMembers members={[member(1, "Ann Invented"), member(2, "Bo Invented"), member(3, "Cy Invented")]} />).container;
    const list = within(page).getByRole("list");
    expect(list.className).toContain("grid-cols-2");
    expect(list.className).toContain("md:grid-cols-3");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    // After a dot on a wide screen; on a phone the dot goes and the dates take their own line (`ComfortPhone`).
    expect(items[0].textContent).toBe("Ann Inventedguitar · May 1977 – June 1978");
    expect(within(items[0]).getByText("May 1977 – June 1978").className).toBe("max-md:block");
    expect(within(items[0]).getByText("·").className).toBe("max-md:hidden");
  });
});
