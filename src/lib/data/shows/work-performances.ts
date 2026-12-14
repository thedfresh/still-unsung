import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { stepHref } from "@/lib/admin-index";
import { bandStripeClass } from "@/lib/band-theme";
import { adminShowLine } from "@/lib/data/labels";
import { ADMIN_SHOW_NAME_SELECT, JOIN } from "./review-queries";
import { SHOWS_PER_PAGE, showIndexIds } from "./list";

/** One show of a song's performances in the admin (HSA-503): its date and place, its band, and the address that opens its rows of the song. */
export interface WorkPerformance {
  showId: number;
  /** "1981-03-14 · Test Hall" (`adminShowLine`). */
  line: string;
  band: string | null;
  /** The band's colour classes (`bandStripeClass`). */
  stripe: string;
  /** The show, opened from the Shows index filtered by the work: its segment panel opens at its first row of the work. */
  href: string;
}

/**
 * Every show with a segment of the work, oldest first, as the admin sees them, private shows too
 * (HSA-503). It is the Shows index filtered by the work (`showsWithWork`), so a show opened from
 * it steps, with ‹ ›, to the next show of the song in the same order. Two queries.
 */
export async function workPerformances(workId: number, db: PrismaClient = getPrisma()): Promise<WorkPerformance[]> {
  const ids = await showIndexIds("", "oldest", { work: workId }, db);
  if (ids.length === 0) return [];
  const rows = await db.show.findMany({
    ...JOIN,
    where: { id: { in: ids } },
    select: { id: true, ...ADMIN_SHOW_NAME_SELECT, band: { select: { name: true, slug: true, isHunterBand: true } } },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  const params = new URLSearchParams({ work: String(workId) });
  return ids.flatMap((id, position) => {
    const row = byId.get(id);
    if (!row) return [];
    return [{ showId: id, line: adminShowLine(row), band: row.band?.name ?? null, stripe: bandStripeClass(row.band), href: stepHref(`/admin/shows/${id}`, "/admin/shows", params, position, SHOWS_PER_PAGE) }];
  });
}
