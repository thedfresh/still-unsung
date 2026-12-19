import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listHref } from "@/lib/lists/address";
import { PLAIN_SHOW_LIST, SHOWS_LIST } from "@/lib/shows/show-list";
import type { ShowListQuery } from "@/lib/validation/show-list";
import type { ShowFlags } from "@/lib/shows/show-filters";
import { filterHref, ShowFilterBar, type ShowListBase } from "./show-filter-bar";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), useSearchParams: () => new URLSearchParams(window.location.search) }));

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
});
beforeEach(() => replace.mockClear());

const SPAN = { first: 1961, last: 2014 };

/** Invented shows: twelve, over three years and three groups, one studio session, some recorded. */
const FLAGS: ShowFlags[] = [
  ...Array.from({ length: 9 }, (_, i): ShowFlags => ({ id: 100 + i, year: 1978, group: i < 6 ? "comfort" : "roadhog", kind: "other", rec: i % 2 === 0, setlist: true })),
  { id: 200, year: 1961, group: "robert-hunter", kind: "studio", rec: false, setlist: false },
  { id: 201, year: 2014, group: "robert-hunter", kind: "other", rec: true, setlist: true },
  { id: 202, year: 2014, group: "robert-hunter", kind: "interview", rec: false, setlist: false },
];

function base(query: Partial<ShowListQuery> = {}): ShowListBase {
  return { query: { ...PLAIN_SHOW_LIST, ...query }, flags: FLAGS, span: SPAN };
}

/** The bar, with every show's card on the page as the list draws it. */
function draw(query: Partial<ShowListQuery> = {}) {
  // The page's address is the one the server drew the list for.
  window.history.replaceState(null, "", listHref(SHOWS_LIST, { ...PLAIN_SHOW_LIST, ...query }));
  const view = render(page(query));
  return view;
}

/** The bar and the cards, as the page draws them. */
function page(query: Partial<ShowListQuery> = {}) {
  return (
    <>
      <ShowFilterBar base={base(query)} />
      {[1961, 1978, 2014].map((year) => (
        <section key={year} data-show-section="">
          <ol>
            {FLAGS.filter((show) => show.year === year).map((show) => (
              <li key={show.id} data-show={show.id} />
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}

/** The IDs of the cards in view. */
const inView = () => [...document.querySelectorAll<HTMLElement>("[data-show]")].filter((card) => !card.hidden).map((card) => Number(card.dataset.show));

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
  it("names each button by its filter, counts from the shows' facts, and keeps a link's filters as hidden fields", () => {
    draw({ date: "1976--1984", band: ["comfort", "roadhog"], rec: true, song: "Tiger Rose" });
    const form = wideForm();
    const summaries = [...form.querySelectorAll("summary")].map((summary) => summary.textContent?.replace("▾", "").trim());
    expect(summaries).toEqual(["Years 1976–1984", "Band: Comfort + 1", "More filters (1)"]);
    // 1978, Comfort or Roadhog, with a recording: five of the nine 1978 shows.
    expect(within(form).getByRole("status").textContent).toBe("5 shows");
    expect((form.querySelector('input[type="hidden"][name="song"]') as HTMLInputElement).value).toBe("Tiger Rose");
    // The phone's button counts every chip: the years, two bands, the recording and the song.
    expect(screen.getByText("Filters (5)").tagName).toBe("SUMMARY");
  });

  it("removes a browser filter's chip in the browser, and links a link's filter, with Clear all a link while one is set", () => {
    draw({ band: ["comfort"], studio: false, who: "Jane Doe" });
    const chips = screen.getByRole("list", { name: "Active filters" });
    expect(within(chips).getByRole("link", { name: "Remove Band or person: Jane Doe" }).getAttribute("href")).toBe("/shows?band=comfort&studio=0");
    expect(within(chips).getByRole("link", { name: "Clear all" }).getAttribute("href")).toBe("/shows");
    fireEvent.click(within(chips).getByRole("button", { name: "Remove Comfort" }));
    expect(window.location.pathname + window.location.search).toBe("/shows?who=Jane+Doe&studio=0");
    expect(replace).not.toHaveBeenCalled();
  });

  it("has no chips and no spoken word switch on the plain list, and every card in view", () => {
    draw();
    expect(screen.queryByRole("list", { name: "Active filters" })).toBeNull();
    const switches = within(wideForm()).getAllByRole("switch");
    expect(switches.map((one) => one.getAttribute("name"))).toEqual(["studio", "interviews", "rec", "setlist"]);
    expect(switches.map((one) => (one as HTMLInputElement).checked)).toEqual([true, true, false, false]);
    expect(screen.queryByText(/spoken word/i)).toBeNull();
    expect(inView()).toHaveLength(12);
  });

  it("sends a hidden 0 before a default-on switch, so the form turns it off with no JavaScript", () => {
    const html = renderToString(<ShowFilterBar base={base()} />);
    const hidden = html.indexOf('<input type="hidden" name="studio" value="0"/><input id="bar-studio" type="checkbox" role="switch"');
    expect(hidden).toBeGreaterThan(0);
    expect(html).not.toContain('<input type="hidden" name="rec"');
  });

  it("filters in the browser: a switch hides cards at once, with no request, and the address follows", () => {
    draw();
    const form = wideForm();
    fireEvent.click(within(form).getByRole("switch", { name: "Studio sessions" }));
    expect(inView()).not.toContain(200);
    expect(inView()).toHaveLength(11);
    expect(within(form).getByRole("status").textContent).toBe("11 shows");
    expect(window.location.search).toBe("?studio=0");
    fireEvent.click(within(form).getByRole("switch", { name: "A recording" }));
    expect(inView().sort()).toEqual([100, 102, 104, 106, 108, 201]);
    expect(replace).not.toHaveBeenCalled();
  });

  it("chooses a range with two taps on the chart: the first only marks it, the second applies it, and the bars show it", () => {
    draw();
    const form = wideForm();
    const bar = (year: number) => form.querySelector(`[data-year="${year}"]`) as HTMLElement;
    fireEvent.click(bar(1984));
    expect(inView()).toHaveLength(12);
    expect(window.location.search).toBe("");
    expect((within(form).getByLabelText("From") as HTMLInputElement).value).toBe("1984");
    fireEvent.click(bar(1976));
    expect(window.location.search).toBe("?date=1976--1984");
    expect(inView()).toHaveLength(9);
    // The sections with no card in view are hidden.
    expect([...document.querySelectorAll<HTMLElement>("[data-show-section]")].map((section) => section.hidden)).toEqual([true, false, true]);
    expect((within(form).getByLabelText("From") as HTMLInputElement).value).toBe("1976");
    expect((within(form).getByLabelText("To") as HTMLInputElement).value).toBe("1984");
    expect(bar(1980).firstElementChild?.className).toContain("bg-band-ink");
    expect(bar(1990).firstElementChild?.className).not.toContain("bg-band-ink");
    expect(replace).not.toHaveBeenCalled();
  });

  it("counts each band under the other filters, and All bands clears the choice in the browser", () => {
    draw({ band: ["comfort"], rec: true });
    const form = wideForm();
    const label = (name: string) => within(form).getByRole("checkbox", { name: new RegExp(name) }).closest("label")?.textContent;
    expect(label("Comfort")).toContain("(3)");
    expect(label("Roadhog")).toContain("(2)");
    expect(inView().sort()).toEqual([100, 102, 104]);
    fireEvent.click(within(form).getByRole("button", { name: "All bands" }));
    expect(inView().sort()).toEqual([100, 102, 104, 106, 108, 201]);
    expect(window.location.search).toBe("?rec=1");
  });

  it("takes the address's filter when a link leads into the list while on it", () => {
    const view = draw();
    fireEvent.click(within(wideForm()).getByRole("switch", { name: "Studio sessions" }));
    expect(inView()).toHaveLength(11);
    // A link to the plain list (the site's Shows link): the address changes, the page draws again, the bar stays.
    window.history.pushState(null, "", "/shows");
    view.rerender(page());
    expect(inView()).toHaveLength(12);
    expect(screen.queryByRole("list", { name: "Active filters" })).toBeNull();
    expect((within(wideForm()).getByRole("switch", { name: "Studio sessions" }) as HTMLInputElement).checked).toBe(true);
  });
});

