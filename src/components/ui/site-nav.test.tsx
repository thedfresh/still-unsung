import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isCurrent, SiteNav } from "./site-nav";

afterEach(cleanup);

vi.mock("next/navigation", () => ({ usePathname: () => "/shows/2001" }));

const ITEMS = [
  { href: "/shows", label: "Shows" },
  { href: "/songs", label: "Songs" },
];

describe("SiteNav", () => {
  it("marks the page you are on, and a page under it, but not a page that only starts the same", () => {
    expect(isCurrent("/shows", "/shows")).toBe(true);
    expect(isCurrent("/shows", "/shows/2001")).toBe(true);
    expect(isCurrent("/shows", "/shows-that-werent")).toBe(false);
  });

  it("gives the current link aria-current and the gold rule under its word", () => {
    const { getByRole } = render(<SiteNav items={ITEMS} />);
    const shows = getByRole("link", { name: "Shows", hidden: true });
    expect(shows.getAttribute("aria-current")).toBe("page");
    expect(shows.querySelector("span")?.className).toContain("border-gold");
    expect(getByRole("link", { name: "Songs", hidden: true }).getAttribute("aria-current")).toBeNull();
  });

  it("opens the menu from its button, and Escape closes it and puts focus back on the button", () => {
    const { getByRole, container } = render(<SiteNav items={ITEMS} />);
    const button = getByRole("button", { name: "Menu" });
    const list = container.querySelector("#main-menu")!;
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(list.classList).toContain("hidden");

    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(list.classList).toContain("flex");
    const songs = getByRole("link", { name: "Songs" });
    songs.focus();

    fireEvent.keyDown(songs, { key: "Escape" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(list.classList).toContain("hidden");
    expect(document.activeElement).toBe(button);
  });
});
