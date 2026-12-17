import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PublicShow } from "@/lib/data/public/show-types";
import { NO_SETLIST_LINE } from "@/lib/data/wording";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { set, show, song } from "@/lib/shows/test-objects";
import { CompleteView } from "./complete-view";

afterEach(cleanup);

const stats = { firsts: [], comebacks: [], onlys: [], finals: [] };
const prev = { slug: "p", label: "1980-01-01, Test Barn", date: "1980-01-01", place: "Test Barn" };

const draw = (over: Partial<PublicShow> = {}) => {
  const data = show(over);
  return render(<CompleteView show={data} setlist={buildShowSetlist(data.sets)} stats={stats} prev={prev} next={null} event={null} />).container;
};

// HSA-567 rework: a show with no segment in any set has no setlist, the same as a show with no set.
describe("CompleteView with no setlist", () => {
  it("says once that no setlist is known, with nearby links, when the show has no set", () => {
    const page = draw();
    expect(page.querySelector("[data-no-setlist]")?.textContent).toContain(NO_SETLIST_LINE);
    expect(page.querySelector("[data-no-setlist] a")?.getAttribute("href")).toBe("/shows/p");
  });

  it("treats sets with no segment as no setlist: no per-set 'no songs' line", () => {
    const page = draw({ sets: [set([]), set([], { id: 2, label: "Set 2" })] });
    expect(page.querySelector("[data-no-setlist]")?.textContent).toContain(NO_SETLIST_LINE);
    expect(page.textContent).not.toContain("No songs are known");
  });

  it("shows the setlist when any set holds a segment", () => {
    const page = draw({ sets: [set([]), set([song(1, "Invented Song")], { id: 2, label: "Set 2" })] });
    expect(page.querySelector("[data-no-setlist]")).toBeNull();
    expect(page.textContent).toContain("Invented Song");
  });

  it("leaves out the sentence for a show that did not take place, and keeps the nearby links", () => {
    const page = draw({ statusWords: "Canceled" });
    const part = page.querySelector("[data-no-setlist]");
    expect(part?.textContent).not.toContain(NO_SETLIST_LINE);
    expect(part?.querySelector("a")?.getAttribute("href")).toBe("/shows/p");
  });
});
