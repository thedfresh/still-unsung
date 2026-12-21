import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KeptDraftLink } from "./kept-draft-link";

// HSA-470: the link between a show row and its lyric page opens in the same tab only, after the
// server keeps the draft. It was a browser test. Invented data only.

vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} />,
  useLinkStatus: () => ({ pending: false }),
}));

const assign = vi.fn();

beforeEach(() => {
  assign.mockReset();
  Object.defineProperty(window, "location", { configurable: true, value: { assign } });
});
afterEach(cleanup);

const link = (keep: () => Promise<boolean>) => render(<KeptDraftLink href="/admin/works/7/lyrics?show=1" keep={keep}>Lyrics of Test Song</KeptDraftLink>).getByRole("link", { name: "Lyrics of Test Song" });

describe("KeptDraftLink", () => {
  it("keeps the draft, then opens the page in this tab", async () => {
    const keep = vi.fn(async () => true);
    fireEvent.click(link(keep));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/admin/works/7/lyrics?show=1"));
    expect(keep).toHaveBeenCalledTimes(1);
  });

  it("does the same for a click with a modifier key", async () => {
    fireEvent.click(link(async () => true), { ctrlKey: true, metaKey: true });
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
  });

  it("does the same for a middle click, and never leaves it to the browser's new tab", async () => {
    const a = link(async () => true);
    const notCancelled = fireEvent(a, new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));
    expect(notCancelled).toBe(false);
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
  });

  it("does not follow the link for another mouse button", () => {
    const a = link(async () => true);
    fireEvent(a, new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 2 }));
    expect(assign).not.toHaveBeenCalled();
  });

  it("stays on the page when the server did not keep the draft", async () => {
    const keep = vi.fn(async () => false);
    fireEvent.click(link(keep));
    await waitFor(() => expect(keep).toHaveBeenCalled());
    // Wait until the promise of keep has settled, then check that the page did not move.
    await waitFor(async () => expect(await keep.mock.results[0].value).toBe(false));
    expect(assign).not.toHaveBeenCalled();
  });

  it("does nothing while the editor is busy", () => {
    const keep = vi.fn(async () => true);
    const a = render(
      <KeptDraftLink href="/x" keep={keep} disabled>
        Go
      </KeptDraftLink>,
    ).getByRole("link", { name: "Go" });
    fireEvent.click(a);
    expect(keep).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });
});
