import { describe, expect, it } from "vitest";
import { buildActionEdits, type CompoundAction } from "@/lib/data/compound/actions";
import { renditionVariantForm } from "@/lib/data/lyrics/rendition-variant";
import { agentApplies as applies, agentUndoes as undoes, freshAgentDatabase } from "../support/agent-actions";
import { previewUndo } from "@/lib/data/changes/undo";
import { addSegment, addSet, addShow, entity, songWorkKind } from "../support/show-builder";

// HSA-374: turn a rendition into a variant, through the agent's `preview_action`
// (`rendition_to_variant`): one changeset, one undo. Invented data only: "Test Song".

const { db, agent, sourceId } = freshAgentDatabase();
const agentApplies = (action: CompoundAction) => applies(agent(), action);
const agentUndoes = (changesetId: number) => undoes(agent(), changesetId);

const setTypeId = async () => (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id;

/** "Test Song": a book version (verse 1, chorus, verse 2), a tune version, and one show row on 1981-03-14. */
async function testSong(options: { wordsVersion?: boolean } = {}) {
  const workId = (await db.work.create({ data: { id: await entity("WORK"), title: "Test Song", workKindId: await songWorkKind() } })).id;
  const book = (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "book words" } })).id;
  const tune = (await db.version.create({ data: { id: await entity("VERSION"), workId, name: "the tune", versionOf: "TUNE" } })).id;
  const passage = async (label: string, role: "VERSE" | "CHORUS") => (await db.passage.create({ data: { id: await entity("PASSAGE"), workId, label, role } })).id;
  const [verse1, chorus, verse2] = [await passage("verse 1", "VERSE"), await passage("chorus", "CHORUS"), await passage("verse 2", "VERSE")];
  for (const [index, passageId] of [verse1, chorus, verse2].entries()) {
    await db.versionPassage.create({ data: { id: await entity("VERSION_PASSAGE"), versionId: book, position: index + 1, passageId, wording: `line one of passage ${index + 1}` } });
  }
  const bandId = (await db.band.create({ data: { id: await entity("BAND"), name: "Test Band" } })).id;
  const person = (await db.person.create({ data: { id: await entity("PERSON"), key: "invented-taper", name: "Invented Taper" } })).id;
  const row = async (day: number) => {
    const setId = await addSet(await addShow({ slug: `1981-03-${day}`, year: 1981, month: 3, day, bandId }), await setTypeId());
    const segmentId = await addSegment(setId, "m", { workId });
    if (options.wordsVersion !== false) await db.segment.update({ where: { id: segmentId }, data: { wordsVersionId: book } });
    return segmentId;
  };
  return { workId, book, tune, verse1, chorus, verse2, person, segmentId: await row(14), row };
}

type Song = Awaited<ReturnType<typeof testSong>>;

/** A rendition of verse 2 on the row, with a citation of its first known from and one of the whole record, a note and a mention. */
async function richRendition(song: Song, segmentId = song.segmentId) {
  const id = (
    await db.rendition.create({
      data: { id: await entity("RENDITION"), segmentId, passageId: song.verse2, change: "CHANGED", description: "sings verse 2 another way", wording: "a new line for verse two", firstKnownFromId: song.person, originId: song.person, originCertainty: "PROBABLE" },
    })
  ).id;
  await db.entity.update({ where: { id }, data: { pageText: "Heard on the soundboard tape." } });
  await db.citation.create({ data: { entityId: id, aspect: "RENDITION_FIRST_KNOWN_FROM", sourceId: sourceId(), place: "p. 4" } });
  await db.citation.create({ data: { entityId: id, contributorId: song.person } });
  const note = await db.note.create({ data: { body: "Checked against a second tape." } });
  await db.noteAttachment.create({ data: { noteId: note.id, entityId: id } });
  const kind = await db.referenceKind.findFirstOrThrow({ orderBy: { id: "asc" } });
  await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: id, toId: song.person, referenceKindId: kind.id } });
  return id;
}

/** Everything the conversion can touch, without the version numbers and times that a save and an undo move on. */
async function snapshot() {
  const strip = <T extends object>(list: T[]) => list.map((row) => ({ ...row, rev: undefined, updatedAt: undefined }));
  return {
    segments: strip(await db.segment.findMany({ orderBy: { id: "asc" } })),
    variants: strip(await db.variant.findMany({ orderBy: { id: "asc" } })),
    variantPassages: strip(await db.variantPassage.findMany({ orderBy: { id: "asc" } })),
    ticks: strip(await db.segmentVariant.findMany({ orderBy: { id: "asc" } })),
    renditions: strip(await db.rendition.findMany({ orderBy: { id: "asc" } })),
    citations: strip(await db.citation.findMany({ orderBy: { id: "asc" } })),
    notes: strip(await db.note.findMany({ orderBy: { id: "asc" } })),
    attachments: (await db.noteAttachment.findMany({ orderBy: { noteId: "asc" } })).map(({ noteId, entityId }) => ({ noteId, entityId })),
    references: strip(await db.reference.findMany({ orderBy: { id: "asc" } })),
    entities: (await db.entity.findMany({ where: { kind: { in: ["RENDITION", "VARIANT", "VARIANT_PASSAGE", "SEGMENT_VARIANT"] } }, orderBy: { id: "asc" } })).map(({ id, kind, isPublic, pageText }) => ({ id, kind, isPublic, pageText })),
  };
}

const refused = (action: CompoundAction, words: string) => expect(buildActionEdits(action)).rejects.toMatchObject({ code: "invalid_input", message: expect.stringContaining(words) });

describe("rendition_to_variant", () => {
  it("makes the variant with the rendition's facts, ticks it, moves the citations, note and mention, and removes the rendition; Undo restores exactly", async () => {
    const song = await testSong();
    const renditionId = await richRendition(song);
    const before = await snapshot();

    const changesetId = await agentApplies({ action: "rendition_to_variant", renditionId, name: "Test change" });

    const variant = await db.variant.findFirstOrThrow({ where: { versionId: song.book }, include: { passages: true, segments: true, entity: true } });
    expect(variant).toMatchObject({ name: "Test change", description: "sings verse 2 another way", firstKnownFromId: song.person, firstKnownFromBandId: null, originId: song.person, originCertainty: "PROBABLE" });
    expect(variant.entity).toMatchObject({ pageText: "Heard on the soundboard tape.", isPublic: true });
    expect(variant.passages.map(({ passageId, change, wording }) => ({ passageId, change, wording }))).toEqual([{ passageId: song.verse2, change: "CHANGED", wording: "a new line for verse two" }]);
    expect(variant.segments.map((tick) => tick.segmentId)).toEqual([song.segmentId]);
    expect((await db.citation.findMany({ orderBy: { id: "asc" } })).map(({ entityId, aspect, place }) => ({ entityId, aspect, place }))).toEqual([
      { entityId: variant.id, aspect: "VARIANT_FIRST_KNOWN_FROM", place: "p. 4" },
      { entityId: variant.id, aspect: null, place: null },
    ]);
    expect((await db.noteAttachment.findMany()).map((a) => a.entityId)).toEqual([variant.id]);
    expect((await db.reference.findMany()).map((r) => r.fromId)).toEqual([variant.id]);
    expect(await db.rendition.count()).toBe(0);

    await agentUndoes(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("adds which time to the description: a variant changes the whole passage", async () => {
    const song = await testSong();
    // The row covers the chorus twice; the rendition names the second time.
    const entries: number[] = [];
    for (const [position, passageId] of [song.verse1, song.chorus, song.verse2, song.chorus].entries()) {
      entries.push((await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: song.segmentId, position: position + 1, passageId } })).id);
    }
    const renditionId = (await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: song.segmentId, passageId: song.chorus, portionEntryId: entries[3], description: "sings the chorus slower" } })).id;

    const form = await renditionVariantForm(renditionId);
    expect(form).toMatchObject({ description: "sings the chorus slower (the second time only)", time: 2, rowVersion: { id: song.book, name: "book words" } });
    await agentApplies({ action: "rendition_to_variant", renditionId, name: "Slow chorus" });
    const variant = await db.variant.findFirstOrThrow({ include: { passages: true } });
    expect(variant.description).toBe("sings the chorus slower (the second time only)");
    // A rendition with a passage and no "how" changes it.
    expect(variant.passages.map((p) => p.change)).toEqual(["CHANGED"]);
  });

  it("a row with no words version: refused without one; with one, the row takes it too, and Undo clears it again", async () => {
    const song = await testSong({ wordsVersion: false });
    const renditionId = (await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: song.segmentId, description: "adds a line" } })).id;
    await refused({ action: "rendition_to_variant", renditionId, name: "Test change" }, "The row names no words version.");
    await refused({ action: "rendition_to_variant", renditionId, name: "Test change", versionId: song.tune }, '"the tune" is a tune version.');
    expect((await renditionVariantForm(renditionId))?.versionChoices).toEqual([{ id: song.book, name: "book words" }]);
    const before = await snapshot();

    const changesetId = await agentApplies({ action: "rendition_to_variant", renditionId, name: "Test change", versionId: song.book });
    expect((await db.segment.findUniqueOrThrow({ where: { id: song.segmentId } })).wordsVersionId).toBe(song.book);
    const variant = await db.variant.findFirstOrThrow({ include: { passages: true, segments: true } });
    expect(variant).toMatchObject({ versionId: song.book, description: "adds a line", passages: [] });
    expect(variant.segments.map((t) => t.segmentId)).toEqual([song.segmentId]);

    await agentUndoes(changesetId);
    expect(await snapshot()).toEqual(before);
  });

  it("an older rendition with only parts that move uses the variant instead: the row ticks it and the rendition goes", async () => {
    const song = await testSong();
    const later = await richRendition(song);
    await agentApplies({ action: "rendition_to_variant", renditionId: later, name: "Test change" });
    const variant = await db.variant.findFirstOrThrow();

    // The older rendition names the passage and the same words, and has a citation, a note and a mention; no facts of its own to lose.
    const olderRow = await song.row(10);
    const older = (await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: olderRow, passageId: song.verse2, change: "CHANGED", wording: "a new line for verse two" } })).id;
    await db.citation.create({ data: { entityId: older, contributorId: song.person } });
    const note = await db.note.create({ data: { body: "Heard again." } });
    await db.noteAttachment.create({ data: { noteId: note.id, entityId: older } });
    const kind = await db.referenceKind.findFirstOrThrow({ orderBy: { id: "asc" } });
    await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: older, toId: song.person, referenceKindId: kind.id } });
    const form = await renditionVariantForm(older);
    expect(form?.instead).toEqual([{ id: variant.id, name: "Test change", versionId: song.book, refusal: null }]);
    await refused({ action: "rendition_to_variant", renditionId: older, name: "Another", existingVariantId: variant.id }, "not both");

    const changesetId = await agentApplies({ action: "rendition_to_variant", renditionId: older, existingVariantId: variant.id });
    expect(await db.variant.count()).toBe(1);
    expect((await db.segmentVariant.findMany({ orderBy: { segmentId: "asc" } })).map((t) => t.segmentId)).toEqual([song.segmentId, olderRow].sort((a, b) => a - b));
    expect(await db.rendition.count()).toBe(0);
    expect(await db.citation.count({ where: { entityId: variant.id } })).toBe(3);

    // The older rendition has no description (rule 30). An undo checks the rules, so it cannot bring that rendition back.
    const undo = await previewUndo(agent(), changesetId);
    expect(undo.token).toBeNull();
    expect(undo.warnings.join(" ")).toContain("has no description");
  });

  it("refuses an existing variant when the rendition has facts it would lose, and says so in the form; a new variant keeps them", async () => {
    const song = await testSong();
    const later = await richRendition(song);
    await agentApplies({ action: "rendition_to_variant", renditionId: later, name: "Test change" });
    const variant = await db.variant.findFirstOrThrow();
    const older = await richRendition(song, await song.row(10));
    await db.rendition.update({ where: { id: older }, data: { wording: "other words for verse two" } });

    const loses = ["its page text", "its description", "its first known from", "its origin", "its words as sung"].join(", ").replace(/, ([^,]*)$/, " and $1");
    await refused({ action: "rendition_to_variant", renditionId: older, existingVariantId: variant.id }, `would lose ${loses}`);
    await refused({ action: "rendition_to_variant", renditionId: older, existingVariantId: variant.id }, '"Make a new variant" keeps them');
    const form = await renditionVariantForm(older);
    expect(form?.instead[0].refusal).toContain(`would lose ${loses}`);
    // A new variant takes them all.
    await agentApplies({ action: "rendition_to_variant", renditionId: older, name: "Second change" });
    expect(await db.variant.count()).toBe(2);
  });

  it("lists the texts that link to the rendition as links that will break", async () => {
    const song = await testSong();
    const renditionId = await richRendition(song);
    await db.backlink.create({ data: { fromEntityId: song.workId, toEntityId: renditionId } });
    const form = await renditionVariantForm(renditionId);
    expect(form?.brokenLinks.items).toEqual([`the page text of work ${song.workId}`]);
  });

  it("refuses a variant of another version than the row's, a missing name and an unknown rendition", async () => {
    const song = await testSong();
    const renditionId = (await db.rendition.create({ data: { id: await entity("RENDITION"), segmentId: song.segmentId, description: "adds a line" } })).id;
    const elsewhere = (await db.version.create({ data: { id: await entity("VERSION"), workId: song.workId, name: "other words" } })).id;
    const foreign = (await db.variant.create({ data: { id: await entity("VARIANT"), versionId: elsewhere, name: "foreign change" } })).id;
    await refused({ action: "rendition_to_variant", renditionId, existingVariantId: foreign }, 'Variant "foreign change" is not a variant of "book words"');
    await refused({ action: "rendition_to_variant", renditionId, name: "  " }, "Give the variant a name.");
    await refused({ action: "rendition_to_variant", renditionId, name: "Test change", versionId: elsewhere }, 'The row\'s words version is "book words"');
    await expect(buildActionEdits({ action: "rendition_to_variant", renditionId: 999_999, name: "Test change" })).rejects.toMatchObject({ code: "not_found" });
  });
});
