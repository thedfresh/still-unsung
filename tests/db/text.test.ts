import { beforeEach, describe, expect, it } from "vitest";
import { renderText } from "@/lib/data/text";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";

// The text module (HSA-302): wikilinks resolve through the addresses module and the visibility
// rule. Invented data only.

const db = getPrisma();

async function makeWork(title: string, slug: string, isPublic = true): Promise<void> {
  const { id } = await db.entity.create({ data: { kind: "WORK", isPublic } });
  const kind = await db.workKind.findFirst();
  const workKindId = kind?.id ?? (await db.workKind.create({ data: { name: "Song", position: 1 } })).id;
  await db.work.create({ data: { id, title, slug, workKindId } });
}


beforeEach(async () => {
  await resetDatabase(db);
});

describe("renderText", () => {
  it("links a wikilink to a public record, at its address today", async () => {
    await makeWork("Invented Song", "invented-song");
    expect(await renderText("Hear [[song:Invented Song]] now.", db)).toBe("Hear [Invented Song](/songs/invented-song) now.");
  });
});
