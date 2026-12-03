import type { WorkDraft, WorkEditData } from "@/lib/works/edit-types";

/** What every section of the work editor receives: the form's draft, a way to change it, and the stored data. */
export interface EditorProps {
  draft: WorkDraft;
  update: (change: (draft: WorkDraft) => WorkDraft) => void;
  data: WorkEditData;
}
