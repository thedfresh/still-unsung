"use client";

import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import { playedAtWords, privatePillWords } from "@/lib/data/wording";
import { lyricsHref } from "@/lib/record-links";
import type { WorkEditData } from "@/lib/works/edit-types";
import { buildWorkEdits, workPeopleOf } from "@/lib/works/work-edits";
import { AppearancesSection } from "./appearances-section";
import { FieldsSection } from "./fields-section";
import { NamesSection } from "./names-section";
import { CreditsSection, SingersSection } from "./people-sections";
import { ReadOnlySection } from "./read-only-section";

/**
 * The work editor, in the record frame (HSA-437). Its previous and next links step through the
 * Songs index it was opened from (HSA-516); they wait while the draft has unsaved changes.
 */
export function WorkEditor({ merged, steps, ...props }: EditorPageProps<WorkEditData>) {
  const { data } = props;
  const kind = data.workKinds.find((choice) => choice.id === data.draft.fields.workKindId)?.label;
  return (
    <RecordEditor
      kind="work"
      {...props}
      build={(rev, base, work) => buildWorkEdits(data.id, rev, base, work)}
      peopleOf={workPeopleOf}
      head={{
        kind: kind ? `Work · ${kind}` : "Work",
        name: data.title,
        pills: [...privatePillWords(data.draft.fields.publicMark), playedAtWords(data.playedAtShows)],
        type: "Work",
        noun: "work",
        listPath: "/admin/works",
        id: data.id,
        navNoun: "song",
        steps,
        publicHref: data.publicHref,
        lyricsHref: lyricsHref(data.id),
        changes: data.changes,
        recent: props.recent,
        merged,
      }}
    >
      {(sections) => (
        <>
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
