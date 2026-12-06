import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { choices, byPosition, readPanel } from "@/lib/data/records/panel";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { showsWithWork } from "@/lib/data/shows/list";
import { dateTextOf } from "@/lib/records/panel-rows";
import { compareNames, nameNeighbours, sortByName } from "@/lib/order/names";
import { showsListHref } from "@/lib/record-links";
import type { WorkEditData, WorkFields } from "@/lib/works/edit-types";
import { passageWords, versionChoiceLabel } from "@/lib/data/wording/passages";
import { datePartsOf, startKey } from "@/lib/order/date-range";
import { appearanceRows, creditRows, nameRows, singerRows } from "./edit-rows";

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
      defaultSingers: { orderBy: { id: "asc" }, include: { person: { select: { name: true } } } },
      suiteParts: { orderBy: { position: "asc" }, include: { partWork: { select: { id: true, title: true } } } },
      partOfSuites: { include: { suiteWork: { select: { id: true, title: true } } } },
      versions: { select: { id: true, name: true, versionOf: true } },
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
  const [panel, kinds, roles, played, credits, passages, titles, onSources] = await Promise.all([
    readPanel(db, id, "work"),
    db.workKind.findMany(byPosition),
    db.creditRole.findMany(byPosition),
    db.show.count({ where: showsWithWork(id) }),
    // The work's own credits (whole work or a passage) and the credits of its versions.
    db.credit.findMany({
      where: { OR: [{ workId: id }, { version: { workId: id } }] },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      include: { person: { select: { name: true } } },
    }),
    db.passage.findMany({ where: { workId: id }, orderBy: { id: "asc" }, select: { id: true, label: true, role: true } }),
    // Every work's title, for the previous and next song in the works list's order (HSA-404).
    db.work.findMany({ select: { id: true, title: true } }),
    // The sources that carry the work: the same rows as a source's Contents (HSA-409).
    db.sourceWork.findMany({
      where: { workId: id },
      include: { source: { select: { title: true, dateYear: true, dateMonth: true, dateDay: true, sourceKind: { select: { name: true } } } } },
    }),
  ]);
  // By the source's date (a source with no year last), then its title.
  type OnSource = (typeof onSources)[number];
  const byDate = (a: OnSource, b: OnSource) =>
    (startKey(datePartsOf(a.source)) ?? Infinity) - (startKey(datePartsOf(b.source)) ?? Infinity) || compareNames(a.source.title, b.source.title) || a.id - b.id;
  const appearances = appearanceRows([...onSources].sort(byDate));
  const { previous, next } = nameNeighbours(
    titles.map((row) => ({ id: row.id, name: row.title })),
    id,
  );
  const choiceOf = (row: { id: number; name: string } | null) => (row ? { id: row.id, label: row.name } : null);
  return {
    ...panel.data,
    id: work.id,
    rev: work.rev,
    title: work.title,
    draft: {
      ...panel.draft,
      fields: fieldsOf(work),
      names: nameRows(work),
      credits: creditRows(credits),
      singers: singerRows(work.defaultSingers),
      appearances,
    },
    suiteStructure: work.suiteStructure,
    suiteParts: work.suiteParts.map((p) => ({ position: p.position, workId: p.partWork.id, title: p.partWork.title })),
    partOf: sortByName(work.partOfSuites.map((p) => ({ id: p.suiteWork.id, label: p.suiteWork.title })), (c) => c.label),
    playedAtShows: played,
    playedAtHref: showsListHref({ work: id }),
    versions: sortByName(work.versions.map((v) => ({ id: v.id, label: v.name })), (c) => c.label),
    creditVersions: sortByName(work.versions.map((v) => ({ id: v.id, label: versionChoiceLabel(v) })), (c) => c.label),
    creditPassages: passages.map((p) => ({ id: p.id, label: passageWords({ id: p.id, label: p.label, role: p.role, shownWording: null }) })),
    workKinds: choices(kinds),
    creditRoles: choices(roles),
    neighbours: { previous: choiceOf(previous), next: choiceOf(next) },
  };
}
