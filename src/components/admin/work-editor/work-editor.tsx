"use client";

import type { ReactNode } from "react";
import { PANEL_JUMP, PanelSections } from "@/components/admin/record-editor/panel-sections";
import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import type { JumpSection } from "@/components/admin/record-editor/record-frame";
import { playedAtWords, privatePillWords } from "@/lib/data/wording";
import { newPeopleOf } from "@/lib/people/new-person";
import { lyricsHref } from "@/lib/record-links";
import type { Choice } from "@/lib/records/edit-types";
import type { WorkEditData } from "@/lib/works/edit-types";
import { buildWorkEdits } from "@/lib/works/work-edits";
import { AppearancesSection } from "./appearances-section";
import { FieldsSection } from "./fields-section";
import { NamesSection } from "./names-section";
import { CreditsSection, SingersSection } from "./people-sections";
import { ReadOnlySection } from "./read-only-section";

const linkOf = (work: Choice | null) => (work ? { href: `/admin/works/${work.id}`, label: work.label } : null);

/** The jump bar of the work editor, in the order of its cards. */
export const WORK_SECTIONS: JumpSection[] = [
  { id: "fields", label: "The work" },
  { id: "written-for", label: "Written for" },
  { id: "when-where", label: "When and where" },
  { id: "names", label: "Other names" },
  { id: "credits", label: "Credits" },
  { id: "singers", label: "Singers" },
  { id: "appears-on", label: "Appears on" },
  ...PANEL_JUMP,
];

/**
 * The work editor, in the record frame (HSA-437). Its previous and next links step through the
 * works list (HSA-404); they wait while the draft has unsaved changes.
 */
export function WorkEditor({ merged, ...props }: RecordEditorProps<WorkEditData> & { merged?: ReactNode }) {
  const { data } = props;
  const kind = data.workKinds.find((choice) => choice.id === data.draft.fields.workKindId)?.label;
  return (
    <RecordEditor
      kind="work"
      {...props}
      build={(rev, base, work) => buildWorkEdits(data.id, rev, base, work)}
      peopleOf={(draft) => newPeopleOf(draft.credits.filter((row) => !row.removed).map((row) => ({ id: row.personId, label: row.personLabel })))}
      head={{
        kind: kind ? `Work · ${kind}` : "Work",
        name: data.title,
        pills: [...privatePillWords(data.draft.fields.publicMark), playedAtWords(data.playedAtShows)],
        type: "Work",
        noun: "work",
        listPath: "/admin/works",
        id: data.id,
        navLabel: "Songs in the works list's order",
        navNoun: "song",
        previous: linkOf(data.neighbours.previous),
        next: linkOf(data.neighbours.next),
        publicHref: data.publicHref,
        lyricsHref: lyricsHref(data.id),
        sections: WORK_SECTIONS,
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
