"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { SongDraftReport, type OpenShowDraft } from "@/components/admin/show-editor/song-performance";
import { TextLink } from "@/components/admin/ui/components";
import { performanceHref } from "@/lib/admin-index";
import { playedAtWords, privatePillWords, workKindLine, yearSpanText } from "@/lib/data/wording";
import { same } from "@/lib/same-value";
import { lyricsHref } from "@/lib/record-links";
import type { WorkEditData } from "@/lib/works/edit-types";
import { buildWorkEdits, workPeopleOf } from "@/lib/works/work-edits";
import { AppearancesSection } from "./appearances-section";
import { FieldsSection } from "./fields-section";
import { NamesSection } from "./names-section";
import { CreditsSection, SingersSection } from "./people-sections";
import { PerformanceList } from "./performance-list";
import { ReadOnlySection } from "./read-only-section";

/** The performance open beside the list (HSA-535): its segment, and the panel the page drew for it with its show's draft. */
export interface OpenPerformance {
  segmentId: number;
  panel: ReactNode;
}

/** The stored credits of the whole work (not of a version or a passage), for the kind line: "Song · by Robert Hunter". */
const wholeWorkCredits = (data: WorkEditData) =>
  data.draft.credits.filter((credit) => !credit.removed && credit.versionId === null && credit.passageId === null).map((credit) => ({ name: credit.personLabel, kind: credit.kind }));

/**
 * Which shows of the song's list hold an unsaved draft (HSA-535). The page reads the kept drafts;
 * the open performance reports its show's draft as it changes, and that report wins, so a draft
 * made or saved since the page was read shows at once. The report also gives the open show's squares.
 */
function useShowDrafts(keptShows: readonly number[]) {
  const [open, setOpen] = useState<OpenShowDraft | null>(null);
  const [known, setKnown] = useState<ReadonlyMap<number, boolean>>(new Map());
  const report = useCallback((next: OpenShowDraft) => {
    setOpen((before) => (before && same(before, next) ? before : next));
    setKnown((before) => (before.get(next.showId) === next.count > 0 ? before : new Map(before).set(next.showId, next.count > 0)));
  }, []);
  const hasDraft = (showId: number) => known.get(showId) ?? keptShows.includes(showId);
  return { open, report, hasDraft };
}

/**
 * The work editor, in the record shell (HSA-527). Its previous and next links step through the
 * Songs index it was opened from (HSA-516); they wait while the draft has unsaved changes. The
 * list card holds "Every performance" (HSA-535): a row opens its segment panel in the panel, in
 * place of "About this song". Each row whose show holds an unsaved draft is marked.
 */
export function WorkEditor({ performance = null, keptShows = [], ...props }: EditorPageProps<WorkEditData> & { performance?: OpenPerformance | null; keptShows?: readonly number[] }) {
  const { data } = props;
  const path = usePathname();
  const params = useSearchParams();
  const drafts = useShowDrafts(keptShows);
  const openShow = data.performances.find((one) => one.segmentId === performance?.segmentId)?.showId ?? null;
  // The open show's rows read their squares from its draft, so they match the panel's switches before a save.
  const liveSquares = drafts.open && drafts.open.showId === openShow ? drafts.open.squares : {};
  const kind = data.workKinds.find((choice) => choice.id === data.draft.fields.workKindId)?.label;
  // "Played at 9 shows · 1978–1985": the count of the song list's Shows column (HSA-535).
  const years = yearSpanText(data.playedAt.first, data.playedAt.last);
  return (
    <RecordEditor
      kind="work"
      {...props}
      build={(rev, base, work) => buildWorkEdits(data.id, rev, base, work)}
      peopleOf={workPeopleOf}
      head={{
        kind: workKindLine(kind, wholeWorkCredits(data), data.draft.fields.traditional),
        name: data.title,
        pills: [...privatePillWords(data.draft.fields.publicMark), playedAtWords(data.playedAt.shows), ...(years ? [years] : [])],
        tone: "gold",
        aboutNote: "versions, credits, page text",
        aboutHref: performanceHref(path, new URLSearchParams(params.toString()), null),
        type: "Work",
        noun: "work",
        aboutNoun: "song",
        listPath: "/admin/works",
        navNoun: "song",
        lyricsHref: lyricsHref(data.id),
        list: <PerformanceList title={data.title} performances={data.performances} open={performance?.segmentId ?? null} hasDraft={drafts.hasDraft} liveSquares={liveSquares} />,
        ownPanel: performance ? <SongDraftReport.Provider value={drafts.report}>{performance.panel}</SongDraftReport.Provider> : undefined,
      }}
    >
      {(sections) => (
        <>
          {/* The versions and their passages are on the lyric page. */}
          <p className="text-small @3xl:col-span-2">
            <TextLink href={lyricsHref(data.id)}>
              Lyrics and versions <span aria-hidden="true">›</span>
            </TextLink>
          </p>
          <FieldsSection {...sections} />
          <NamesSection {...sections} />
          <CreditsSection {...sections} />
          <SingersSection {...sections} />
          <AppearancesSection {...sections} />
          <PanelSections {...sections} />
          <ReadOnlySection data={props.data} />
        </>
      )}
    </RecordEditor>
  );
}
