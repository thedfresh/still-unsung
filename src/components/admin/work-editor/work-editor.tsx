"use client";

import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { playedAtWords, privatePillWords, yearSpanText } from "@/lib/data/wording";
import { lyricsHref } from "@/lib/record-links";
import type { WorkEditData } from "@/lib/works/edit-types";
import { buildWorkEdits, workPeopleOf } from "@/lib/works/work-edits";
import { AppearancesSection } from "./appearances-section";
import { FieldsSection } from "./fields-section";
import { NamesSection } from "./names-section";
import { CreditsSection, SingersSection } from "./people-sections";
import { PerformancesSection } from "./performances-section";
import { ReadOnlySection } from "./read-only-section";

/**
 * The work editor, in the record shell (HSA-527). Its previous and next links step through the
 * Songs index it was opened from (HSA-516); they wait while the draft has unsaved changes.
 */
export function WorkEditor(props: EditorPageProps<WorkEditData>) {
  const { data } = props;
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
        aboutNote: "names, credits, page text",
        type: "Work",
        noun: "work",
        listPath: "/admin/works",
        navNoun: "song",
        lyricsHref: lyricsHref(data.id),
      }}
    >
      {(sections) => (
        <>
          <FieldsSection {...sections} />
          <NamesSection {...sections} />
          <CreditsSection {...sections} />
          <SingersSection {...sections} />
          <AppearancesSection {...sections} />
          <PerformancesSection data={props.data} />
          <PanelSections {...sections} />
          <ReadOnlySection data={props.data} />
        </>
      )}
    </RecordEditor>
  );
}
