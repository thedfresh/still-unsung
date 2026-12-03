import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL } from "@/lib/content-access";
import { getPrisma } from "@/lib/db";
import { showsWithWork } from "@/lib/data/shows/list";
import { ENTITY_FLAG, publicMarkOf } from "@/lib/data/visibility/filters";
import { sortByName } from "@/lib/order/names";
import { showsListHref } from "@/lib/record-links";
import type { Choice, WorkEditData, WorkFields } from "@/lib/works/edit-types";
import { citationRows, creditRows, dateOf, nameRows, noteRows, referenceRows, singerRows } from "./edit-rows";

/**
 * Everything the work editor shows, with the `rev` of each row it may change. A fixed number of
 * queries, none per row. The reads that fill a list (kinds, roles) are small lists of values.
 */

const choices = (rows: Array<{ id: number; name: string }>): Choice[] => rows.map((row) => ({ id: row.id, label: row.name }));
const byPosition = { orderBy: [{ position: "asc" as const }, { id: "asc" as const }], select: { id: true as const, name: true as const } };

function readWork(db: PrismaClient, id: number) {
  return db.work.findUnique({
    where: { id },
    include: {
      entity: { select: { ...ENTITY_FLAG.entity.select, pageText: true } },
      writtenForBand: { select: { name: true } },
      writtenForPerson: { select: { name: true } },
      placeWritten: { select: { id: true, names: { orderBy: { position: "asc" }, take: 1, select: { name: true } } } },
      credits: { where: { passageId: null, versionId: null }, orderBy: [{ position: "asc" }, { id: "asc" }], include: { person: { select: { name: true } } } },
      defaultSingers: { orderBy: { id: "asc" }, include: { person: { select: { name: true } } } },
      suiteParts: { orderBy: { position: "asc" }, include: { partWork: { select: { id: true, title: true } } } },
      partOfSuites: { include: { suiteWork: { select: { id: true, title: true } } } },
      versions: { select: { id: true, name: true } },
    },
  });
}

/** The lists the form picks from and the records that hang from the work's own record. */
function readParts(db: PrismaClient, id: number) {
  return Promise.all([
    db.workKind.findMany(byPosition),
    db.creditRole.findMany(byPosition),
    db.linkSystem.findMany(byPosition),
    db.referenceKind.findMany(byPosition),
    db.noteAttachment.findMany({ where: { entityId: id }, orderBy: { id: "asc" }, include: { note: { include: { _count: { select: { attachments: true } } } } } }),
    db.citation.findMany({ where: { entityId: id }, orderBy: { id: "asc" }, include: { source: { select: { title: true, key: true } }, contributor: { select: { name: true } } } }),
    db.externalId.findMany({ where: { entityId: id }, orderBy: { id: "asc" } }),
    db.reference.findMany({ where: { fromId: id }, orderBy: { id: "asc" }, include: { to: { select: { kind: true } } } }),
  ]);
}

/** What the editor shows and does not change: old addresses, links in, past changes, plays. */
function readFacts(db: PrismaClient, id: number) {
  return Promise.all([
    db.address.findMany({ where: { entityId: id }, orderBy: { path: "asc" }, select: { path: true } }),
    db.backlink.findMany({ where: { toEntityId: id }, orderBy: { id: "asc" }, select: { fromNote: { select: { body: true } }, fromGuidePage: { select: { title: true } } } }),
    db.changesetItem.findMany({
      where: { tableName: MODEL.models.Work.table, recordId: id, changeset: { status: "APPLIED" } },
      orderBy: { changesetId: "desc" },
      take: 20,
      select: { action: true, changesetId: true, changeset: { select: { summary: true, appliedAt: true } } },
    }),
    db.show.count({ where: showsWithWork(id) }),
  ]);
}

type Work = NonNullable<Awaited<ReturnType<typeof readWork>>>;

function fieldsOf(work: Work): WorkFields {
  return {
    title: work.title,
    titleStatus: work.titleStatus,
    workKindId: work.workKindId,
    traditional: work.traditional,
    defaultDelivery: work.defaultDelivery ?? "",
    writtenForBandId: work.writtenForBandId,
    writtenForBandLabel: work.writtenForBand?.name ?? "",
    writtenForPersonId: work.writtenForPersonId,
    writtenForPersonLabel: work.writtenForPerson?.name ?? "",
    writtenForCertainty: work.writtenForCertainty,
    date: dateOf(work),
    placeWrittenId: work.placeWrittenId,
    placeWrittenLabel: work.placeWritten?.names[0]?.name ?? "",
    timeWritten: work.timeWritten ?? "",
    displayVersionId: work.displayVersionId,
    pageText: work.entity.pageText ?? "",
    publicMark: publicMarkOf(work.entity),
  };
}

/** The stored work for the editor, or null when there is none. */
export async function getWorkEditData(id: number, db: PrismaClient = getPrisma()): Promise<WorkEditData | null> {
  const work = await readWork(db, id);
  if (!work) return null;
  const [[kinds, roles, systems, referenceKinds, notes, citations, externalIds, references], [addresses, backlinks, items, played]] = await Promise.all([readParts(db, id), readFacts(db, id)]);
  return {
    id: work.id,
    rev: work.rev,
    title: work.title,
    draft: {
      fields: fieldsOf(work),
      names: nameRows(work),
      credits: creditRows(work.credits),
      singers: singerRows(work.defaultSingers),
      notes: noteRows(notes),
      citations: citationRows(citations),
      externalIds: externalIds.map((e) => ({ key: `external-${e.id}`, id: e.id, rev: e.rev, removed: false, linkSystemId: e.linkSystemId, value: e.value })),
      references: referenceRows(references),
    },
    suiteStructure: work.suiteStructure,
    suiteParts: work.suiteParts.map((p) => ({ position: p.position, workId: p.partWork.id, title: p.partWork.title })),
    partOf: sortByName(work.partOfSuites.map((p) => ({ id: p.suiteWork.id, label: p.suiteWork.title })), (c) => c.label),
    playedAtShows: played,
    playedAtHref: showsListHref({ work: id }),
    versions: sortByName(work.versions.map((v) => ({ id: v.id, label: v.name })), (c) => c.label),
    workKinds: choices(kinds),
    creditRoles: choices(roles),
    linkSystems: choices(systems),
    referenceKinds: choices(referenceKinds),
    oldAddresses: addresses.map((a) => a.path),
    backlinks: backlinks.map((b) => (b.fromGuidePage ? `Guide page: ${b.fromGuidePage.title}` : `Note: ${(b.fromNote?.body ?? "").slice(0, 80)}`)),
    changes: items.map((i) => ({
      changesetId: i.changesetId,
      summary: i.changeset.summary,
      when: i.changeset.appliedAt?.toISOString().slice(0, 10) ?? "",
      action: i.action === "CREATE" ? "created" : i.action === "DELETE" ? "deleted" : "changed",
    })),
  };
}
