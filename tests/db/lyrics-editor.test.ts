import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { addCitation } from "@/lib/citations/cite";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { getLyricsEditData } from "@/lib/data/lyrics/editor";
import { getPrisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { addBasis, addVersion, draftOfLyrics, passageKey, patchPanel, patchVersion, removeBasis, removeVersion, setDisplay, type LyricsDoc, type LyricsEditData } from "@/lib/lyrics/draft";
import { changeProblems, lyricsChanges, lyricsEdits } from "@/lib/lyrics/draft-changes";
import { addPassage, insertPlace, joinPlaces, movePlaceTo, passageDeleteRefusal, patchPassage, patchPlace, removePassage, removePlace, splitPlace } from "@/lib/lyrics/draft-places";
import { addNewPassageTo, addVariantPassage, declareVariant, patchVariant, patchVariantPassage, removeVariant, removeVariantPassage, variantDeleteRefusal, variantMoveLock } from "@/lib/lyrics/draft-variants";
import { relabelEdits } from "@/lib/data/compound/lyrics";
import { countedChanges, movedInDraft } from "@/lib/order/row-changes";
import { getShowEditData } from "@/lib/data/shows/edit";
import { draftVariantsOf, joinedChanges, withLyricsPart } from "@/lib/drafts/joined";
import { draftOfData, editsOf } from "@/lib/shows/draft";
import { buildChanges } from "@/lib/shows/draft-changes";
import { tickVariant } from "@/lib/shows/draft-lyrics";
import type { Tx } from "@/lib/data/changes/rows";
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

describe("the lyric page's \"Where it varied\" links (HSA-541)", () => {
  it("open a rendition on the song's own row on the song's page, and one on another song's row on its show", async () => {
    const passageId = (await db.entity.create({ data: { kind: "PASSAGE" } })).id;
    await db.passage.create({ data: { id: passageId, workId, label: "verse 1" } });
    // The seeded row is a play of Test Song; a second row in the same set is a medley that sings its verse.
    await db.segment.update({ where: { id: segmentId }, data: { workId } });
    const medley = (await db.entity.create({ data: { kind: "WORK" } })).id;
    await db.work.create({ data: { id: medley, title: "Invented Medley", workKindId: (await db.workKind.findFirstOrThrow()).id } });
    const { setId, showId } = await db.segment.findUniqueOrThrow({ where: { id: segmentId }, select: { setId: true, set: { select: { showId: true } } } }).then((row) => ({ setId: row.setId, showId: row.set.showId }));
    const other = (await db.entity.create({ data: { kind: "SEGMENT" } })).id;
    await db.segment.create({ data: { id: other, setId, sortKey: "b", workId: medley } });
    for (const [segment, description] of [[segmentId, "own row"], [other, "medley row"]] as const) {
      const id = (await db.entity.create({ data: { kind: "RENDITION" } })).id;
      await db.rendition.create({ data: { id, segmentId: segment, passageId, description } });
    }
    const hrefs = Object.fromEntries((await read()).renditions.map((rendition) => [rendition.description, rendition.href]));
    expect(hrefs["own row"]).toBe(`/admin/works/${workId}?play=${segmentId}`);
    expect(hrefs["medley row"]).toBe(`/admin/shows/${showId}?row=seg-${other}`);
  });
});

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
    expect(data.versions[0]).toMatchObject({ uses: { rows: 1, places: 1, variants: 1 }, carriedBy: [{ sourceId, label: "Synthetic notebook", place: "p. 3" }] });
    expect(data.variants).toEqual([expect.objectContaining({ versionId: version.id, name: "short ending", usedAt: [], usedAtWords: "used at no show" })]);
    expect(data.passages).toEqual([{ id: passageId, rev: 1, label: "verse 1", role: "", description: "", pageText: "", publicMark: true, uses: { rows: [], variants: [], credits: 0 } }]);
    expect(data.versions[0].places).toEqual([expect.objectContaining({ passageId, position: 1, wording: "line one of verse one", startsStanza: true })]);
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

describe("the lyric page's places and passages (HSA-370)", () => {
  /** A standard words version that sings three verses and the chorus between them, made through the page. */
  async function songWithPlaces(): Promise<LyricsEditData> {
    await saveLyrics((doc) => {
      let next = withVersion("Book words", {}, true)(doc);
      const key = next.versions.at(-1)!.key;
      const passages: string[] = [];
      for (const role of ["VERSE", "CHORUS", "VERSE", "VERSE"] as const) {
        const made = addPassage(next, role);
        next = made.doc;
        passages.push(made.key);
      }
      let after: string | null = null;
      for (const [i, passage] of [passages[0], passages[1], passages[2], passages[1], passages[3]].entries()) {
        const made = insertPlace(next, key, after, passage);
        next = patchPlace(made.doc, key, made.key, { wording: `line one of place ${i + 1}\nline two of place ${i + 1}` });
        after = made.key;
      }
      return next;
    });
    return read();
  }

  const labelsNow = async () => (await db.passage.findMany({ where: { workId }, orderBy: { id: "asc" }, select: { label: true } })).map((p) => p.label);
  const placesNow = async () => (await read()).versions[0].places.map((p) => `${(p.wording.split("\n")[0] ?? "").replace("line one of ", "")}`);

  it("makes passages and places in one save; a new passage takes the label its role and order give", async () => {
    const data = await songWithPlaces();
    expect(await labelsNow()).toEqual(["verse 1", "chorus", "verse 2", "verse 3"]);
    expect(data.versions[0].places.map((p) => p.position)).toEqual([1, 2, 3, 4, 5]);
    expect(data.passages.map((p) => p.label)).toEqual(["verse 1", "chorus", "verse 2", "verse 3"]);
    expect(lyricsChanges(draftOfLyrics(data), draftOfLyrics(data), { evidenceKinds: [], referenceKinds: [] })).toEqual([]);
  });

  it("reorders and removes places with the labels that follow; one Undo puts the order and the labels back", async () => {
    const data = await songWithPlaces();
    const [v1Place, , , , v3Place] = data.versions[0].places;
    const key = `ver-${data.versions[0].id}`;
    // Verse 3 moves to the top; verse 1's place goes, and so does verse 1's passage, which the standard version no longer sings
    // (save rule 34: it would keep the label "verse 1" that verse 3 now takes). The draft proposes the labels before the save.
    const moved = await saveLyrics((doc) => removePassage(removePlace(movePlaceTo(doc, key, `place-${v3Place.id}`, 0), key, `place-${v1Place.id}`), passageKey(v1Place.passageId)));
    expect(await placesNow()).toEqual(["place 5", "place 2", "place 3", "place 4"]);
    // Verse 3 is now sung first, so it is verse 1; the old verse 1 is deleted, so the labels stay unique.
    expect(await labelsNow()).toEqual(["chorus", "verse 2", "verse 1"]);
    expect((await read()).history[0].changesetId).toBe(moved);
    expect((await undoAsAdmin(admin, moved)).status).toBe("undone");
    expect(await placesNow()).toEqual(["place 1", "place 2", "place 3", "place 4", "place 5"]);
    expect(await labelsNow()).toEqual(["verse 1", "chorus", "verse 2", "verse 3"]);
  });

  it("saves a new passage order from one ↑ through the shared save: the save bar counts one change (HSA-540)", async () => {
    const data = await songWithPlaces();
    const key = `ver-${data.versions[0].id}`;
    const chorus = `place-${data.versions[0].places[1].id}`;
    const base = draftOfLyrics(data);
    // ↑ on the chorus: it moves from the second place to the first. The verses keep their order, so no label changes.
    const work = movePlaceTo(base, key, chorus, 0);
    const changes = lyricsChanges(base, work, { evidenceKinds: data.evidenceKinds, referenceKinds: data.referenceKinds });
    expect(countedChanges(changes, movedInDraft(base, work).keys()).count).toBe(1);
    await saveLyrics(() => work);
    expect(await placesNow()).toEqual(["place 2", "place 1", "place 3", "place 4", "place 5"]);
    expect(await labelsNow()).toEqual(["verse 1", "chorus", "verse 2", "verse 3"]);
  });

  it("the relabel builder renames by role and order, and Undo brings the old labels back", async () => {
    await songWithPlaces();
    // Labels set by hand, away from the order: the builder proposes the order's labels.
    await db.passage.updateMany({ where: { workId, label: "verse 3" }, data: { label: "verse 9" } });
    const edits = await relabelEdits(db as unknown as Tx, workId);
    expect(edits.map((e) => e.fields)).toEqual([{ label: "verse 3" }]);
    const result = await saveAdminChanges({ edits, evidence: { ownKnowledge: true } }, asUser(admin));
    if (result.status !== "saved") throw new Error("not saved");
    expect(await labelsNow()).toEqual(["verse 1", "chorus", "verse 2", "verse 3"]);
    expect((await undoAsAdmin(admin, result.changesetId)).status).toBe("undone");
    expect(await labelsNow()).toEqual(["verse 1", "chorus", "verse 2", "verse 9"]);
  });

  it("a passage that a row uses: the page lists the row by show date, band and song, linked, and the save refuses its delete", async () => {
    const data = await songWithPlaces();
    const chorus = data.passages.find((p) => p.label === "chorus")!;
    await db.segment.update({ where: { id: segmentId }, data: { workId } });
    await db.portionEntry.create({ data: { id: (await db.entity.create({ data: { kind: "PORTION_ENTRY" } })).id, segmentId, position: 1, passageId: chorus.id } });
    const now = await read();
    const rows = now.passages.find((p) => p.id === chorus.id)!.uses.rows;
    expect(rows).toHaveLength(1);
    // HSA-503: the link opens the row in the show's segment panel.
    expect(rows[0]).toMatchObject({ segmentId, through: "PortionEntry", line: expect.stringMatching(/ · Test Song$/), href: expect.stringMatching(new RegExp(`\\?row=seg-${segmentId}$`)) });
    const doc = draftOfLyrics(now);
    const refusal = passageDeleteRefusal(doc, doc.passages.find((p) => p.id === chorus.id)!, now.passages);
    expect(refusal).toBe('Passage "chorus" cannot be deleted. 1 row uses it:');
    await expect(saveAdminChanges({ edits: [{ op: "delete", type: "Passage", id: chorus.id, rev: chorus.rev, withParts: true }], evidence: { ownKnowledge: true } }, asUser(admin))).rejects.toMatchObject({
      message: expect.stringContaining(`${refusal}\n${rows[0].line}`),
    });
  });

  it("splits a place onto a new passage and joins two places; History lists the place and passage changes", async () => {
    const data = await songWithPlaces();
    const key = `ver-${data.versions[0].id}`;
    const [first, second] = data.versions[0].places;
    const split = await saveLyrics((doc) => splitPlace(doc, key, `place-${first.id}`, 1));
    let now = await read();
    expect(now.versions[0].places.map((p) => p.wording)).toEqual(["line one of place 1", "line two of place 1", ...data.versions[0].places.slice(1).map((p) => p.wording)]);
    expect(now.passages).toHaveLength(5);
    expect(now.history[0].changesetId).toBe(split);
    const joined = await saveLyrics((doc) => joinPlaces(doc, key, `place-${first.id}`, now.passages));
    now = await read();
    expect(now.versions[0].places[0].wording).toBe("line one of place 1\nline two of place 1");
    expect(now.versions[0].places[1].id).toBe(second.id);
    // The second part's passage went with the join: nothing else used it.
    expect(now.passages).toHaveLength(4);
    expect(now.history[0].changesetId).toBe(joined);
  });

  it("reads the page in a fixed number of queries, whatever the number of places and passages", async () => {
    const data = await songWithPlaces();
    const key = `ver-${data.versions[0].id}`;
    const addMore = () =>
      saveLyrics((doc) => {
        const made = addPassage(doc, "BRIDGE");
        let next = made.doc;
        for (let i = 0; i < 3; i += 1) next = insertPlace(next, key, null, made.key).doc;
        return next;
      });
    const countRead = async () => {
      counter.reset();
      await getLyricsEditData(workId, counter.client);
      return counter.count();
    };
    // The shared panel reader reads one more round of recent changes for each change of a record, up to
    // five (`CHANGES_SHOWN`). Each save here moves every stored place, so after five saves the count settles.
    for (let i = 0; i < 5; i += 1) await addMore();
    const settled = await countRead();
    await addMore();
    await addMore();
    expect(await countRead()).toBe(settled);
  });
});

describe("the lyric page's variants (HSA-371)", () => {
  /** "Book words" (the standard) sings verse 1 to verse 3; "Sung words" is another words version. Both made through the page. */
  async function songWithVersions() {
    await saveLyrics((doc) => {
      let next = withVersion("Sung words")(withVersion("Book words", {}, true)(doc));
      const key = next.versions.find((v) => v.name === "Book words")!.key;
      let after: string | null = null;
      for (let i = 1; i <= 3; i += 1) {
        const passage = addPassage(next, "VERSE");
        const made = insertPlace(passage.doc, key, after, passage.key);
        next = patchPlace(made.doc, key, made.key, { wording: `line one of verse ${i}` });
        after = made.key;
      }
      return next;
    });
    const data = await read();
    const [book, sung] = ["Book words", "Sung words"].map((name) => data.versions.find((v) => v.name === name)!);
    const passageOf = (label: string) => passageKey(data.passages.find((p) => p.label === label)!.id);
    return { book, sung, passageOf };
  }

  /** Declare "Test change" on the book version: verse 2 changed, verse 3 left out, and an added new passage. */
  const declared = (bookKey: string, passageOf: (label: string) => string) => (doc: LyricsDoc) => {
    const made = declareVariant(doc, bookKey);
    let next = patchVariant(made.doc, made.key, { name: "Test change", description: "sings verse 2 another way", origin: { id: personId, label: "Test Writer" }, originCertainty: "PROBABLE" });
    next = patchVariant(next, made.key, { firstKnownFrom: { kind: "person", id: personId, label: "Test Writer" } });
    const changed = addVariantPassage(next, made.key);
    next = patchVariantPassage(changed.doc, made.key, changed.key, { passageKey: passageOf("verse 2"), wording: "line one of verse 2, changed" });
    const left = addVariantPassage(next, made.key, "LEFT_OUT");
    next = patchVariantPassage(left.doc, made.key, left.key, { passageKey: passageOf("verse 3") });
    const added = addVariantPassage(next, made.key, "ADDED");
    next = addNewPassageTo(added.doc, made.key, added.key);
    next = patchPassage(next, next.passages.at(-1)!.key, { label: "spoken intro" });
    return patchVariantPassage(next, made.key, added.key, { wording: "line one of the spoken intro" });
  };

  it("declares, edits, moves and deletes a variant and its passages; each save shows again after a reload and can be undone", async () => {
    const { book, sung, passageOf } = await songWithVersions();
    const made = await saveLyrics(declared(`ver-${book.id}`, passageOf));
    let data = await read();
    expect(data.variants).toHaveLength(1);
    const variant = data.variants[0];
    expect(variant).toMatchObject({ versionId: book.id, name: "Test change", description: "sings verse 2 another way", firstKnownFrom: { kind: "person", id: personId }, origin: { id: personId }, originCertainty: "PROBABLE", usedAt: [], usedAtWords: "used at no show" });
    const labelOf = (id: number) => data.passages.find((p) => p.id === id)!.label;
    expect(variant.passages.map((line) => [labelOf(line.passageId), line.change, line.wording])).toEqual([
      ["verse 2", "CHANGED", "line one of verse 2, changed"],
      ["verse 3", "LEFT_OUT", ""],
      ["spoken intro", "ADDED", "line one of the spoken intro"],
    ]);
    // The reload is the draft's base again: no change.
    expect(lyricsChanges(draftOfLyrics(data), draftOfLyrics(data), { evidenceKinds: [], referenceKinds: [] })).toEqual([]);
    expect(data.history[0].changesetId).toBe(made);

    // A move, filed on the wrong version: one update, undone by History.
    const moved = await saveLyrics((doc) => patchVariant(doc, `var-${variant.id}`, { versionKey: `ver-${sung.id}` }));
    data = await read();
    expect(data.variants[0].versionId).toBe(sung.id);
    expect(data.history[0].changesetId).toBe(moved);
    expect((await undoAsAdmin(admin, moved)).status).toBe("undone");
    expect((await read()).variants[0].versionId).toBe(book.id);

    // A line taken off, and the variant deleted with its lines; Undo brings both back.
    await saveLyrics((doc) => removeVariantPassage(doc, `var-${variant.id}`, `vpas-${variant.passages[1].id}`));
    expect((await read()).variants[0].passages).toHaveLength(2);
    const deleted = await saveLyrics((doc) => removeVariant(doc, `var-${variant.id}`));
    expect(await db.variant.count()).toBe(0);
    expect(await db.variantPassage.count()).toBe(0);
    expect((await read()).history[0].changesetId).toBe(deleted);
    expect((await undoAsAdmin(admin, deleted)).status).toBe("undone");
    expect((await read()).variants[0].passages).toHaveLength(2);
  });

  it("two lines that take each other's passages save in steps as updates in place: each line keeps its citation and note (HSA-374)", async () => {
    const { book, passageOf } = await songWithVersions();
    await saveLyrics(declared(`ver-${book.id}`, passageOf));
    const variant = (await read()).variants[0];
    const [one, two] = variant.passages;
    const note = await db.note.create({ data: { body: "Checked against a tape." } });
    await db.noteAttachment.create({ data: { noteId: note.id, entityId: one.id } });
    await db.citation.create({ data: { entityId: one.id, contributorId: personId } });
    const [lineOne, lineTwo] = [`vpas-${one.id}`, `vpas-${two.id}`];
    const move = (key: string, passageId: number) => (doc: LyricsDoc) => patchVariantPassage(doc, `var-${variant.id}`, key, { passageKey: passageKey(passageId) });

    // In one save, the swap is a problem: no line is deleted.
    const base = draftOfLyrics(await read());
    const together = move(lineTwo, one.passageId)(move(lineOne, two.passageId)(base));
    expect(changeProblems(lyricsChanges(base, together, { evidenceKinds: [], referenceKinds: [] }))).not.toEqual([]);

    // In steps: line one to verse 1 (free), line two to line one's old passage, line one to line two's.
    const free = (await db.passage.findFirstOrThrow({ where: { workId, label: "verse 1" } })).id;
    await saveLyrics(move(lineOne, free));
    await saveLyrics(move(lineTwo, one.passageId));
    await saveLyrics(move(lineOne, two.passageId));
    const lines = await db.variantPassage.findMany({ where: { id: { in: [one.id, two.id] } }, orderBy: { id: "asc" } });
    expect(lines.map((line) => [line.id, line.passageId])).toEqual([
      [one.id, two.passageId],
      [two.id, one.passageId],
    ]);
    expect(await db.citation.count({ where: { entityId: one.id } })).toBe(1);
    expect(await db.noteAttachment.count({ where: { entityId: one.id } })).toBe(1);
  });

  it("a variant that a row ticks: Used at lists the row, its version is locked, and the save refuses its move and its delete with the row named", async () => {
    const { book, sung, passageOf } = await songWithVersions();
    await saveLyrics(declared(`ver-${book.id}`, passageOf));
    const variantId = (await db.variant.findFirstOrThrow()).id;
    await db.segment.update({ where: { id: segmentId }, data: { workId, wordsVersionId: book.id, delivery: "SUNG" } });
    await db.segmentVariant.create({ data: { id: (await db.entity.create({ data: { kind: "SEGMENT_VARIANT" } })).id, segmentId, variantId } });

    const data = await read();
    const [used] = data.variants[0].usedAt;
    expect(data.variants[0].usedAtWords).toBe("used at 1 show");
    expect(used).toMatchObject({ segmentId, line: expect.stringMatching(/^1978-05-23 · .*set 1, row 1$/), href: expect.stringMatching(new RegExp(`\\?row=seg-${segmentId}$`)) });
    const doc = draftOfLyrics(data);
    expect(variantMoveLock(doc.variants[0], data.variants)).toBe("It can move to another words version only while no row uses it. 1 row uses it.");
    const head = variantDeleteRefusal(doc.variants[0], data.variants);
    expect(head).toBe('Variant "Test change" cannot be deleted. 1 row ticks it:');

    const save = (next: LyricsDoc) => saveAdminChanges({ edits: lyricsEdits(lyricsChanges(doc, next, { evidenceKinds: [], referenceKinds: [] })), evidence: { ownKnowledge: true } }, asUser(admin));
    await expect(save(patchVariant(doc, `var-${variantId}`, { versionKey: `ver-${sung.id}` }))).rejects.toMatchObject({
      code: "invalid_input",
      message: expect.stringContaining(`Variant ${variantId} cannot move to another version: 1 row ticks it.\n${used.line}\nUntick it on those rows first.`),
    });
    await expect(save(removeVariant(doc, `var-${variantId}`))).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining(`${head}\n${used.line}\nUntick it on those rows first`) });
    expect(await db.variantPassage.count({ where: { variantId } })).toBe(3);
  });
});

describe("one draft for a show and the lyric page opened from its row (HSA-373)", () => {
  it("declares a variant on the lyric page and ticks it on the row: one changeset holds both, and both editors read them again", async () => {
    await saveLyrics(withVersion("Book words", {}, true));
    const bookId = (await read()).versions[0].id;
    await db.segment.update({ where: { id: segmentId }, data: { delivery: null, summary: null, workId, wordsVersionId: bookId } });
    const show = (await getShowEditData((await db.segment.findUniqueOrThrow({ where: { id: segmentId }, include: { set: true } })).set.showId))!;
    const lyrics = await read();

    // The lyric page, opened from the row, keeps its draft in the show's draft; the row then ticks the new variant.
    const base = draftOfData(show);
    const lyricBase = draftOfLyrics(lyrics);
    const made = declareVariant(lyricBase, `ver-${bookId}`);
    const declared = withLyricsPart(base, workId, { title: lyrics.title, base: lyricBase, work: patchVariant(made.doc, made.key, { name: "Test change" }), evidenceKinds: lyrics.evidenceKinds });
    const [variant] = draftVariantsOf(declared, workId, bookId);
    const work = tickVariant(declared, `seg-${segmentId}`, { id: 0, label: variant.label }, true, variant.ref);
    const changes = joinedChanges(work, buildChanges(base, work, show.setTypes), show.referenceKinds);
    expect(changes.map((c) => c.title)).toEqual(["Lyrics of Test Song: Variant: Test change", "Variant used on \"Test Song\" (set 1): Test change"]);
    expect(changeProblems(changes)).toEqual([]);

    const result = await saveAdminChanges({ edits: editsOf(changes, new Set(changes.map((c) => c.key))), evidence: { ownKnowledge: true } }, asUser(admin));
    if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
    const items = await db.changesetItem.findMany({ where: { changesetId: result.changesetId }, orderBy: { position: "asc" }, select: { tableName: true, action: true } });
    expect(items.map((item) => `${item.action} ${item.tableName}`)).toEqual(["CREATE variants", "CREATE segment_variants"]);
    expect(await db.changeset.count({ where: { status: "APPLIED" } })).toBe(2);

    // Both show again after a reload, and the drafts read from them have no change.
    const stored = await db.variant.findFirstOrThrow({ where: { name: "Test change" } });
    expect((await read()).variants.map((v) => [v.id, v.versionId, v.usedAt.length])).toEqual([[stored.id, bookId, 1]]);
    const again = (await getShowEditData(show.id))!;
    expect(again.sets[0].segments[0].variantTicks.map((t) => t.variant)).toEqual([{ id: stored.id, label: "Test change" }]);
    expect(buildChanges(draftOfData(again), draftOfData(again), again.setTypes)).toEqual([]);
  });
});
