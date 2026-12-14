import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { STANDALONE_NOT_CHANGED } from "@/lib/data/wording/joined";
import { draftOfLyrics, type LyricsEditData } from "@/lib/lyrics/draft";
import { storedVersion } from "@/lib/lyrics/test-objects";
import { editShowData } from "@/lib/shows/test-objects";
import { lyricsPartOf } from "@/lib/drafts/joined";
import { useJoinedLyricsDraft, type JoinedOpen } from "./use-joined-lyrics-draft";

// HSA-470: a lyric page opened from a show row offers its own kept draft (kind `lyrics`) and
// carries it into the show's draft. The page's own draft goes only after the server holds the
// show's draft. It was a browser test. Invented data only. The server actions are the only mock:
// they are the network edge of the hook.

const saveDraftAction = vi.fn();
const discardDraftAction = vi.fn();
vi.mock("@/app/admin/draft-action", () => ({
  saveDraftAction: (input: unknown) => saveDraftAction(input),
  discardDraftAction: (input: unknown) => discardDraftAction(input),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: () => {}, push: () => {}, refresh: () => {} }),
  usePathname: () => "/admin/works/4/lyrics",
  useSearchParams: () => new URLSearchParams(),
}));

const data: LyricsEditData = {
  workId: 4,
  workRev: 2,
  title: "Song",
  displayVersionId: 20,
  lyricsGroomed: false,
  versions: [storedVersion(20, "book words")],
  passages: [],
  variants: [],
  renditions: [],
  panels: {},
  referenceKinds: [],
  evidenceKinds: [],
  recordings: [],
  history: [],
};

/** The page's own kept draft: the stored words with one version renamed. */
function standaloneDraft() {
  const base = draftOfLyrics(data);
  return { v: 1, base, work: { ...base, versions: base.versions.map((version) => ({ ...version, name: "renamed words" })) } };
}

const open = (): JoinedOpen => ({ show: editShowData({ status: "TOOK_PLACE" }), showLine: "1981-03-14 · Test Hall", row: null, kept: null, standalone: standaloneDraft() });

beforeEach(() => {
  saveDraftAction.mockReset();
  discardDraftAction.mockReset();
});

describe("useJoinedLyricsDraft: the page's own draft", () => {
  it("offers a kept draft of the page on its own, with its number of changes", () => {
    const { result } = renderHook(() => useJoinedLyricsDraft(data, open()));
    expect(result.current.joined?.standalone?.count).toBe(1);
    expect(result.current.changes).toHaveLength(0);
  });

  it("offers nothing when the page has no draft of its own", () => {
    const { result } = renderHook(() => useJoinedLyricsDraft(data, { ...open(), standalone: null }));
    expect(result.current.joined?.standalone).toBeNull();
  });

  it("carries the draft into the show's draft, keeps that on the server, and only then discards the page's own", async () => {
    saveDraftAction.mockResolvedValue({ ok: true });
    discardDraftAction.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useJoinedLyricsDraft(data, open()));
    const order: string[] = [];
    saveDraftAction.mockImplementation(async () => (order.push("show kept"), { ok: true }));
    discardDraftAction.mockImplementation(async () => (order.push("own discarded"), { ok: true }));

    act(() => result.current.joined?.standalone?.carry());

    await waitFor(() => expect(result.current.joined?.standalone).toBeNull());
    expect(order).toEqual(["show kept", "own discarded"]);
    const kept = saveDraftAction.mock.calls[0]![0] as { ref: unknown; body: { work: never } };
    expect(kept.ref).toEqual({ kind: "show", key: expect.any(String) });
    expect(lyricsPartOf(kept.body.work, 4)?.work.versions[0]?.name).toBe("renamed words");
    expect(discardDraftAction).toHaveBeenCalledWith({ ref: { kind: "lyrics", key: "4" } });
    expect(result.current.changes).toHaveLength(1);
  });

  it("keeps the page's own draft when the server does not keep the show's draft", async () => {
    saveDraftAction.mockResolvedValue({ ok: false });
    const { result } = renderHook(() => useJoinedLyricsDraft(data, open()));

    act(() => result.current.joined?.standalone?.carry());

    await waitFor(() => expect(result.current.joined?.standaloneProblem).toBe(STANDALONE_NOT_CHANGED));
    expect(discardDraftAction).not.toHaveBeenCalled();
    expect(result.current.joined?.standalone?.count).toBe(1);
  });

  it("discards the page's own draft on request, and keeps it when the discard fails", async () => {
    discardDraftAction.mockResolvedValueOnce({ ok: false });
    const { result } = renderHook(() => useJoinedLyricsDraft(data, open()));
    await act(async () => result.current.joined?.standalone?.discard());
    expect(result.current.joined?.standaloneProblem).toBe(STANDALONE_NOT_CHANGED);
    expect(result.current.joined?.standalone).not.toBeNull();

    discardDraftAction.mockResolvedValueOnce({ ok: true });
    await act(async () => result.current.joined?.standalone?.discard());
    expect(result.current.joined?.standalone).toBeNull();
    expect(discardDraftAction).toHaveBeenLastCalledWith({ ref: { kind: "lyrics", key: "4" } });
  });
});
