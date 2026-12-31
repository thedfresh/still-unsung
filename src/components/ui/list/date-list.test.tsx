import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { hiddenCardsStyle, type ShowFlags } from "@/lib/shows/show-filters";
import { inventedDate } from "@/public-server/browser/island-test-page";
import { DateList, dateSections, VenueDateList } from "./date-list";

// The two lists of dates (HSA-676): what a filter hides, and the words after a venue or a date. Invented shows.

afterEach(cleanup);

/** Invented show `id` of a year at an invented venue. */
function card(id: number, year: number, venue: string, over: Partial<PublicTimelineCard> = {}): PublicTimelineCard {
  return {
    id,
    slug: `show-${id}`,
    date: { ...inventedDate(id), dateYear: year },
    timeText: null,
    placeName: venue,
    placeLine: [{ name: venue, slug: null }],
    placeCertainty: "CONFIRMED",
    band: { name: "Invented Band", slug: "invented-band", isHunterBand: true },
    kind: null,
    statusWords: null,
    tookPlace: true,
    statusDoubt: null,
    hasRecording: false,
    lines: buildShowSetlist([]),
    listed: false,
    ...over,
  };
}

/** Six shows in each of two years: a year with a few shows would share its heading. Shows 1 and 2 are one entry. */
const CARDS = [1978, 1980].flatMap((year, y) => ["Hall", "Hall", "Barn", "Club", "Barn", "Club"].map((venue, i) => card(y * 6 + i + 1, year, venue)));

/** The list as drawn, with the style of a filter that leaves only the shows `left`: what a reader still sees. */
function filtered(left: number[]) {
  const flags = CARDS.map((one): ShowFlags => ({ id: one.id, year: one.date.dateYear, month: 1, day: 1, group: "ad-hoc", kind: "other", spoken: false, rec: false, setlist: false }));
  const css = hiddenCardsStyle(flags, new Set(left), dateSections(CARDS)) ?? "";
  const root = render(<DateList cards={CARDS} />).container;
  const style = document.createElement("style");
  style.textContent = css;
  root.append(style);
  const hidden = (selector: string) => [...root.querySelectorAll(selector)].filter((one) => getComputedStyle(one).display === "none");
  return { css, hidden, root };
}

describe("what a filter hides in the list of dates (`dateSections`)", () => {
  it("has one section for each year heading, and one roll for each entry", () => {
    expect(dateSections(CARDS).map((one) => one.ids)).toEqual([[1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12]]);
    expect(dateSections(CARDS)[0].rolls).toEqual([[1, 2], [3], [4], [5], [6]]);
  });

  it("hides one date of an entry, and keeps the entry", () => {
    const { hidden } = filtered([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(hidden("[data-show-card]").map((one) => one.getAttribute("data-show-card"))).toEqual(["1"]);
    expect(hidden("[data-roll]")).toEqual([]);
  });

  it("hides an entry with no date left, and a year with no show left", () => {
    const { hidden } = filtered([3, 4]);
    expect(hidden('[data-roll="1"]')).toHaveLength(1);
    expect(hidden('[data-roll="3"]')).toHaveLength(0);
    expect(hidden("[data-card-group]")).toHaveLength(1);
  });

  it("a song's list: a filter that leaves one entry of a year hides the second 'Gap' heading there", () => {
    const flags = CARDS.map((one): ShowFlags => ({ id: one.id, year: one.date.dateYear, month: 1, day: 1, group: "ad-hoc", kind: "other", spoken: false, rec: false, setlist: false }));
    const css = hiddenCardsStyle(flags, new Set([1, 2, 7, 9]), dateSections(CARDS, true)) ?? "";
    const root = render(<DateList cards={CARDS} note={() => ({ gap: "3", words: null })} />).container;
    const style = document.createElement("style");
    style.textContent = css;
    root.append(style);
    const shown = [...root.querySelectorAll(".gap-heads")].map((heads) => [...heads.children].filter((one) => getComputedStyle(one).display !== "none").length);
    expect(shown).toEqual([1, 2]);
    // A hidden date takes its gap with it.
    expect(root.querySelectorAll('[data-show-card="3"] [data-gap]')).toHaveLength(1);
  });

  it("corrects the year's count", () => {
    const { css } = filtered([3, 4]);
    const key = dateSections(CARDS)[0].key;
    expect(css).toContain(`[data-count-of="${key}"]`);
    expect(css).toContain("2 shows");
  });
});

describe("the words of a show in both lists", () => {
  const studio = card(1, 1978, "Invented Hall", { kind: "Studio Session" });

  it("the band, then the kind, on a page of several bands; the kind alone on a band's page", () => {
    const words = (withBand: boolean) => render(<DateList cards={[studio]} withBand={withBand} />).container.querySelector("[data-place] b")?.textContent;
    expect(words(true)).toBe("Invented Band · Studio session");
    expect(words(false)).toBe("Studio session");
  });

  it("a venue's list says the kind, the status and a doubtful place after the date", () => {
    const small = (one: PublicTimelineCard) => render(<VenueDateList cards={[one]} aside={() => null} />).container.querySelector("li li > small")?.textContent?.trim();
    expect(small(studio)).toBe("Studio session");
    expect(small(card(2, 1978, "Invented Hall", { placeCertainty: "POSSIBLE" }))).toBe("possible place");
    expect(small(card(3, 1978, "Invented Hall", { statusWords: "canceled", tookPlace: false }))).toBe("canceled");
    expect(small(card(4, 1978, "Invented Hall"))).toBeUndefined();
  });
});
