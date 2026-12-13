import { beforeEach, describe, expect, it } from "vitest";
import { linkSuggestions, renderText, unmatchedLinks } from "@/lib/data/text";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { makePerson as makePersonIn, makePlace as makePlaceIn, makeShow as makeShowIn, makeWork as makeWorkIn } from "../support/text-fixtures";

// HSA-505: the editor's check of wikilinks and its `[[` suggestions read the same resolver as the
// public page. Invented data only.

const db = getPrisma();

const makeWork = (title: string, slug: string, isPublic = true) => makeWorkIn(db, title, slug, isPublic);
const makePerson = (name: string, slug: string) => makePersonIn(db, name, slug);
const makePlace = (name: string, slug: string) => makePlaceIn(db, name, slug);
const makeShow = (date: Parameters<typeof makeShowIn>[1], extra?: Parameters<typeof makeShowIn>[2]) => makeShowIn(db, date, extra);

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

  it("offers a place by name, with the link the resolver reads", async () => {
    await makePlace("Invented Hall", "invented-hall");
    const found = await linkSuggestions("Invented Hall", db);
    expect(found.map((s) => s.link)).toEqual(["[[place:Invented Hall]]"]);
    expect(await renderText(found[0].link, db)).toContain("](/places/invented-hall)");
  });

  it("offers each show of a shared date, in the form that names it", async () => {
    const early = await makeShow({ year: 1990, month: 11, day: 16 }, { timeLabel: "Early", orderOnDate: 1 });
    const late = await makeShow({ year: 1990, month: 11, day: 16 }, { timeLabel: "Late", orderOnDate: 2 });
    const found = await linkSuggestions("1990-11-16", db);
    expect(found.map((s) => [s.key, s.link])).toEqual([
      [`show-${early}`, "[[1990-11-16]]"],
      [`show-${late}`, "[[1990-11-16 late]]"],
    ]);
    // Each link names its own show on the public page.
    expect(await renderText(found[0].link, db)).toContain(`](/shows/invented-show-${early})`);
    expect(await renderText(found[1].link, db)).toContain(`](/shows/invented-show-${late})`);
  });

  it("leaves out a second show of a date that has no early or late label", async () => {
    const first = await makeShow({ year: 1991, month: 3, day: 2 }, { orderOnDate: 1 });
    await makeShow({ year: 1991, month: 3, day: 2 }, { orderOnDate: 2 });
    const found = await linkSuggestions("1991-03-02", db);
    expect(found.map((s) => [s.key, s.link])).toEqual([[`show-${first}`, "[[1991-03-02]]"]]);
  });

  it("offers a partial-date show only when its date names it alone", async () => {
    const alone = await makeShow({ year: 1975, month: 6 });
    expect((await linkSuggestions("1975-06", db)).map((s) => s.link)).toEqual(["[[1975-06]]"]);
    expect(await unmatchedLinks("[[1975-06]]", db)).toEqual([]);
    expect((await linkSuggestions("1975-06", db))[0].key).toBe(`show-${alone}`);

    // 1978 has two shows, so [[1978]] names neither: the partial-date show is left out.
    await makeShow({ year: 1978 });
    const full = await makeShow({ year: 1978, month: 10, day: 14 });
    const found = await linkSuggestions("1978", db);
    expect(found.map((s) => [s.key, s.link])).toEqual([[`show-${full}`, "[[1978-10-14]]"]]);
  });

  it("offers nothing for blank words, and nothing for a name no record has", async () => {
    await makeWork("Invented Song", "invented-song");
    expect(await linkSuggestions("  ", db)).toEqual([]);
    expect(await linkSuggestions("Zzzz", db)).toEqual([]);
  });
});
