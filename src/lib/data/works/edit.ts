import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { choices, byPosition, readPanel } from "@/lib/data/records/panel";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { showsWithWork } from "@/lib/data/shows/list";
import { dateTextOf } from "@/lib/records/panel-rows";
import { sortByName } from "@/lib/order/names";
import { showsListHref } from "@/lib/record-links";
import type { WorkEditData, WorkFields } from "@/lib/works/edit-types";
import { creditRows, nameRows, singerRows } from "./edit-rows";

/**
 * Everything the work editor shows, with the `rev` of each row it may change. A fixed number of
 * queries, none per row. The reads that fill a list (kinds, roles) are small lists of values. The
 * shared panel is read by `readPanel`.
 */

function readWork(db: PrismaClient, id: number) {
  return db.work.findUnique({
    where: { id },
    include: {
      entity: { select: PANEL_ENTITY_SELECT },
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
    date: dateTextOf(work),
    placeWrittenId: work.placeWrittenId,
    placeWrittenLabel: work.placeWritten?.names[0]?.name ?? "",
    timeWritten: work.timeWritten ?? "",
    displayVersionId: work.displayVersionId,
    ...panelFieldsOf(work.entity),
  };
}

/** The stored work for the editor, or null when there is none. */
export async function getWorkEditData(id: number, db: PrismaClient = getPrisma()): Promise<WorkEditData | null> {
  const work = await readWork(db, id);
  if (!work) return null;
  const [panel, kinds, roles, played] = await Promise.all([
    readPanel(db, id, "work"),
    db.workKind.findMany(byPosition),
    db.creditRole.findMany(byPosition),
    db.show.count({ where: showsWithWork(id) }),
  ]);
  return {
    ...panel.data,
    id: work.id,
    rev: work.rev,
    title: work.title,
    draft: {
      ...panel.draft,
      fields: fieldsOf(work),
      names: nameRows(work),
      credits: creditRows(work.credits),
      singers: singerRows(work.defaultSingers),
    },
    suiteStructure: work.suiteStructure,
    suiteParts: work.suiteParts.map((p) => ({ position: p.position, workId: p.partWork.id, title: p.partWork.title })),
    partOf: sortByName(work.partOfSuites.map((p) => ({ id: p.suiteWork.id, label: p.suiteWork.title })), (c) => c.label),
    playedAtShows: played,
    playedAtHref: showsListHref({ work: id }),
    versions: sortByName(work.versions.map((v) => ({ id: v.id, label: v.name })), (c) => c.label),
    workKinds: choices(kinds),
    creditRoles: choices(roles),
  };
}
