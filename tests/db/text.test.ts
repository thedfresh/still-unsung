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

async function makeShow(slug: string, year: number, month: number, day: number): Promise<void> {
  const { id } = await db.entity.create({ data: { kind: "SHOW" } });
  await db.show.create({ data: { id, dateYear: year, dateMonth: month, dateDay: day, slug } });
}

beforeEach(async () => {
  await resetDatabase(db);
});

describe("renderText", () => {
  it("links a wikilink to a public record, at its address today", async () => {
    await makeWork("Invented Song", "invented-song");
    expect(await renderText("Hear [[song:Invented Song]] now.", db)).toBe("Hear [Invented Song](/songs/invented-song) now.");
  });

  it("links a date to its public show, with the date in words", async () => {
    await makeShow("1980-02-04", 1980, 2, 4);
    expect(await renderText("On [[1980-02-04]].", db)).toBe("On [February 4, 1980](/shows/1980-02-04).");
  });

  it("shows a private record as the author's words: no link and no stored name", async () => {
    await makeWork("Secret Title", "secret-title", false);
    const out = await renderText("A [[song:secret title]] and [[song:secret title|my words]].", db);
    expect(out).toBe("A secret title and my words.");
    expect(out).not.toContain("Secret Title");
    expect(out).not.toContain("/songs/");
  });

  it("shows a missing record as plain words", async () => {
    expect(await renderText("[[song:Nobody Wrote This]] and [[1971-05-05]].", db)).toBe("Nobody Wrote This and May 5, 1971.");
  });

  it("leaves a Markdown link as it is", async () => {
    const text = "Read [the notes](https://example.test/notes).";
    expect(await renderText(text, db)).toBe(text);
  });
});
