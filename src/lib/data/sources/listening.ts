import { visibleWhere } from "@/lib/data/visibility";
import { externalAddress } from "@/lib/external-address";
import { LISTENING_SERVICES, type ListeningService } from "@/lib/listening-services";
import { YOUTUBE_LINK_SYSTEM } from "@/lib/recordings/archive-links";
import type { PrismaClient } from "@/generated/prisma/client";
import { ALBUM_KIND } from "./album";

/** A link to a release on a listening service: the service's name and the address. */
export interface ReleaseLink {
  service: ListeningService;
  url: string;
}

/** The active outside IDs of a source on the named systems that have a secure address, oldest first. */
export const outsideIdsOn = (systems: readonly string[]) => ({
  where: { isActive: true, linkSystem: { name: { in: [...systems] }, urlTemplate: { startsWith: "https://" } } },
  orderBy: { id: "asc" as const },
  select: { value: true, linkSystem: { select: { name: true, urlTemplate: true } } },
});

type OutsideId = { value: string; linkSystem: { name: string; urlTemplate: string | null } };

function addressOn(system: string, rows: readonly OutsideId[]): string | null {
  // One link per system: the first stored ID.
  const row = rows.find((one) => one.linkSystem.name === system);
  return row ? externalAddress(row.linkSystem.urlTemplate, row.value) : null;
}

/** One link per service in `LISTENING_SERVICES` that has an outside ID stored on the release, in that order. */
export function listeningLinksOf(rows: readonly OutsideId[]): ReleaseLink[] {
  return LISTENING_SERVICES.flatMap((service): ReleaseLink[] => {
    const url = addressOn(service, rows);
    return url ? [{ service, url }] : [];
  });
}

/** Where a reader can hear one of Hunter's albums (items 229 to 231). */
export interface AlbumListening {
  title: string;
  year: number | null;
  slug: string | null;
  links: ReleaseLink[];
  /** A whole album someone else put on YouTube: only when no service has it. */
  unofficial: string | null;
}

/** Hunter's public albums with these titles, by title in lower case. One query. */
export async function albumsNamed(titles: readonly string[], db: PrismaClient): Promise<Map<string, AlbumListening>> {
  if (titles.length === 0) return new Map();
  const rows = await db.source.findMany({
    where: { ...visibleWhere("source"), sourceKind: { name: ALBUM_KIND }, OR: titles.map((title) => ({ title: { equals: title, mode: "insensitive" as const } })) },
    orderBy: { id: "desc" },
    select: { title: true, dateYear: true, slug: true, entity: { select: { externalIds: outsideIdsOn([...LISTENING_SERVICES, YOUTUBE_LINK_SYSTEM]) } } },
  });
  return new Map(
    rows.map((row) => {
      const links = listeningLinksOf(row.entity.externalIds);
      const unofficial = links.length === 0 ? addressOn(YOUTUBE_LINK_SYSTEM, row.entity.externalIds) : null;
      return [row.title.toLowerCase(), { title: row.title, year: row.dateYear, slug: row.slug, links, unofficial }];
    }),
  );
}
