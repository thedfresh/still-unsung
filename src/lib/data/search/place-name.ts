import { Prisma } from "@/generated/prisma/client";
import { visibleSql, type Viewer } from "@/lib/data/visibility";

/**
 * The main name (item 194) of the place `placeAlias` in SQL, as the viewer may see it: the marked
 * name when it is visible, else the latest visible name. The same rule as `mainPlaceName`
 * (`src/lib/data/labels/main-place-name.ts`), for a raw query that labels places.
 */
export function mainNameSql(placeAlias: string, viewer: Viewer = "public"): Prisma.Sql {
  if (!/^[a-z_][a-z0-9_]*$/.test(placeAlias)) throw new Error(`Not a table alias: ${placeAlias}`);
  const place = Prisma.raw(placeAlias);
  return Prisma.sql`(SELECT m.name FROM place_names m WHERE m."placeId" = ${place}.id AND ${visibleSql("placeName", "m.id", viewer)} ORDER BY (m.id = ${place}."mainNameId") IS TRUE DESC, m.position DESC LIMIT 1)`;
}
