"use client";

import { useState } from "react";
import { EditorForm } from "@/components/admin/record-editor/editor-form";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { WorkDraft, WorkEditData } from "@/lib/works/edit-types";
import { buildWorkEdits } from "@/lib/works/work-edits";
import { FieldsSection } from "./fields-section";
import { NamesSection } from "./names-section";
import { CreditsSection, SingersSection } from "./people-sections";
import { ReadOnlySection } from "./read-only-section";

function Form({ data, recent }: { data: WorkEditData; recent: RecentEvidence[] }) {
  const [draft, setDraft] = useState<WorkDraft>(data.draft);
  const props = { draft, update: setDraft, data };
  return (
    <EditorForm build={() => buildWorkEdits(data.id, data.rev, data.draft, draft)} recent={recent}>
      <FieldsSection {...props} />
      <NamesSection {...props} />
      <CreditsSection {...props} />
      <SingersSection {...props} />
      <PanelSections {...props} />
      <ReadOnlySection data={data} />
    </EditorForm>
  );
}

/** The work editor. It starts over from the stored work after each save, so the form holds the new `rev` values. */
export function WorkEditor({ data, recent }: { data: WorkEditData; recent: RecentEvidence[] }) {
  return <Form key={JSON.stringify(data.draft) + data.rev} data={data} recent={recent} />;
}
