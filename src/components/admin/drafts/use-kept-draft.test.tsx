import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const saveDraftAction = vi.fn();
const discardDraftAction = vi.fn();
vi.mock("@/app/admin/draft-action", () => ({
  saveDraftAction: (input: unknown) => saveDraftAction(input),
  discardDraftAction: (input: unknown) => discardDraftAction(input),
}));

import { DRAFT_NOT_KEPT, useKeptDraft } from "./use-kept-draft";

const ref = { kind: "show", key: "1" } as never;

describe("useKeptDraft leaving", () => {
  beforeEach(() => {
    saveDraftAction.mockReset();
    discardDraftAction.mockReset();
  });

  it("sends the pending edit when the editor closes before the keep delay", () => {
    saveDraftAction.mockResolvedValue({ ok: true });
    const { rerender, unmount } = renderHook(({ body }) => useKeptDraft(ref, body, false, null), { initialProps: { body: { a: 1 } } });
    saveDraftAction.mockClear();
    rerender({ body: { a: 2 } });
    expect(saveDraftAction).not.toHaveBeenCalled();
    unmount();
    expect(saveDraftAction).toHaveBeenCalledTimes(1);
    expect(saveDraftAction).toHaveBeenCalledWith({ ref: { kind: "show", key: "1" }, body: { a: 2 } });
  });

  it("sends nothing on close when the server already holds the state", () => {
    const { unmount } = renderHook(() => useKeptDraft(ref, { a: 1 }, false, { a: 1 }));
    unmount();
    expect(saveDraftAction).not.toHaveBeenCalled();
  });
});

describe("useKeptDraft problem", () => {
  beforeEach(() => {
    saveDraftAction.mockReset();
    discardDraftAction.mockReset();
  });

  it("says so when the server could not keep the draft, and clears the message when the next edit is kept", async () => {
    saveDraftAction.mockRejectedValueOnce(new Error("network"));
    const { result, rerender } = renderHook(({ body }) => useKeptDraft(ref, body, false, null), { initialProps: { body: { a: 1 } } });
    await act(async () => {
      await result.current.flush();
    });
    expect(result.current.problem).toBe(DRAFT_NOT_KEPT);

    saveDraftAction.mockResolvedValue({ ok: true });
    rerender({ body: { a: 2 } });
    await act(async () => {
      await result.current.flush();
    });
    expect(result.current.problem).toBeNull();
    expect(saveDraftAction).toHaveBeenLastCalledWith({ ref: { kind: "show", key: "1" }, body: { a: 2 } });
  });
});

describe("useKeptDraft flush", () => {
  beforeEach(() => {
    saveDraftAction.mockReset();
    discardDraftAction.mockReset();
  });

  it("resolves false when the keep fails, and true once the server holds the body", async () => {
    saveDraftAction.mockResolvedValue({ ok: false });
    const { result } = renderHook(() => useKeptDraft(ref, { a: 1 }, false, null));
    let ok = true;
    await act(async () => {
      ok = await result.current.flush();
    });
    expect(ok).toBe(false);

    // A partial save leaves the server holding this body.
    act(() => result.current.held({ a: 1 }));
    await act(async () => {
      ok = await result.current.flush();
    });
    expect(ok).toBe(true);
    expect(saveDraftAction).toHaveBeenCalledTimes(1);
  });
});
