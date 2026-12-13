import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaneGrid } from "./pane-grid";
import { usePaneFold } from "./pane-fold";

// HSA-439, moved from browser tests (HSA-470): the folded list opens and closes, Escape and a
// click outside close it, and a page change folds it again. Invented data only.

let path = "/admin/shows/2";
vi.mock("next/navigation", () => ({ usePathname: () => path }));

afterEach(() => {
  cleanup();
  path = "/admin/shows/2";
});

function Panes({ foldable = true }: { foldable?: boolean }) {
  const fold = usePaneFold(foldable, true);
  return (
    <PaneGrid fold={fold} list={<input type="search" aria-label="Search the list" />}>
      <main id="record">
        <button type="button">Editor</button>
      </main>
    </PaneGrid>
  );
}

const list = () => screen.getByRole("complementary", { name: "List" });
const toggle = () => screen.getByRole("button", { name: /^(Show|Hide) the list$/ });
const listBox = () => screen.getByRole("searchbox", { name: "Search the list", hidden: true }).parentElement as HTMLElement;
const isOpen = () => toggle().getAttribute("aria-expanded") === "true";

describe("a folded list", () => {
  it("is a strip with one button that opens the list and closes it", () => {
    render(<Panes />);
    expect(toggle().getAttribute("aria-label")).toBe("Show the list");
    expect(listBox().className).toContain("hidden");
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-label")).toBe("Hide the list");
    expect(listBox().className).not.toContain("hidden");
    fireEvent.click(toggle());
    expect(isOpen()).toBe(false);
  });

  it("keeps the list mounted while folded, so a search holds", () => {
    render(<Panes />);
    const box = screen.getByRole("searchbox", { name: "Search the list", hidden: true }) as HTMLInputElement;
    fireEvent.change(box, { target: { value: "1980" } });
    fireEvent.click(toggle());
    fireEvent.click(toggle());
    expect((screen.getByRole("searchbox", { name: "Search the list", hidden: true }) as HTMLInputElement).value).toBe("1980");
  });

  it("closes on Escape and returns the focus to the strip button", () => {
    render(<Panes />);
    fireEvent.click(toggle());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle());
  });

  it("keeps the list open when Escape only closes the search box's suggestions (HSA-451)", () => {
    function Probe() {
      const fold = usePaneFold(true, true);
      return (
        <PaneGrid fold={fold} list={<input role="combobox" aria-expanded="true" aria-controls="suggestions" aria-label="Find a show" />}>
          <main id="record" />
        </PaneGrid>
      );
    }
    render(<Probe />);
    fireEvent.click(toggle());
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Find a show" }), { key: "Escape" });
    expect(isOpen()).toBe(true);
    // A handler that took the key (preventDefault) also keeps the list open.
    const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    event.preventDefault();
    document.body.dispatchEvent(event);
    expect(isOpen()).toBe(true);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(isOpen()).toBe(false);
  });

  it("keeps the list open when Escape comes from a search or text box (HSA-451)", () => {
    render(<Panes />);
    fireEvent.click(toggle());
    fireEvent.keyDown(screen.getByRole("searchbox", { name: "Search the list" }), { key: "Escape" });
    expect(isOpen()).toBe(true);
  });

  it("closes on a click outside the list, and stays open on a click inside it", () => {
    render(<Panes />);
    fireEvent.click(toggle());
    fireEvent.mouseDown(screen.getByRole("searchbox", { name: "Search the list" }));
    expect(isOpen()).toBe(true);
    fireEvent.mouseDown(screen.getByRole("button", { name: "Editor" }));
    expect(isOpen()).toBe(false);
  });

  it("folds again on a new page", () => {
    const { rerender } = render(<Panes />);
    fireEvent.click(toggle());
    path = "/admin/shows/3";
    rerender(<Panes />);
    expect(isOpen()).toBe(false);
  });

  it("is no strip for a page with no show open", () => {
    render(<Panes foldable={false} />);
    expect(screen.queryByRole("button", { name: /the list$/ })).toBeNull();
    expect(list()).toBeTruthy();
  });
});
