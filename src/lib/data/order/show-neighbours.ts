import type { Prisma } from "@/generated/prisma/client";
import { orderedShowIds, type SHOW_ORDER_SELECT, type ShowOrderKey } from "./show-order";

/** The shows just before and after one show in the one show order: null at an end of the archive. */
export interface ShowNeighbours {
  previous: number | null;
  next: number | null;
}

/**
 * The shows just before and after show `id` in the one show order (`compareShows`), among the
 * shows that match `where`. The admin passes no `where`: it walks every show, private ones too.
 * A public walk uses `showIndex` instead. One query. Both null when `id` does not match `where`.
 */
export async function showNeighbours(
  db: { show: { findMany(args: { where?: Prisma.ShowWhereInput; select: typeof SHOW_ORDER_SELECT }): Promise<ShowOrderKey[]> } },
  id: number,
  where: Prisma.ShowWhereInput = {},
): Promise<ShowNeighbours> {
  const ids = await orderedShowIds(db, where);
  const at = ids.indexOf(id);
  if (at < 0) return { previous: null, next: null };
  return { previous: ids[at - 1] ?? null, next: ids[at + 1] ?? null };
}
