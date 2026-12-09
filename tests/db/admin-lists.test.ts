import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { getListRows } from "@/lib/data/lists";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { CurrentUser, Role } from "@/lib/roles";
import { listConfigBySlug } from "@/lib/lists/config";
import { blankValues, createEdit, deleteEdit } from "@/lib/lists/edits";
import { resetDatabase } from "../support/reset-database";
import { seedAgentSource } from "../support/seed-basics";
import { showTypeId } from "../support/show-builder";

const db = getPrisma();
const config = listConfigBySlug("set-types")!;
const own = { ownKnowledge: true };
let admin: CurrentUser;

const asAdmin = async (roles: readonly Role[]) => {
  if (!roles.includes(admin.role)) throw new AppError("forbidden");
  return admin;
};
const save = (edits: object[]) => saveAdminChanges({ edits, evidence: own }, asAdmin);
const rows = () => getListRows(config);

beforeEach(async () => {
  await resetDatabase(db);
  const row = await addUser({ email: "admin@example.test", role: "ADMIN" });
  admin = { id: row.id, email: "admin@example.test", name: null, role: "ADMIN", via: "session", };
  for (const [index, name] of ["First", "Second", "Third"].entries()) {
    await db.setType.create({ data: { name, displayName: name, position: index + 1 } });
  }
});
afterAll(async () => {
  await db.$disconnect();
});

describe("editable lists", () => {
  it("names the source and the place the curator chose in the evidence bar, on the change a list save makes", async () => {
    const { sourceId } = await seedAgentSource(db);
    const values = { ...blankValues(config), name: "Invented Fifth", displayName: "Invented Fifth" };
    await saveAdminChanges({ edits: [createEdit(config, values, 4)], evidence: { sourceId, place: "p. 7" } }, asAdmin);
    expect(await db.setType.count({ where: { name: "Invented Fifth" } })).toBe(1);
    const sets = await db.changeset.findMany({ where: { sourceId } });
    expect(sets).toHaveLength(1);
    expect(sets[0]).toMatchObject({ sourceId, place: "p. 7", ownKnowledge: false, status: "APPLIED", path: "ADMIN" });
  });


  it("counts the records that use a value, and refuses to delete it with a plain message", async () => {
    const [first] = await rows();
    const show = await db.entity.create({ data: { kind: "SHOW" } });
    await db.show.create({ data: { id: show.id, showTypeId: await showTypeId() } });
    for (const position of [1, 2]) {
      const set = await db.entity.create({ data: { kind: "SET" } });
      await db.set.create({ data: { id: set.id, showId: show.id, position, setTypeId: first.id } });
    }
    expect((await rows())[0].usedBy).toBe(2);
    expect((await rows())[1].usedBy).toBe(0);
    await expect(save([deleteEdit(config, first)])).rejects.toMatchObject({
      code: "invalid_input",
      message: expect.stringContaining("cannot be deleted"),
    });
    expect(await db.setType.count()).toBe(3);
    expect(await db.changeset.count({ where: { status: "APPLIED" } })).toBe(0);
  });
});
