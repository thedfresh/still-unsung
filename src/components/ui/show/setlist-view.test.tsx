import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { set, song, talk } from "@/lib/shows/test-objects";
import { buildShowSetlist } from "@/lib/shows/setlist";
import { SetlistView } from "./setlist-view";

// The Show view's setlist has no song numbers (HSA-325): a set is its label, then one line of songs.
describe("SetlistView", () => {
  it("renders no song numbers, a comma between songs and a segue mark where a song runs into the next", () => {
    const setlist = buildShowSetlist([
      set([song(1, "Alpha", { joinsNext: true }), song(2, "Beta"), song(3, "Gamma"), song(1, "Alpha", { extent: "PARTIAL" })], { label: "Set 1" }),
    ]);
    const { container } = render(<SetlistView setlist={setlist} />);
    const text = container.textContent ?? "";
    expect(text).not.toMatch(/\d+\.\s/);
    expect(text).not.toContain("continued");
    expect(text).toMatch(/Alpha\s*>\s*runs into\s*Beta, Gamma, Alpha/);
    expect(container.querySelectorAll("h3")).toHaveLength(1);
  });

  it("keeps footnote markers as small numbers after a song, and the Talk marker", () => {
    const setlist = buildShowSetlist([set([song(1, "Alpha", { extent: "PARTIAL" }), talk("Said hello"), song(2, "Beta")])]);
    const { container } = render(<SetlistView setlist={setlist} />);
    expect(container.querySelector('sup a[href="#footnote-1"]')).not.toBeNull();
    expect(container.querySelector('a[href="#talk-1"]')?.textContent).toContain("Talk 1");
  });
});
