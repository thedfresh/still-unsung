import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecordLoading } from "@/components/admin/pane";
import { AdminLink } from "@/components/admin/ui/admin-link";
import { BAR_ID } from "@/public-server/browser/loading-bar";

// The one link of the admin: it never loads its page before the tap, and the loading bar shows from
// the tap until the page is there, through the loading state of the page.

let pending = false;
vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} />,
  useLinkStatus: () => ({ pending }),
}));

const bar = () => document.getElementById(BAR_ID);

beforeEach(() => {
  vi.useFakeTimers();
  pending = false;
});

afterEach(() => {
  cleanup();
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("AdminLink", () => {
  it("does not load its page before the tap, and shows no bar", () => {
    render(<AdminLink href="/admin/shows/1">1980-01-02</AdminLink>);
    expect(screen.getByRole("link", { name: "1980-01-02" }).dataset.prefetch).toBe("false");
    expect(bar()).toBeNull();
  });

  it("keeps one bar from the tap, through the page's loading state, until the page is there", () => {
    const view = render(<AdminLink href="/admin/shows/1">1980-01-02</AdminLink>);
    pending = true;
    view.rerender(<AdminLink href="/admin/shows/1">1980-01-02</AdminLink>);
    const shown = bar();
    expect(shown).not.toBeNull();
    view.rerender(<RecordLoading />);
    act(() => void vi.runAllTimers());
    expect(bar()).toBe(shown);
    expect(screen.getByRole("status").textContent).toBe("Loading…");
    view.rerender(<h1>The show</h1>);
    act(() => void vi.runAllTimers());
    expect(bar()).toBeNull();
  });
});
