"use client";

import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import { NeighbourLinks } from "@/components/admin/ui/neighbour-links";
import type { Choice } from "@/lib/records/edit-types";
import type { WorkEditData } from "@/lib/works/edit-types";
import { buildWorkEdits } from "@/lib/works/work-edits";
import { AppearancesSection } from "./appearances-section";
import { FieldsSection } from "./fields-section";
import { NamesSection } from "./names-section";
import { CreditsSection, SingersSection } from "./people-sections";
import { ReadOnlySection } from "./read-only-section";

const linkOf = (work: Choice | null) => (work ? { href: `/admin/works/${work.id}`, label: work.label } : null);

/** The work editor. Its previous and next links step through the works list (HSA-404); they wait while the draft has unsaved changes. */
export function WorkEditor(props: RecordEditorProps<WorkEditData>) {
  const { previous, next } = props.data.neighbours;
  return (
    <RecordEditor
      kind="work"
      {...props}
      build={(rev, base, work) => buildWorkEdits(props.data.id, rev, base, work)}
      top={(unsaved) => (
        <NeighbourLinks
          label="Songs in the works list's order"
          noun="song"
          previous={linkOf(previous)}
          next={linkOf(next)}
          waits={unsaved ? "Save or discard your changes first." : null}
        />
      )}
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
