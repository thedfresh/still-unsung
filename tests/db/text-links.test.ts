import { beforeEach, describe, expect, it } from "vitest";
import { linkSuggestions, renderText, unmatchedLinks } from "@/lib/data/text";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { makePerson as makePersonIn, makeWork as makeWorkIn } from "../support/text-fixtures";

// HSA-505: the editor's check of wikilinks and its `[[` suggestions read the same resolver as the
// public page. Invented data only.

const db = getPrisma();

const makeWork = (title: string, slug: string, isPublic = true) => makeWorkIn(db, title, slug, isPublic);
const makePerson = (name: string, slug: string) => makePersonIn(db, name, slug);

beforeEach(async () => {
  await resetDatabase(db);
});

describe("unmatchedLinks", () => {
  it("lists the links the public page shows as plain words, once each, in text order", async () => {
    await makeWork("Invented Song", "invented-song");
    await makeWork("Hidden Song", "hidden-song", false);
    const text = "[[song:Invented Song]] [[song:Missing Song]] [[song:Hidden Song]] [[person:Nobody]] [[song:Missing Song]] [[nonsense:Thing]] [[1999-01-01]]";
    expect(await unmatchedLinks(text, db)).toEqual(["[[song:Missing Song]]", "[[song:Hidden Song]]", "[[person:Nobody]]", "[[nonsense:Thing]]", "[[1999-01-01]]"]);
  });

  it("agrees with the page: a link that renders as a link is not listed", async () => {
    await makeWork("Invented Song", "invented-song");
    await makePerson("Invented Person", "invented-person");
    const text = "[[song:invented song]] [[person:Invented Person]]";
    expect(await unmatchedLinks(text, db)).toEqual([]);
    expect(await renderText(text, db)).toContain("](/songs/invented-song)");
  });

  it("does not list a found source, which has no public address yet", async () => {
    const entity = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({ data: { id: entity.id, key: "invented-album", title: "Invented Album", slug: "invented-album" } });
    expect(await unmatchedLinks("[[album:Invented Album]] [[album:Missing Album]]", db)).toEqual(["[[album:Missing Album]]"]);
  });

  it("reads no database for a text with no link", async () => {
    expect(await unmatchedLinks("Plain words.", db)).toEqual([]);
  });
});

describe("linkSuggestions", () => {
  it("offers works and people by name, each with the wikilink the resolver reads", async () => {
    await makeWork("Invented Song", "invented-song");
    await makePerson("Invented Person", "invented-person");
    const found = await linkSuggestions("Invented", db);
    expect(found.map((s) => s.link).sort()).toEqual(["[[person:Invented Person]]", "[[song:Invented Song]]"]);
    // Every link a suggestion writes is one the check finds a record for.
    expect(await unmatchedLinks(found.map((s) => s.link).join(" "), db)).toEqual([]);
  });

  it("offers nothing for blank words, and nothing for a name no record has", async () => {
    await makeWork("Invented Song", "invented-song");
    expect(await linkSuggestions("  ", db)).toEqual([]);
    expect(await linkSuggestions("Zzzz", db)).toEqual([]);
  });
});
