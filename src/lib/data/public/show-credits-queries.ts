import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { GDSETS_PAGE_PREFIXES, TAPE_SOURCE_KINDS, isGdsetsPage, type CreditRow, type ViaSource } from "@/lib/shows/sources-box";
import { ENTITY_FLAG, allOf, hiddenWhere, isShown, personPageWhere, visibleWhere } from "@/lib/data/visibility";
import { JOIN } from "./selects";

/**
 * The Complete view's Sources box read (HSA-634): the citations of the show record itself, in one
 * query. It never reads the citations of the sets, segments, lineup, bill or recordings.
 *
 * The query has two branches, both on the show record:
 * - `citations`: each citation whose source is public, or which has none. Only these give a
 *   source's title, address, first creator and blog name.
 * - `show.entity.citations`: each citation of a private source whose place is a GDSets page
 *   (data-model item 200 f), or which names a person. A GDSets page gives the source's kind and the
 *   place, nothing more of the source. Any other private source gives nothing of itself: only the
 *   person and the fact ("From Jane Doe"). A tape's list or box cited for the setlist gives also that
 *   there is a tape (`tape`), with no kind or title.
 * Both branches give the ID of the citation's via source (data-model item 201), nothing more of it.
 * The via sources are read by ID, public ones only (`loadVias`), so a private one is never read, and
 * a show with no via costs no query.
 * No branch reads a person: the box's people are read by ID, public ones only (`loadPeople`).
 * No branch selects a citation's note or excerpt. A private source's citation with no person, no GDSets page and no tape is not read.
 */

/** A recording's link that the page shows: an active one, to hear or watch it. */
const LINK_TO_HEAR = { isActive: true, linkSystem: { urlTemplate: { startsWith: "https://" }, purpose: { in: ["LISTEN", "WATCH"] } } } satisfies Prisma.ExternalIdWhereInput;

/** What both branches give of a citation. */
const CITATION_CORE = {
  id: true,
  aspect: true,
  place: true,
  sourceId: true,
  recordingId: true,
  contributorId: true,
  viaSourceId: true,
  recording: {
    select: {
      entity: {
        select: {
          ...ENTITY_FLAG.entity.select,
          externalIds: {
            where: LINK_TO_HEAR,
            take: 1,
            select: { id: true },
          },
        },
      },
    },
  },
} as const;

const PUBLIC_EVIDENCE = { OR: [{ sourceId: null }, { source: visibleWhere("source") }] };

/** A tape's list or box, cited for the setlist. */
const TAPE_EVIDENCE = { aspect: "SHOW_SETLIST" as const, source: { sourceKind: { name: { in: [...TAPE_SOURCE_KINDS] } } } };

const PRIVATE_EVIDENCE = allOf(
  { sourceId: { not: null } },
  { source: hiddenWhere("source") },
  { OR: [{ contributorId: { not: null } }, TAPE_EVIDENCE, ...GDSETS_PAGE_PREFIXES.map((prefix) => ({ place: { startsWith: prefix, mode: "insensitive" as const } }))] },
);

/** What the box names of a public source: its title, address, blog name, kind and first creator. */
const PUBLIC_SOURCE = {
  id: true,
  title: true,
  sourceUrl: true,
  zoteroData: true,
  sourceKind: { select: { name: true } },
  creators: { orderBy: { position: "asc" }, take: 1, select: { name: true, personId: true } },
} as const;

function loadCreditCitations(db: PrismaClient, showId: number) {
  return db.entity.findUnique({
    ...JOIN,
    where: { id: showId },
    select: {
      citations: {
        where: PUBLIC_EVIDENCE,
        orderBy: { id: "asc" },
        select: {
          ...CITATION_CORE,
          source: { select: { ...PUBLIC_SOURCE, ...ENTITY_FLAG } },
        },
      },
      show: {
        select: {
          entity: {
            select: {
              citations: {
                where: PRIVATE_EVIDENCE,
                orderBy: { id: "asc" },
                select: { ...CITATION_CORE, source: { select: { sourceKind: { select: { name: true } } } } },
              },
            },
          },
        },
      },
    },
  });
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadCreditCitations>>>;
type PublicBranchRow = Loaded["citations"][number];
type PrivateBranchRow = NonNullable<Loaded["show"]>["entity"]["citations"][number];
type PublicSourceRow = Awaited<ReturnType<typeof loadVias>>[number];
/** A public person the box may name: the slug only when they have a page. */
type NamedPerson = { name: string; slug: string | null };

/** The public sources among the via sources' IDs, as the box names them. A private one is never read. */
async function loadVias(db: PrismaClient, ids: number[]) {
  return ids.length === 0 ? [] : db.source.findMany({ where: allOf(visibleWhere("source"), { id: { in: ids } }), select: PUBLIC_SOURCE });
}

/** The public people among the IDs: their names, and the slugs of those with a page (`personPageWhere`). A private name is never read. */
async function loadPeople(db: PrismaClient, ids: number[]): Promise<Map<number, NamedPerson>> {
  if (ids.length === 0) return new Map();
  const among = { id: { in: ids } };
  const [named, paged] = await Promise.all([
    db.person.findMany({ where: allOf(visibleWhere("person"), among), select: { id: true, name: true } }),
    db.person.findMany({ where: allOf(personPageWhere(), among), select: { id: true, slug: true } }),
  ]);
  const slugs = new Map(paged.map((row) => [row.id, row.slug]));
  return new Map(named.map((row) => [row.id, { name: row.name, slug: slugs.get(row.id) ?? null }]));
}

/** The blog's or site's name that Zotero gives a public source ("Lost Live Dead"), if any. */
function siteNameOf(zoteroData: unknown): string | null {
  if (!zoteroData || typeof zoteroData !== "object") return null;
  const data = zoteroData as Record<string, unknown>;
  const name = data.blogTitle ?? data.websiteTitle;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

/** True when a private source's citation says that the setlist comes from a tape. */
function isTape(row: PrivateBranchRow): boolean {
  const kind = row.source?.sourceKind?.name;
  return row.aspect === "SHOW_SETLIST" && TAPE_SOURCE_KINDS.some((one) => one === kind);
}

/**
 * The citations of the show record as the Sources box reads them (`CreditRow`), in citation order.
 * One query, and two small ones only when a citation or a source names a person (`loadPeople`). Every value of a private record is null here.
 */
export async function loadShowCredits(db: PrismaClient, showId: number): Promise<CreditRow[]> {
  const loaded = await loadCreditCitations(db, showId);
  if (!loaded) return [];
  const hidden = loaded.show?.entity.citations ?? [];
  const viaIds = [...loaded.citations, ...hidden].flatMap((row) => (row.viaSourceId === null ? [] : [row.viaSourceId]));
  const viaSources = await loadVias(db, [...new Set(viaIds)]);
  const authorId = (source: PublicSourceRow | null | undefined) => source?.creators[0]?.personId ?? null;
  const ids = [...loaded.citations.flatMap((row) => [row.contributorId, authorId(row.source)]), ...hidden.map((row) => row.contributorId), ...viaSources.map(authorId)];
  const people = await loadPeople(db, [...new Set(ids.filter((id): id is number => id !== null))]);
  const personOf = (id: number | null | undefined) => (id == null ? null : (people.get(id) ?? null));

  /** A public source as the box names it. A blog's author who has a person record is named only when the record is public. */
  const named = (source: PublicSourceRow): ViaSource => {
    const author = source.creators[0] ?? null;
    return {
      id: source.id,
      kind: source.sourceKind?.name ?? null,
      title: source.title,
      siteName: siteNameOf(source.zoteroData),
      url: source.sourceUrl,
      authorName: author && (author.personId === null || personOf(author.personId)) ? author.name : null,
      authorSlug: personOf(author?.personId)?.slug ?? null,
    };
  };
  const vias = new Map(viaSources.map((source) => [source.id, named(source)]));

  const core = (row: PublicBranchRow | PrivateBranchRow) => ({
    id: row.id,
    aspect: row.aspect,
    sourceId: row.sourceId,
    recordingId: row.recordingId,
    recordingPublic: isShown(row.recording),
    recordingLinked: isShown(row.recording) && row.recording.entity.externalIds.length > 0,
    tape: false,
    contributorId: row.contributorId,
    contributorName: personOf(row.contributorId)?.name ?? null,
    contributorSlug: personOf(row.contributorId)?.slug ?? null,
    via: (row.viaSourceId !== null && vias.get(row.viaSourceId)) || null,
  });
  const fromPublic = loaded.citations.map((row): CreditRow => {
    const source = row.source ? named(row.source) : null;
    return {
      ...core(row),
      sourcePublic: source !== null,
      sourceKind: source?.kind ?? null,
      sourceTitle: source?.title ?? null,
      siteName: source?.siteName ?? null,
      sourceUrl: source?.url ?? null,
      authorName: source?.authorName ?? null,
      authorSlug: source?.authorSlug ?? null,
      place: row.place,
    };
  });
  const fromPrivate = hidden.map((row): CreditRow => {
    // Only a GDSets page says anything of the source; otherwise the citation gives its person alone.
    const onGdsets = isGdsetsPage(row.place);
    return {
      ...core(row),
      ...(onGdsets ? {} : { recordingId: null, recordingPublic: false, recordingLinked: false, tape: isTape(row), via: null }),
      sourcePublic: false,
      sourceKind: onGdsets ? (row.source?.sourceKind?.name ?? null) : null,
      sourceTitle: null,
      siteName: null,
      sourceUrl: null,
      authorName: null,
      authorSlug: null,
      place: onGdsets ? row.place : null,
    };
  });
  return [...fromPublic, ...fromPrivate].sort((a, b) => a.id - b.id);
}
