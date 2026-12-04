"use client";

import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import type { WorkEditData } from "@/lib/works/edit-types";
import { buildWorkEdits } from "@/lib/works/work-edits";
import { FieldsSection } from "./fields-section";
import { NamesSection } from "./names-section";
import { CreditsSection, SingersSection } from "./people-sections";
import { ReadOnlySection } from "./read-only-section";

/** The work editor. */
export function WorkEditor(props: RecordEditorProps<WorkEditData>) {
  return (
    <RecordEditor kind="work" {...props} build={(rev, base, work) => buildWorkEdits(props.data.id, rev, base, work)}>
      {(sections) => (
        <>
          <FieldsSection {...sections} />
          <NamesSection {...sections} />
          <CreditsSection {...sections} />
          <SingersSection {...sections} />
          <PanelSections {...sections} />
          <ReadOnlySection data={props.data} />
        </>
      )}
    </RecordEditor>
  );
}
