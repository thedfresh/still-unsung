import type { PrismaClient } from "@/generated/prisma/client";
import { citedByLabel } from "@/lib/citations/cite";
import { storedDateText } from "@/lib/data/wording/dates";
import { changeLinesOf, recentChangeItems } from "@/lib/data/records/change-lines";
import { byPosition, choices } from "@/lib/data/records/choices";
import { describeTarget } from "@/lib/data/shows/review-map";
import { JOIN, loadReferences, TARGET_SELECT } from "@/lib/data/shows/review-queries";
import { NOTE_FLAG, panelFieldsOf, publicMarkOf } from "@/lib/data/visibility/filters";
import { dateTextOf, spanOfColumns } from "@/lib/partial-date";
import type { PickerKind } from "@/lib/data/picker";
import type { Choice } from "@/lib/records/edit-types";
import type { DraftPanel, PanelFacts } from "@/lib/records/record-panel";
import { externalIdRows } from "@/lib/records/panel-rows";

/**
 * The record panels of an editor that keeps several records in one draft (the show editor,
 * HSA-337; the lyric page, HSA-369): the notes, mentions, outside links, recent changes and
 * citations of each record, and of each mention's own record (HSA-358). One read per table for
 * all the records together: a fixed number of queries (at most eleven), whatever the number of
 * records or changes.
 */

/** A record's panel as an editor reads it: the draft part and the read-only facts. */
export interface ReadPanel extends DraftPanel {
  facts: PanelFacts;
}

/** The most recent changes an editor lists for one record. */
export const CHANGES_SHOWN = 5;
const PICKED: Record<string, PickerKind> = { PERSON: "person", PLACE: "place", WORK: "work", BAND: "band" };

function readRows(db: PrismaClient, ids: number[], tables: readonly string[]) {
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
    db.externalId.findMany({ where: { entityId: { in: ids } }, orderBy: { id: "asc" }, select: { id: true, rev: true, entityId: true, linkSystemId: true, value: true, linkSystem: { select: { name: true } } } }),
    tables.length === 0 ? Promise.resolve([]) : recentChangeItems(db, ids, [...tables], CHANGES_SHOWN),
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
        viaSourceId: true,
        viaSource: { select: { title: true } },
        contributor: { select: { name: true } },
      },
    }),
  ]);
}

/**
 * The panel of every record in `keyOf` (its `entities` ID to its key in the draft), and of each
 * mention's own record under `ref-<id>`. `tables` are the tables whose changes the panels list; with none, the panels list no changes.
 * `pageShowId` names the show the page edits, so a target in it leaves its date out.
 */
export async function readRecordPanels(
  db: PrismaClient,
  keyOf: ReadonlyMap<number, string>,
  tables: readonly string[],
  pageShowId?: number,
): Promise<{ panels: Record<string, ReadPanel>; referenceKinds: Choice[] }> {
  const [kinds, attachments, references, externalIds, items, citations] = await readRows(db, [...keyOf.keys()], tables);
  const changes = changeLinesOf(items, CHANGES_SHOWN);
  const panels: Record<string, ReadPanel> = Object.fromEntries(
    [...keyOf].map(([id, key]) => [key, { entityId: id, notes: [], mentions: [], citations: [], externalIds: [], facts: { links: [], changes: changes.get(id) ?? [] } }]),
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
      viaSourceId: row.viaSourceId,
      label: citedByLabel({ ...row, source: row.source?.title, via: row.viaSource?.title, contributor: row.contributor?.name }),
      sourceTitle: row.source?.title ?? null,
      contributorName: row.contributor?.name ?? null,
      viaSourceTitle: row.viaSource?.title ?? null,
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
      elsewhere: row.note.attachments.filter((a) => a.id !== row.id).map((a) => describeTarget(a.entity, pageShowId).name),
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
      target: { id: row.toId, label: describeTarget(row.to, pageShowId).name },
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
  for (const row of externalIds) {
    const panel = panels[keyOf.get(row.entityId)!];
    panel.facts.links.push({ system: row.linkSystem.name, value: row.value });
    // The same rows as the draft edits them, where the editor gives the systems to pick from (HSA-360).
    panel.externalIds!.push(...externalIdRows([row]));
  }
  return { panels, referenceKinds: choices(kinds) };
}
