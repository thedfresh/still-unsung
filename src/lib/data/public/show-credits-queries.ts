import type { PrismaClient } from "@/generated/prisma/client";
import { GDSETS_PAGE_PREFIXES, type CreditRow, type ViaSource } from "@/lib/shows/sources-box";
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
 *   (data-model item 200 f). It gives the source's kind and the place, nothing more of the source.
 * - `show.entity.show.entity.citations`: each citation of the two branches above whose via source
 *   (data-model item 201) is public. It gives that source's name and address. Of a private via
 *   source nothing is read: the where leaves its citation out of this branch, and the other
 *   branches do not select the via.
 * No branch reads a person: the box's people are read by ID, public ones only (`loadPeople`).
 * No branch selects a citation's note or excerpt. A citation of any other private source is not read.
 */

/** What both branches give of a citation. */
const CITATION_CORE = {
  id: true,
  aspect: true,
  place: true,
  sourceId: true,
  recordingId: true,
  contributorId: true,
  recording: { select: { recordingType: { select: { name: true } }, ...ENTITY_FLAG } },
} as const;

const PUBLIC_EVIDENCE = { OR: [{ sourceId: null }, { source: visibleWhere("source") }] };

const PRIVATE_GDSETS_PAGE = allOf(
  { sourceId: { not: null } },
  { source: hiddenWhere("source") },
  { OR: GDSETS_PAGE_PREFIXES.map((prefix) => ({ place: { startsWith: prefix, mode: "insensitive" as const } })) },
);

/** A citation of either branch whose via source is public. */
const PUBLIC_VIA = allOf({ viaSource: visibleWhere("source") }, { OR: [PUBLIC_EVIDENCE, PRIVATE_GDSETS_PAGE] });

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
                where: PRIVATE_GDSETS_PAGE,
                orderBy: { id: "asc" },
                select: { ...CITATION_CORE, source: { select: { sourceKind: { select: { name: true } } } } },
              },
              // Prisma reads one relation once a level: the via branch goes one hop round to the show's entity again.
              show: { select: { entity: { select: { citations: { where: PUBLIC_VIA, orderBy: { id: "asc" }, select: { id: true, viaSource: { select: PUBLIC_SOURCE } } } } } } },
            },
          },
        },
      },
    },
  });
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadCreditCitations>>>;
type PublicBranchRow = Loaded["citations"][number];
type GdsetsBranchRow = NonNullable<Loaded["show"]>["entity"]["citations"][number];
type ViaBranchRow = NonNullable<NonNullable<Loaded["show"]>["entity"]["show"]>["entity"]["citations"][number];
type PublicSourceRow = NonNullable<ViaBranchRow["viaSource"]>;
/** A public person the box may name: the slug only when they have a page. */
type NamedPerson = { name: string; slug: string | null };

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

/**
 * The citations of the show record as the Sources box reads them (`CreditRow`), in citation order.
 * One query, and two small ones only when a citation or a source names a person (`loadPeople`). Every value of a private record is null here.
 */
export async function loadShowCredits(db: PrismaClient, showId: number): Promise<CreditRow[]> {
  const loaded = await loadCreditCitations(db, showId);
  if (!loaded) return [];
  const gdsets = loaded.show?.entity.citations ?? [];
  const viaRows = loaded.show?.entity.show?.entity.citations ?? [];
  const authorId = (source: PublicSourceRow | null | undefined) => source?.creators[0]?.personId ?? null;
  const ids = [...loaded.citations.flatMap((row) => [row.contributorId, authorId(row.source)]), ...gdsets.map((row) => row.contributorId), ...viaRows.map((row) => authorId(row.viaSource))];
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
  const vias = new Map(viaRows.flatMap((row) => (row.viaSource ? [[row.id, named(row.viaSource)] as const] : [])));

  const core = (row: PublicBranchRow | GdsetsBranchRow) => ({
    id: row.id,
    aspect: row.aspect,
    sourceId: row.sourceId,
    recordingId: row.recordingId,
    recordingPublic: isShown(row.recording),
    recordingType: isShown(row.recording) ? (row.recording.recordingType?.name ?? null) : null,
    contributorId: row.contributorId,
    contributorName: personOf(row.contributorId)?.name ?? null,
    contributorSlug: personOf(row.contributorId)?.slug ?? null,
    via: vias.get(row.id) ?? null,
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
  const fromGdsets = gdsets.map(
    (row): CreditRow => ({
      ...core(row),
      sourcePublic: false,
      sourceKind: row.source?.sourceKind?.name ?? null,
      sourceTitle: null,
      siteName: null,
      sourceUrl: null,
      authorName: null,
      authorSlug: null,
      place: row.place,
    }),
  );
  return [...fromPublic, ...fromGdsets].sort((a, b) => a.id - b.id);
}
