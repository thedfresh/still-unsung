"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { ButtonLink, TextLink } from "@/components/admin/ui/components";
import { ShellPanelSection } from "@/components/admin/ui/record-shell";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { IndexStep } from "@/lib/data/index-steps";
import type { WorkPerformance } from "@/lib/data/shows/work-performances";
import { songPerformanceWords } from "@/lib/shows/segment-panel";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { DraftSaveBar, KeptNote, NO_MARKS, useEditorValue } from "./draft-host";
import { EditorProvider } from "./editor-context";
import { ShowNotices, type ProposalNotice } from "./record-header";
import { RowToolsProvider } from "./row-tools";
import { SegmentPanel } from "./segment-panel";
import { useShowDraft } from "./use-show-draft";

/** Beside a song's list no agent's proposal shows: the show page has its drawer. */
const NO_PROPOSAL: ProposalNotice = { proposals: [], open: false, onToggle: () => {}, drawer: null };

/** "‹ Earlier" or "Later ›": the performance before or after this one in the song's list; plain words at an end. */
function Step({ word, step, onLeave }: { word: "Earlier" | "Later"; step: IndexStep | null; onLeave: () => void }) {
  const text = word === "Earlier" ? "‹ Earlier" : "Later ›";
  if (!step) {
    return (
      <span className="inline-flex min-h-10 items-center px-2 text-small text-muted">
        <span aria-hidden="true">{text}</span>
        <span className="sr-only">{word === "Earlier" ? "No earlier performance." : "No later performance."}</span>
      </span>
    );
  }
  return (
    <ButtonLink href={step.href} scroll={false} aria-label={`${word} performance: ${step.label}`} title={step.label} onClick={onLeave}>
      <span aria-hidden="true">{text}</span>
    </ButtonLink>
  );
}

interface Props {
  /** The performance's show, as the show editor reads it, and its draft kept on the server. */
  show: ShowEditData;
  kept: unknown;
  recent: RecentEvidence[];
  workId: number;
  workTitle: string;
  performance: WorkPerformance;
  /** Where the performance is in the song's list, from 1, and the list's length. */
  position: number;
  count: number;
  /** The performances before and after it in the song's list: their addresses on the song's page. */
  earlier: IndexStep | null;
  later: IndexStep | null;
}

/**
 * One performance of a song, in the song's panel beside its list (HSA-535): the show's segment
 * panel on the performance's row, in the show's own draft, kept on the server as from the show,
 * with the show's save bar at the panel's foot. The header says "Performance 6 of 9 · <band>",
 * the date and place, "open the show", and steps through the song's performances.
 */
export function SongPerformance({ show, kept, recent, workId, workTitle, performance, position, count, earlier, later }: Props) {
  const draft = useShowDraft(show, kept);
  const router = useRouter();
  const problems = useRef<HTMLDivElement>(null);
  const keep = () => void draft.keep();
  // A row's "Changes to this row" opens the show, where History lives.
  const editor = useEditorValue(show, draft, recent, { proposed: NO_MARKS, openHistory: () => router.push(performance.showHref) });
  const line = [performance.date, performance.place].filter(Boolean).join(" · ");
  return (
    <EditorProvider value={editor}>
      <RowToolsProvider song={{ row: `seg-${performance.segmentId}`, work: workId }}>
        <ShellPanelSection
          panel={{
            context: songPerformanceWords(position, count, performance.band),
            name: workTitle,
            line: (
              <>
                {line} ·{" "}
                <TextLink href={performance.showHref} onClick={keep}>
                  open the show
                </TextLink>
              </>
            ),
            tools: (
              <nav aria-label="Performances of this song" className="flex flex-wrap items-center gap-2">
                <Step word="Earlier" step={earlier} onLeave={keep} />
                <Step word="Later" step={later} onLeave={keep} />
              </nav>
            ),
            foot: <DraftSaveBar draft={draft} recent={recent} drawerRef={problems} />,
            children: (
              <>
                <ShowNotices draft={draft} proposal={NO_PROPOSAL} drawerRef={problems} />
                <KeptNote draft={draft} count={draft.count} />
                <SegmentPanel steps={{ previous: earlier, next: later }} onLeave={keep} inSong />
              </>
            ),
          }}
        />
      </RowToolsProvider>
    </EditorProvider>
  );
}
