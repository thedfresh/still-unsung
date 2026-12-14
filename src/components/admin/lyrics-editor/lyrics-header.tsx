"use client";

import { KeptDraftLink } from "@/components/admin/drafts/kept-draft-link";
import { RecordHeader } from "@/components/admin/ui/record-header";
import { WorkSwitch } from "@/components/admin/ui/work-switch";
import { stepsLabel } from "@/lib/admin-index";
import type { IndexSteps } from "@/lib/data/index-steps";
import type { LyricsEditData } from "@/lib/lyrics/draft";
import { lyricsHref } from "@/lib/record-links";
import type { LyricsDraft } from "./use-lyrics-draft";

/** Opened from a show row (HSA-373): the way back to that row, in place of "Back to Songs". The show's draft is kept first. */
function BackToShow({ draft }: { draft: LyricsDraft }) {
  if (!draft.joined) return null;
  return (
    <KeptDraftLink href={draft.joined.back.href} keep={draft.keep} disabled={draft.busy} className="inline-flex min-h-9 items-center font-semibold underline underline-offset-4">
      <span aria-hidden="true">← </span>
      {draft.joined.back.text}
    </KeptDraftLink>
  );
}

/**
 * The lyric page's record header (HSA-516): the one record header, with the Work / Lyrics switch,
 * the previous and next songs' lyric pages through the Songs index it was opened from, and the
 * ⋯ menu. The links wait while the draft has unsaved changes.
 */
export function LyricsHeader({ data, draft, steps, onHistory }: { data: LyricsEditData; draft: LyricsDraft; steps: IndexSteps; onHistory: () => void }) {
  const unsaved = draft.reviewChanges.length > 0;
  return (
    <RecordHeader
      inset={false}
      kind="Work · Lyrics"
      name={`Lyrics of ${data.title}`}
      editing={false}
      back={draft.joined ? <BackToShow draft={draft} /> : undefined}
      waits={unsaved ? "Save or discard your changes first." : null}
      tools={<WorkSwitch workHref={`/admin/works/${data.workId}`} lyricsHref={lyricsHref(data.workId)} current="lyrics" />}
      steps={{ ...steps, label: stepsLabel("/admin/works"), noun: "song", waits: unsaved ? "Save or discard your changes first." : null }}
      menu={{ noun: "work", publicHref: data.publicHref ?? null, onHistory }}
    />
  );
}
