"use client";

import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { TextLink } from "@/components/admin/ui/components";
import { performanceHref } from "@/lib/admin-index";
import { playedAtWords, privatePillWords, yearSpanText } from "@/lib/data/wording";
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

/**
 * The work editor, in the record shell (HSA-527). Its previous and next links step through the
 * Songs index it was opened from (HSA-516); they wait while the draft has unsaved changes. The
 * list card holds "Every performance" (HSA-535): a row opens its segment panel in the panel, in
 * place of "About this song".
 */
export function WorkEditor({ performance = null, ...props }: EditorPageProps<WorkEditData> & { performance?: OpenPerformance | null }) {
  const { data } = props;
  const path = usePathname();
  const params = useSearchParams();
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
        kind: kind ? `Work · ${kind}` : "Work",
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
        list: <PerformanceList title={data.title} performances={data.performances} open={performance?.segmentId ?? null} />,
        ownPanel: performance?.panel,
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
