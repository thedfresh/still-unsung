import type { PrismaClient } from "@/generated/prisma/client";
import { citedByLabel } from "@/lib/citations/cite";
import { MODEL } from "@/lib/content-access";
import { changeLinesOf, recentChangeItems } from "@/lib/data/records/change-lines";
import { byPosition, choices } from "@/lib/data/records/panel";
import { NOTE_FLAG, publicMarkOf } from "@/lib/data/visibility/filters";
import type { PickerKind } from "@/lib/data/picker";
import type { EditChoice, EditPanel } from "@/lib/shows/edit-types";
import { describeTarget } from "./review-map";
import { JOIN, loadReferences, TARGET_SELECT } from "./review-queries";

/**
 * The record panels of the show editor (HSA-337): the notes, mentions, outside links and recent
 * changes of the show, its sets and its segments, and the citations of their facts (HSA-230). A
 * bill row and a lineup entry have a panel for their citations only (HSA-346): the Sources view
 * reads their citations on their own record. A fixed number of queries (at most eleven), whatever
 * the number of records or changes.
 */

/** The most recent changes the show editor lists for one record. */
const CHANGES_SHOWN = 5;
const TABLES = [MODEL.models.Show.table, MODEL.models.Set.table, MODEL.models.Segment.table];
const PICKED: Record<string, PickerKind> = { PERSON: "person", PLACE: "place", WORK: "work", BAND: "band" };

/** The bill rows and the lineup entries (show, set and segment level) of the show, by ID: their panels hold citations only. */
export interface CitedRows {
  bill: number[];
  lineup: number[];
}

function readRows(db: PrismaClient, ids: number[], citedIds: number[]) {
  return Promise.all([
    db.referenceKind.findMany(byPosition),
    db.noteAttachment.findMany({
      ...JOIN,
      where: { entityId: { in: ids } },
      orderBy: { id: "asc" },
      select: {
        id: true,
        entityId: true,
        note: { select: { id: true, rev: true, body: true, ...NOTE_FLAG, attachments: { orderBy: { id: "asc" }, select: { id: true, entity: { select: TARGET_SELECT } } } } },
      },
    }),
    loadReferences(db, ids),
    db.externalId.findMany({ where: { entityId: { in: ids } }, orderBy: { id: "asc" }, select: { entityId: true, value: true, linkSystem: { select: { name: true } } } }),
    recentChangeItems(db, ids, TABLES, CHANGES_SHOWN),
    db.citation.findMany({
      where: { entityId: { in: [...ids, ...citedIds] } },
      orderBy: { id: "asc" },
      select: {
        id: true,
        rev: true,
        entityId: true,
        aspect: true,
        sourceId: true,
        recordingId: true,
        contributorId: true,
        place: true,
        note: true,
        source: { select: { title: true } },
        contributor: { select: { name: true } },
      },
    }),
  ]);
}

/**
 * The panel of every record of a show: the show itself, each set and each segment. Each bill row
 * (`bill-<id>`) and each lineup entry (`lu-<id>`) gets a panel for its citations, under the key
 * of its row in the draft.
 */
export async function readPanels(
  db: PrismaClient,
  showId: number,
  setIds: number[],
  segmentIds: number[],
  rows: CitedRows = { bill: [], lineup: [] },
): Promise<{ panels: Record<string, EditPanel>; referenceKinds: EditChoice[] }> {
  const keyOf = new Map<number, string>([
    [showId, "show"],
    ...setIds.map((id) => [id, `set-${id}`] as const),
    ...segmentIds.map((id) => [id, `seg-${id}`] as const),
    ...rows.bill.map((id) => [id, `bill-${id}`] as const),
    ...rows.lineup.map((id) => [id, `lu-${id}`] as const),
  ]);
  const ids = [showId, ...setIds, ...segmentIds];
  const [kinds, attachments, references, externalIds, items, citations] = await readRows(db, ids, [...rows.bill, ...rows.lineup]);
  const changes = changeLinesOf(items, CHANGES_SHOWN);
  const panels: Record<string, EditPanel> = Object.fromEntries(
    [...keyOf].map(([id, key]) => [key, { entityId: id, notes: [], mentions: [], citations: [], facts: { links: [], changes: changes.get(id) ?? [] } }]),
  );
  for (const row of citations) {
    panels[keyOf.get(row.entityId)!].citations.push({
      key: `cite-${row.id}`,
      id: row.id,
      rev: row.rev,
      aspect: row.aspect,
      sourceId: row.sourceId,
      recordingId: row.recordingId,
      contributorId: row.contributorId,
      label: citedByLabel({ ...row, source: row.source?.title, contributor: row.contributor?.name }),
      place: row.place ?? "",
      note: row.note ?? "",
      removed: false,
    });
  }
  for (const row of attachments) {
    panels[keyOf.get(row.entityId)!].notes.push({
      key: `note-${row.id}`,
      noteId: row.note.id,
      noteRev: row.note.rev,
      attachmentId: row.id,
      body: row.note.body,
      publicMark: publicMarkOf(row.note),
      elsewhere: row.note.attachments.filter((a) => a.id !== row.id).map((a) => describeTarget(a.entity, showId).name),
      removed: false,
    });
  }
  for (const row of references) {
    panels[keyOf.get(row.fromId)!].mentions.push({
      key: `ref-${row.id}`,
      id: row.id,
      rev: row.rev,
      referenceKindId: row.referenceKindId,
      targetKind: PICKED[row.to.kind] ?? null,
      target: { id: row.toId, label: describeTarget(row.to, showId).name },
      saidBy: row.saidById === null ? null : { id: row.saidById, label: row.saidBy?.name ?? `Person ${row.saidById}` },
      certainty: row.certainty,
      removed: false,
    });
  }
  for (const row of externalIds) panels[keyOf.get(row.entityId)!].facts.links.push({ system: row.linkSystem.name, value: row.value });
  return { panels, referenceKinds: choices(kinds) };
}
