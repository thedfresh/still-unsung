import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChoiceLinks, choiceSearch, type ChoiceField } from "./choice-links";

afterEach(cleanup);

// The song list's quick "who wrote it" choices (HSA-682). Invented counts.
const field = (on: string | null): ChoiceField => ({
  name: "group",
  label: "Who wrote it",
  on,
  clears: ["wrote"],
  options: [
    { value: "hunter", label: "Hunter", count: 3 },
    { value: "others", label: "Non-Hunter", count: 0 },
  ],
});

describe("choiceSearch", () => {
  it("turns a choice on, keeps the other filters, and clears the pick it replaces", () => {
    expect(choiceSearch(field(null), "hunter", "?sang=sam&wrote=pat")).toBe("?sang=sam&group=hunter");
    expect(choiceSearch(field("others"), "hunter", "?group=others")).toBe("?group=hunter");
  });

  it("turns the choice on off with a second click", () => {
    expect(choiceSearch(field("hunter"), "hunter", "?group=hunter&with=band%3Ax")).toBe("?with=band%3Ax");
    expect(choiceSearch(field("hunter"), "hunter", "?group=hunter")).toBe("");
  });
});

describe("ChoiceLinks", () => {
  it("draws each choice as a link with its count, and marks the one on", () => {
    render(<ChoiceLinks field={field("hunter")} hrefOf={(value) => `/songs?group=${value}`} onChoose={() => {}} />);
    const nav = screen.getByRole("navigation", { name: "Who wrote it" });
    const on = screen.getByRole("link", { name: "Hunter 3" });
    expect(nav.contains(on)).toBe(true);
    expect(on.getAttribute("href")).toBe("/songs?group=hunter");
    expect(on.getAttribute("aria-current")).toBe("true");
    expect(screen.getByRole("link", { name: "Non-Hunter 0" }).getAttribute("aria-current")).toBeNull();
  });

  it("chooses in the page on a plain click, and leaves a click with a key to the browser", () => {
    const onChoose = vi.fn();
    render(<ChoiceLinks field={field(null)} hrefOf={(value) => `/songs?group=${value}`} onChoose={onChoose} />);
    const link = screen.getByRole("link", { name: "Non-Hunter 0" });
    fireEvent.click(link, { metaKey: true });
    expect(onChoose).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(onChoose).toHaveBeenCalledWith("others");
  });
});
