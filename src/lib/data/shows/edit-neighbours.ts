import type { PrismaClient } from "@/generated/prisma/client";
import { adminShowName } from "@/lib/data/labels";
import { showNeighbours } from "@/lib/data/order";
import type { EditChoice } from "@/lib/shows/edit-types";
import { ADMIN_SHOW_NAME_SELECT, JOIN } from "./review-queries";

/**
 * The shows just before and after a show in the one show order, for the editor's previous and next
 * links (S15): every show, private ones too, as the admin sees them. Two queries.
 */
export async function editNeighbours(db: PrismaClient, id: number): Promise<{ previous: EditChoice | null; next: EditChoice | null }> {
  const { previous, next } = await showNeighbours(db, id);
  const ids = [previous, next].filter((one): one is number => one !== null);
  const rows =
    ids.length === 0
      ? []
      : await db.show.findMany({
          ...JOIN,
          where: { id: { in: ids } },
          select: { id: true, ...ADMIN_SHOW_NAME_SELECT },
        });
  const choice = (showId: number | null): EditChoice | null => {
    const row = rows.find((one) => one.id === showId);
    return row ? { id: row.id, label: adminShowName(row) } : null;
  };
  return { previous: choice(previous), next: choice(next) };
}
