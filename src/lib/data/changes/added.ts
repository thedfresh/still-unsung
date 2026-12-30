import type { Prisma } from "@/generated/prisma/client";
import { IMPORT_ACTOR_EMAIL } from "@/lib/changes/import-actor";

/**
 * The changesets made after the import, for a Prisma `where` on a changeset: not on the import's
 * path, and not by the user the import saves its reviewed actions as. The updates page
 * (`src/lib/data/updates/`) reads only these, and so the home page's "Recently updated" too.
 */
export const MADE_AFTER_IMPORT: Prisma.ChangesetWhereInput = {
  path: { not: "IMPORT" },
  user: { OR: [{ email: null }, { email: { not: IMPORT_ACTOR_EMAIL } }] },
};
