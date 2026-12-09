import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { NeighbourLinks } from "@/components/admin/ui/neighbour-links";

// HSA-404: the previous and next links of an editor open the neighbours, and wait while the draft has
// unsaved changes. It replaces the browser test of the song editor's links. What a page passes in
// (the neighbours the data gives, and the wait while the draft is unsaved) is tested through the
// real editor in `work-editor.test.tsx`; the order of the songs is in `tests/db/admin-list-filters.test.ts`.

afterEach(cleanup);

const BEFORE = { href: "/admin/works/1", label: "Song A" };
const AFTER = { href: "/admin/works/3", label: "Song C" };

describe("NeighbourLinks", () => {
  it("links the record before and after", () => {
    render(<NeighbourLinks label="Songs" noun="song" previous={BEFORE} next={AFTER} />);
    expect(screen.getByRole("link", { name: "← Previous song: Song A" }).getAttribute("href")).toBe("/admin/works/1");
    expect(screen.getByRole("link", { name: "Next → song: Song C" }).getAttribute("href")).toBe("/admin/works/3");
  });

  it("waits while the draft has unsaved changes: no address, disabled, and the reason is the description", () => {
    render(<NeighbourLinks label="Songs" noun="song" previous={BEFORE} next={AFTER} waits="Save or discard your changes first." />);
    for (const name of ["← Previous song: Song A", "Next → song: Song C"]) {
      const link = screen.getByRole("link", { name });
      expect(link.getAttribute("aria-disabled")).toBe("true");
      expect(link.hasAttribute("href")).toBe(false);
      expect(link.getAttribute("aria-describedby")).toBe(screen.getByText("Save or discard your changes first.").id);
    }
  });

  it("says so, in words, at the first and the last record", () => {
    render(<NeighbourLinks label="Songs" noun="song" previous={null} next={null} />);
    expect(screen.getByText("No earlier song: this is the first.")).toBeTruthy();
    expect(screen.getByText("No later song: this is the last.")).toBeTruthy();
  });
});
