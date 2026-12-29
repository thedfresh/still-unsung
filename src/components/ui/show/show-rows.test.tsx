import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ShowRow } from "@/lib/data/public/show-list-types";
import { showRowCells } from "./show-rows";

afterEach(cleanup);

/** An invented slim row. */
function row(over: Partial<ShowRow> = {}): ShowRow {
  return { id: 1, href: "/shows/invented-show", date: "1961-07", time: null, place: "Invented Hall, Testville, XX", placeHref: "/places/invented-hall", kind: null, status: null, dateDoubt: null, band: "Invented Band", theme: "band-comfort", ...over };
}

const cells = (one: ShowRow, rec = false) => [...render(<ul><li>{showRowCells(one, rec)}</li></ul>).container.querySelectorAll("li > span")];

// User, 2026-12-23: one show line for every list of shows.
describe("a slim show row", () => {
  it("draws its parts in the order of every list: the date with its marks, the place, the band with the kind", () => {
    const [date, place, band] = cells(row({ kind: "Studio session", dateDoubt: "possible date" }), true);
    expect(date.querySelector("a")?.getAttribute("href")).toBe("/shows/invented-show");
    // The "?" is about the date, so it comes before the recording mark.
    expect([...date.querySelectorAll("[data-uncertain], [data-has-recording]")].map((mark) => mark.hasAttribute("data-uncertain"))).toEqual([true, false]);
    expect(date.querySelector("[data-uncertain]")?.getAttribute("title")).toBe("Possible date");
    expect(place.textContent).toBe("Invented Hall, Testville, XX");
    expect(band.textContent).toBe("Invented Band · Studio session");
  });

  it("sets a second show's time in the date's own type, inside the date cell that never wraps (HSA-666)", () => {
    const [date] = cells(row({ date: "1979-09-24", time: "Early" }));
    expect(date.className).toBe("row-date");
    expect(date.textContent).toBe("1979-09-24 (Early)");
    // No span of its own: the time takes the date's font, size and weight.
    expect(date.querySelectorAll("span")).toHaveLength(0);
  });

  it("links the whole place line once, to the show's place, with a doubtful venue's mark inside the link", () => {
    const [, place] = cells(row({ placeDoubt: { venue: "Invented Hall", words: "possible" } }));
    const links = [...place.querySelectorAll("a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/places/invented-hall"]);
    expect(links[0].querySelector("[data-uncertain]")?.getAttribute("title")).toBe("Possible");
  });

  it("draws no recording mark unless asked, plain text for a place with no page, and says a place is not known", () => {
    const [date, place] = cells(row({ placeHref: null }));
    expect(date.querySelector("[data-has-recording]")).toBeNull();
    expect(place.querySelector("a")).toBeNull();
    cleanup();
    expect(cells(row({ place: "", placeHref: null }))[1].textContent).toBe("Place not known");
  });
});
