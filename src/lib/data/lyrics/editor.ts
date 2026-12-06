import type { PrismaClient } from "@/generated/prisma/client";
import { MODEL } from "@/lib/content-access";
import { CHANGE_ITEM_SELECT, changeLineOf } from "@/lib/data/records/change-lines";
import { byPosition, choices } from "@/lib/data/records/panel";
import { readRecordPanels } from "@/lib/data/records/record-panels";
import { shortDate } from "@/lib/data/wording/dates";
import { recordingName } from "@/lib/data/wording/review";
import { getPrisma } from "@/lib/db";
import { passageKey, placeKey, versionKey, type LyricsEditData, type StoredVersion, type WordsFrom } from "@/lib/lyrics/draft";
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
async function lyricsHistory(db: PrismaClient, workId: number, versionIds: number[], partIds: number[]): Promise<ChangeLine[]> {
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

/** A work's lyric page data, or null when the work does not exist. */
export async function getLyricsEditData(workId: number, db: PrismaClient = getPrisma()): Promise<LyricsEditData | null> {
  const lyrics = await getLyricsData(workId, db);
  if (!lyrics) return null;
  const versionIds = lyrics.versions.map((version) => version.id);
  // Motifs (item 39) are not edited on this page: only fixed passages.
  const fixed = lyrics.passages.filter((passage) => passage.kind === "FIXED");
  const keyOf = new Map<number, string>([
    ...versionIds.map((id) => [id, versionKey(id)] as const),
    ...lyrics.versions.flatMap((version) => version.places.map((place) => [place.id, placeKey(place.id)] as const)),
    ...fixed.map((passage) => [passage.id, passageKey(passage.id)] as const),
  ]);
  const variantsOf = (passageId: number) =>
    lyrics.versions.flatMap((version) => version.variants.filter((variant) => variant.passages.some((change) => change.passageId === passageId)).map((variant) => ({ id: variant.id, name: variant.name, version: version.name })));
  const [rows, carried, evidenceKinds, recordings, history, read] = await Promise.all([
    db.segment.findMany({ where: { OR: [{ wordsVersionId: { in: versionIds } }, { tuneVersionId: { in: versionIds } }] }, select: { wordsVersionId: true, tuneVersionId: true } }),
    db.sourceWork.findMany({ where: { versionId: { in: versionIds } }, orderBy: { id: "asc" }, select: { versionId: true, place: true, source: { select: { id: true, title: true } } } }),
    db.evidenceKind.findMany(byPosition),
    db.recording.findMany({
      where: { show: { sets: { some: { segments: { some: { workId } } } } } },
      orderBy: { id: "asc" },
      take: RECORDINGS_SHOWN,
      select: { id: true, recordingType: { select: { name: true } }, show: { select: { dateYear: true, dateMonth: true, dateDay: true, dateAsWritten: true } } },
    }),
    lyricsHistory(db, workId, versionIds, [...keyOf.keys()].filter((id) => !versionIds.includes(id))),
    readRecordPanels(db, keyOf, [TABLES.version, TABLES.place, TABLES.passage]),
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
    firstKnownFrom: version.firstKnownFrom
      ? { kind: "person", id: version.firstKnownFrom.id, label: version.firstKnownFrom.name }
      : version.firstKnownFromBand
        ? { kind: "band", id: version.firstKnownFromBand.id, label: version.firstKnownFromBand.name }
        : null,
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
    variants: version.variants.map((variant) => ({ id: variant.id, name: variant.name, usedAtWords: variant.usedAtWords })),
  }));

  return {
    workId,
    workRev: lyrics.work.rev,
    title: lyrics.work.title,
    displayVersionId: lyrics.work.displayVersionId,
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
        rows: passage.rows.map((row) => ({ segmentId: row.segmentId, line: row.songLine, href: `/admin/shows/${row.showId}#segment-${row.segmentId}`, through: row.through })),
        variants: variantsOf(passage.id),
        credits: passage.used.credits,
      },
    })),
    panels: read.panels,
    referenceKinds: read.referenceKinds,
    evidenceKinds: choices(evidenceKinds),
    recordings: recordings.map((r) => ({ id: r.id, label: `${recordingName(r.recordingType?.name ?? null, `of the show on ${shortDate(r.show)}`)} #${r.id}` })),
    history,
  };
}
