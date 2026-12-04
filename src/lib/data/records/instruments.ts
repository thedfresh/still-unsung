import type { PrismaClient } from "@/generated/prisma/client";
import type { Choice } from "@/lib/records/edit-types";

/** The instruments a form can pick, in the list's order, as choices. A small fixed list. */
export async function instrumentChoices(db: PrismaClient): Promise<Choice[]> {
  const rows = await db.instrument.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, displayName: true } });
  return rows.map((row) => ({ id: row.id, label: row.displayName }));
}
