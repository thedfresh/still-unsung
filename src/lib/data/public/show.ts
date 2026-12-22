import { cache } from "react";
import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { publicCertaintyWords, publicDateMark, showStatusWords, timeParts, timeText } from "@/lib/data/wording";
import { eventLabel, neighbourName, placeLine, placeNameUsed, showLabelOf } from "@/lib/data/labels";
import { loadShowLines } from "./selects";
import { placeChain } from "@/lib/data/labels/place-chain";
import { buildCitationKinds, buildMentions, buildWrittenAbout } from "./show-more";
import { loadCitationKinds, loadLineup, loadMentions, loadPublicShowAddresses, loadWrittenAbout } from "./show-more-queries";
import { loadShowCredits } from "./show-credits-queries";
import { buildSourcesBox } from "@/lib/shows/sources-box";
import { hasSetlist } from "@/lib/shows/setlist";
import { buildShowSets, lineupBandIds } from "./show-sets";
import {
  loadPublicNotes,
  loadPublicSegments,
  loadPublicSets,
  loadPublicShow,
  loadRecordingLinks,
  loadSegmentStructure,
  type PublicShowRow,
  type RecordingLinkRow,
} from "./show-queries";
import { FLAC_24_LABEL, recordingLinkLabels } from "@/lib/recordings/archive-links";
import { groupNotes } from "@/lib/data/setlist";
import type { MorePublicShows, PublicDateParts, PublicRecording, PublicShow, PublicShowEvidence, PublicShowLink } from "./show-types";
import { bandListedShows, countedIn, hunterSatOutIds, listedShowsAtPlaces, uncountedShowFacts, type ListedShowRow } from "@/lib/data/counting";
import { showIndex, type IndexedShow } from "@/lib/data/order";
import { moreShowIds } from "@/lib/data/shows/more-shows";
import { isShown, publicName, visibleWhere } from "@/lib/data/visibility";

function buildRecordings(show: PublicShowRow, links: RecordingLinkRow[]): PublicRecording[] {
  return show.recordings.map((rec): PublicRecording => ({
    id: rec.id,
    type: rec.recordingType?.name ?? null,
    taper: publicName(rec.taper),
    lengthMinutes: rec.lengthMinutes,
    inCirculation: rec.inCirculation,
    links: recordingLinks(links.filter((link) => link.entityId === rec.id && link.linkSystem.purpose !== "IDENTIFY" && link.linkSystem.purpose !== "READ")),
  }));
}

/** The links of one recording, labelled by `recordingLinkLabels`. Only a secure web address becomes a link. */
function recordingLinks(rows: RecordingLinkRow[]): PublicRecording["links"] {
  const secure = rows.flatMap((link) => {
    const url = (link.linkSystem.urlTemplate ?? "").replace("{value}", encodeURIComponent(link.value));
    return url.startsWith("https://") ? [{ system: link.linkSystem.name, value: link.value, url }] : [];
  });
  const labels = recordingLinkLabels(secure);
  // The 24-bit copy's link is held back for now (user, 2026-12-09); it is stored and can come back.
  return secure.map((link, i) => ({ label: labels[i], url: link.url })).filter((link) => link.label !== FLAC_24_LABEL);
}

function buildBill(show: PublicShowRow): PublicShow["bill"] {
  return show.bill.flatMap((entry) => {
    const name = publicName(entry.actBand) ?? publicName(entry.actPerson);
    return name ? [{ id: entry.id, role: entry.role.toLowerCase().replaceAll("_", "-"), name, certainty: entry.certainty }] : [];
  });
}

function eventOf(show: PublicShowRow): PublicShow["event"] {
  const label = eventLabel(show);
  return label ? { label, kind: show.eventKind?.name ?? null } : null;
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
  if (show.status === "TOOK_PLACE" && publicCertaintyWords(show.statusCertainty) === null) return null;
  return showStatusWords(show.status);
}

/**
 * Everything the public show page needs, by slug. Null when no public show has the slug. It
 * runs a fixed number of queries (sixteen at most, two of them for the place line and two only when a source names a person), whatever the number of sets and segments.
 * Private records never leave this function: it selects public fields of public records only.
 * Of the citations it reads only the show record's own, for the Sources box (HSA-634). The
 * citations of the show's parts, "Written about" and "Mentioned in" are read by the views that show them
 * (`getPublicShowEvidence`).
 */
async function readPublicShow(slug: string, db: PrismaClient): Promise<PublicShow | null> {
  const show = await loadPublicShow(db, slug);
  if (!show || show.slug === null) return null;
  const sets = await loadPublicSets(db, show.id);
  const setIds = sets.map((set) => set.id);
  const structure = await loadSegmentStructure(db, setIds);
  const details = await loadPublicSegments(db, setIds);
  const publicIds = details.map((row) => row.id);
  const recordingIds = show.recordings.map((rec) => rec.id);
  const [noteRows, linkRows, lineupRows, creditRows, counted, chain, uncounted, satOut] = await Promise.all([
    loadPublicNotes(db, [show.id, ...setIds, ...publicIds]),
    loadRecordingLinks(db, recordingIds),
    // The band's members, the show's, its sets' and its segments' entries. A set with its own band takes that band's members.
    loadLineup(db, { bandIds: lineupBandIds(show, sets), showIds: [show.id], setIds, segmentIds: publicIds }),
    loadShowCredits(db, show.id),
    countedIn(db, [show.id]),
    isShown(show.place) ? placeChain(db, show.placeId) : Promise.resolve([]),
    uncountedShowFacts(db, [show.id]),
    hunterSatOutIds(db, [show.id]),
  ]);
  // The records whose citations the Verbose view's sources line reads. A band member's entry is the band's, not the show's.
  const citedIds = [
    show.id,
    ...setIds,
    ...publicIds,
    ...recordingIds,
    ...show.bill.map((entry) => entry.id),
    ...lineupRows.filter((row) => row.bandId === null).map((row) => row.id),
  ];
  const notes = groupNotes(noteRows);
  const date = dateOf(show);
  const placeName = placeNameUsed(show);
  const detailById = new Map(details.map((row) => [row.id, row]));
  const { sets: publicSets, lineup } = buildShowSets(
    { id: show.id, date, band: show.band },
    { sets, structure, segments: details, details: detailById, notes, lineupRows, counted, satOut },
  );

  return {
    id: show.id,
    slug: show.slug,
    date,
    timeText: timeText(show),
    timeParts: timeParts(show, publicDateMark(date).text),
    placeName,
    placeLine: placeLine(placeName, placeSlugOf(show), chain),
    placeSlug: placeSlugOf(show),
    placeCertainty: show.placeCertainty,
    billedAs: show.billedAs,
    band: isShown(show.band) ? { name: show.band.name, slug: show.band.slug, isHunterBand: show.band.isHunterBand } : null,
    statusWords: statusWordsOf(show),
    statusCertainty: show.statusCertainty,
    showType: show.showType.name,
    hunterCertainty: show.hunterParticipationCertainty,
    hunterAbsent: uncounted.get(show.id)?.hunterAbsent ?? false,
    bill: buildBill(show),
    event: eventOf(show),
    lineup: lineup.show,
    notes: notes.get(show.id) ?? [],
    sets: publicSets,
    recordings: buildRecordings(show, linkRows),
    sourcesBox: buildSourcesBox(creditRows, {
      hasTime: timeText(show) !== null,
      hasSetlist: hasSetlist(publicSets),
      circulating: show.recordings.filter((rec) => rec.inCirculation).map((rec) => rec.recordingType?.name ?? null),
    }),
    citedIds,
    pageText: show.entity.pageText,
    updatedAt: show.updatedAt,
  };
}

const showOnce = cache(readPublicShow);

/**
 * What only the Verbose and Sources views show: the kinds of evidence behind the show and its
 * public parts (the sources line), the public sources written about the show, and the page texts
 * that link to it. The last two are one card, `WrittenAbout`. Three queries;
 * the Complete view never runs them (HSA-634).
 */
export async function getPublicShowEvidence(show: Pick<PublicShow, "id" | "citedIds">, db: PrismaClient = getPrisma()): Promise<PublicShowEvidence> {
  const [citationRows, aboutRows, mentionRows] = await Promise.all([loadCitationKinds(db, show.citedIds), loadWrittenAbout(db, show.id), loadMentions(db, show.id)]);
  return { citations: buildCitationKinds(citationRows), writtenAbout: buildWrittenAbout(aboutRows), mentionedIn: buildMentions(mentionRows) };
}

/** The show page's data, read once per request: `generateMetadata` and the page share the one read (HSA-301). */
export function getPublicShow(slug: string, db: PrismaClient = getPrisma()): Promise<PublicShow | null> {
  return showOnce(slug, db);
}

/** True when a public show has this slug: one small query, for the proxy's 404. */
export async function publicShowExists(slug: string, db: PrismaClient = getPrisma()): Promise<boolean> {
  return (await db.show.count({ where: { slug, ...visibleWhere("show") } })) > 0;
}

/** The plain address of every public show with its last change, for the sitemap. */
export async function listPublicShowAddresses(db: PrismaClient = getPrisma()): Promise<{ slug: string; updatedAt: Date }[]> {
  const rows = await loadPublicShowAddresses(db);
  return rows.flatMap((row) => (row.slug ? [{ slug: row.slug, updatedAt: row.updatedAt }] : []));
}

/**
 * The previous and the next public show in the one show order (CONVENTIONS section 4), from the
 * show index. The index is read once per request (the page's same-event list uses it too), so the
 * walk costs no query. One more read names the two shows (`neighbourName`).
 */
export async function getAdjacentPublicShows(
  id: number,
  db: PrismaClient = getPrisma(),
): Promise<{ prev: PublicShowLink | null; next: PublicShowLink | null }> {
  const index = await showIndex(db);
  const linked = (show: IndexedShow) => show.hasPage;
  const before = index.previous(id, linked);
  const after = index.next(id, linked);
  const ids = [before?.id, after?.id].filter((one): one is number => one !== undefined);
  const labels = new Map((ids.length > 0 ? await loadShowLines(db, ids) : []).map((row) => [row.id, { ...showLabelOf(row), timeLabel: row.timeLabel }]));
  const link = (show: IndexedShow | null): PublicShowLink | null => {
    const label = show ? labels.get(show.id) : undefined;
    return show?.slug && label ? { slug: show.slug, ...neighbourName(label) } : null;
  };
  return { prev: link(before), next: link(after) };
}

/**
 * The More shows links of a show: the show index, one read that names the same-date shows, and
 * the counted shows at its place and by its band, on the rule their pages count by (the counting
 * module). Null when the show is not visible.
 */
export async function getMorePublicShows(id: number, db: PrismaClient = getPrisma()): Promise<MorePublicShows | null> {
  const more = await moreShowIds(id, db);
  if (!more) return null;
  const index = await showIndex(db);
  const counted = (rows: ListedShowRow[]) => rows.filter((row) => row.counted).length;
  const [lines, atPlace, byBand] = await Promise.all([
    more.sameDate.length > 0 ? loadShowLines(db, more.sameDate) : [],
    more.placeId === null ? null : listedShowsAtPlaces(db, [more.placeId]),
    more.bandId === null ? null : bandListedShows(db, more.bandId),
  ]);
  const labels = new Map(lines.map((row) => [row.id, { ...showLabelOf(row), timeLabel: row.timeLabel }]));
  const link = (showId: number): PublicShowLink | null => {
    const slug = index.get(showId)?.slug;
    const label = labels.get(showId);
    return slug && label ? { slug, ...neighbourName(label) } : null;
  };
  return {
    sameDate: more.sameDate.map(link).filter((one): one is PublicShowLink => one !== null),
    placeShows: atPlace ? counted(atPlace) : null,
    bandShows: byBand ? counted(byBand) : null,
  };
}
