import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL } from "@/lib/content-access";
import { CITATION_ASPECTS, type PanelKind } from "@/lib/records/panel-aspects";
import type { Choice, PanelData, PanelDraft } from "@/lib/records/edit-types";
import { citationRows, externalIdRows, noteRows, referenceRows } from "@/lib/records/panel-rows";

/**
 * What the shared panel of every record editor reads, for one record (`id` is its `entities` ID):
 * the page text and public mark (the record's `entities` row), the notes, citations, outside IDs
 * and references, the lists to pick from, and the read-only facts (old addresses, backlinks,
 * past changes). A fixed number of queries, none per row.
 */

const TABLE_OF: Record<PanelKind, string> = { work: MODEL.models.Work.table, person: MODEL.models.Person.table, band: MODEL.models.Band.table, place: MODEL.models.Place.table, source: MODEL.models.Source.table };

const byPosition = { orderBy: [{ position: "asc" as const }, { id: "asc" as const }], select: { id: true as const, name: true as const } };
export const choices = (rows: Array<{ id: number; name: string }>): Choice[] => rows.map((row) => ({ id: row.id, label: row.name }));
export { byPosition };

function readRows(db: PrismaClient, id: number) {
  return Promise.all([
    db.linkSystem.findMany(byPosition),
    db.referenceKind.findMany(byPosition),
    db.noteAttachment.findMany({ where: { entityId: id }, orderBy: { id: "asc" }, include: { note: { include: { _count: { select: { attachments: true } } } } } }),
    db.citation.findMany({ where: { entityId: id }, orderBy: { id: "asc" }, include: { source: { select: { title: true, key: true } }, contributor: { select: { name: true } } } }),
    db.externalId.findMany({ where: { entityId: id }, orderBy: { id: "asc" } }),
    db.reference.findMany({ where: { fromId: id }, orderBy: { id: "asc" }, include: { to: { select: { kind: true } } } }),
  ]);
}

function readFacts(db: PrismaClient, id: number, kind: PanelKind) {
  return Promise.all([
    db.address.findMany({ where: { entityId: id }, orderBy: { path: "asc" }, select: { path: true } }),
    db.backlink.findMany({ where: { toEntityId: id }, orderBy: { id: "asc" }, select: { fromNote: { select: { body: true } }, fromGuidePage: { select: { title: true } } } }),
    db.changesetItem.findMany({
      where: { tableName: TABLE_OF[kind], recordId: id, changeset: { status: "APPLIED" } },
      orderBy: { changesetId: "desc" },
      take: 20,
      select: { action: true, changesetId: true, changeset: { select: { summary: true, appliedAt: true } } },
    }),
  ]);
}

/** The panel's rows (without its two fields, which come from the record) and its data. */
export async function readPanel(db: PrismaClient, id: number, kind: PanelKind): Promise<{ draft: Omit<PanelDraft, "fields">; data: PanelData }> {
  const [[systems, referenceKinds, notes, citations, externalIds, references], [addresses, backlinks, items]] = await Promise.all([readRows(db, id), readFacts(db, id, kind)]);
  return {
    draft: { notes: noteRows(notes), citations: citationRows(citations), externalIds: externalIdRows(externalIds), references: referenceRows(references) },
    data: {
      linkSystems: choices(systems),
      referenceKinds: choices(referenceKinds),
      aspects: CITATION_ASPECTS[kind],
      oldAddresses: addresses.map((a) => a.path),
      backlinks: backlinks.map((b) => (b.fromGuidePage ? `Guide page: ${b.fromGuidePage.title}` : `Note: ${(b.fromNote?.body ?? "").slice(0, 80)}`)),
      changes: items.map((i) => ({
        changesetId: i.changesetId,
        summary: i.changeset.summary,
        when: i.changeset.appliedAt?.toISOString().slice(0, 10) ?? "",
        action: i.action === "CREATE" ? "created" : i.action === "DELETE" ? "deleted" : "changed",
      })),
    },
  };
}
