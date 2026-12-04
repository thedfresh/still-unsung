import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL } from "@/lib/content-access";
import { CHANGE_ITEM_SELECT, changeLinesOf } from "@/lib/data/records/change-lines";
import { byPosition, choices } from "@/lib/data/records/panel";
import { NOTE_FLAG, publicMarkOf } from "@/lib/data/visibility/filters";
import type { PickerKind } from "@/lib/data/picker";
import type { EditChoice, EditPanel } from "@/lib/shows/edit-types";
import { describeTarget } from "./review-map";
import { JOIN, loadReferences, TARGET_SELECT } from "./review-queries";

/**
 * The record panels of the show editor (HSA-337): the notes, mentions, outside links and recent
 * changes of the show, its sets and its segments. Five queries, whatever the number of records.
 */

/** The most recent changes the show editor lists for one record. */
const CHANGES_SHOWN = 5;
const TABLES = [MODEL.models.Show.table, MODEL.models.Set.table, MODEL.models.Segment.table];
const PICKED: Record<string, PickerKind> = { PERSON: "person", PLACE: "place", WORK: "work", BAND: "band" };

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
    db.changesetItem.findMany({
      where: { recordId: { in: ids }, tableName: { in: TABLES }, changeset: { status: "APPLIED" } },
      orderBy: [{ changesetId: "desc" }, { id: "asc" }],
      select: CHANGE_ITEM_SELECT,
    }),
  ]);
}

/** The panel of every record of a show: the show itself, each set and each segment. */
export async function readPanels(db: PrismaClient, showId: number, setIds: number[], segmentIds: number[]): Promise<{ panels: Record<string, EditPanel>; referenceKinds: EditChoice[] }> {
  const keyOf = new Map<number, string>([[showId, "show"], ...setIds.map((id) => [id, `set-${id}`] as const), ...segmentIds.map((id) => [id, `seg-${id}`] as const)]);
  const ids = [...keyOf.keys()];
  const [kinds, attachments, references, externalIds, items] = await readRows(db, ids);
  const changes = changeLinesOf(items, CHANGES_SHOWN);
  const panels: Record<string, EditPanel> = Object.fromEntries(ids.map((id) => [keyOf.get(id)!, { entityId: id, notes: [], mentions: [], facts: { links: [], changes: changes.get(id) ?? [] } }]));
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
