import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import type { PublicSet } from "@/lib/data/public/show-types";
import { buildShowSetlist, hasSetlist } from "@/lib/shows/setlist";
import { parsePeriod } from "@/lib/shows/period";
import { NO_BROWSER_FILTER, hiddenCardsStyle, listHeadings, type ShowFlags } from "@/lib/shows/show-filters";
import { set, song } from "@/lib/shows/test-objects";
import { lineSections, ShowLineList } from "./show-line-list";

// The show list's row (HSA-671; plan log, 2026-12-30, "One design: the row of a show with its
// setlist, and the roll-up"): the date, band and place on the left, the setlist on the right, and
// the shows that nothing but the date tells apart in one row. Invented shows at invented places.

afterEach(cleanup);

const CLUB = [
  { name: "Invented Club", slug: "invented-club" },
  { name: "Testville", slug: null },
];

/** An invented show by Comfort at the club on a day of April 1976, with no setlist, unless `over` says otherwise. */
function card(id: number, day: number, over: Partial<PublicTimelineCard> & { sets?: PublicSet[] } = {}): PublicTimelineCard {
  const { sets = [], ...rest } = over;
  return {
    id,
    slug: `1976-04-${String(day).padStart(2, "0")}`,
    date: { dateYear: 1976, dateMonth: 4, dateDay: day, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" },
    timeText: null,
    placeName: "Invented Club",
    placeLine: CLUB,
    placeCertainty: "CONFIRMED",
    band: { name: "Comfort", slug: "comfort", isHunterBand: true },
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

const draw = (cards: PublicTimelineCard[]) => render(<ShowLineList cards={cards} />).container;
const rows = (page: Element) => [...page.querySelectorAll("li.show-line")];

// The default choice of a rolled-up row's words, from globals.css: the page shows one choice each.
const CSS = readFileSync(join(__dirname, "../../../app/globals.css"), "utf8");
const DEFAULT_CHOICE = /\[data-from\] > :not\(:first-child\),[^{]+\{\s*display: none;\s*\}/.exec(CSS)?.[0].replace(/\s+/g, " ") ?? "";

/** Rules of `display` only, as the filter's style and the default choice write them. */
function rulesOf(css: string) {
  return [...css.matchAll(/([^{}]+)\{\s*display:\s*(none|inline)\s*(!important)?;?\s*\}/g)].map((match, order) => ({
    selectors: match[1].split(/,(?![^(]*\))/).map((one) => one.trim()),
    value: match[2],
    important: Boolean(match[3]),
    order,
  }));
}

/** A selector's weight, enough for these rules: each attribute and pseudo-class counts one; `:is()` counts one. */
const weight = (selector: string) => {
  const plain = selector.replace(/:is\([^)]*\)/g, "[is]");
  return (plain.match(/\[/g) ?? []).length + (plain.match(/:(nth-child|first-child|last-child)/g) ?? []).length;
};

/** The words a reader sees in `root` under the style `css`: an element hides when its winning `display` rule is `none`. */
function seen(root: Element, css: string): string {
  const rules = rulesOf(`${DEFAULT_CHOICE}${css}`);
  const hides = (element: Element) => {
    const matching = rules.flatMap((rule) => rule.selectors.filter((selector) => element.matches(selector)).map((selector) => ({ ...rule, weight: weight(selector) })));
    matching.sort((a, b) => Number(a.important) - Number(b.important) || a.weight - b.weight || a.order - b.order);
    return matching.at(-1)?.value === "none";
  };
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (node instanceof Element && (hides(node) || node.classList.contains("sr-only"))) return "";
    const inner = [...node.childNodes].map(walk).join("");
    // A block (a line, a paragraph, a date of the columns) is its own words.
    return node instanceof Element && /^(H3|P|LI|DIV)$/.test(node.tagName) ? ` ${inner} ` : inner;
  };
  return walk(root).replace(/\s+/g, " ").trim();
}

/** The style the list's filter draws when only `shown` show. */
function styleFor(cards: PublicTimelineCard[], shown: number[], headings: "year" | "month" = "year"): string {
  return hiddenCardsStyle(cards.map((one) => ({ id: one.id }) as ShowFlags), new Set(shown), lineSections(cards), headings) ?? "";
}

describe("a row of one show", () => {
  it("draws the date as the show's link, the band beside it, the place line as one link, and the setlist", () => {
    const page = draw([card(1, 2, { sets: [set([song(1, "Alpha", { workSlug: "alpha" })])] })]);
    const [row] = rows(page);
    expect(row.getAttribute("data-show-card")).toBe("1");
    expect(row.className).toMatch(/band-stripe/);
    const heading = within(row as HTMLElement).getByRole("heading", { level: 3 });
    expect(within(heading).getByRole("link").getAttribute("href")).toBe("/shows/1976-04-02");
    expect(row.querySelector("[data-card-band]")?.textContent).toBe("Comfort");
    expect(row.querySelector("[data-place] a")?.getAttribute("href")).toBe("/places/invented-club");
    expect(row.querySelector("[data-set-line]")?.textContent).toContain("Alpha");
  });

  it("keeps every mark of the card: doubt, recording, kind of show, sung by someone else, from memory, tape cut and notes", () => {
    const sets = [
      set(
        [
          song(1, "Alpha", { playedCertainty: "PROBABLE" }),
          song(2, "Beta", { vocals: [{ id: 90, name: "Invented Singer", personSlug: null, isHunter: false, role: "LEAD", songLead: true, partWords: null }] }),
          song(3, "Gamma", { cutAtEnd: true, extent: "ABORTED", counting: "aborted" }),
        ],
        { incompleteReason: "Inferred from the tape" },
      ),
    ];
    const one = card(1, 2, { sets, hasRecording: true, kind: "Interview", date: { ...card(1, 2).date, dateCertainty: "POSSIBLE" } });
    const row = rows(draw([one]))[0];
    const head = row.querySelector("[data-card-header]")!;
    expect(head.querySelector("h3 [data-uncertain]")?.getAttribute("title")).toBe("Possible date");
    expect(within(head as HTMLElement).getByRole("img", { name: "Has a recording" })).toBeTruthy();
    expect(row.querySelector("[data-card-band]")?.textContent).toBe("Comfort · Interview");
    expect(row.querySelector("[data-from-memory]")).not.toBeNull();
    expect(row.querySelector("[data-sung-by-other]")).not.toBeNull();
    expect(row.querySelector("[data-tape-cut]")).not.toBeNull();
    expect(row.querySelector("[data-card-notes]")?.textContent).toContain("Setlist incomplete: inferred from the tape");
  });

  it('says "Place not known" for a show with no public place', () => {
    expect(rows(draw([card(1, 2, { placeLine: [] })]))[0].querySelector("[data-place]")?.textContent).toBe("Place not known");
  });
});

describe("a row of several shows (the roll-up)", () => {
  const three = [card(1, 2), card(2, 3), card(3, 4, { timeText: "Midnight" })];
  const five = [card(1, 2), card(2, 3), card(3, 16), card(4, 17), card(5, 18)];

  it("gives two or three shows each date its own line, the band once, the place once and their count", () => {
    const page = draw(three);
    expect(rows(page)).toHaveLength(1);
    const row = rows(page)[0];
    expect(row.getAttribute("data-roll")).toBe("1");
    expect([...row.querySelectorAll("h3 a")].map((link) => link.getAttribute("href"))).toEqual(["/shows/1976-04-02", "/shows/1976-04-03", "/shows/1976-04-04"]);
    expect(row.querySelectorAll("[data-card-band]")).toHaveLength(1);
    // The page's order: the dates, then the band (drawn beside the first date), then the place.
    expect(seen(row, "")).toBe("1976-04-02 1976-04-03 1976-04-04 (Midnight) Comfort Invented Club, Testville 3 shows, no setlist known");
  });

  it("gives four or more the first and last date on the left and every date in columns on the right", () => {
    const row = rows(draw(five))[0];
    expect(row.querySelector("h3")?.querySelector("a")).toBeNull();
    expect(seen(row.querySelector("h3")!, "")).toBe("1976-04-02 to 04-18");
    const columns = row.querySelector(".line-body .line-dates")!;
    expect([...columns.querySelectorAll("a")].map((link) => link.textContent)).toEqual(
      ["02", "03", "16", "17", "18"].map((day) => `1976-04-${day}, Invented Club, Testville`),
    );
    expect(seen(row.querySelector(".line-body")!, "")).toContain("5 shows, no setlist known");
  });

  it("keeps the dates and the count true when a filter hides some of the row's shows", () => {
    // Lines: the first show hidden; the band stays beside the first date left.
    let row = rows(draw(three))[0];
    expect(seen(row, styleFor(three, [2, 3]))).toBe("1976-04-03 1976-04-04 (Midnight) Comfort Invented Club, Testville 2 shows, no setlist known");
    expect(seen(row, styleFor(three, [3]))).toBe("1976-04-04 (Midnight) Comfort Invented Club, Testville No setlist known");
    cleanup();
    // Columns: the first and the last show hidden.
    row = rows(draw(five))[0];
    const style = styleFor(five, [2, 3, 4]);
    expect(seen(row.querySelector("h3")!, style)).toBe("1976-04-03 to 04-17");
    expect(seen(row.querySelector(".line-body")!, style)).toBe("3 shows, no setlist known 1976-04-03 1976-04-16 1976-04-17");
    expect(seen(row.querySelector("h3")!, styleFor(five, [3]))).toBe("1976-04-16");
    // No show left: the row hides.
    expect(seen(row, styleFor(five, []))).toBe("");
  });

  it("starts a new row at a show with a setlist, and never rolls across a year or a month", () => {
    const listed = card(2, 3, { sets: [set([song(1, "Alpha")])] });
    expect(rows(draw([card(1, 2), listed, card(3, 4)]))).toHaveLength(3);
    cleanup();
    const nextYear = { ...card(2, 3), date: { ...card(2, 3).date, dateYear: 1977 } };
    expect(rows(draw([card(1, 2), nextYear]))).toHaveLength(2);
    cleanup();
    // A run at the club from April 29 to May 2: a row of two in each month, each date on its own line.
    const page = draw([card(1, 29), card(2, 30), inMay(card(3, 1)), inMay(card(4, 2))]);
    expect(rows(page).map((row) => row.querySelectorAll("h3 a").length)).toEqual([2, 2]);
    expect(rows(page)[1].closest("[data-card-group]")?.getAttribute("data-card-group")).toBe("1976-5");
  });

  it('keeps the "?" of a doubtful first or last date in the range heading', () => {
    const doubtful = (one: PublicTimelineCard): PublicTimelineCard => ({ ...one, date: { ...one.date, dateCertainty: "POSSIBLE" } });
    const row = rows(draw([doubtful(card(1, 2)), card(2, 3), card(3, 16), doubtful(card(4, 17))]))[0];
    const heading = row.querySelector("h3[data-range]")!;
    expect(heading.querySelector("[data-from] > :first-child [data-uncertain]")).not.toBeNull();
    expect(heading.querySelector("[data-to] > :last-child [data-uncertain]")).not.toBeNull();
    expect(heading.querySelector("[data-to] > :nth-child(2) [data-uncertain]")).toBeNull();
  });

  it('says "No setlist known" in a row of one show with no setlist', () => {
    expect(seen(rows(draw([card(1, 2)]))[0].querySelector(".line-body")!, "")).toBe("No setlist known");
  });
});

/** The same show in May 1976. */
function inMay(one: PublicTimelineCard): PublicTimelineCard {
  return { ...one, slug: one.slug?.replace("-04-", "-05-") ?? null, date: { ...one.date, dateMonth: 5 } };
}

describe("the headings of the list: years, or the months of one year", () => {
  const yearOnly = card(9, 1, { slug: "1976", placeLine: [{ name: "Other Club", slug: "other-club" }], date: { ...card(9, 1).date, dateMonth: null, dateDay: null } });
  const list = [yearOnly, card(1, 2), card(2, 3, { placeLine: [{ name: "Other Club", slug: "other-club" }] }), inMay(card(3, 4))];
  const headings = (page: Element, kind: "year" | "month") => [...page.querySelectorAll(`[data-${kind}-heading]`)].map((one) => one.textContent);

  it("draws a heading for each year and for each month, each with its count; the year-only shows come first, under \"Month not known\"", () => {
    const page = draw(list);
    expect(headings(page, "year")).toEqual(["1976, open the page of this year4 shows"]);
    expect(headings(page, "month")).toEqual(["Month not known1 show", "April2 shows", "May1 show"]);
    // The months' headings hide by default (`line-month`); the filter's style shows them.
    expect(page.querySelectorAll(".line-month")).toHaveLength(3);
  });

  it("shows the months' headings for a filter inside one year, and the years' for any other", () => {
    expect(listHeadings({ ...NO_BROWSER_FILTER, dates: parsePeriod("1976") })).toBe("month");
    expect(listHeadings({ ...NO_BROWSER_FILTER, dates: parsePeriod("1976-03--1976-05") })).toBe("month");
    expect(listHeadings({ ...NO_BROWSER_FILTER, dates: parsePeriod("1976-1977") })).toBe("year");
    expect(listHeadings(NO_BROWSER_FILTER)).toBe("year");
    const all = list.map((one) => one.id);
    expect(styleFor(list, all, "month")).toBe("[data-year-heading]{display:none!important}[data-month-heading]{display:flex!important}");
    expect(styleFor(list, all, "year")).toBe("");
  });

  it("counts the shows left under each heading, and hides a month with none left", () => {
    // Show 2 hidden: April has one show left; May (show 3) hidden: its month hides.
    const style = styleFor(list, [9, 1], "month");
    expect(style).toContain('[data-count-of="1976-4"]::after{content:"1 show"}');
    expect(style).toContain('[data-count-of="1976"]::after{content:"2 shows"}');
    expect(style).not.toContain('[data-count-of="1976-null"]');
    expect(style).toMatch(/\[data-card-group="1976-5"\][^{]*\{display:none!important\}/);
    expect(style).not.toMatch(/\[data-card-group="1976"\][,{]/);
  });
});
