import type { PrismaClient } from "@/generated/prisma/client";
import { ENTITY_FLAG, NOTE_FLAG, PUBLIC_ENTITY_ROW, PUBLIC_NOTE, visibleWhere } from "@/lib/data/visibility";
import { PUBLIC_MAIN_PLACE_NAME } from "@/lib/data/places/main-name";
import { INSTRUMENT_NAMES, JOIN, SHOW_LINE } from "./selects";

/**
 * The second group of queries behind the public show page: the lineup, the kinds of evidence,
 * and what points at the show. Each function is one query. Every select is explicit and lists
 * only public fields: a citation gives its kinds only, never its excerpt, note or place.
 */
const PERSON_LINE = { select: { name: true, slug: true, ...ENTITY_FLAG } } as const;
/** The person of a lineup row: the line, the key, and the default instruments a member shows when no entry names any. */
const LINEUP_PERSON = { select: { ...PERSON_LINE.select, key: true, defaultInstruments: INSTRUMENT_NAMES } } as const;

/** Where the lineup entries of shows can sit: the band (its members), the show, its sets and segments. */
export interface LineupScope {
  /** The shows' bands and the bands of their sets. */
  bandIds: number[];
  /** One show for the show page; many for the show cards (HSA-585). */
  showIds: number[];
  setIds: number[];
  segmentIds: number[];
}

/** The public lineup entries of the bands, the shows, their sets and their public segments, with public people only. */
export function loadLineup(db: PrismaClient, scope: LineupScope) {
  return db.lineupEntry.findMany({
    ...JOIN,
    where: {
      ...visibleWhere("lineupEntry"),
      person: visibleWhere("person"),
      OR: [
        ...(scope.bandIds.length === 0 ? [] : [{ bandId: { in: scope.bandIds } }]),
        { showId: { in: scope.showIds } },
        { setId: { in: scope.setIds } },
        { segmentId: { in: scope.segmentIds } },
      ],
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      bandId: true,
      showId: true,
      setId: true,
      segmentId: true,
      personId: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateEndYear: true,
      dateEndMonth: true,
      dateEndDay: true,
      certainty: true,
      absent: true,
      memberOverride: true,
      // The key only tells the builder who Hunter is (`isHunterKey`); it never leaves the builder.
      person: LINEUP_PERSON,
      instruments: INSTRUMENT_NAMES,
    },
  });
}

/**
 * The kinds of evidence behind the records: source kind and title, recording type, the
 * contributor. The flags let the builder drop what is private.
 */
export function loadCitationKinds(db: PrismaClient, entityIds: number[]) {
  return db.citation.findMany({
    ...JOIN,
    where: { entityId: { in: entityIds } },
    orderBy: { id: "asc" },
    select: {
      contributorId: true,
      contributor: PERSON_LINE,
      source: { select: { title: true, sourceKind: { select: { name: true } }, ...ENTITY_FLAG } },
      recording: { select: { recordingType: { select: { name: true } }, ...ENTITY_FLAG } },
    },
  });
}

/** The public references from public sources to the show ("main subject", "mentions" and the like). */
export function loadWrittenAbout(db: PrismaClient, showId: number) {
  return db.reference.findMany({
    ...JOIN,
    where: { toId: showId, ...visibleWhere("reference"), from: { ...PUBLIC_ENTITY_ROW, source: { isNot: null } } },
    orderBy: { id: "asc" },
    select: {
      id: true,
      certainty: true,
      referenceKind: { select: { name: true } },
      from: { select: { source: { select: { id: true, title: true } } } },
    },
  });
}

/**
 * The records with a public page whose page text can link here (item 144). Each kind goes through
 * `visibleWhere`. A kind with no built page is left out, so a mention never names a record with no page.
 */
const PAGE_TEXT_AUTHORS = {
  OR: [
    { show: visibleWhere("show") },
    { work: visibleWhere("work") },
    { place: visibleWhere("place") },
    { band: visibleWhere("band") },
    { person: visibleWhere("person") },
  ],
};

/** What a mention needs from the record whose page text links here: its name and slug, by kind. */
const PAGE_TEXT_AUTHOR_LINE = {
  select: {
    id: true,
    show: { select: SHOW_LINE },
    work: { select: { title: true, slug: true } },
    place: { select: { slug: true, ...PUBLIC_MAIN_PLACE_NAME } },
    band: { select: { name: true, slug: true } },
    person: { select: { name: true, slug: true } },
  },
} as const;

/** The public texts that link to the record: public guide pages, public notes on other public shows, and the page text of public records. */
export function loadMentions(db: PrismaClient, showId: number) {
  return db.backlink.findMany({
    ...JOIN,
    where: {
      toEntityId: showId,
      OR: [{ fromNote: PUBLIC_NOTE }, { fromGuidePage: visibleWhere("guidePage") }, { fromEntity: { AND: [PAGE_TEXT_AUTHORS, { id: { not: showId } }] } }],
    },
    orderBy: { id: "asc" },
    select: {
      id: true,
      fromGuidePage: { select: { id: true, title: true, ...ENTITY_FLAG } },
      fromEntity: PAGE_TEXT_AUTHOR_LINE,
      fromNote: {
        select: {
          ...NOTE_FLAG,
          attachments: {
            where: { entityId: { not: showId }, entity: { ...PUBLIC_ENTITY_ROW, kind: "SHOW" } },
            orderBy: { id: "asc" },
            select: { entity: { select: { show: { select: SHOW_LINE } } } },
          },
        },
      },
    },
  });
}

/** The address and last change of every public show with a slug, for the sitemap. */
export function loadPublicShowAddresses(db: PrismaClient) {
  return db.show.findMany({
    where: { ...visibleWhere("show"), slug: { not: null } },
    orderBy: { id: "asc" },
    select: { slug: true, updatedAt: true },
  });
}

export type LineupRow = Awaited<ReturnType<typeof loadLineup>>[number];
export type CitationKindRow = Awaited<ReturnType<typeof loadCitationKinds>>[number];
export type WrittenAboutRow = Awaited<ReturnType<typeof loadWrittenAbout>>[number];
export type MentionRow = Awaited<ReturnType<typeof loadMentions>>[number];
