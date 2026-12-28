import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { externalAddress } from "@/lib/external-address";
import { LISTENING_SERVICES, type ListeningService } from "@/lib/listening-services";
import { RELEASE_KINDS } from "@/lib/data/sources/release";
import { visibleWhere } from "@/lib/data/visibility";
import { compareNames } from "@/lib/order/names";
import { publicHref } from "@/lib/record-links";
import { segmentIdsOf } from "./show-details";
import { JOIN } from "./selects";
import type { PublicSet } from "./show-types";

/** A link to a release on a listening service: the service's name and the address. */
export interface ReleaseLink {
  service: ListeningService;
  url: string;
}

/** A release that holds songs of a show (`RELEASE_KINDS`), as the Recordings card names it. */
export interface PublicRelease {
  id: number;
  title: string;
  year: number | null;
  /** The release's own page: only Hunter's albums can have one, and null until the album pages are built (`pathFor`). */
  href: string | null;
  /** One link per service in `LISTENING_SERVICES` that has an outside ID stored on the release, in that order. */
  links: ReleaseLink[];
}

/** The releases of a show, and the releases each of its segments is on, by segment ID. */
export interface ShowReleases {
  list: PublicRelease[];
  bySegment: Map<number, PublicRelease[]>;
}

/**
 * The citations of these segments to a public release, oldest first, each with the release's
 * active outside IDs on the services in `LISTENING_SERVICES` that have a secure address. One query.
 */
function loadSegmentReleases(db: PrismaClient, segmentIds: number[]) {
  return db.citation.findMany({
    ...JOIN,
    where: { entityId: { in: segmentIds }, source: { ...visibleWhere("source"), sourceKind: { name: { in: [...RELEASE_KINDS] } } } },
    orderBy: { id: "asc" },
    select: {
      entityId: true,
      source: {
        select: {
          id: true,
          title: true,
          slug: true,
          dateYear: true,
          entity: {
            select: {
              externalIds: {
                where: { isActive: true, linkSystem: { name: { in: [...LISTENING_SERVICES] }, urlTemplate: { startsWith: "https://" } } },
                orderBy: { id: "asc" },
                select: { value: true, linkSystem: { select: { name: true, urlTemplate: true } } },
              },
            },
          },
        },
      },
    },
  });
}

type ReleaseRow = NonNullable<Awaited<ReturnType<typeof loadSegmentReleases>>[number]["source"]>;

function releaseOf(source: ReleaseRow): PublicRelease {
  const links = LISTENING_SERVICES.flatMap((service): ReleaseLink[] => {
    // One link per service: the first stored ID.
    const row = source.entity.externalIds.find((one) => one.linkSystem.name === service);
    return row ? [{ service, url: externalAddress(row.linkSystem.urlTemplate, row.value) }] : [];
  });
  return { id: source.id, title: source.title, year: source.dateYear, href: publicHref("Source", source.slug), links };
}

/**
 * The releases that hold songs of a show (items 211 and 213): each public segment's citations to a
 * public source of a release kind. The Recordings card lists them, oldest release first, and the
 * Complete view's setlist has a numbered note on each released song. One query; none for a show
 * with no public segment.
 */
export async function getPublicShowReleases(sets: PublicSet[], db: PrismaClient = getPrisma()): Promise<ShowReleases> {
  const ids = segmentIdsOf(sets);
  const out: ShowReleases = { list: [], bySegment: new Map() };
  if (ids.length === 0) return out;
  const known = new Map<number, PublicRelease>();
  for (const row of await loadSegmentReleases(db, ids)) {
    if (!row.source) continue;
    const release = known.get(row.source.id) ?? releaseOf(row.source);
    known.set(release.id, release);
    const held = out.bySegment.get(row.entityId) ?? [];
    // Two citations of one release on one segment are one release.
    if (!held.includes(release)) out.bySegment.set(row.entityId, [...held, release]);
  }
  // Oldest release first; a release with no year last; then by title.
  out.list = [...known.values()].sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity) || compareNames(a.title, b.title));
  // A song on two releases names them in the card's order.
  for (const held of out.bySegment.values()) held.sort((a, b) => out.list.indexOf(a) - out.list.indexOf(b));
  return out;
}
