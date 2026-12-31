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
});
