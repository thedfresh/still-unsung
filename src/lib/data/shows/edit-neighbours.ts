import type { PrismaClient } from "@/generated/prisma/client";
import { adminShowName } from "@/lib/data/labels";
import { ADMIN_SHOW_NAME_SELECT, JOIN } from "./review-queries";

/**
 * The admin's name of each show, by ID, for a show's previous and next links (HSA-516): every
 * show, private ones too, as the admin sees them. One query.
 */
export async function adminShowNames(db: PrismaClient, ids: number[]): Promise<Map<number, string>> {
  if (ids.length === 0) return new Map();
  const rows = await db.show.findMany({ ...JOIN, where: { id: { in: ids } }, select: { id: true, ...ADMIN_SHOW_NAME_SELECT } });
  return new Map(rows.map((row) => [row.id, adminShowName(row)]));
}
