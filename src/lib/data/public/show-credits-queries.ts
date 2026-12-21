import type { PrismaClient } from "@/generated/prisma/client";
import { GDSETS_PAGE_PREFIXES, type CreditRow } from "@/lib/shows/sources-box";
import { ENTITY_FLAG, allOf, hiddenWhere, isShown, personPageWhere, visibleWhere, type Shown } from "@/lib/data/visibility";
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
 * No branch selects a citation's note or excerpt. A citation of any other private source is not read.
 */

const PERSON = { select: { id: true, name: true, slug: true, ...ENTITY_FLAG } } as const;

/** What both branches give of a citation. */
const CITATION_CORE = {
  id: true,
  aspect: true,
  place: true,
  sourceId: true,
  recordingId: true,
  contributorId: true,
  contributor: PERSON,
  recording: { select: { recordingType: { select: { name: true } }, ...ENTITY_FLAG } },
} as const;

const PUBLIC_EVIDENCE = { OR: [{ sourceId: null }, { source: visibleWhere("source") }] };

const PRIVATE_GDSETS_PAGE = allOf(
  { sourceId: { not: null } },
  { source: hiddenWhere("source") },
  { OR: GDSETS_PAGE_PREFIXES.map((prefix) => ({ place: { startsWith: prefix, mode: "insensitive" as const } })) },
);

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
          source: {
            select: {
              title: true,
              sourceUrl: true,
              zoteroData: true,
              sourceKind: { select: { name: true } },
              creators: { orderBy: { position: "asc" }, take: 1, select: { name: true, person: PERSON } },
              ...ENTITY_FLAG,
            },
          },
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
type PersonRow = { id: number; name: string; slug: string | null } & Shown;

/** The blog's or site's name that Zotero gives a public source ("Lost Live Dead"), if any. */
function siteNameOf(zoteroData: unknown): string | null {
  if (!zoteroData || typeof zoteroData !== "object") return null;
  const data = zoteroData as Record<string, unknown>;
  const name = data.blogTitle ?? data.websiteTitle;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

/**
 * The citations of the show record as the Sources box reads them (`CreditRow`), in citation order.
 * One query, and a second one only when the box names a person: which of them have a page
 * (`personPageWhere`). Every value of a private record is null here.
 */
export async function loadShowCredits(db: PrismaClient, showId: number): Promise<CreditRow[]> {
  const loaded = await loadCreditCitations(db, showId);
  if (!loaded) return [];
  const people = [
    ...loaded.citations.flatMap((row) => [row.contributor, row.source?.creators[0]?.person ?? null]),
    ...(loaded.show?.entity.citations ?? []).map((row) => row.contributor),
  ].filter((person): person is PersonRow => isShown(person));
  const ids = [...new Set(people.map((person) => person.id))];
  const withPage = new Set(
    ids.length === 0 ? [] : (await db.person.findMany({ where: allOf(personPageWhere(), { id: { in: ids } }), select: { id: true } })).map((row) => row.id),
  );
  const pageOf = (person: PersonRow | null | undefined) => (isShown(person) && withPage.has(person.id) ? person.slug : null);

  const core = (row: PublicBranchRow | GdsetsBranchRow) => ({
    id: row.id,
    aspect: row.aspect,
    sourceId: row.sourceId,
    recordingId: row.recordingId,
    recordingPublic: isShown(row.recording),
    recordingType: isShown(row.recording) ? (row.recording.recordingType?.name ?? null) : null,
    contributorId: row.contributorId,
    contributorName: isShown(row.contributor) ? row.contributor.name : null,
    contributorSlug: pageOf(row.contributor),
  });
  const fromPublic = loaded.citations.map((row): CreditRow => {
    const source = row.source;
    const author = source?.creators[0] ?? null;
    return {
      ...core(row),
      sourcePublic: source !== null,
      sourceKind: source?.sourceKind?.name ?? null,
      sourceTitle: source?.title ?? null,
      siteName: source ? siteNameOf(source.zoteroData) : null,
      sourceUrl: source?.sourceUrl ?? null,
      authorName: author?.name ?? null,
      authorSlug: pageOf(author?.person),
      place: row.place,
    };
  });
  const fromGdsets = (loaded.show?.entity.citations ?? []).map(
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
