import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { filterHref, ShowFilterBar, type ShowFilterData } from "./show-filter-bar";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), useSearchParams: () => new URLSearchParams() }));

afterEach(cleanup);
beforeEach(() => replace.mockClear());

const SPAN = { first: 1961, last: 2014 };

/** Invented counts: the six groups, and three years. */
function data(query: Partial<ShowListQuery> = {}): ShowFilterData {
  const full = { ...PLAIN_SHOW_LIST, ...query };
  return {
    query: full,
    total: 12,
    years: [
      { year: 1961, count: 1 },
      { year: 1978, count: 9 },
      { year: 2014, count: 2 },
    ],
    span: SPAN,
    bands: (["robert-hunter", "roadhog", "comfort", "dinosaurs", "ad-hoc", "guest-appearances"] as const).map((value) => ({ value, label: value, count: 2, chosen: full.band.includes(value) })),
  };
}

/** The wide bar's form: the first of the two forms (the phone's is the second). */
const wideForm = () => screen.getAllByRole("search", { name: "Filter the shows" })[0] as HTMLFormElement;

describe("filterHref", () => {
  it("writes the form's fields as the one address, and drops the defaults", () => {
    const form = new FormData();
    form.append("from", "1976");
    form.append("to", "1984");
    form.append("band", "comfort");
    form.append("studio", "0");
    form.append("studio", "1");
    form.append("interviews", "0");
    form.append("rec", "1");
    expect(filterHref(form, SPAN)).toBe("/shows?band=comfort&date=1976--1984&interviews=0&rec=1");
    const plain = new FormData();
    plain.append("from", "");
    plain.append("to", "");
    plain.append("studio", "0");
    plain.append("studio", "1");
    expect(filterHref(plain, SPAN)).toBe("/shows");
  });
});

describe("ShowFilterBar", () => {
  it("names each button by its filter, and keeps a link's filters as hidden fields", () => {
    render(<ShowFilterBar data={data({ date: "1976--1984", band: ["comfort", "roadhog"], rec: true, song: "Tiger Rose" })} />);
    const form = wideForm();
    const summaries = [...form.querySelectorAll("summary")].map((summary) => summary.textContent?.replace("▾", "").trim());
    expect(summaries).toEqual(["Years 1976–1984", "Band: Comfort + 1", "More filters (1)"]);
    expect(within(form).getByRole("status").textContent).toBe("12 shows");
    expect((form.querySelector('input[type="hidden"][name="song"]') as HTMLInputElement).value).toBe("Tiger Rose");
    // The phone's button counts every chip: the years, two bands, the recording and the song.
    expect(screen.getByText("Filters (5)").tagName).toBe("SUMMARY");
  });

  it("lists the chips, each a link that removes its filter, with Clear all", () => {
    render(<ShowFilterBar data={data({ band: ["comfort"], studio: false, who: "Jane Doe" })} />);
    const chips = screen.getByRole("list", { name: "Active filters" });
    const href = (name: string) => within(chips).getByRole("link", { name }).getAttribute("href");
    expect(href("Remove Comfort")).toBe("/shows?who=Jane+Doe&studio=0");
    expect(href("Remove No studio sessions")).toBe("/shows?band=comfort&who=Jane+Doe");
    expect(href("Remove Band or person: Jane Doe")).toBe("/shows?band=comfort&studio=0");
    expect(href("Clear all")).toBe("/shows");
  });

  it("has no chips and no spoken word switch on the plain list", () => {
    render(<ShowFilterBar data={data()} />);
    expect(screen.queryByRole("list", { name: "Active filters" })).toBeNull();
    const switches = within(wideForm()).getAllByRole("switch");
    expect(switches.map((one) => one.getAttribute("name"))).toEqual(["studio", "interviews", "rec", "setlist"]);
    expect(switches.map((one) => (one as HTMLInputElement).checked)).toEqual([true, true, false, false]);
    expect(screen.queryByText(/spoken word/i)).toBeNull();
  });

  it("sends a hidden 0 before a default-on switch, so the form turns it off with no JavaScript", () => {
    const html = renderToString(<ShowFilterBar data={data()} />);
    const hidden = html.indexOf('<input type="hidden" name="studio" value="0"/><input id="bar-studio" type="checkbox" role="switch"');
    expect(hidden).toBeGreaterThan(0);
    expect(html).not.toContain('<input type="hidden" name="rec"');
  });

  it("applies a switch at once, and two taps on the chart choose a range", () => {
    render(<ShowFilterBar data={data()} />);
    const form = wideForm();
    fireEvent.click(within(form).getByRole("switch", { name: "Studio sessions" }));
    expect(replace).toHaveBeenLastCalledWith("/shows?studio=0", { scroll: false });
    const bar = (year: number) => form.querySelector(`[data-year="${year}"]`) as HTMLElement;
    fireEvent.click(bar(1984));
    expect(replace).toHaveBeenLastCalledWith("/shows?date=1984--1984&studio=0", { scroll: false });
    fireEvent.click(bar(1976));
    expect(replace).toHaveBeenLastCalledWith("/shows?date=1976--1984&studio=0", { scroll: false });
    expect((within(form).getByLabelText("From") as HTMLInputElement).value).toBe("1976");
    expect((within(form).getByLabelText("To") as HTMLInputElement).value).toBe("1984");
  });
});
