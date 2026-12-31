import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Cell } from "./instant-parts";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

afterEach(cleanup);

// A song only heard (HSA-581): its title links in the muted grey, with a pill of how it was heard.
describe("Cell", () => {
  it("shows a pill after the piece, and a muted link in a muted row", () => {
    render(<Cell cell={[{ text: "Invented Song", href: "/songs/invented-song", pill: "fragment" }]} muted />);
    const link = screen.getByRole("link", { name: "Invented Song" });
    expect(link.className).toContain("text-muted");
    expect(link.className).not.toContain("text-gold-darker");
    expect(screen.getByText("fragment")).toBeTruthy();
  });

  it("has a plain ink link and no pill in a plain row", () => {
    render(<Cell cell={[{ text: "Invented Song", href: "/songs/invented-song" }]} />);
    const link = screen.getByRole("link", { name: "Invented Song" });
    expect(link.className).toContain("text-ink");
    expect(link.className).not.toContain("text-gold-darker");
    expect(screen.queryByText("fragment")).toBeNull();
  });

  it("lets a line break after each joiner, so writers with no space wrap (HSA-682)", () => {
    const { container } = render(<Cell cell={[{ text: "Hunter" }, { text: "Garcia", before: "/" }, { text: "Lesh", before: "/" }]} />);
    expect(container.textContent).toBe("Hunter/Garcia/Lesh");
    expect(container.querySelectorAll("wbr")).toHaveLength(2);
  });

  it("never breaks a line inside a date, and keeps the text and the link's name whole (HSA-682)", () => {
    const { container } = render(<Cell cell={[{ text: "1963-05-17 to 1963-05-19", href: "/shows/invented" }]} />);
    expect(screen.getByRole("link", { name: "1963-05-17 to 1963-05-19" })).toBeTruthy();
    expect([...container.querySelectorAll(".whitespace-nowrap")].map((date) => date.textContent)).toEqual(["1963-05-17", "1963-05-19"]);
    // The link is a flex box: a space directly in it would not show ("1978-03-10(Late)").
    const link = screen.getByRole("link");
    expect([...link.childNodes].map((node) => node.textContent)).toEqual(["1963-05-17 to 1963-05-19"]);
  });
});
