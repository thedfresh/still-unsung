import type { EvidenceChoice } from "@/lib/evidence-choice";
import type { DraftDoc } from "@/lib/shows/draft";

/** What the browser keeps of a draft: the base it started from, the working copy and the evidence. */
export interface StoredDraft {
  v: 1;
  base: DraftDoc;
  work: DraftDoc;
  choice: EvidenceChoice;
}

const keyOf = (showId: number) => `still-unsung:show-draft:${showId}`;

/** The kept draft of a show, or null. Storage that is full, blocked or damaged counts as no draft. */
export function readDraft(showId: number): StoredDraft | null {
  try {
    const text = window.localStorage.getItem(keyOf(showId));
    if (!text) return null;
    const value = JSON.parse(text) as StoredDraft;
    return value.v === 1 && value.work?.showId === showId && value.base?.showId === showId ? value : null;
  } catch {
    return null;
  }
}

export function writeDraft(showId: number, draft: StoredDraft): void {
  try {
    window.localStorage.setItem(keyOf(showId), JSON.stringify(draft));
  } catch {
    // The draft still works on this page. It is only not kept.
  }
}

export function clearDraft(showId: number): void {
  try {
    window.localStorage.removeItem(keyOf(showId));
  } catch {
    // Nothing to clear.
  }
}
