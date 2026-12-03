import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { countedIn } from "@/lib/data/counting";
import { loadPublicSegments, loadPublicSets, loadSegmentStructure } from "@/lib/data/public/show-queries";
import type { PublicSegment } from "@/lib/data/public/show-types";
import { flatRows, structureBySet } from "./rows";

export interface SetRows {
  id: number;
  rows: PublicSegment[];
}

/**
 * The public sets of one show, each with its segments as flat rows in stored order (architecture
 * 2.10 `forShow`, the show level). Four queries, whatever the size of the show: the sets, the
 * structure of their segments, the public segments and the counting marks. Notes and lineups are
 * the page's own reads and are not part of the rows. A private set or segment is not read with
 * content.
 */
export async function forShow(showId: number, db: PrismaClient = getPrisma()): Promise<SetRows[]> {
  const sets = await loadPublicSets(db, showId);
  const setIds = sets.map((set) => set.id);
  const [structure, details, counted] = await Promise.all([loadSegmentStructure(db, setIds), loadPublicSegments(db, setIds), countedIn(db, [showId])]);
  const detailById = new Map(details.map((row) => [row.id, row]));
  const structureOf = structureBySet(structure);
  return sets.map((set) => ({
    id: set.id,
    rows: flatRows(structureOf.get(set.id) ?? [], { details: detailById, notes: new Map(), lineup: new Map(), singers: new Map(), counted }),
  }));
}
