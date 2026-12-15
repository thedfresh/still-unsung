import type { ContentRow, CreatorRow, SourceEditData } from "@/lib/sources/edit-types";
import { dateTextOf, storedRow } from "@/lib/records/panel-rows";
import type { PrismaClient } from "@/generated/prisma/client";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { getPrisma } from "@/lib/db";
import { byPosition, choices, readPanel } from "@/lib/data/records/panel";
import { publicHref } from "@/lib/record-links";
import { versionChoiceLabel } from "@/lib/data/wording/passages";
import { usualWorkKindId } from "@/lib/data/wording/songs";
import { hasPageText } from "@/lib/data/text/page-text";
import { sourceCard } from "./list-card";

/**
 * Everything the source editor shows, with the `rev` of each row it may change. A fixed number of
 * queries, none per row. The shared panel is read by `readPanel`.
 */

function readSource(db: PrismaClient, id: number) {
  return db.source.findUnique({
    where: { id },
    include: {
      entity: { select: PANEL_ENTITY_SELECT },
      creators: { orderBy: { position: "asc" }, include: { person: { select: { name: true } } } },
      contents: { orderBy: [{ position: "asc" }, { id: "asc" }], include: { work: { select: { title: true } }, version: { select: { name: true, versionOf: true } } } },
      _count: { select: { citedBy: true } },
      sourceKind: { select: { name: true } },
    },
  });
}

type Source = NonNullable<Awaited<ReturnType<typeof readSource>>>;

const creatorRows = (creators: Source["creators"]): CreatorRow[] =>
  creators.map((c) => ({
    key: `creator-${c.id}`,
    id: c.id,
    rev: 1,
    removed: false,
    name: c.name,
    creatorType: c.creatorType,
    personId: c.personId,
    personLabel: c.person?.name ?? "",
    position: c.position,
  }));

const contentRows = (contents: Source["contents"]): ContentRow[] =>
  contents.map((c) => ({
    ...storedRow("content", c),
    workId: c.workId,
    workLabel: c.work.title,
    versionId: c.versionId === null ? "" : String(c.versionId),
    versionLabel: c.version ? versionChoiceLabel(c.version) : "",
    place: c.place ?? "",
    position: c.position === null ? "" : String(c.position),
  }));

/** The records that cite the source, by kind, as lines. Counts only; the records are on their own pages. */
async function citedByLines(db: PrismaClient, id: number, total: number): Promise<string[]> {
  if (total === 0) return [];
  const rows = await db.citation.groupBy({ by: ["entityId"], where: { sourceId: id }, _count: { _all: true } });
  const entities = await db.entity.findMany({ where: { id: { in: rows.map((row) => row.entityId) } }, select: { kind: true } });
  const byKind = new Map<string, number>();
  for (const entity of entities) byKind.set(entity.kind, (byKind.get(entity.kind) ?? 0) + 1);
  return [...byKind].map(([kind, count]) => `${count} ${kind.toLowerCase().replaceAll("_", " ")} ${count === 1 ? "record" : "records"}`);
}

/** The stored source for the editor, or null when there is none. */
export async function getSourceEditData(id: number, db: PrismaClient = getPrisma()): Promise<SourceEditData | null> {
  const source = await readSource(db, id);
  if (!source) return null;
  const [panel, kinds, workKinds, citedBy, card] = await Promise.all([
    readPanel(db, id, "source"),
    db.sourceKind.findMany(byPosition),
    db.workKind.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    citedByLines(db, id, source._count.citedBy),
    // A stored text is trimmed and an empty one kept as null, as page text is (`hasPageText`).
    sourceCard(db, { id, kind: source.sourceKind?.name ?? null, linked: source.zoteroKey !== null, hasText: hasPageText(source.extractedText) }),
  ]);
  return {
    ...panel.data,
    id: source.id,
    rev: source.rev,
    name: source.title,
    publicHref: panelFieldsOf(source.entity).publicMark ? publicHref("Source", source.slug) : null,
    linked: source.zoteroKey !== null,
    zoteroKey: source.zoteroKey ?? "",
    draft: {
      ...panel.draft,
      fields: {
        key: source.key,
        slug: source.slug ?? "",
        sourceKindId: source.sourceKindId === null ? "" : String(source.sourceKindId),
        title: source.title,
        licenseCode: source.licenseCode ?? "",
        licenseUrl: source.licenseUrl ?? "",
        rightsHolder: source.rightsHolder ?? "",
        creditLine: source.creditLine ?? "",
        sourceUrl: source.sourceUrl ?? "",
        extractedText: source.extractedText ?? "",
        ...panelFieldsOf(source.entity),
      },
      date: dateTextOf(source),
      otherNames: source.otherNames,
      creators: creatorRows(source.creators),
      contents: contentRows(source.contents),
    },
    kindChoices: choices(kinds),
    newWorkKindId: usualWorkKindId(workKinds),
    citedBy,
    card,
  };
}
