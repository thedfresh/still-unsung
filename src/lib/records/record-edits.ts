import type { Edit } from "@/lib/changes/draft-change";
import type { PanelCitation } from "@/lib/citations/cite";
import { newPeopleOf, newPersonEdit } from "@/lib/people/new-person";
import { newSourceEdit, newSourcesOf } from "@/lib/sources/new-source";
import type { PanelDraft } from "./edit-types";
import { panelChanges, type DraftPanel } from "./record-panel";

/**
 * The edits of the shared panel of a record editor: notes, mentions, citations and outside IDs
 * of one record (`recordId` is its `entities` ID). The show editor's record panel builds the
 * same rows with the same builder (`panelChanges`), so one set of rules covers both (HSA-454).
 * The page text and the public mark are fields of the record itself: `panelValues` gives them.
 * Pure: no database, no React.
 */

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
