import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The server's answers are the edge: the preview, the apply, and the keep of the draft.
const previewAdminChangesAction = vi.fn();
vi.mock("@/app/admin/save-action", () => ({
  previewAdminChangesAction: (input: unknown) => previewAdminChangesAction(input),
  applyAdminPreviewAction: vi.fn(),
  dropAdminPreviewAction: vi.fn(async () => ({ ok: true, data: { status: "dropped" } })),
  saveAdminChangesAction: vi.fn(),
}));
const discardDraftAction = vi.fn(async () => ({ ok: true }));
vi.mock("@/app/admin/draft-action", () => ({
  saveDraftAction: vi.fn(async () => ({ ok: true })),
  discardDraftAction: () => discardDraftAction(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));

import { useLyricsDraft } from "./use-lyrics-draft";
import { draftOfLyrics, patchVersion, type LyricsEditData } from "@/lib/lyrics/draft";
import { storedVersion } from "@/lib/lyrics/test-objects";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";

// HSA-472: an incomplete evidence choice keeps the lyric review open, with no preview and no Save,
// and a complete choice makes the preview again. It replaces a browser test of the modal.

const panel = (entityId: number) => ({ entityId, notes: [], mentions: [], citations: [], facts: { links: [], changes: [] } });
const data: LyricsEditData = {
  workId: 10,
  workRev: 4,
  title: "Test Song",
  displayVersionId: 20,
  lyricsGroomed: false,
  versions: [storedVersion(20, "book words")],
  passages: [],
  variants: [],
  renditions: [],
  panels: { "ver-20": panel(20) },
  referenceKinds: [],
  evidenceKinds: [],
  recordings: [],
  history: [],
};

const preview = () => ({ ok: true, data: { status: "preview", token: "suprev_x", changesetId: 5, readout: { cards: [] } } });

beforeEach(() => {
  previewAdminChangesAction.mockReset();
  previewAdminChangesAction.mockImplementation(async () => preview());
});

describe("the lyric review and an incomplete evidence choice", () => {
  it("stays open with no preview and a message, and makes the preview again when the choice is complete", async () => {
    const { result } = renderHook(() => useLyricsDraft(data, null));
    act(() => result.current.update((doc) => patchVersion(doc, "ver-20", { name: "Changed words" })));
    act(() => result.current.openReview());
    await waitFor(() => expect(result.current.review.readout).not.toBeNull());
    expect(previewAdminChangesAction).toHaveBeenCalledTimes(1);
    expect(previewAdminChangesAction.mock.calls[0][0].evidence).toEqual({ ownKnowledge: true });

    // The source option has no ID yet: no preview, the review waits, and the message says why.
    act(() => result.current.setEvidence({ kind: "other", type: "source", id: "", place: "" }));
    expect(result.current.review.readout).toBeNull();
    expect(result.current.review.ready).toBe(false);
    expect(result.current.evidenceHeld).toBe(true);
    expect(result.current.problems).toContain("Pick the source of the evidence.");
    expect(previewAdminChangesAction).toHaveBeenCalledTimes(1);

    // A typed value that is not a whole number keeps it held.
    act(() => result.current.setEvidence({ kind: "other", type: "recording", id: "12x", place: "" }));
    expect(result.current.evidenceHeld).toBe(true);
    expect(result.current.problems).toContain("Pick the recording of the evidence.");
    expect(previewAdminChangesAction).toHaveBeenCalledTimes(1);

    // A whole number makes the preview again, with that evidence.
    act(() => result.current.setEvidence({ kind: "other", type: "recording", id: "12", place: "" }));
    await waitFor(() => expect(result.current.review.readout).not.toBeNull());
    expect(result.current.evidenceHeld).toBe(false);
    expect(result.current.problems).toEqual([]);
    expect(previewAdminChangesAction).toHaveBeenCalledTimes(2);
    expect(previewAdminChangesAction.mock.calls[1][0].evidence).toEqual({ recordingId: 12 });
  });

  it("does not ask for a preview when the choice changes and no review is open", () => {
    const { result } = renderHook(() => useLyricsDraft(data, null));
    act(() => result.current.update((doc) => patchVersion(doc, "ver-20", { name: "Changed words" })));
    act(() => result.current.setEvidence({ kind: "other", type: "source", id: "", place: "" }));
    expect(previewAdminChangesAction).not.toHaveBeenCalled();
    expect(result.current.evidenceHeld).toBe(false);
    expect(result.current.evidence).not.toEqual(OWN_KNOWLEDGE);
  });
});

// HSA-454: the record drafts went to version 2, but a lyric draft kept as version 1 has the same doc.
describe("a lyric draft kept before the record drafts' version 2", () => {
  it("opens with its change and is not deleted", async () => {
    discardDraftAction.mockClear();
    const base = draftOfLyrics(data);
    const work = patchVersion(base, "ver-20", { name: "kept words" });
    const { result } = renderHook(() => useLyricsDraft(data, { v: 1, rev: data.workRev, base, work, evidence: OWN_KNOWLEDGE }));
    expect(result.current.restored).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(discardDraftAction).not.toHaveBeenCalled();
  });
});
