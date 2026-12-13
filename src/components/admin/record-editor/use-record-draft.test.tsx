import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const saveDraftAction = vi.fn(async () => ({ ok: true }));
const discardDraftAction = vi.fn(async () => ({ ok: true }));
vi.mock("@/app/admin/draft-action", () => ({
  saveDraftAction: () => saveDraftAction(),
  discardDraftAction: () => discardDraftAction(),
}));

import { useRecordDraft } from "./use-record-draft";

// HSA-454: a draft kept before the change has another shape. The page never deletes it unasked.

const data = { id: 7, rev: 3, draft: { name: "Stored" } };
const oldDraft = { v: 1, rev: 3, base: { name: "Stored" }, work: { name: "Old edit" }, evidence: null };

beforeEach(() => {
  vi.useFakeTimers();
  saveDraftAction.mockClear();
  discardDraftAction.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("a kept draft of an older shape", () => {
  it("stays on the server, and nothing is written over it", async () => {
    const { result } = renderHook(() => useRecordDraft("person", data, oldDraft));
    expect(result.current.unreadable).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(discardDraftAction).not.toHaveBeenCalled();
    expect(saveDraftAction).not.toHaveBeenCalled();
  });

  it("goes only when the curator discards it", async () => {
    const { result } = renderHook(() => useRecordDraft("person", data, oldDraft));
    await act(async () => {
      result.current.discard();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(discardDraftAction).toHaveBeenCalledTimes(1);
    expect(result.current.unreadable).toBe(false);
  });
});
