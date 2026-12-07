"use client";

import type { ReactNode } from "react";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { BuiltEdits } from "@/lib/records/edit-values";
import type { DraftKind } from "@/lib/validation/drafts";
import type { Update } from "./controls";
import { EditorForm } from "./editor-form";
import type { RecordHead } from "./record-frame";
import { useRecordDraft } from "./use-record-draft";

/** What the page gives a record editor: the stored record, the recent evidence and the kept draft. */
export interface RecordEditorProps<T> {
  data: T;
  recent: RecentEvidence[];
  kept: unknown;
}

/** What every section of a record editor receives: the draft, a way to change it, and the stored data. */
export interface SectionProps<D, T> {
  draft: D;
  update: Update<D>;
  data: T;
}

/** The stored record as an editor reads it: its ID, its `rev` and its form values. */
type Stored = { id: number; rev: number; draft: unknown };

interface Props<T extends Stored> extends RecordEditorProps<T> {
  kind: DraftKind;
  /** The edits of the draft. `rev` and `base` are the record as the draft read it. */
  build: (rev: number, base: T["draft"], work: T["draft"]) => BuiltEdits;
  children: (props: SectionProps<T["draft"], T>) => ReactNode;
  /** What goes above the sections, given whether the draft has unsaved changes (HSA-404). */
  top?: (unsaved: boolean) => ReactNode;
  /** The record frame's header and jump bar (HSA-437). Without it, the editor keeps its plain form with a Save button. */
  head?: RecordHead;
}

function Form<T extends Stored>({ kind, data, recent, kept, build, top, head, children }: Props<T>) {
  const record = useRecordDraft<T["draft"]>(kind, data, kept);
  return (
    <EditorForm draft={record} build={() => build(record.rev, record.base, record.work)} recent={recent} top={top?.(record.unsaved)} head={head}>
      {children({ draft: record.work, update: record.setWork, data })}
    </EditorForm>
  );
}

/**
 * The frame of a record editor (work, person, band, place, source): its draft, kept on the server
 * through `useRecordDraft`, and its form. It starts over from the stored record after each save,
 * so the form holds the new `rev` values.
 */
export function RecordEditor<T extends Stored>(props: Props<T>) {
  return <Form key={JSON.stringify(props.data.draft) + props.data.rev} {...props} />;
}
