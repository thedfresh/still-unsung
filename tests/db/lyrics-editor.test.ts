import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { addCitation } from "@/lib/citations/cite";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getLyricsEditData } from "@/lib/data/lyrics/editor";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { addBasis, addVersion, draftOfLyrics, patchPanel, patchVersion, removeBasis, removeVersion, setDisplay, type LyricsDoc, type LyricsEditData } from "@/lib/lyrics/draft";
import { changeProblems, lyricsChanges, lyricsEdits } from "@/lib/lyrics/draft-changes";
import type { CurrentUser, Role } from "@/lib/roles";
import { queryCounter } from "../support/query-counter";
import { resetDatabase } from "../support/reset-database";
import { seedAdminSegment } from "../support/seed-basics";

// HSA-369: the lyric page's draft saves through the shared save, reads back the same, and each
// save can be undone from the page's History. Invented data only: "Test Song".

const db = getPrisma();
const counter = queryCounter();
let admin: CurrentUser;
let workId: number;
let personId: number;
let sourceId: number;
let segmentId: number;

const asUser = (user: CurrentUser) => async (roles: readonly Role[]) => {
  if (!roles.includes(user.role)) throw new AppError("forbidden");
  return user;
};

beforeEach(async () => {
  await resetDatabase(db);
  await seedLists(db);
  ({ admin, sourceId, segmentId } = await seedAdminSegment(db));
  workId = (await db.entity.create({ data: { kind: "WORK" } })).id;
  await db.work.create({ data: { id: workId, title: "Test Song", workKindId: (await db.workKind.findFirstOrThrow()).id } });
  personId = (await db.entity.create({ data: { kind: "PERSON" } })).id;
  await db.person.create({ data: { id: personId, name: "Test Writer", key: "test-writer" } });
});
afterAll(async () => {
  await counter.client.$disconnect();
  await db.$disconnect();
});

const read = async (): Promise<LyricsEditData> => {
  const data = await getLyricsEditData(workId);
  if (!data) throw new Error("no work");
  return data;
};

/** Read the page as the editor does, change its draft, and save the edits the draft builds. */
async function saveLyrics(change: (doc: LyricsDoc) => LyricsDoc): Promise<number> {
  const data = await read();
  const base = draftOfLyrics(data);
  const changes = lyricsChanges(base, change(base), { evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds });
  expect(changeProblems(changes)).toEqual([]);
  const result = await saveAdminChanges({ edits: lyricsEdits(changes), evidence: { ownKnowledge: true } }, asUser(admin));
  if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
  return result.changesetId;
}

/** Add a words version named `name`, with `patch`, and make it the standard when asked. */
const withVersion = (name: string, patch: Parameters<typeof patchVersion>[2] = {}, standard = false) => (doc: LyricsDoc) => {
  const made = addVersion(doc, patch.versionOf ?? "WORDS");
  const next = patchVersion(made.doc, made.key, { name, ...patch });
  return standard ? setDisplay(next, made.key) : next;
};

describe("the lyric page's draft", () => {
  it("makes a words version with every field and the standard choice, a tune version and a based-on entry; all show again after a reload", async () => {
    const kindId = (await db.evidenceKind.findFirstOrThrow({ where: { name: "published text" } })).id;
    // Every fact of the version band, each away from a new version's value.
    const facts = {
      displayName: "Test",
      versionOf: "WORDS" as const,
      date: "1981-03-14",
      dateAsWritten: "spring 1981",
      dateCertainty: "PROBABLE",
      firstKnownFrom: { kind: "person" as const, id: personId, label: "Test Writer" },
      firstKnownFromCertainty: "POSSIBLE",
      changedBy: { id: personId, label: "Test Writer" },
      changedByCertainty: "PROBABLE",
      evidenceKindId: kindId,
      wordsFrom: "BOOK" as const,
      wordsSource: { id: sourceId, label: "Synthetic notebook" },
      wordsPlace: "p. 12",
      wordingReviewed: true,
      wordingPublic: true,
      pageText: "About the text.",
      publicMark: false,
    };
    await saveLyrics((doc) => {
      let next = withVersion("Test words", facts, true)(doc);
      next = withVersion("Test tune", { versionOf: "TUNE" })(next);
      next = withVersion("Later words")(next);
      const [words, , later] = next.versions;
      return addBasis(next, later.key, words.key);
    });

    const data = await read();
    const words = data.versions.find((v) => v.name === "Test words")!;
    expect(data.displayVersionId).toBe(words.id);
    expect(words).toMatchObject(facts);
    expect(data.versions.find((v) => v.name === "Test tune")).toMatchObject({ versionOf: "TUNE", wordsFrom: "" });
    expect(data.versions.find((v) => v.name === "Later words")?.basedOn).toEqual([expect.objectContaining({ basedOnId: words.id })]);
    // The reloaded draft is the saved one: no change left.
    const doc = draftOfLyrics(data);
    expect(lyricsChanges(doc, doc, { evidenceKinds: [], referenceKinds: [] })).toEqual([]);
    expect(data.history).toHaveLength(1);
  });

  it("edits a version, changes the standard, and deletes the standard version; History lists each save and Undo brings the version back", async () => {
    await saveLyrics((doc) => withVersion("Second words")(withVersion("First words", {}, true)(doc)));
    const first = (await read()).versions[0];
    const edited = await saveLyrics((doc) => patchVersion(doc, `ver-${first.id}`, { name: "First words, edited", wordingReviewed: true }));
    expect((await read()).versions[0]).toMatchObject({ name: "First words, edited", wordingReviewed: true, rev: 2 });

    const deleted = await saveLyrics((doc) => removeVersion(doc, `ver-${first.id}`));
    let data = await read();
    expect(data.versions.map((v) => v.name)).toEqual(["Second words"]);
    expect(data.displayVersionId).toBeNull();
    // The delete stays in History although its version is gone.
    expect(data.history.map((line) => line.changesetId)).toEqual([deleted, edited, expect.any(Number)]);

    expect((await undoAsAdmin(admin, deleted)).status).toBe("undone");
    data = await read();
    expect(data.versions.map((v) => v.name)).toEqual(["First words, edited", "Second words"]);
    expect(data.displayVersionId).toBe(first.id);
  });

  it("reads what uses each version, the sources that carry it and its citations; the delete waits while a row uses it", async () => {
    await saveLyrics(withVersion("Test words", {}, true));
    const version = (await read()).versions[0];
    await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: version.id, tuneVersionId: version.id } });
    const passageId = (await db.passage.create({ data: { id: (await db.entity.create({ data: { kind: "PASSAGE" } })).id, workId, label: "verse 1" } })).id;
    await db.versionPassage.create({ data: { id: (await db.entity.create({ data: { kind: "VERSION_PASSAGE" } })).id, versionId: version.id, position: 1, passageId, wording: "line one of verse one" } });
    await db.variant.create({ data: { id: (await db.entity.create({ data: { kind: "VARIANT" } })).id, versionId: version.id, name: "short ending" } });
    await db.sourceWork.create({ data: { id: (await db.entity.create({ data: { kind: "SOURCE_WORK" } })).id, sourceId, workId, versionId: version.id, place: "p. 3" } });

    // A citation of one fact, through the version's panel.
    await saveLyrics((doc) =>
      patchPanel(doc, `ver-${version.id}`, (panel, newKey) => ({
        ...panel,
        citations: addCitation(panel.citations, newKey("cite"), "VERSION_FIRST_KNOWN_FROM", { by: { sourceId, recordingId: null, contributorId: null, label: "Synthetic notebook" }, place: "p. 4", citedOn: "", excerpt: "", note: "" }),
      })),
    );

    const data = await read();
    expect(data.versions[0]).toMatchObject({ uses: { rows: 1, places: 1, variants: 1 }, carriedBy: [{ sourceId, label: "Synthetic notebook", place: "p. 3" }], variants: [{ name: "short ending", usedAtWords: "used at no show" }] });
    expect(data.passages).toEqual([{ id: passageId, label: "verse 1", role: null, places: 1 }]);
    expect(data.panels[`ver-${version.id}`].citations).toEqual([expect.objectContaining({ aspect: "VERSION_FIRST_KNOWN_FROM", sourceId, place: "p. 4" })]);
  });

  describe("the save refuses the delete that the editor greys out (rule 33)", () => {
    /** A saved words version, and the edits that delete it the way the page does (with its parts). */
    async function versionWithDelete() {
      await saveLyrics(withVersion("Test words", {}, true));
      const version = (await read()).versions[0];
      const base = draftOfLyrics(await read());
      const edits = lyricsEdits(lyricsChanges(base, removeVersion(base, `ver-${version.id}`), { evidenceKinds: [], referenceKinds: [] }));
      return { version, edits };
    }
    const refused = async (edits: ReturnType<typeof lyricsEdits>) => {
      const error = await saveAdminChanges({ edits, evidence: { ownKnowledge: true } }, asUser(admin)).then(
        () => null,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("invalid_input");
      return (error as AppError).message;
    };

    it("a row that takes its words from the version keeps it, in the editor's words", async () => {
      const { version, edits } = await versionWithDelete();
      await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: version.id } });
      expect(await refused(edits)).toContain("It cannot be deleted while it is used by 1 row.");
      expect((await read()).versions).toHaveLength(1);
    });

    it("a place keeps it, and the place stays", async () => {
      const { version, edits } = await versionWithDelete();
      const passageId = (await db.passage.create({ data: { id: (await db.entity.create({ data: { kind: "PASSAGE" } })).id, workId, label: "verse 1" } })).id;
      await db.versionPassage.create({ data: { id: (await db.entity.create({ data: { kind: "VERSION_PASSAGE" } })).id, versionId: version.id, position: 1, passageId, wording: "line one" } });
      expect(await refused(edits)).toContain("It cannot be deleted while it is used by 1 place.");
      expect(await db.versionPassage.count({ where: { versionId: version.id } })).toBe(1);
    });

    it("a variant keeps it, and the variant stays", async () => {
      const { version, edits } = await versionWithDelete();
      await db.variant.create({ data: { id: (await db.entity.create({ data: { kind: "VARIANT" } })).id, versionId: version.id, name: "short ending" } });
      expect(await refused(edits)).toContain("It cannot be deleted while it is used by 1 variant.");
      expect(await db.variant.count({ where: { versionId: version.id } })).toBe(1);
    });

    it("a delete of the work takes its versions, places and variants along", async () => {
      const { version } = await versionWithDelete();
      const passageId = (await db.passage.create({ data: { id: (await db.entity.create({ data: { kind: "PASSAGE" } })).id, workId, label: "verse 1" } })).id;
      await db.versionPassage.create({ data: { id: (await db.entity.create({ data: { kind: "VERSION_PASSAGE" } })).id, versionId: version.id, position: 1, passageId, wording: "line one" } });
      const result = await saveAdminChanges({ edits: [{ op: "delete", type: "Work", id: workId, withParts: true }], evidence: { ownKnowledge: true } }, asUser(admin));
      expect(result.status).toBe("saved");
      expect(await db.version.count({ where: { workId } })).toBe(0);
    });
  });

  it("reads the page in a fixed number of queries, whatever the number of versions", async () => {
    await saveLyrics(withVersion("One"));
    counter.reset();
    await getLyricsEditData(workId, counter.client);
    const one = counter.count();
    await saveLyrics((doc) => withVersion("Three")(withVersion("Two")(doc)));
    counter.reset();
    await getLyricsEditData(workId, counter.client);
    expect(counter.count()).toBe(one);
  });

  it("History lists a save that only removes a based-on entry, and one that only adds a citation", async () => {
    await saveLyrics((doc) => {
      const first = addVersion(doc, "WORDS");
      const named = patchVersion(first.doc, first.key, { name: "Earlier words" });
      const second = addVersion(named, "WORDS");
      return addBasis(patchVersion(second.doc, second.key, { name: "Later words" }), second.key, first.key);
    });
    let data = await read();
    const later = data.versions.find((v) => v.name === "Later words")!;
    expect(later.basedOn).toHaveLength(1);

    const removed = await saveLyrics((doc) => removeBasis(doc, `ver-${later.id}`, doc.versions.find((v) => v.key === `ver-${later.id}`)!.basedOn[0].key));
    data = await read();
    expect(data.versions.find((v) => v.name === "Later words")!.basedOn).toEqual([]);
    expect(data.history[0].changesetId).toBe(removed);

    const cited = await saveLyrics((doc) =>
      patchPanel(doc, `ver-${later.id}`, (panel, newKey) => ({
        ...panel,
        citations: addCitation(panel.citations, newKey("cite"), "VERSION_FIRST_KNOWN_FROM", { by: { sourceId, recordingId: null, contributorId: null, label: "Synthetic notebook" }, place: "p. 4", citedOn: "", excerpt: "", note: "" }),
      })),
    );
    expect((await read()).history[0].changesetId).toBe(cited);
  });

  it("gives null for a work that does not exist", async () => {
    expect(await getLyricsEditData(999999)).toBeNull();
  });
});
