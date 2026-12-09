import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";
import { draftOfData, type DraftDoc } from "@/lib/shows/draft";
import { editShowData, editShowExtras } from "@/lib/shows/test-objects";
import { useShowDraft } from "./use-show-draft";

// HSA-470: "Settle each conflict first". A draft that holds a conflict with an agent's proposal
// cannot save, and the review shows no preview, until each conflict is settled. It was a browser
// test. Invented data only. The mocks are the network edge of the hooks (the server actions) and
// the router; no module of our own logic is replaced.

const saveAdminChangesAction = vi.fn();
const previewAdminChangesAction = vi.fn();
const saveDraftAction = vi.fn();
vi.mock("@/app/admin/save-action", () => ({
  saveAdminChangesAction: (input: unknown) => saveAdminChangesAction(input),
  previewAdminChangesAction: (input: unknown) => previewAdminChangesAction(input),
  applyAdminPreviewAction: vi.fn(),
  dropAdminPreviewAction: vi.fn(),
}));
vi.mock("@/app/admin/draft-action", () => ({ saveDraftAction: (input: unknown) => saveDraftAction(input), discardDraftAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => {}, push: () => {}, refresh: () => {} }),
  usePathname: () => "/admin/shows/1",
  useSearchParams: () => new URLSearchParams(),
}));

const SETTLE_FIRST = "Settle each conflict first: keep yours or take the agent's.";

const show = editShowData({ status: "TOOK_PLACE", ...editShowExtras({ eventName: null }) });

/** A kept draft with one change of the event name, and one conflict: the agent's name for the same field. */
function keptWithConflict(): unknown {
  const base = draftOfData(show);
  const work: DraftDoc = { ...base, show: { ...base.show, fields: { ...base.show.fields, eventName: "My own name" } }, conflicts: [{ key: "show", theirs: [{ path: ["fields", "eventName"], value: "Invented Fest" }] }] };
  return { v: 1, base, work, choice: OWN_KNOWLEDGE };
}

beforeEach(() => {
  saveAdminChangesAction.mockReset();
  previewAdminChangesAction.mockReset();
  saveDraftAction.mockReset();
  saveDraftAction.mockResolvedValue({ ok: true });
});

describe("useShowDraft: settle each conflict first", () => {
  it("reads the conflict of a kept draft", () => {
    const { result } = renderHook(() => useShowDraft(show, keptWithConflict()));
    expect(result.current.changes).toHaveLength(1);
  });

  it("does not save one change from the bar while a conflict waits, and says why", () => {
    const { result } = renderHook(() => useShowDraft(show, keptWithConflict()));
    act(() => result.current.saveOne());
    expect(saveAdminChangesAction).not.toHaveBeenCalled();
    expect(result.current.problems).toContain(SETTLE_FIRST);
  });

  it("opens the review with the same message and asks for no preview while a conflict waits", async () => {
    const { result } = renderHook(() => useShowDraft(show, keptWithConflict()));
    act(() => result.current.openReview());
    await waitFor(() => expect(result.current.problems).toContain(SETTLE_FIRST));
    expect(previewAdminChangesAction).not.toHaveBeenCalled();
    expect(result.current.review.readout).toBeNull();
  });

  it("saves from the bar once the draft holds no conflict", async () => {
    saveAdminChangesAction.mockResolvedValue({ ok: true, data: { status: "saved", changesetId: 1, messages: [] } });
    const kept = keptWithConflict() as { work: DraftDoc };
    const settled = { ...(kept as object), work: { ...kept.work, conflicts: undefined } };
    const { result } = renderHook(() => useShowDraft(show, settled));
    act(() => result.current.saveOne());
    await waitFor(() => expect(saveAdminChangesAction).toHaveBeenCalledTimes(1));
    expect(result.current.problems).not.toContain(SETTLE_FIRST);
  });
});
