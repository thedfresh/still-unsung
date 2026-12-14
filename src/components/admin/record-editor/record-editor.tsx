"use client";

import { createContext, useContext, type ReactNode } from "react";
import { rowChanges, valueChanges, type RowChange } from "@/lib/order/row-changes";
import type { PanelCitation } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { IndexSteps } from "@/lib/data/index-steps";
import type { PersonPick } from "@/lib/people/new-person";
import { CiteTiesProvider } from "./record-cite";
import type { PanelData, PanelDraft } from "@/lib/records/edit-types";
import type { BuiltEdits } from "@/lib/records/edit-values";
import { panelNotes } from "@/lib/records/record-edits";
import type { DraftKind } from "@/lib/validation/drafts";
import type { Update } from "./controls";
import { EditorForm } from "./editor-form";
import { storedHead, type RecordHead } from "./record-frame";
import type { ChangeLine } from "@/lib/records/edit-types";
import { useRecordDraft } from "./use-record-draft";

/** What the page gives a record editor: the stored record, the recent evidence and the kept draft. */
export interface RecordEditorProps<T> {
  data: T;
  recent: RecentEvidence[];
  kept: unknown;
}

/** What the record page gives an editor besides: the line after a merge, and the previous and next records of the index it was opened from (HSA-516). */
export type EditorPageProps<T> = RecordEditorProps<T> & { merged?: ReactNode; steps?: IndexSteps };

/** What every section of a record editor receives: the draft, a way to change it, and the stored data. */
export interface SectionProps<D, T> {
  draft: D;
  update: Update<D>;
  data: T;
}

/** The stored record as an editor reads it: its ID, its `rev`, its form values, its public page and its past changes. */
type Stored = { id: number; rev: number; draft: unknown; publicHref: string | null; changes: ChangeLine[] };

/** What an editor tells the frame of its record: the kind, the name and the nouns. The editor fills the stored parts (`storedHead`). */
export type EditorHead = Omit<RecordHead, "id" | "steps" | "publicHref" | "changes" | "recent" | "merged">;

interface Props<T extends Stored> extends EditorPageProps<T> {
  kind: DraftKind;
  /** The edits of the draft. `rev` and `base` are the record as the draft read it. */
  build: (rev: number, base: T["draft"], work: T["draft"]) => BuiltEdits;
  children: (props: SectionProps<T["draft"], T>) => ReactNode;
  /** What goes above the sections, given whether the draft has unsaved changes (HSA-404). */
  top?: (unsaved: boolean) => ReactNode;
  /** The record frame's header (HSA-437). Without it, the editor keeps its plain form with a Save button. */
  head?: EditorHead;
  /** Every citation of the draft, when parts of the record have their own (a place's names, a band's members). Default: the draft's own list. */
  citationsOf?: (draft: T["draft"]) => PanelCitation[];
  /** The new people the draft makes outside its citations (a band's new member), so a citation never takes their placeholder. */
  peopleOf?: (draft: T["draft"]) => PersonPick[];
}

function Form<T extends Stored>({ kind, data, recent, kept, merged, steps, build, top, head, citationsOf, peopleOf, children }: Props<T>) {
  const record = useRecordDraft<T["draft"]>(kind, data, kept);
  const fullHead: RecordHead | undefined = head && { ...head, ...storedHead(data, { steps, recent, merged }) };
  const citations = citationsOf ? citationsOf(record.work) : ((record.work as { citations?: PanelCitation[] }).citations ?? []);
  // The review names the kinds and systems, and counts what a removed mention takes (HSA-454).
  const built = (): BuiltEdits => {
    const result = build(record.rev, record.base, record.work);
    const panel = data as Partial<PanelData>;
    const notes = panelNotes(data.id, record.base as PanelDraft, record.work as PanelDraft, { kinds: panel.referenceKinds ?? [], systems: panel.linkSystems ?? [], mentionCitations: panel.mentionCitations });
    return notes.length === 0 ? result : { ...result, notes: [...(result.notes ?? []), ...notes] };
  };
  return (
    <EditorForm draft={record} build={built} recent={recent} top={top?.(record.unsaved)} head={fullHead}>
      <CiteTiesProvider recent={recent} evidence={record.evidence} citations={citations} people={peopleOf?.(record.work)}>
        <SavedDraft.Provider value={record.base}>{children({ draft: record.work, update: record.setWork, data })}</SavedDraft.Provider>
      </CiteTiesProvider>
    </EditorForm>
  );
}

/** The record as the draft read it: a list compares its rows with it (HSA-528). */
const SavedDraft = createContext<unknown>(undefined);

/**
 * The changed rows of one list of a record editor's draft (HSA-528): `rowChanges` between the
 * list as saved and the list now. `pick` takes the list from a draft. The shared list passes the
 * row the user moved, so a swap marks that row (`RowList`'s `changes`).
 */
export function useRowChanges<D, T extends { key: string; removed?: boolean }>(draft: D, pick: (draft: D) => readonly T[]): (moved: ReadonlySet<string>) => Map<string, RowChange> {
  const saved = useSavedDraft<D>();
  return (moved) => (saved === undefined ? new Map() : rowChanges(pick(saved), pick(draft), moved));
}

/** The same for a list whose rows have no key (a work's other names, a text list): a row is keyed by its index. */
export function useValueChanges<D, V>(draft: D, pick: (draft: D) => readonly V[], keyOf: (index: number) => string): Map<string, RowChange> {
  const saved = useSavedDraft<D>();
  return saved === undefined ? new Map() : valueChanges(pick(saved), pick(draft), keyOf);
}

/** The record as the draft read it, inside a record editor; undefined elsewhere. */
export const useSavedDraft = <D,>() => useContext(SavedDraft) as D | undefined;

/**
 * The frame of a record editor (work, person, band, place, source): its draft, kept on the server
 * through `useRecordDraft`, and its form. It starts over from the stored record after each save,
 * so the form holds the new `rev` values.
 */
export function RecordEditor<T extends Stored>(props: Props<T>) {
  return <Form key={JSON.stringify(props.data.draft) + props.data.rev} {...props} />;
}
