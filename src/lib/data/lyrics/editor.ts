import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL } from "@/lib/content-access";
import { CHANGE_ITEM_SELECT, changeLineOf } from "@/lib/data/records/change-lines";
import { byPosition, choices } from "@/lib/data/records/panel";
import { readRecordPanels } from "@/lib/data/records/record-panels";
import { shortDate } from "@/lib/data/wording/dates";
import { recordingName } from "@/lib/data/wording/review";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { getPrisma } from "@/lib/db";
import { performanceHref } from "@/lib/admin-index";
import { publicHref } from "@/lib/record-links";
import { showRowHref } from "@/lib/drafts/joined";
import { passageKey, placeKey, variantKey, versionKey, type FirstKnown, type LyricsEditData, type StoredVariant, type StoredVersion, type WordsFrom } from "@/lib/lyrics/draft";
import { dateTextOf, spanOfColumns } from "@/lib/partial-date";
import type { ChangeLine } from "@/lib/records/edit-types";
import { getLyricsData } from "./read";

/**
 * HSA-369: what a work's lyric page reads. It starts from the agent's read (`getLyricsData`), so
 * the page and the MCP tools see the same records, and adds what the page shows beside them: what
 * uses each version, the sources that carry it, each version's record panel, the choice lists and
 * the History tab. A fixed number of queries, whatever the size of the work.
 */

/** The most changes the History tab lists. */
const HISTORY_SHOWN = 10;
/** The most recordings a citation of a version can pick from. */
const RECORDINGS_SHOWN = 200;

const TABLES = {
  work: MODEL.models.Work.table,
  version: MODEL.models.Version.table,
  basis: MODEL.models.VersionBasis.table,
  place: MODEL.models.VersionPassage.table,
  passage: MODEL.models.Passage.table,
  variant: MODEL.models.Variant.table,
  variantPassage: MODEL.models.VariantPassage.table,
  citation: MODEL.models.Citation.table,
  note: MODEL.models.NoteAttachment.table,
  reference: MODEL.models.Reference.table,
};

/** A stored state (its `before` or `after`) whose column `field` is one of `ids`. A fixed number of clauses per id. */
const stateHas = (field: string, ids: readonly number[]) => ids.flatMap((id) => [{ before: { path: [field], equals: id } }, { after: { path: [field], equals: id } }]);

/**
 * The newest changes of the work, its versions and their "based on" entries, newest first, one
 * line each. It also lists a save that only touched a panel: a citation, a note's attachment or a
 * reference of the work or of a version. A record is found by its stored `before` and `after`, not
 * by what exists now, so a deleted version or a removed entry keeps its line and its delete can
 * be undone from the page.
 */
async function lyricsHistory(db: PrismaClient, workId: number, versionIds: number[], partIds: number[], variantIds: number[]): Promise<ChangeLine[]> {
  const entityIds = [workId, ...versionIds, ...partIds];
  const items = await db.changesetItem.findMany({
    where: {
      changeset: { status: "APPLIED" },
      OR: [
        { tableName: TABLES.work, recordId: workId },
        { tableName: TABLES.version, recordId: { in: versionIds } },
        { tableName: TABLES.version, OR: stateHas("workId", [workId]) },
        { tableName: TABLES.basis, OR: [...stateHas("versionId", versionIds), ...stateHas("basedOnId", versionIds)] },
        // HSA-370: the places of its versions and its passages, a deleted one too.
        { tableName: TABLES.place, OR: stateHas("versionId", versionIds) },
        { tableName: TABLES.passage, OR: stateHas("workId", [workId]) },
        // HSA-371: the variants of its versions and their passages, a deleted one too.
        { tableName: TABLES.variant, OR: stateHas("versionId", versionIds) },
        { tableName: TABLES.variantPassage, OR: stateHas("variantId", variantIds) },
        { tableName: TABLES.citation, OR: stateHas("entityId", entityIds) },
        { tableName: TABLES.note, OR: stateHas("entityId", entityIds) },
        { tableName: TABLES.reference, OR: [...stateHas("fromId", entityIds), ...stateHas("toId", entityIds)] },
      ],
    },
    orderBy: [{ changesetId: "desc" }, { id: "asc" }],
    take: HISTORY_SHOWN * 20,
    select: CHANGE_ITEM_SELECT,
  });
  const lines: ChangeLine[] = [];
  for (const item of items) if (lines.length < HISTORY_SHOWN && !lines.some((line) => line.changesetId === item.changesetId)) lines.push(changeLineOf(item));
  return lines;
}

type Named = { id: number; name: string } | null;

/** The person or band a version or a variant is first known from (item 100: one or the other). */
const firstKnownOf = (record: { firstKnownFrom: Named; firstKnownFromBand: Named }): FirstKnown | null =>
  record.firstKnownFrom
    ? { kind: "person", id: record.firstKnownFrom.id, label: record.firstKnownFrom.name }
    : record.firstKnownFromBand
      ? { kind: "band", id: record.firstKnownFromBand.id, label: record.firstKnownFromBand.name }
      : null;

/** A row's link to the show editor, with the row open in its segment panel (HSA-503). */
export const rowHref = (row: { showId: number; segmentId: number }) => showRowHref(row.showId, `seg-${row.segmentId}`);

/** A work's lyric page data, or null when the work does not exist. */
export async function getLyricsEditData(workId: number, db: PrismaClient = getPrisma()): Promise<LyricsEditData | null> {
  const lyrics = await getLyricsData(workId, db);
  if (!lyrics) return null;
  const versionIds = lyrics.versions.map((version) => version.id);
  const variantIds = lyrics.versions.flatMap((version) => version.variants.map((variant) => variant.id));
  // Motifs (item 39) are not edited on this page: only fixed passages.
  const fixed = lyrics.passages.filter((passage) => passage.kind === "FIXED");
  const keyOf = new Map<number, string>([
    ...versionIds.map((id) => [id, versionKey(id)] as const),
    ...lyrics.versions.flatMap((version) => version.places.map((place) => [place.id, placeKey(place.id)] as const)),
    ...fixed.map((passage) => [passage.id, passageKey(passage.id)] as const),
    ...variantIds.map((id) => [id, variantKey(id)] as const),
  ]);
  const variantsOf = (passageId: number) =>
    lyrics.versions.flatMap((version) => version.variants.filter((variant) => variant.passages.some((change) => change.passageId === passageId)).map((variant) => ({ id: variant.id, name: variant.name, version: version.name })));
  const [rows, carried, evidenceKinds, recordings, history, read, page] = await Promise.all([
    db.segment.findMany({ where: { OR: [{ wordsVersionId: { in: versionIds } }, { tuneVersionId: { in: versionIds } }] }, select: { wordsVersionId: true, tuneVersionId: true } }),
    db.sourceWork.findMany({ where: { versionId: { in: versionIds } }, orderBy: { id: "asc" }, select: { versionId: true, place: true, source: { select: { id: true, title: true } } } }),
    db.evidenceKind.findMany(byPosition),
    db.recording.findMany({
      where: { show: { sets: { some: { segments: { some: { workId } } } } } },
      orderBy: { id: "asc" },
      take: RECORDINGS_SHOWN,
      select: { id: true, recordingType: { select: { name: true } }, show: { select: { dateYear: true, dateMonth: true, dateDay: true, dateAsWritten: true } } },
    }),
    lyricsHistory(db, workId, versionIds, [...keyOf.keys()].filter((id) => !versionIds.includes(id)), variantIds),
    readRecordPanels(db, keyOf, [TABLES.version, TABLES.place, TABLES.passage, TABLES.variant]),
    // The work's public page, for the ⋯ menu of the record header (HSA-516).
    db.work.findUnique({ where: { id: workId }, select: { slug: true, entity: { select: PANEL_ENTITY_SELECT } } }),
  ]);

  const rowCount = (id: number) => rows.filter((row) => row.wordsVersionId === id || row.tuneVersionId === id).length;
  const versions: StoredVersion[] = lyrics.versions.map((version) => ({
    id: version.id,
    rev: version.rev,
    name: version.name,
    displayName: version.displayName ?? "",
    versionOf: version.versionOf,
    date: dateTextOf(spanOfColumns(version)),
    dateAsWritten: version.dateAsWritten ?? "",
    dateCertainty: version.dateCertainty,
    firstKnownFrom: firstKnownOf(version),
    firstKnownFromCertainty: version.firstKnownFromCertainty,
    changedBy: version.changedBy ? { id: version.changedBy.id, label: version.changedBy.name } : null,
    changedByCertainty: version.changedByCertainty,
    evidenceKindId: version.evidenceKindId,
    wordsFrom: (version.wordsFrom ?? "") as WordsFrom,
    wordsSource: version.wordsSource ? { id: version.wordsSource.id, label: version.wordsSource.title } : null,
    wordsPlace: version.wordsPlace ?? "",
    wordingReviewed: version.wordingReviewed,
    wordingPublic: version.wordingPublic,
    pageText: version.pageText,
    publicMark: version.publicMark,
    basedOn: version.basedOn.map((basis) => ({ id: basis.id, rev: basis.rev, basedOnId: basis.basedOnId })),
    places: version.places.map((place) => ({
      id: place.id,
      rev: place.rev,
      position: place.position,
      passageId: place.passageId,
      wording: place.wording ?? "",
      startsStanza: place.startsStanza,
      pageText: place.pageText,
      publicMark: place.publicMark,
    })),
    uses: { rows: rowCount(version.id), places: version.places.length, variants: version.variants.length },
    carriedBy: carried.filter((row) => row.versionId === version.id).map((row) => ({ sourceId: row.source.id, label: row.source.title, place: row.place })),
  }));
  const variants: StoredVariant[] = lyrics.versions.flatMap((version) =>
    version.variants.map((variant) => ({
      id: variant.id,
      rev: variant.rev,
      versionId: variant.versionId,
      name: variant.name,
      description: variant.description ?? "",
      firstKnownFrom: firstKnownOf(variant),
      origin: variant.origin ? { id: variant.origin.id, label: variant.origin.name } : null,
      originCertainty: variant.originCertainty,
      pageText: variant.pageText,
      publicMark: variant.publicMark,
      passages: variant.passages.map((change) => ({ id: change.id, rev: change.rev, passageId: change.passageId, change: change.change, wording: change.wording ?? "" })),
      usedAt: variant.usedAt.map((row) => ({ segmentId: row.segmentId, line: row.line, href: rowHref(row) })),
      usedAtWords: variant.usedAtWords,
    })),
  );

  return {
    workId,
    workRev: lyrics.work.rev,
    title: lyrics.work.title,
    publicHref: page && panelFieldsOf(page.entity).publicMark ? publicHref("Work", page.slug) : null,
    displayVersionId: lyrics.work.displayVersionId,
    lyricsGroomed: lyrics.work.lyricsGroomed,
    versions,
    passages: fixed.map((passage) => ({
      id: passage.id,
      rev: passage.rev,
      label: passage.label,
      role: passage.role ?? "",
      description: passage.description ?? "",
      pageText: passage.pageText,
      publicMark: passage.publicMark,
      uses: {
        rows: passage.rows.map((row) => ({ segmentId: row.segmentId, line: row.songLine, href: rowHref(row), through: row.through })),
        variants: variantsOf(passage.id),
        credits: passage.used.credits,
      },
    })),
    variants,
    // A rendition on one of the song's own rows opens its segment panel on the song's page (HSA-540),
    // among the song's performances. On another song's row (a medley that sings one of its passages),
    // the song's page has no panel for it: the link opens the row on its show (HSA-541).
    renditions: lyrics.renditions.map((rendition) => ({
      id: rendition.id,
      line: rendition.row.line,
      href: rendition.ownRow ? performanceHref(`/admin/works/${workId}`, new URLSearchParams(), rendition.row.segmentId) : rowHref(rendition.row),
      description: rendition.description ?? "",
    })),
    panels: read.panels,
    referenceKinds: read.referenceKinds,
    evidenceKinds: choices(evidenceKinds),
    recordings: recordings.map((r) => ({ id: r.id, label: `${recordingName(r.recordingType?.name ?? null, `of the show on ${shortDate(r.show)}`)} #${r.id}` })),
    history,
  };
}
