import type { PrismaClient } from "@/generated/prisma/client";
import { actsOnBills, billLinesOf, showBillOf, type ActRef, type BillLines, type BillRole, type BillShow, type ShowBill } from "@/lib/bills/lines";
import { countedShowWhere } from "@/lib/data/counting";
import { allOf, ENTITY_FLAG, publicName, visibleWhere, type Shown } from "@/lib/data/visibility";
import { isHunterKey } from "@/lib/people/hunter";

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

/** The act of a bill entry is Hunter's own: one of his bands, or Hunter himself (by his key). */
function isHunterAct(entry: { actBand: { isHunterBand: boolean } | null; actPerson: { key: string } | null }): boolean {
  return entry.actBand?.isHunterBand === true || (entry.actPerson !== null && isHunterKey(entry.actPerson.key));
}

/**
 * A show's public bill entries, in bill order, for a `select` on the show: the part of a read
 * that `showBillFrom` takes. It adds no query of its own.
 */
export const SHOW_BILL_SELECT = {
  where: visibleWhere("billEntry"),
  orderBy: { position: "asc" },
  select: {
    role: true,
    certainty: true,
    actBandId: true,
    actBand: { select: { name: true, isHunterBand: true, ...ENTITY_FLAG } },
    actPerson: { select: { name: true, key: true, ...ENTITY_FLAG } },
  },
} as const;

type BillEntryRow = {
  role: BillRole;
  certainty: string;
  actBandId: number | null;
  actBand: ({ name: string; isHunterBand: boolean } & Shown) | null;
  actPerson: ({ name: string; key: string } & Shown) | null;
};

/**
 * The bill line of one show from the rows `SHOW_BILL_SELECT` read (`showBillOf`). A private act is
 * left out, and so is the show's own band (`ownBandId`).
 */
export function showBillFrom(rows: readonly BillEntryRow[], ownBandId: number | null = null): ShowBill | null {
  return showBillOf(
    rows.map((row) => ({
      role: row.role,
      isHunter: isHunterAct(row),
      bandId: row.actBandId,
      name: publicName(row.actBand) ?? publicName(row.actPerson),
      certainty: row.certainty,
    })),
    ownBandId,
  );
}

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
    show.acts.push({ role: row.role, bandId: row.actBandId, personId: row.actPersonId, isHunter: isHunterAct(row) });
    byShow.set(row.showId, show);
  }
  return [...byShow.values()];
}

/** The bill lines of one band or person: shows shared with Hunter's act, and shows he opened for them. One query. */
export async function billLinesFor(db: PrismaClient, act: ActRef): Promise<BillLines> {
  return billLinesOf(await loadBills(db, act), act);
}

/** Every act that shared a bill with Hunter's act, public or not, with its number of shared shows. One query. */
export async function allActsOnBills(db: PrismaClient): Promise<{ act: ActRef; shared: number }[]> {
  return actsOnBills(await loadBills(db, null));
}
