import { beforeEach, describe, expect, it } from "vitest";
import { renderText } from "@/lib/data/text";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { makeWork as makeWorkIn } from "../support/text-fixtures";

// The text module (HSA-302): wikilinks resolve through the addresses module and the visibility
// rule. Invented data only. The check and the suggestions of the editor are in `text-links.test.ts`.

const db = getPrisma();

const makeWork = (title: string, slug: string, isPublic = true) => makeWorkIn(db, title, slug, isPublic);

beforeEach(async () => {
  await resetDatabase(db);
});

describe("renderText", () => {
  it("links a wikilink to a public record, at its address today", async () => {
    await makeWork("Invented Song", "invented-song");
    expect(await renderText("Hear [[song:Invented Song]] now.", db)).toBe("Hear [Invented Song](/songs/invented-song) now.");
  });

  it("reads person: and place: like musician: and venue:", async () => {
    // Page text gives the person a page (HSA-633): a person with nothing to show is plain words.
    const person = await db.entity.create({ data: { kind: "PERSON", pageText: "About the person." } });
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

  it("reads a place by its public names only, and labels it with its main public name (HSA-319)", async () => {
    // A public hall: an old public name, then a later private one (the latest by position).
    const hall = await db.entity.create({ data: { kind: "PLACE" } });
    await db.place.create({ data: { id: hall.id, slug: "invented-hall" } });
    const [oldName, secretName] = [await db.entity.create({ data: { kind: "PLACE_NAME" } }), await db.entity.create({ data: { kind: "PLACE_NAME", isPublic: false } })];
    await db.placeName.createMany({
      data: [
        { id: oldName.id, placeId: hall.id, name: "Invented Hall", position: 1 },
        { id: secretName.id, placeId: hall.id, name: "Secret Hall", position: 2 },
      ],
    });
    // A private house, with a public name of its own.
    const house = await db.entity.create({ data: { kind: "PLACE", isPublic: false } });
    await db.place.create({ data: { id: house.id, slug: "secret-house" } });
    const houseName = await db.entity.create({ data: { kind: "PLACE_NAME" } });
    await db.placeName.create({ data: { id: houseName.id, placeId: house.id, name: "Invented House", position: 1 } });

    // The private latest name neither labels the hall nor finds it.
    expect(await renderText("[[venue:invented hall]]", db)).toBe("[Invented Hall](/places/invented-hall)");
    expect(await renderText("[[venue:Secret Hall|the hall]]", db)).toBe("the hall");
    // A private place is plain words, though its own name is public.
    expect(await renderText("[[place:Invented House|a house concert]]", db)).toBe("a house concert");
  });
});
