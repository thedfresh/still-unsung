import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { isTalk } from "@/lib/shows/numbering";
import { passageWords } from "@/lib/shows/passage-words";
import { segmentIdsOf } from "./show-details";
import { loadCitations, loadSegmentSources, type CitationRow, type SegmentSourcesRow } from "./show-sources-queries";
import type { PublicCitation, PublicFirstKnown, PublicSegment, PublicSegmentSources, PublicShow, PublicShowSources } from "./show-types";
import { publicName } from "./visibility";

/**
 * One citation with its public parts. Null when its only evidence is private: a private source
 * or recording says nothing on a public page. A citation that names only a contributor stays
 * ("a contributor's report"), with the name only when the person is public.
 */
export function buildCitation(row: CitationRow): PublicCitation | null {
  const source = row.source && row.source.entity.isPublic ? { id: row.source.id, title: row.source.title, kind: row.source.sourceKind?.name ?? null } : null;
  const recording = row.recording && row.recording.entity.isPublic ? { id: row.recording.id, type: row.recording.recordingType?.name ?? null } : null;
  const hasContributor = row.contributorId !== null;
  if (!source && !recording && !(hasContributor && !row.source && !row.recording)) return null;
  return {
    id: row.id,
    entityId: row.entityId,
    aspect: row.aspect,
    source,
    recording,
    contributor: publicName(row.contributor),
    hasContributor,
    // A page or a time means nothing without its source, and could name a private one.
    place: source || recording ? row.place : null,
    citedOn: row.citedOn ? row.citedOn.toISOString().slice(0, 10) : null,
    note: row.note,
  };
}

type FirstKnownRow = {
  firstKnownFrom: { name: string; entity: { isPublic: boolean } } | null;
  firstKnownFromBand: { name: string; entity: { isPublic: boolean } } | null;
  origin: { name: string; entity: { isPublic: boolean } } | null;
  originCertainty: PublicFirstKnown["originCertainty"];
};

function firstKnown(id: number, label: string, row: FirstKnownRow): PublicFirstKnown {
  return {
    id,
    label,
    from: publicName(row.firstKnownFrom) ?? publicName(row.firstKnownFromBand),
    origin: publicName(row.origin),
    originCertainty: row.originCertainty,
  };
}

/** The Sources view's extras for one segment. Pure: the DB test and the page share it. */
export function buildSegmentSources(row: SegmentSourcesRow, segment: PublicSegment | undefined): PublicSegmentSources {
  const suite = row.work && row.work.entity.isPublic && row.work.suiteStructure === "FIXED" ? row.work : null;
  const parts = suite ? suite.suiteParts.flatMap((part) => (part.partWork.entity.isPublic ? [part.partWork.title] : [])) : [];
  return {
    segmentId: row.id,
    transcribedBy: publicName(row.transcribedBy),
    // Item 35: a fixed suite segment with no parts listed shows the suite's parts, not checked.
    inheritedParts: parts.length > 0 && (segment?.children.length ?? 0) === 0 ? parts : null,
    firstKnown: [
      ...row.variants.map(({ variant }) => firstKnown(variant.id, variant.name, variant)),
      ...row.renditions.map((r) => {
        const passage = r.passage ? passageWords({ id: 0, label: r.passage.entity.isPublic ? r.passage.label : null, role: r.passage.role, shownWording: null }) : null;
        return firstKnown(r.id, r.description ?? (passage ? `the change to ${passage}` : "a change this night"), r);
      }),
    ],
  };
}

function segmentsById(show: PublicShow): Map<number, PublicSegment> {
  const out = new Map<number, PublicSegment>();
  const walk = (segments: PublicSegment[]) => {
    for (const segment of segments) {
      out.set(segment.id, segment);
      walk(segment.children);
    }
  };
  for (const set of show.sets) walk(set.segments);
  return out;
}

/** Every record of the show whose citations the Sources view reads. */
function citedIds(show: PublicShow, segments: Map<number, PublicSegment>, rows: SegmentSourcesRow[]): number[] {
  const ids = new Set<number>([show.id, ...show.sets.map((set) => set.id), ...segments.keys()]);
  for (const rec of show.recordings) ids.add(rec.id);
  for (const entry of show.bill) ids.add(entry.id);
  for (const line of show.lineup) ids.add(line.id);
  for (const set of show.sets) for (const line of set.lineup) ids.add(line.id);
  for (const segment of segments.values()) {
    for (const line of segment.lineup) ids.add(line.id);
    // An interview's words: its source is cited on the interview work (item 106).
    if (isTalk(segment) && segment.workId !== null) ids.add(segment.workId);
  }
  for (const row of rows) {
    for (const { variant } of row.variants) ids.add(variant.id);
    for (const r of row.renditions) ids.add(r.id);
  }
  return [...ids];
}

/**
 * The evidence behind a public show, for the Sources view: two queries, whatever the show holds.
 * The citations never carry their excerpt; private sources, recordings and people never leave
 * this function.
 */
export async function getPublicShowSources(show: PublicShow, db: PrismaClient = getPrisma()): Promise<PublicShowSources> {
  const segments = segmentsById(show);
  const ids = segmentIdsOf(show.sets);
  const rows = ids.length > 0 ? await loadSegmentSources(db, ids) : [];
  const citations = (await loadCitations(db, citedIds(show, segments, rows))).flatMap((row) => buildCitation(row) ?? []);
  return {
    citations,
    segments: new Map(rows.map((row) => [row.id, buildSegmentSources(row, segments.get(row.id))])),
  };
}
