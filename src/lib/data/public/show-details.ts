import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { showStats, type ShowWorkStat } from "@/lib/data/counting";
import { mainPlaceNameOf, showDateLine, showLabelOf } from "@/lib/data/labels";
import {
  loadPublicWords,
  loadSegmentDetails,
  loadSegmentQuotes,
  loadSegmentReferences,
  loadShownWording,
  loadTalkWords,
  type PublicWordsRow,
  type SegmentDetailRow,
  type SegmentReferenceRow,
  type ShownWordingRow,
} from "./show-details-queries";
import type { PublicCertainty, PublicPassage, PublicReference, PublicSegmentDetails, PublicSet } from "./show-types";
import { isTalk } from "@/lib/data/setlist/numbers";
import { isShown, publicName, type Shown } from "@/lib/data/visibility";

type PassageRow = { id: number; label: string; role: PublicPassage["role"]; entity: Shown["entity"] };
type VersionRow = { id: number; name: string; displayName: string | null; entity: Shown["entity"] } | null;

/** The counting facts of one counted song of a show: gap, debut, mark (only, first or final), comeback, and the Complete view's counts. */
export type PublicShowGap = Pick<ShowWorkStat, "gap" | "debut" | "mark" | "bustout" | "counts">;

/**
 * The gap, debut, mark and comeback flag of each counted song of a show, by the id of the one
 * segment that has them (the first counted segment of the work in the show). From the counting
 * module's `showStats`.
 */
export async function getPublicShowGaps(showId: number, db: PrismaClient = getPrisma()): Promise<Map<number, PublicShowGap>> {
  const stats = await showStats(db, showId);
  return new Map([...stats.values()].map((stat) => [stat.segmentId, { gap: stat.gap, debut: stat.debut, mark: stat.mark, bustout: stat.bustout, counts: stat.counts }]));
}

/** The IDs of every public segment of the sets. */
export function segmentIdsOf(sets: PublicSet[]): number[] {
  return sets.flatMap((set) => set.segments.map((segment) => segment.id));
}

/** The first line of a wording, at most eight words. */
function openingLine(wording: string): string | null {
  const line = wording.split("\n").find((one) => one.trim() !== "");
  if (!line) return null;
  const words = line.trim().split(/\s+/);
  return words.length > 8 ? `${words.slice(0, 8).join(" ")}…` : line.trim();
}

/** The version whose wording names the passages of a segment: its own words version, else the work's usual one. */
function wordingVersionOf(row: SegmentDetailRow): number | null {
  return row.wordsVersion?.id ?? row.work?.displayVersionId ?? null;
}

function versionName(version: VersionRow, usualId: number | null | undefined): string | null {
  if (!isShown(version) || version.id === usualId) return null;
  return version.displayName || version.name;
}

const NAME_OF: Record<string, (to: SegmentReferenceRow["to"]) => string | null | undefined> = {
  PERSON: (to) => to.person?.name,
  BAND: (to) => to.band?.name,
  WORK: (to) => to.work?.title,
  SUBJECT: (to) => to.subject?.name,
  SOURCE: (to) => to.source?.title,
  PLACE: (to) => mainPlaceNameOf(to.place),
  PLACE_NAME: (to) => to.placeName?.name,
  SHOW: (to) => {
    if (!to.show) return null;
    return `the show of ${showDateLine(showLabelOf(to.show))}`;
  },
};

const WHAT: Record<string, string> = {
  PERSON: "person",
  BAND: "band",
  WORK: "work",
  SOURCE: "publication",
  PLACE: "place",
  PLACE_NAME: "place",
  SHOW: "show",
};

/** A reference as the page names it. A target of a kind with no name (a passage, a lineup entry) is left out. */
export function buildReference(row: SegmentReferenceRow): PublicReference | null {
  const name = NAME_OF[row.to.kind]?.(row.to);
  if (!name) return null;
  const what = row.to.kind === "SUBJECT" ? (row.to.subject?.subjectKind?.name ?? "subject") : (WHAT[row.to.kind] ?? "record");
  return {
    id: row.id,
    kind: row.referenceKind.name,
    ruleKey: row.referenceKind.ruleKey,
    name,
    what,
    showSlug: row.to.kind === "SHOW" ? (row.to.show?.slug ?? null) : null,
    certainty: row.certainty,
    note: row.note,
  };
}

interface DetailParts {
  rows: SegmentDetailRow[];
  words: PublicWordsRow[];
  wording: ShownWordingRow[];
  references: SegmentReferenceRow[];
}

/** Put the four reads together, one entry per public segment. Pure: the DB test and the page share it. */
export function buildSegmentDetails(parts: DetailParts): Map<number, PublicSegmentDetails> {
  const wordsById = new Map(parts.words.map((row) => [row.id, row]));
  const wordingByKey = new Map<string, string>();
  for (const row of parts.wording) {
    const line = row.wording ? openingLine(row.wording) : null;
    const key = `${row.versionId}:${row.passageId}`;
    if (line && !wordingByKey.has(key)) wordingByKey.set(key, line);
  }
  const refsByFrom = new Map<number, PublicReference[]>();
  for (const row of parts.references) {
    const ref = buildReference(row);
    if (ref) refsByFrom.set(row.fromId, [...(refsByFrom.get(row.fromId) ?? []), ref]);
  }

  const out = new Map<number, PublicSegmentDetails>();
  for (const row of parts.rows) {
    const versionId = wordingVersionOf(row);
    const passage = (p: PassageRow | null): PublicPassage | null =>
      p
        ? {
            id: p.id,
            label: isShown(p) ? p.label : null,
            role: p.role,
            shownWording: isShown(p) && versionId !== null ? (wordingByKey.get(`${versionId}:${p.id}`) ?? null) : null,
          }
        : null;
    const publicWords = wordsById.get(row.id);
    const renditionWords = new Map(publicWords?.renditions.map((r) => [r.id, r.wording]) ?? []);
    out.set(row.id, {
      segmentId: row.id,
      wordsAsHeard: publicWords?.wordsAsHeard ?? null,
      wordsVersion: versionName(row.wordsVersion, row.work?.displayVersionId),
      tuneVersion: versionName(row.tuneVersion, row.work?.displayVersionId),
      variants: row.variants.map(({ variant }) => ({ id: variant.id, name: variant.name, description: variant.description })),
      portion: row.portion.map((entry) => ({ id: entry.id, passage: passage(entry.passage) as PublicPassage })),
      renditions: row.renditions.map((r) => ({
        id: r.id,
        passage: passage(r.passage),
        portionEntryId: r.portionEntryId,
        change: r.change,
        description: r.description,
        words: renditionWords.get(r.id) ?? null,
      })),
      motifs: row.appearances.map((a) => ({ id: a.id, name: a.passage.label })),
      references: refsByFrom.get(row.id) ?? [],
      vocals: row.vocals.map((v) => ({ id: v.id, name: publicName(v.person), role: v.role, passage: passage(v.passage), scopeNote: v.scopeNote })),
    });
  }
  return out;
}

/**
 * What the Details view adds to the public segments of a show: four queries, whatever the show
 * holds. Private records and private text never leave this function.
 */
export async function getPublicSegmentDetails(
  sets: PublicSet[],
  db: PrismaClient = getPrisma(),
): Promise<Map<number, PublicSegmentDetails>> {
  const ids = segmentIdsOf(sets);
  if (ids.length === 0) return new Map();
  const [rows, words, references] = await Promise.all([
    loadSegmentDetails(db, ids),
    loadPublicWords(db, ids),
    loadSegmentReferences(db, ids),
  ]);
  const versionIds = [...new Set(rows.map(wordingVersionOf).filter((id): id is number => id !== null))];
  const passageIds = [
    ...new Set(rows.flatMap((row) => [...row.portion.map((p) => p.passage.id), ...row.renditions.flatMap((r) => (r.passage ? [r.passage.id] : []))])),
  ];
  const wording = versionIds.length > 0 && passageIds.length > 0 ? await loadShownWording(db, versionIds, passageIds) : [];
  return buildSegmentDetails({ rows, words, wording, references });
}

/** The IDs of the public talk and interview segments, and of the fragments beside them: Stage talk shows both (`addTalk`). A set with no talk gives none. */
export function talkIdsOf(sets: PublicSet[]): number[] {
  return sets
    .filter((set) => set.segments.some(isTalk))
    .flatMap((set) => set.segments.filter((segment) => isTalk(segment) || segment.counting === "fragment").map((segment) => segment.id));
}

/**
 * The words as heard of the talk in a show, by segment ID: one query. A talk whose words are not
 * public is not read at all (the flag is in the `where`).
 */
export async function getPublicTalkWords(sets: PublicSet[], db: PrismaClient = getPrisma()): Promise<Map<number, string>> {
  const ids = talkIdsOf(sets);
  if (ids.length === 0) return new Map();
  const rows = await loadTalkWords(db, ids);
  const out = new Map<number, string>();
  for (const row of rows) if (row.wordsAsHeard?.trim()) out.set(row.id, row.wordsAsHeard);
  return out;
}

/** A work a segment quotes, for the Complete view's footnotes (HSA-579). */
export interface SegmentQuote {
  title: string;
  slug: string | null;
  certainty: PublicCertainty;
}

/** The works each public segment of a show quotes, by segment ID, in the order they were added: one query. */
export function getPublicSegmentQuotes(sets: PublicSet[], db: PrismaClient = getPrisma()): Promise<Map<number, SegmentQuote[]>> {
  const ids = segmentIdsOf(sets);
  return ids.length === 0 ? Promise.resolve(new Map()) : segmentQuotes(ids, db);
}

/**
 * The works each of these public segments quotes, by segment ID: one query, for one show or the
 * show cards (HSA-585). It queries for no IDs too, so a list of cards keeps one query count.
 */
export async function segmentQuotes(ids: number[], db: PrismaClient): Promise<Map<number, SegmentQuote[]>> {
  const out = new Map<number, SegmentQuote[]>();
  for (const row of await loadSegmentQuotes(db, ids)) {
    const work = row.to.work;
    if (!work) continue;
    out.set(row.fromId, [...(out.get(row.fromId) ?? []), { title: work.title, slug: work.slug, certainty: row.certainty }]);
  }
  return out;
}
