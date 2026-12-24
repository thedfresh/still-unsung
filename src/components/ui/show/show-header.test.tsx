import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PublicShow, PublicShowLink } from "@/lib/data/public/show-types";
import { show } from "@/lib/shows/test-objects";
import { ShowHeader } from "./show-header";

afterEach(cleanup);

const draw = (over: Partial<PublicShow> = {}, prev: PublicShowLink | null = null, next: PublicShowLink | null = null) =>
  render(<ShowHeader show={show(over)} prev={prev} next={next} view="complete" />).container;

// The eyebrow names the show type only when it is not the usual one (item 133). The import stored
// the usual type as "Public Performance", so the check ignores case.
describe("ShowHeader eyebrow", () => {
  it("shows no type for a show stored with the ordinary type, in either case", () => {
    expect(draw({ showType: "Public performance" }).textContent).not.toMatch(/public performance/i);
    expect(draw({ showType: "Public Performance" }).textContent).not.toMatch(/public performance/i);
  });

  it("shows the type of any other show", () => {
    expect(draw({ showType: "Radio session" }).textContent).toContain("Radio session");
  });
});

// HSA-567: the header holds the show's identity only.
describe("ShowHeader identity", () => {
  it("says the label beside the date, the place, the scheduled time on its own line, then the event name, and no facts, bill or notes", () => {
    const page = draw({
      timeParts: { label: "Late", clock: "10 PM" },
      event: "Test Fest",
      billedAs: "Invented Billing",
      bill: [{ id: 1, role: "opener", name: "Invented Act", certainty: "CONFIRMED" }],
      hunterCertainty: "POSSIBLE",
      pageText: "Invented page text.",
    });
    expect(page.querySelector("[data-show-place]")?.textContent).toBe("Test Hall");
    expect(page.querySelector("h1")?.textContent).toMatch(/1980 \(Late\)$/);
    expect(page.querySelector("[data-show-time]")?.textContent).toBe("Scheduled Time: 10 PM");
    expect(draw().querySelector("[data-show-time]")).toBeNull();
    // The name as billed: no year and no kind (user, 2026-12-22).
    expect(page.querySelector("[data-show-event]")?.textContent).toBe("Test Fest");
    for (const gone of ["Invented Billing", "Invented Act", "Hunter performed", "Invented page text", "At a glance"]) expect(page.textContent).not.toContain(gone);
  });

  it("marks a doubtful date and place with the '?' mark, and a firm one with nothing", () => {
    const firm = draw();
    expect(firm.querySelector("[data-uncertain]")).toBeNull();
    // A public page flags only "possible" and "not known" (HSA-411).
    const doubtful = draw({ date: { ...show().date, dateCertainty: "POSSIBLE" }, placeCertainty: "POSSIBLE" });
    expect(doubtful.querySelector("h1 [data-uncertain]")?.textContent).toMatch(/^\?/);
    expect(doubtful.querySelector("[data-show-place] [data-uncertain]")?.textContent).toMatch(/^\?/);
  });

  it("says the status of a show that did not take place", () => {
    expect(draw({ statusWords: "Canceled" }).querySelector("[data-show-status]")?.textContent).toBe("Canceled");
    expect(draw().querySelector("[data-show-status]")).toBeNull();
  });

  it("says a doubt that the show took place on the date's one mark, with no status badge", () => {
    const statusDoubt = "not certain that this show took place";
    const page = draw({ statusDoubt });
    expect(page.querySelector("[data-show-status]")).toBeNull();
    expect(page.querySelector("h1 [data-uncertain]")?.getAttribute("title")).toBe("Not certain that this show took place");
    const both = draw({ statusDoubt, date: { ...show().date, dateCertainty: "POSSIBLE" } });
    expect([...both.querySelectorAll("h1 [data-uncertain]")].map((mark) => mark.getAttribute("title"))).toEqual(["Possible date; not certain that this show took place"]);
  });

  it("shows previous and next as pills with the date (and time) and the venue; a year-only show reads as its year", () => {
    const prev = { slug: "p", label: "1978, Test Barn", date: "1978", place: "Test Barn", dateDoubt: null, placeDoubt: "possible" };
    const next = { slug: "n", label: "1980-11-15 (Early), Test Club", date: "1980-11-15 (Early)", place: "Test Club", dateDoubt: null, placeDoubt: null };
    const nav = draw({}, prev, next).querySelector('nav[data-show-neighbours="top"]')!;
    const links = [...nav.querySelectorAll("a")];
    // The arrows are hidden from screen readers; the words before and between are for them only.
    expect(links[0].textContent).toBe("‹Previous show: 1978, Test Barn?Possible");
    expect(links[1].textContent).toBe("Next show: 1980-11-15 (Early), Test Club›");    expect(nav.textContent).not.toMatch(/songs?\b/);
  });
});
