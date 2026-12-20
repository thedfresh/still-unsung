import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PersonListForm } from "@/components/ui/person/person-list-form";
import { PersonShowTable, type PersonShowTableProps } from "@/components/ui/person/person-show-table";
import type { PublicPersonShow } from "@/lib/data/public/band-types";
import type { PersonListQuery } from "@/lib/validation/people-list";
import { island } from "@/public-server/stubs/island";
import { hydrateIslands } from "@/public-server/browser/hydrate";
import { inventedDate, prerender, serverPage, watchPageLoads } from "@/public-server/browser/island-test-page";
import { pageLoads } from "@/public-server/browser/page-address";

// The person page's shows table and the people list's form as islands of the plain server
// (HSA-611): drawn whole with no script, then hydrated from their JSON props with no hydration
// error. The table sorts in place and writes the address; the form applies a change with a full
// page load, as there is no client router. The island code reads the plain-browser router parts
// and link, as `npm run build:public` builds it. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

watchPageLoads();

function appearance(id: number, band: string, role: "member" | "guest"): PublicPersonShow {
  return {
    show: {
      id,
      slug: `show-${id}`,
      date: inventedDate(id),
      timeText: null,
      placeLine: [{ name: `Hall ${id}`, slug: `hall-${id}` }],
      placeCertainty: "CONFIRMED",
    },
    role,
    band: { name: band, slug: band.toLowerCase().replaceAll(" ", "-") },
    showBand: { slug: null, isHunterBand: false },
    instruments: ["guitar"],
    sings: false,
    certainty: "CONFIRMED",
    kind: null,
  } as unknown as PublicPersonShow;
}

const TABLE: PersonShowTableProps = {
  rows: [appearance(1, "Zed Band", "member"), appearance(2, "Alpha Band", "guest"), appearance(3, "Mid Band", "member")],
  caption: "Shows",
  anchor: "shows-section",
};

const bands = () => [...document.querySelectorAll("tbody tr")].map((row) => /(Zed|Alpha|Mid) Band/.exec(row.textContent ?? "")?.[0]);

describe("the person shows table island", () => {
  it("is drawn whole in the address's sort, with the no-script sort form and plain data as props", async () => {
    const Island = island("person-show-table", PersonShowTable);
    await serverPage(() => prerender(<Island {...TABLE} />), "person-show-table", "/people/invented-person?sort=band&dir=asc");
    const root = document.querySelector('[data-island="person-show-table"]')!;
    expect(JSON.parse(root.nextElementSibling?.textContent ?? "")).toEqual(TABLE);
    expect(bands()).toEqual(["Alpha Band", "Mid Band", "Zed Band"]);
    expect(root.querySelector("form")?.getAttribute("action")).toBe("/people/invented-person#shows-section");
    expect(root.querySelector('a[href="/shows/show-1"]')).not.toBeNull();
    // No setlists: the table has no songs-sung column and no song links (HSA-615).
    expect([...root.querySelectorAll("th")].some((th) => /Sang/.test(th.textContent ?? ""))).toBe(false);
    expect(root.querySelectorAll("thead th")).toHaveLength(5);
    expect(root.querySelector('a[href^="/songs/"]')).toBeNull();
  });

  it("starts with no hydration error and sorts in place by a heading, writing the address", async () => {
    const Island = island("person-show-table", PersonShowTable);
    await serverPage(() => prerender(<Island {...TABLE} />), "person-show-table", "/people/invented-person");
    const errors = vi.spyOn(console, "error");
    let started = 0;
    await act(async () => void (started = hydrateIslands("person-show-table", PersonShowTable)));
    expect(started).toBe(1);
    expect(errors).not.toHaveBeenCalled();
    expect(bands()).toEqual(["Zed Band", "Alpha Band", "Mid Band"]);
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Band/ })).getByRole("button"));
    expect(bands()).toEqual(["Alpha Band", "Mid Band", "Zed Band"]);
    expect(window.location.search).toBe("?sort=band&dir=asc");
    expect(pageLoads.assign).not.toHaveBeenCalled();
    expect(pageLoads.replace).not.toHaveBeenCalled();
  });
});

const QUERY: PersonListQuery = { q: "", sort: "name", who: "musicians", page: 1 };

describe("the people list's form island", () => {
  it("is a plain GET form to the list, with a submit button for no script", async () => {
    const Island = island("person-list-form", PersonListForm);
    await serverPage(() => prerender(<Island query={{ ...QUERY, q: "jane" }} />), "person-list-form", "/people?q=jane");
    const form = document.querySelector('[data-island="person-list-form"] form')!;
    expect(form.getAttribute("action")).toBe("/people");
    expect(form.getAttribute("method")).toBe("get");
    expect((form.querySelector('input[name="q"]') as HTMLInputElement).value).toBe("jane");
    expect(form.querySelector("noscript")).not.toBeNull();
    // A filter in the address: the reset link goes to the plain list.
    expect(within(form as HTMLElement).getByRole("link", { name: "Reset all filters" }).getAttribute("href")).toBe("/people");
  });

  it("starts with no hydration error; a select loads the list's new address, and typing waits, then loads", async () => {
    vi.useFakeTimers();
    try {
      const Island = island("person-list-form", PersonListForm);
      await serverPage(() => prerender(<Island query={QUERY} />), "person-list-form", "/people");
      const errors = vi.spyOn(console, "error");
      let started = 0;
      await act(async () => void (started = hydrateIslands("person-list-form", PersonListForm)));
      expect(started).toBe(1);
      expect(errors).not.toHaveBeenCalled();
      await act(async () => void fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "shows" } }));
      expect(pageLoads.replace).toHaveBeenLastCalledWith("/people?sort=shows");
      fireEvent.change(screen.getByLabelText("Search names, instruments and bands"), { target: { value: "jane" } });
      expect(pageLoads.replace).toHaveBeenCalledTimes(1);
      await act(async () => void vi.runAllTimers());
      expect(pageLoads.replace).toHaveBeenLastCalledWith("/people?q=jane&sort=shows");
      expect(pageLoads.assign).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
