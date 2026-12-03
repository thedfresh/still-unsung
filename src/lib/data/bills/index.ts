import type { PrismaClient } from "@/generated/prisma/client";
import { billLinesByBand, billLinesOf, type ActRef, type BillLines, type BillShow } from "@/lib/bills/lines";
import { countedShowWhere } from "@/lib/data/counting";
import { allOf, visibleWhere } from "@/lib/data/visibility";
import { HUNTER_KEY } from "@/lib/people/hunter";

/**
 * The bills module (HSA-307): the bills of counted shows, and the bill lines of an act (the pure
 * rule is in `src/lib/bills/lines.ts`). A bill entry counts only when it and its show are public
 * and the show is counted. Each function is one query, whatever the number of shows.
 */

/** A show's bill entries, with what the rule needs to know about each act. */
const ENTRY = {
  showId: true,
  role: true,
  actBandId: true,
  actPersonId: true,
  actBand: { select: { isHunterBand: true } },
  actPerson: { select: { key: true } },
} as const;

async function loadBills(db: PrismaClient, act: ActRef | null): Promise<BillShow[]> {
  const actWhere = act === null ? null : "bandId" in act ? { actBandId: act.bandId } : { actPersonId: act.personId };
  const mine = actWhere === null ? {} : { show: { bill: { some: allOf(visibleWhere("billEntry"), actWhere) } } };
  const rows = await db.billEntry.findMany({
    where: allOf(visibleWhere("billEntry"), { show: countedShowWhere() }, mine),
    orderBy: [{ showId: "asc" }, { position: "asc" }],
    select: ENTRY,
  });
  const byShow = new Map<number, BillShow>();
  for (const row of rows) {
    const show = byShow.get(row.showId) ?? { showId: row.showId, acts: [] };
    show.acts.push({
      role: row.role,
      bandId: row.actBandId,
      personId: row.actPersonId,
      isHunter: row.actBand?.isHunterBand === true || row.actPerson?.key === HUNTER_KEY,
    });
    byShow.set(row.showId, show);
  }
  return [...byShow.values()];
}

/** The bill lines of one band or person: shows shared with Hunter's act, and shows he opened for them. One query. */
export async function billLinesFor(db: PrismaClient, act: ActRef): Promise<BillLines> {
  return billLinesOf(await loadBills(db, act), act);
}

/** The bill lines of every band that shared a bill with Hunter's act, by band ID. One query. */
export async function allBandBillLines(db: PrismaClient): Promise<Map<number, BillLines>> {
  return billLinesByBand(await loadBills(db, null));
}
