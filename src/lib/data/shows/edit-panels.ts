import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL } from "@/lib/content-access";
import { byPosition, choices } from "@/lib/data/records/panel";
import { NOTE_FLAG, publicMarkOf } from "@/lib/data/visibility/filters";
import type { PickerKind } from "@/lib/data/picker";
import type { PanelChangeLine } from "@/lib/records/record-panel";
import type { EditChoice, EditPanel } from "@/lib/shows/edit-types";
import { describeTarget } from "./review-map";
import { JOIN, loadReferences, TARGET_SELECT } from "./review-queries";

/**
 * The record panels of the show editor (HSA-337): the notes, mentions, outside links and recent
 * changes of the show, its sets and its segments. Five queries, whatever the number of records.
 */

/** The most recent changes a panel lists for one record. */
const CHANGES_SHOWN = 5;
const TABLES = [MODEL.models.Show.table, MODEL.models.Set.table, MODEL.models.Segment.table];
const PICKED: Record<string, PickerKind> = { PERSON: "person", PLACE: "place", WORK: "work", BAND: "band" };
const ACTION_WORDS: Record<string, string> = { CREATE: "created", UPDATE: "changed", DELETE: "deleted" };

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
        note: { select: { id: true, rev: true, body: true, ...NOTE_FLAG, attachments: { orderBy: { id: "asc" }, select: { entityId: true, entity: { select: TARGET_SELECT } } } } },
      },
    }),
    loadReferences(db, ids),
    db.externalId.findMany({ where: { entityId: { in: ids } }, orderBy: { id: "asc" }, select: { entityId: true, value: true, linkSystem: { select: { name: true } } } }),
    db.changesetItem.findMany({
      where: { recordId: { in: ids }, tableName: { in: TABLES }, changeset: { status: "APPLIED" } },
      orderBy: [{ changesetId: "desc" }, { id: "asc" }],
      take: 50 * CHANGES_SHOWN,
      select: { recordId: true, action: true, changesetId: true, changeset: { select: { summary: true, appliedAt: true } } },
    }),
  ]);
}

/** The newest changes of each record, one line per change. */
function changeLines(items: Awaited<ReturnType<typeof readRows>>[4]): Map<number, PanelChangeLine[]> {
  const out = new Map<number, PanelChangeLine[]>();
  for (const item of items) {
    const lines = out.get(item.recordId) ?? [];
    if (lines.length >= CHANGES_SHOWN || lines.some((line) => line.changesetId === item.changesetId)) continue;
    lines.push({ changesetId: item.changesetId, when: item.changeset.appliedAt?.toISOString().slice(0, 10) ?? "", summary: item.changeset.summary, action: ACTION_WORDS[item.action] ?? "changed" });
    out.set(item.recordId, lines);
  }
  return out;
}

/** The panel of every record of a show: the show itself, each set and each segment. */
export async function readPanels(db: PrismaClient, showId: number, setIds: number[], segmentIds: number[]): Promise<{ panels: Record<string, EditPanel>; referenceKinds: EditChoice[] }> {
  const keyOf = new Map<number, string>([[showId, "show"], ...setIds.map((id) => [id, `set-${id}`] as const), ...segmentIds.map((id) => [id, `seg-${id}`] as const)]);
  const ids = [...keyOf.keys()];
  const [kinds, attachments, references, externalIds, items] = await readRows(db, ids);
  const changes = changeLines(items);
  const panels: Record<string, EditPanel> = Object.fromEntries(ids.map((id) => [keyOf.get(id)!, { entityId: id, notes: [], mentions: [], facts: { links: [], changes: changes.get(id) ?? [] } }]));
  for (const row of attachments) {
    panels[keyOf.get(row.entityId)!].notes.push({
      key: `note-${row.id}`,
      noteId: row.note.id,
      noteRev: row.note.rev,
      attachmentId: row.id,
      body: row.note.body,
      publicMark: publicMarkOf(row.note),
      elsewhere: row.note.attachments.filter((a) => a.entityId !== row.entityId).map((a) => describeTarget(a.entity, showId).name),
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
