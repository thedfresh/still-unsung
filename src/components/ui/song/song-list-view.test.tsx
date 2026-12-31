import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { PublicSongList } from "@/lib/data/public/work-types";
import { SongListView } from "./song-list-view";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace: vi.fn() }) }));

afterEach(cleanup);

// HSA-682: a date cell that never wraps ("1963-05-17 to 1963-05-19", "1978-07-22 (Midnight)") pushes
// the table wider than an iPad in portrait. jsdom has no layout, so this reads the cells' classes.
it("lets the two date columns wrap under 1024 px, with room for a whole date on a line", () => {
  const list: PublicSongList = {
    rows: [{ id: 1, title: "Invented Song", slug: "invented-song", plays: 2, first: null, last: null, firstPosition: 1, lastPosition: 2, writtenBy: { text: "Ames", names: [{ label: "Ames", doubt: null }] }, otherNames: [], heardOnly: [] }],
    total: 1,
    names: { wrote: [], sang: [], with: [] },
    picked: null,
    groups: { options: [], on: null },
  };
  render(<SongListView list={list} />);
  const dates = [...screen.getByRole("table").querySelectorAll("tbody tr:first-child td")].slice(3, 5);
  expect(dates).toHaveLength(2);
  for (const cell of dates) {
    expect(cell.classList.contains("whitespace-nowrap")).toBe(false);
    expect(cell.classList.contains("sm:min-w-28")).toBe(true);
  }
});
