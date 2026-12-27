import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { IMPORT_ACTOR_EMAIL } from "@/lib/changes/import-actor";
import { modelInfo } from "@/lib/content-access";
import { getPrisma } from "@/lib/db";
import { showIndex } from "@/lib/data/order";

/**
 * The changesets made after the import, for a Prisma `where` on a changeset: not on the import's
 * path, and not by the user the import saves its reviewed actions as. "Recently added" and the
 * updates page (`src/lib/data/updates/`) both read only these.
 */
export const MADE_AFTER_IMPORT: Prisma.ChangesetWhereInput = {
  path: { not: "IMPORT" },
  user: { OR: [{ email: null }, { email: { not: IMPORT_ACTOR_EMAIL } }] },
};

/** How many newest show creations one read looks at before it drops the shows that are not public. */
const SCAN = 50;

/**
 * The shows added after the import, newest first (HSA-387): the one rule of "Recently added".
 * A show is added when an applied changeset created it, and the import did not make that
 * changeset. The import writes its shows with no changeset, and its reviewed actions run as
 * `IMPORT_ACTOR_EMAIL`, so an imported show is never added. An undone creation does not count.
 * The undo of a delete also writes a CREATE item, so a changeset that undoes another never counts:
 * the first CREATE of a record is its addition. Only public shows (the show index) stay, at most
 * `limit`. Two queries: the changes and the index. The scan reads the newest `SCAN` creations
 * before it drops the shows that are not public or are deleted, so the list can come back short
 * when most of the newest creations are private or deleted.
 */
export async function addedShowIds(limit: number, db: PrismaClient = getPrisma()): Promise<number[]> {
  const [items, index] = await Promise.all([
    db.changesetItem.findMany({
      where: {
        tableName: modelInfo("Show").table,
        action: "CREATE",
        changeset: {
          status: "APPLIED",
          // An undo of a delete writes a CREATE item for the same record. It is a restore, not an addition.
          undoesId: null,
          ...MADE_AFTER_IMPORT,
        },
      },
      orderBy: [{ changeset: { appliedAt: "desc" } }, { changesetId: "desc" }, { position: "asc" }],
      take: SCAN,
      select: { recordId: true },
    }),
    showIndex(db),
  ]);
  const ids = [...new Set(items.map((item) => item.recordId))];
  return ids.filter((id) => index.get(id) !== undefined).slice(0, limit);
}
