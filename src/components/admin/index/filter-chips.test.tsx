import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilterChips, type FilterChip } from "./filter-chips";

// HSA-530: the line of filter chips above an index grid. A choice opens the list it names; a filter
// in force is tinted with ✕ that clears it; a filter not in force is a dashed link. Invented data.

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: () => {}, refresh: () => {} }) }));
vi.mock("next/link", () => ({ default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} />, useLinkStatus: () => ({ pending: false }) }));

afterEach(() => {
  cleanup();
  push.mockReset();
});

const year: FilterChip = {
  kind: "choice",
  key: "year",
  label: "Year",
  value: "1978",
  options: [
    { value: "", label: "All years", href: "/list" },
    { value: "1978", label: "1978", href: "/list?year=1978" },
    { value: "1979", label: "1979", href: "/list?year=1979" },
  ],
};
const band = (value: string): FilterChip => ({
  kind: "choice",
  key: "band",
  label: "Band",
  value,
  options: [
    { value: "", label: "Any band", href: "/list" },
    { value: "comfort", label: "Comfort", href: "/list?band=comfort" },
  ],
  tint: "band-comfort bg-band-bg",
  clearHref: "/list?cleared=band",
  dashed: true,
});
const toggle = (on: boolean): FilterChip => ({ kind: "toggle", key: "todo", label: "Words not done", on, href: on ? "/list" : "/list?todo=1", tint: "bg-kind-words-tint" });

describe("FilterChips", () => {
  it("shows the title, the chips and the count with the order", () => {
    render(<FilterChips title="Shows" chips={[year, toggle(false)]} summary="12 shows · oldest first" />);
    expect(screen.getByRole("heading", { level: 1, name: "Shows" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("12 shows · oldest first");
  });

  it("opens the list a choice names", () => {
    render(<FilterChips title="Shows" chips={[year]} summary="" />);
    const select = screen.getByRole("combobox", { name: "Year" }) as HTMLSelectElement;
    expect(select.value).toBe("1978");
    fireEvent.change(select, { target: { value: "1979" } });
    expect(push).toHaveBeenCalledWith("/list?year=1979", { scroll: false });
  });

  it("shows a filter not in force as a dashed link that sets it, and one in force tinted with ✕ that clears it", () => {
    render(<FilterChips title="Shows" chips={[toggle(false)]} summary="" />);
    const off = screen.getByRole("link", { name: "Words not done" });
    expect(off.getAttribute("href")).toBe("/list?todo=1");
    expect(off.className).toContain("border-dashed");
    cleanup();
    render(<FilterChips title="Shows" chips={[toggle(true)]} summary="" />);
    const on = screen.getByRole("link", { name: "Clear the filter: Words not done" });
    expect(on.getAttribute("href")).toBe("/list");
    expect(on.className).toContain("bg-kind-words-tint");
    expect(on.textContent).toContain("✕");
  });

  it("with `navigate`, opens a chip's address in the page: no load, and the link still names the address (HSA-548)", () => {
    const navigate = vi.fn();
    render(<FilterChips title="Shows" chips={[year, toggle(false), band("comfort")]} summary="" navigate={navigate} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Year" }), { target: { value: "1979" } });
    expect(navigate).toHaveBeenLastCalledWith("/list?year=1979");
    const off = screen.getByRole("link", { name: "Words not done" });
    expect(off.getAttribute("href")).toBe("/list?todo=1");
    expect(fireEvent.click(off)).toBe(false);
    expect(navigate).toHaveBeenLastCalledWith("/list?todo=1");
    fireEvent.click(screen.getByRole("link", { name: "Clear the filter: Comfort" }));
    expect(navigate).toHaveBeenLastCalledWith("/list?cleared=band");
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a tinted choice as a filter in force once a value is chosen, and as a dashed choice before", () => {
    render(<FilterChips title="Shows" chips={[band("comfort")]} summary="" />);
    const on = screen.getByRole("link", { name: "Clear the filter: Comfort" });
    expect(on.getAttribute("href")).toBe("/list?cleared=band");
    expect(on.className).toContain("band-comfort");
    cleanup();
    render(<FilterChips title="Shows" chips={[band("")]} summary="" />);
    expect(screen.getByRole("combobox", { name: "Band" }).className).toContain("border-dashed");
    cleanup();
    // A tinted choice that is not dashed (the year) stays raised until a value is chosen.
    render(<FilterChips title="Shows" chips={[{ ...band(""), dashed: false } as FilterChip]} summary="" />);
    expect(screen.getByRole("combobox", { name: "Band" }).className).toContain("shadow-lift");
  });
});
