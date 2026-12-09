import type { PrismaClient } from "@/generated/prisma/client";

// HSA-429: the source-of-truth marker. One row in the database says "this database holds the
// live archive". The legacy import empties its target, so it refuses a marked database, whatever
// the database is called. The row is data: a dump carries it and a rename keeps it.

type Db = Pick<PrismaClient, "sourceOfTruthMarker">;

/** The date the marker was set, or null when the database is not marked. */
export async function markerDate(db: Db): Promise<Date | null> {
  const row = await db.sourceOfTruthMarker.findFirst({ select: { setAt: true } });
  return row?.setAt ?? null;
}

/** Set the marker. Returns false, and changes nothing, when it is already set. */
export async function setMarker(db: Db): Promise<boolean> {
  const { count } = await db.sourceOfTruthMarker.createMany({ data: [{ id: 1 }], skipDuplicates: true });
  return count === 1;
}

/** The refusal text: it says what the marker is and how a staging copy clears it. */
export function markedMessage(setAt: Date): string {
  return (
    `The target database is marked as the source of truth (set ${setAt.toISOString().slice(0, 10)}). ` +
    "The import empties its target, so it never runs on a marked database. " +
    "If this is a staging or local copy restored from prod (never prod itself), clear the marker " +
    "as the README says (Import from the old database), then run the import again."
  );
}
