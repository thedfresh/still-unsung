import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const saveDraftAction = vi.fn();
const discardDraftAction = vi.fn();
vi.mock("@/app/admin/draft-action", () => ({
  saveDraftAction: (input: unknown) => saveDraftAction(input),
  discardDraftAction: (input: unknown) => discardDraftAction(input),
}));

import { useKeptDraft } from "./use-kept-draft";

const ref = { kind: "show", key: "1" } as never;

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
