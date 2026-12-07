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

  it("reads person: and place: like musician: and venue:", async () => {
    const person = await db.entity.create({ data: { kind: "PERSON" } });
    await db.person.create({ data: { id: person.id, name: "Invented Person", key: "invented-person", slug: "invented-person" } });
    expect(await renderText("[[person:Invented Person]] [[musician:Invented Person]]", db)).toBe("[Invented Person](/people/invented-person) [Invented Person](/people/invented-person)");
    expect(await renderText("[[place:Nowhere Hall]]", db)).toBe("Nowhere Hall");
  });

  it("resolves source:, album: and book: to the title; with no public source page the title is plain words", async () => {
    const entity = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({ data: { id: entity.id, key: "invented-album", title: "Invented Album", slug: "invented-album" } });
    // The address of a source is not built yet (HSA-113, HSA-60), so no link: the title only.
    expect(await renderText("[[album:invented album]] [[source:Invented Album|the disc]] [[book:Invented Album]]", db)).toBe("Invented Album the disc Invented Album");
  });

  it("keeps a private source as plain words: the page never shows that it exists", async () => {
    const entity = await db.entity.create({ data: { kind: "SOURCE", isPublic: false } });
    await db.source.create({ data: { id: entity.id, key: "secret-album", title: "Secret Album", slug: "secret-album" } });
    expect(await renderText("[[album:Secret Album]] and [[source:Secret Album|the disc]]", db)).toBe("Secret Album and the disc");
  });

  it("keeps a public source with no slug as plain words, with its own title", async () => {
    const entity = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({ data: { id: entity.id, key: "no-slug", title: "Invented No-Slug Album", slug: null } });
    expect(await renderText("[[album:invented no-slug album]]", db)).toBe("Invented No-Slug Album");
  });
});
