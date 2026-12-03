import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedImportRulesPage, seedLists } from "../../prisma/seed/index.ts";
import { previewChanges } from "../support/agent-writes";
import { getImportRules } from "@/lib/data/guide-pages";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { IMPORT_RULES_PLACEHOLDER, IMPORT_RULES_SLUG } from "@/lib/import-rules";
import { resetDatabase } from "../support/reset-database";

const db = getPrisma();
let agentId: string;

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  agentId = (await addUser({ email: "agent@example.test", role: "AGENT" })).id;
});
afterAll(async () => {
  await db.$disconnect();
});

describe("the import rules page", () => {

  it("takes its body from the rules file, replaces only the placeholder, and keeps edited text (HSA-219)", async () => {
    await db.guidePage.deleteMany({ where: { slug: IMPORT_RULES_SLUG } });
    expect(await seedImportRulesPage(db, "Test rules from a file.")).toBe("created");
    expect((await getImportRules()).body).toBe("Test rules from a file.");
    // A page that still holds the placeholder takes the file's text; an edited one is kept.
    await db.guidePage.update({ where: { slug: IMPORT_RULES_SLUG }, data: { body: IMPORT_RULES_PLACEHOLDER } });
    expect(await seedImportRulesPage(db, "Test rules, second version.")).toBe("replaced the placeholder");
    expect((await getImportRules()).body).toBe("Test rules, second version.");
    expect(await seedImportRulesPage(db, "Test rules, third version.")).toBe("kept");
    expect((await getImportRules()).body).toBe("Test rules, second version.");
    // With no file, a missing page gets the placeholder.
    await db.guidePage.deleteMany({ where: { slug: IMPORT_RULES_SLUG } });
    expect(await seedImportRulesPage(db, null)).toBe("created");
    expect((await getImportRules()).body).toBe(IMPORT_RULES_PLACEHOLDER);
  });

  it("refuses agent edits that expose, rename or delete the page", async () => {
    await seedImportRulesPage(db);
    const page = await db.guidePage.findUniqueOrThrow({ where: { slug: IMPORT_RULES_SLUG } });
    const edits = [
      { op: "update", type: "GuidePage", id: page.id, rev: page.rev, fields: { isPublic: true } },
      { op: "update", type: "GuidePage", id: page.id, rev: page.rev, fields: { slug: "other" } },
      { op: "delete", type: "GuidePage", id: page.id, rev: page.rev },
    ];
    for (const edit of edits) {
      const preview = await previewChanges(agentId, { evidence: { ownKnowledge: true }, edits: [edit] });
      expect(preview.token).toBeNull();
      expect(preview.warnings.join(" ")).toContain("The import rules page stays private; only its body can change.");
    }
    expect((await db.entity.findUniqueOrThrow({ where: { id: page.id } })).isPublic).toBe(false);
    expect((await getImportRules()).rev).toBe(page.rev);
  });
});
