import { afterAll, beforeEach } from "vitest";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { seedActors } from "./actors";
import { resetDatabase } from "./reset-database";
import { showTypeId } from "./show-builder";

/**
 * The setup of a test of records made inside another editor's save (a new person, item 152; a
 * new place or band, HSA-335): a clean database and an admin before each test, a save, an undo
 * and a dated show. Call it once at the top of the test file.
 */
export function madeInSave() {
  const db = getPrisma();
  let admin: CurrentUser | null = null;
  beforeEach(async () => {
    await resetDatabase(db);
    ({ admin } = await seedActors());
  });
  afterAll(async () => {
    await db.$disconnect();
  });
  const signedIn = (): CurrentUser => {
    if (!admin) throw new Error("No admin: madeInSave seeds one before each test.");
    return admin;
  };

  /** Save the edits as the admin, with own knowledge as the evidence. Returns the change's ID. */
  const save = async (edits: unknown[]) => {
    const result = await saveAdminChanges({ edits, evidence: { ownKnowledge: true } }, async () => signedIn());
    if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
    return result.changesetId;
  };

  /** Undo one change as the admin. */
  const undo = (changesetId: number) => undoAsAdmin(signedIn(), changesetId);

  /** A show on 1980-02-28 with nothing attached. Returns its ID. */
  const makeShow = async (): Promise<number> => {
    const { id } = await db.entity.create({ data: { kind: "SHOW" } });
    await db.show.create({ data: { id, dateYear: 1980, dateMonth: 2, dateDay: 28, showTypeId: await showTypeId() } });
    return id;
  };

  return { db, save, undo, makeShow };
}
