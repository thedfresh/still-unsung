import type { ChangeLine, Edit } from "@/lib/changes/draft-change";
import type { PanelCitation } from "@/lib/citations/cite";
import { newPeopleOf, newPersonEdit } from "@/lib/people/new-person";
import { newSourceEdit, newSourcesOf } from "@/lib/sources/new-source";
import { isNewRecord, newOf, newRecordEdits, NEW_WORK_NEEDS_KIND, newWorkEdit, typedName, type NewRecordKind } from "./new-records";
import type { Choice, PanelDraft } from "./edit-types";
import { panelChanges, type DraftPanel, type PanelMention } from "./record-panel";

/**
 * The edits of the shared panel of a record editor: notes, mentions, citations and outside IDs
 * of one record (`recordId` is its `entities` ID). The show editor's record panel builds the
 * same rows with the same builder (`panelChanges`), so one set of rules covers both (HSA-454).
 * The page text and the public mark are fields of the record itself: `panelValues` gives them.
 * Pure: no database, no React.
 */

/**
 * The edits with each `create` of a `ref` once, in order. A new person named in a row and in a
 * citation is one create (one name, one placeholder), so the save makes one record, not two.
 */
export function onceEach(edits: readonly Edit[]): Edit[] {
  const refs = new Set<string>();
  return edits.filter((edit) => {
    if (edit.op !== "create" || !edit.ref) return true;
    if (refs.has(edit.ref)) return false;
    refs.add(edit.ref);
    return true;
  });
}

/**
 * The creates of a new place or band that one field of a record editor names (HSA-515): the work's
 * "Written for" band and "Place written", a place's "Inside". The field sends the `ref`
 * (`recordValue`); these creates go first in the same save. A cleared field names no new record,
 * so the save makes none.
 */
export function newFieldEdits(kind: NewRecordKind, id: number | null, label: string): Edit[] {
  return isNewRecord(id) ? newRecordEdits(kind, typedName(label)) : [];
}

/**
 * The creates of the new works that the rows name (a negative ID), each once, with the usual work
 * kind (HSA-515). A row sends the `ref` (`workValue`). A removed row names no work. With no work
 * kind the save cannot make a work: `problems` says so.
 */
export function newWorkEdits(rows: ReadonlyArray<{ workId: number | null; workLabel: string; removed: boolean }>, workKindId: number | null, problems: string[]): Edit[] {
  const works = newOf(rows.filter((row) => !row.removed).map((row) => ({ id: row.workId, label: row.workLabel })));
  if (works.length === 0) return [];
  if (workKindId === null) {
    problems.push(NEW_WORK_NEEDS_KIND);
    return [];
  }
  return works.map((work) => newWorkEdit({ id: work.id, label: typedName(work.label) }, workKindId));
}

/** What the panel's review words need: the names of the mention kinds and outside-ID systems, and the stored citations each stored mention's own record has (by mention key). */
export interface PanelWords {
  kinds: Choice[];
  systems: Choice[];
  mentionCitations?: Readonly<Record<string, number>>;
}

const lineWords = (line: ChangeLine): string => (line.before !== null && line.after !== null ? `${line.field} ${line.before} → ${line.after}` : line.after === null ? `${line.field} ${line.before}` : `${line.field} ${line.after}`);

/**
 * The review lines of the panel's mentions and outside IDs: the names of a kind and a system, and
 * what a removed mention takes with it ("Also deleted 3 citations"). The server's review shows
 * these as the form's notes.
 */
export function panelNotes(recordId: number, base: PanelDraft, draft: PanelDraft, words: PanelWords): string[] {
  const cited = (mention: PanelMention) => (mention.id === null ? 0 : (words.mentionCitations?.[mention.key] ?? 0));
  // The changes of the mentions and the outside IDs, found by their rows' keys: a row's title is its name, not its kind (HSA-538).
  const listed = new Set([...base.references, ...draft.references, ...base.externalIds, ...draft.externalIds].map((row) => row.key));
  return panelChanges(panelOf(recordId, base), panelOf(recordId, draft), "this record", words.kinds, undefined, cited, words.systems)
    .filter((change) => listed.has(change.key) && !change.error)
    .map((change) => `${change.title}: ${change.lines.map(lineWords).join("; ")}`);
}

/** The panel of the draft as the shared builder reads it. */
const panelOf = (recordId: number, draft: PanelDraft): DraftPanel => ({ entityId: recordId, notes: draft.notes, mentions: draft.references, citations: draft.citations, externalIds: draft.externalIds });

/**
 * The create edits of the new sources and the new people that citations name (a negative ID),
 * each once, sources first. A citation points at the `ref` of its create, so one save makes both.
 */
export function newCitedEdits(...lists: ReadonlyArray<readonly PanelCitation[]>): Edit[] {
  const kept = lists.flat().filter((c) => !c.removed);
  return [
    ...newSourcesOf(kept.map((c) => ({ id: c.sourceId, label: c.sourceTitle ?? "" }))).map(newSourceEdit),
    ...newPeopleOf(kept.map((c) => ({ id: c.contributorId, label: c.contributorName ?? "" }))).map(newPersonEdit),
  ];
}

/**
 * The edits of the rows the panel owns. Messages for the form go to `problems`. `parts` are the
 * citations of the record's parts that have their own (a place's names, a band's members): the
 * new sources and people they name are made here too, once for the whole draft.
 */
export function panelEdits(recordId: number, base: PanelDraft, draft: PanelDraft, problems: string[], parts: ReadonlyArray<readonly PanelCitation[]> = []): Edit[] {
  const changes = panelChanges(panelOf(recordId, base), panelOf(recordId, draft), "this record", []);
  for (const change of changes) if (change.error) problems.push(change.error);
  return [...newCitedEdits(draft.citations, ...parts), ...changes.flatMap((change) => change.edits)];
}
