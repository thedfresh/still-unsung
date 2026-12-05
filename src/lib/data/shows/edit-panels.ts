import type { PrismaClient } from "@/generated/prisma/client";
import { citedByLabel } from "@/lib/citations/cite";
import { storedDateText } from "@/lib/data/wording/dates";
import { MODEL } from "@/lib/content-access";
import { changeLinesOf, recentChangeItems } from "@/lib/data/records/change-lines";
import { byPosition, choices } from "@/lib/data/records/panel";
import { NOTE_FLAG, panelFieldsOf, publicMarkOf } from "@/lib/data/visibility/filters";
import { dateTextOf, spanOfColumns } from "@/lib/partial-date";
import type { PickerKind } from "@/lib/data/picker";
import type { EditChoice, EditPanel } from "@/lib/shows/edit-types";
import { describeTarget } from "./review-map";
import { JOIN, loadReferences, TARGET_SELECT } from "./review-queries";

/**
 * The record panels of the show editor (HSA-337): the notes, mentions, outside links, recent
 * changes and citations (HSA-230) of the show, its sets and its segments. Each bill row, lineup
 * entry and singer entry has a full panel too (HSA-352); its citations are on its own record,
 * where the Sources view reads them (HSA-346). One read per table for all the records together:
 * a fixed number of queries (at most eleven), whatever the number of records or changes.
 */

/** The most recent changes the show editor lists for one record. */
const CHANGES_SHOWN = 5;
const TABLES = [MODEL.models.Show, MODEL.models.Set, MODEL.models.Segment, MODEL.models.BillEntry, MODEL.models.LineupEntry, MODEL.models.VocalEntry].map((model) => model.table);
const PICKED: Record<string, PickerKind> = { PERSON: "person", PLACE: "place", WORK: "work", BAND: "band" };

/** The entries of the show, by ID: its bill rows, its lineup entries (show, set and segment level) and its singer entries of a whole song. */
export interface EntryRows {
  bill: number[];
  lineup: number[];
  vocals: number[];
}

function readRows(db: PrismaClient, ids: number[]) {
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
      // The records' own citations, and those of their mentions' own records (HSA-358).
      where: { OR: [{ entityId: { in: ids } }, { entity: { reference: { is: { fromId: { in: ids } } } } }] },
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
        citedOn: true,
        // PRIVATE: the editor is admin only, and the cite form shows it marked private.
        excerpt: true,
        note: true,
        source: { select: { title: true } },
        contributor: { select: { name: true } },
      },
    }),
  ]);
}

/**
 * The panel of every record of a show: the show itself, each set, each segment, and each entry
 * under the key of its row in the draft: a bill row (`bill-<id>`), a lineup entry (`lu-<id>`)
 * and a singer entry (`vo-<id>`).
 */
export async function readPanels(
  db: PrismaClient,
  showId: number,
  setIds: number[],
  segmentIds: number[],
  rows: EntryRows = { bill: [], lineup: [], vocals: [] },
): Promise<{ panels: Record<string, EditPanel>; referenceKinds: EditChoice[] }> {
  const keyOf = new Map<number, string>([
    [showId, "show"],
    ...setIds.map((id) => [id, `set-${id}`] as const),
    ...segmentIds.map((id) => [id, `seg-${id}`] as const),
    ...rows.bill.map((id) => [id, `bill-${id}`] as const),
    ...rows.lineup.map((id) => [id, `lu-${id}`] as const),
    ...rows.vocals.map((id) => [id, `vo-${id}`] as const),
  ]);
  const [kinds, attachments, references, externalIds, items, citations] = await readRows(db, [...keyOf.keys()]);
  const changes = changeLinesOf(items, CHANGES_SHOWN);
  const panels: Record<string, EditPanel> = Object.fromEntries(
    [...keyOf].map(([id, key]) => [key, { entityId: id, notes: [], mentions: [], citations: [], facts: { links: [], changes: changes.get(id) ?? [] } }]),
  );
  // Each mention's own record has a panel for its citations (HSA-358): `ref-<id>`, the mention's key.
  for (const row of references) panels[`ref-${row.id}`] = { entityId: row.id, notes: [], mentions: [], citations: [], facts: { links: [], changes: [] } };
  for (const row of citations) {
    panels[keyOf.get(row.entityId) ?? `ref-${row.entityId}`].citations.push({
      key: `cite-${row.id}`,
      id: row.id,
      rev: row.rev,
      aspect: row.aspect,
      sourceId: row.sourceId,
      recordingId: row.recordingId,
      contributorId: row.contributorId,
      label: citedByLabel({ ...row, source: row.source?.title, contributor: row.contributor?.name }),
      sourceTitle: row.source?.title ?? null,
      contributorName: row.contributor?.name ?? null,
      place: row.place ?? "",
      citedOn: storedDateText(row.citedOn) ?? "",
      excerpt: row.excerpt ?? "",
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
      // Its date as the one date box shows it, its note, page text and public mark (HSA-358).
      date: dateTextOf(spanOfColumns(row)),
      dateAsWritten: row.dateAsWritten ?? "",
      dateCertainty: row.dateCertainty,
      note: row.note ?? "",
      ...panelFieldsOf(row.entity),
      removed: false,
    });
  }
  for (const row of externalIds) panels[keyOf.get(row.entityId)!].facts.links.push({ system: row.linkSystem.name, value: row.value });
  return { panels, referenceKinds: choices(kinds) };
}
