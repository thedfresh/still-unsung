import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { segmentCounts, songsInShow, type SongsInShow } from "@/lib/data/counting";
import type { SongCount } from "@/lib/shows/numbering";
import { showStatusWords } from "@/lib/shows/review-words";
import { buildCitationKinds, buildLineup, buildMentions, buildWrittenAbout } from "./show-more";
import { loadCitationKinds, loadLineup, loadMentions, loadPublicShowAddresses, loadWrittenAbout } from "./show-more-queries";
import {
  loadPublicNotes,
  loadPublicSegments,
  loadPublicSets,
  loadPublicShow,
  loadRecordingLinks,
  loadSegmentStructure,
  type PublicShowRow,
  type RecordingLinkRow,
  type SegmentStructureRow,
} from "./show-queries";
import { buildLevel, groupNotes } from "./show-segments";
import type { PublicDateParts, PublicRecording, PublicSegment, PublicSet, PublicShow, PublicShowLink } from "./show-types";
import { joinShowOrder, ordinalOfShowSql } from "@/lib/data/order";
import { isPublicSql, isShown, PUBLIC_ENTITY, publicName } from "@/lib/data/visibility";

function buildRecordings(show: PublicShowRow, links: RecordingLinkRow[]): PublicRecording[] {
  return show.recordings.map((rec): PublicRecording => ({
    id: rec.id,
    type: rec.recordingType?.name ?? null,
    taper: publicName(rec.taper),
    lengthMinutes: rec.lengthMinutes,
    inCirculation: rec.inCirculation,
    links: links
      .filter((link) => link.entityId === rec.id && link.linkSystem.purpose !== "IDENTIFY" && link.linkSystem.purpose !== "READ")
      .flatMap((link) => {
        const url = (link.linkSystem.urlTemplate ?? "").replace("{value}", encodeURIComponent(link.value));
        // Only a secure web address becomes a link.
        return url.startsWith("https://") ? [{ label: link.linkSystem.name, url }] : [];
      }),
  }));
}

function buildBill(show: PublicShowRow): PublicShow["bill"] {
  return show.bill.flatMap((entry) => {
    const name = publicName(entry.actBand) ?? publicName(entry.actPerson);
    return name ? [{ id: entry.id, role: entry.role.toLowerCase().replaceAll("_", "-"), name, certainty: entry.certainty }] : [];
  });
}

function placeNameOf(show: PublicShowRow): string | null {
  if (show.placeNameId !== null) return publicName(show.placeName);
  return isShown(show.place) ? (show.place.names[0]?.name ?? null) : null;
}

/** The page of the show's place, when the place is public and has a slug. */
function placeSlugOf(show: PublicShowRow): string | null {
  return isShown(show.place) ? show.place.slug : null;
}

function dateOf(show: PublicShowRow): PublicDateParts {
  return {
    dateYear: show.dateYear,
    dateMonth: show.dateMonth,
    dateDay: show.dateDay,
    dateEndYear: show.dateEndYear,
    dateEndMonth: show.dateEndMonth,
    dateEndDay: show.dateEndDay,
    dateAsWritten: show.dateAsWritten,
    dateCertainty: show.dateCertainty,
  };
}

function statusWordsOf(show: PublicShowRow): string | null {
  if (show.status === "TOOK_PLACE" && show.statusCertainty === "CONFIRMED") return null;
  return `${showStatusWords(show.status)}${show.statusCertainty === "CONFIRMED" ? "" : ` (${show.statusCertainty.toLowerCase()})`}`;
}

/** The module's count of the show, with the title of each fragment's work for the summary. */
function songCountOf(counted: SongsInShow, sets: PublicSet[]): SongCount {
  const titles = new Map<number, string | null>();
  const walk = (segments: PublicSegment[]) => {
    for (const segment of segments) {
      titles.set(segment.id, segment.workTitle);
      walk(segment.children);
    }
  };
  for (const set of sets) walk(set.segments);
  return {
    songs: counted.songs,
    fragments: counted.fragments.map((one) => ({ title: titles.get(one.segmentId) ?? null, aborted: one.aborted })),
  };
}

/**
 * Everything the public show page needs, by slug. Null when no public show has the slug. It
 * runs a fixed number of queries (twelve at most), whatever the number of sets and segments.
 * Private records never leave this function: it selects public fields of public records only.
 */
export async function getPublicShow(slug: string, db: PrismaClient = getPrisma()): Promise<PublicShow | null> {
  const show = await loadPublicShow(db, slug);
  if (!show || show.slug === null) return null;
  const sets = await loadPublicSets(db, show.id);
  const setIds = sets.map((set) => set.id);
  const structure = await loadSegmentStructure(db, setIds);
  const publicIds = structure.filter((row) => isShown(row)).map((row) => row.id);
  const bandId = isShown(show.band) ? show.band.id : null;
  const recordingIds = show.recordings.map((rec) => rec.id);
  const [details, counts, counted, noteRows, linkRows, lineupRows, aboutRows, mentionRows] = await Promise.all([
    loadPublicSegments(db, publicIds),
    segmentCounts(db, publicIds),
    songsInShow(db, show.id),
    loadPublicNotes(db, [show.id, ...setIds, ...publicIds]),
    loadRecordingLinks(db, recordingIds),
    loadLineup(db, { bandId, showId: show.id, setIds, segmentIds: publicIds }),
    loadWrittenAbout(db, show.id),
    loadMentions(db, show.id),
  ]);
  // The evidence behind the show and its public parts. A band member's entry is the band's, not the show's.
  const citedIds = [
    show.id,
    ...setIds,
    ...publicIds,
    ...recordingIds,
    ...show.bill.map((entry) => entry.id),
    ...lineupRows.filter((row) => row.bandId === null).map((row) => row.id),
  ];
  const citationRows = await loadCitationKinds(db, citedIds);
  const notes = groupNotes(noteRows);
  const date = dateOf(show);
  const lineup = buildLineup(lineupRows, date);
  const detailById = new Map(details.map((row) => [row.id, row]));

  const publicSets = sets.map((set): PublicSet => {
    const childrenOf = new Map<number | null, SegmentStructureRow[]>();
    for (const row of structure.filter((one) => one.setId === set.id)) {
      childrenOf.set(row.parentId, [...(childrenOf.get(row.parentId) ?? []), row]);
    }
    const bandName = publicName(set.band);
    return {
      id: set.id,
      label: set.setType.displayName || set.setType.name,
      band: bandName && bandName !== show.band?.name ? bandName : null,
      lineup: lineup.bySet.get(set.id) ?? [],
      notes: notes.get(set.id) ?? [],
      segments: buildLevel(null, { childrenOf, details: detailById, notes, lineup: lineup.bySegment, counts }),
    };
  });

  return {
    id: show.id,
    slug: show.slug,
    date,
    timeLabel: show.timeLabel,
    placeName: placeNameOf(show),
    placeSlug: placeSlugOf(show),
    placeCertainty: show.placeCertainty,
    billedAs: show.billedAs,
    band: isShown(show.band) ? { name: show.band.name, slug: show.band.slug, isHunterBand: show.band.isHunterBand } : null,
    statusWords: statusWordsOf(show),
    statusCertainty: show.statusCertainty,
    bill: buildBill(show),
    groups: show.groups.map(({ showGroup }) => ({ id: showGroup.id, name: showGroup.name, kind: showGroup.showGroupKind.name })),
    lineup: lineup.show,
    lineupFromBand: lineup.fromBand,
    notes: notes.get(show.id) ?? [],
    sets: publicSets,
    songCount: songCountOf(counted, publicSets),
    recordings: buildRecordings(show, linkRows),
    citations: buildCitationKinds(citationRows),
    writtenAbout: buildWrittenAbout(aboutRows),
    mentionedIn: buildMentions(mentionRows),
    updatedAt: show.updatedAt,
  };
}

/** True when a public show has this slug: one small query, for the proxy's 404. */
export async function publicShowExists(slug: string, db: PrismaClient = getPrisma()): Promise<boolean> {
  return (await db.show.count({ where: { slug, ...PUBLIC_ENTITY } })) > 0;
}

/** The plain address of every public show with its last change, for the sitemap. */
export async function listPublicShowAddresses(db: PrismaClient = getPrisma()): Promise<{ slug: string; updatedAt: Date }[]> {
  const rows = await loadPublicShowAddresses(db);
  return rows.flatMap((row) => (row.slug ? [{ slug: row.slug, updatedAt: row.updatedAt }] : []));
}

/** The previous and the next public show in the one show order (CONVENTIONS section 4). */
export async function getAdjacentPublicShows(
  id: number,
  db: PrismaClient = getPrisma(),
): Promise<{ prev: PublicShowLink | null; next: PublicShowLink | null }> {
  const find = async (before: boolean) => {
    const rows = await db.$queryRaw<{ slug: string }[]>(Prisma.sql`
      SELECT s.slug FROM shows s ${joinShowOrder("s.id")}
      WHERE s.slug IS NOT NULL AND ${isPublicSql("s.id")}
        AND so.ordinal ${Prisma.raw(before ? "<" : ">")} ${ordinalOfShowSql(id)}
      ORDER BY so.ordinal ${Prisma.raw(before ? "DESC" : "ASC")}
      LIMIT 1`);
    return rows[0] ?? null;
  };
  const [prev, next] = await Promise.all([find(true), find(false)]);
  return { prev, next };
}
