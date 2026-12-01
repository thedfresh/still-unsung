import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { publicDate } from "@/lib/shows/public-words";
import {
  loadPublicWords,
  loadSegmentDetails,
  loadSegmentReferences,
  loadShownWording,
  loadTalkWords,
  type PublicWordsRow,
  type SegmentDetailRow,
  type SegmentReferenceRow,
  type ShownWordingRow,
} from "./show-details-queries";
import type { PublicPassage, PublicReference, PublicSegment, PublicSegmentDetails, PublicSet } from "./show-types";
import { isTalk } from "@/lib/shows/numbering";
import { publicName } from "./visibility";

type PassageRow = { id: number; label: string; role: PublicPassage["role"]; entity: { isPublic: boolean } };
type VersionRow = { id: number; name: string; displayName: string | null; entity: { isPublic: boolean } } | null;

/** The IDs of every public segment of the sets, children included. */
export function segmentIdsOf(sets: PublicSet[]): number[] {
  const out: number[] = [];
  const walk = (segments: PublicSegment[]) => {
    for (const segment of segments) {
      out.push(segment.id);
      walk(segment.children);
    }
  };
  for (const set of sets) walk(set.segments);
  return out;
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
  if (!version || !version.entity.isPublic || version.id === usualId) return null;
  return version.displayName || version.name;
}

const NAME_OF: Record<string, (to: SegmentReferenceRow["to"]) => string | null | undefined> = {
  PERSON: (to) => to.person?.name,
  BAND: (to) => to.band?.name,
  WORK: (to) => to.work?.title,
  SUBJECT: (to) => to.subject?.name,
  SOURCE: (to) => to.source?.title,
  PLACE: (to) => to.place?.names[0]?.name,
  PLACE_NAME: (to) => to.placeName?.name,
  SHOW: (to) => {
    if (!to.show) return null;
    const place = publicName(to.show.placeName);
    return `the show of ${publicDate(to.show).text}${place ? `, ${place}` : ""}`;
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
            label: p.entity.isPublic ? p.label : null,
            role: p.role,
            shownWording: p.entity.isPublic && versionId !== null ? (wordingByKey.get(`${versionId}:${p.id}`) ?? null) : null,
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

/** The IDs of the public talk and interview segments of the sets, children included. */
export function talkIdsOf(sets: PublicSet[]): number[] {
  const out: number[] = [];
  const walk = (segments: PublicSegment[]) => {
    for (const segment of segments) {
      if (isTalk(segment)) out.push(segment.id);
      walk(segment.children);
    }
  };
  for (const set of sets) walk(set.segments);
  return out;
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
