import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { undoAsAdmin } from "@/lib/data/changes/undo";
import { buildActionEdits } from "@/lib/data/compound/actions";
import { deleteRecord, recordDeletePlan } from "@/lib/data/records/delete-record";
import { HUNTER_DELETE_WORDS, HUNTER_KEY } from "@/lib/people/hunter";
import { applyChanges, previewChanges } from "../support/agent-writes";
import { addSegment, addSet, addShow, entity } from "../support/show-builder";
import { agentRefused, asAdmin, blockedPlan, ctx, db, helpers, mentionKind, own, placesOf, richBand, richPerson, richPlace, richSource, richWork, roleId, setupRecordDelete, showWithRow, snapshot } from "../support/record-delete-fixtures";

// HSA-402: what blocks the delete of a work, person, band, place or source from its editor. A record
// that still points at it from outside blocks the delete, in the same words on both routes, each one
// named in plain words with a link. Robert Hunter's record never goes. Two-ended links and wikilinks
// do not block: the review names the other record. The round trip of each kind is in
// `record-delete.test.ts`. Invented data only.

beforeEach(setupRecordDelete);
afterAll(async () => {
  await db.$disconnect();
});

describe("what blocks a record's delete from its editor (HSA-402)", () => {
  it("a work that rows play cannot be deleted: the review names each row with a link, and both routes refuse in the same words", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const showId = await addShow({ slug: "1979-05-04", year: 1979, month: 5, day: 4 });
    const setId = await addSet(showId, (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id);
    const segment = await addSegment(setId, "m", { workId: id });
    // A mention on another record names the work's version: the walk would take it without a word.
    await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: h.person, toId: (await db.version.findFirstOrThrow({ where: { name: "Invented words" } })).id, referenceKindId: await mentionKind() } });
    const before = await snapshot();

    const plan = (await recordDeletePlan("Work", id))!;
    expect(plan.blocks).toEqual([
      { link: "Segment.workId", target: "it", count: 1, places: [{ name: "Invented Song, 1979-05-04", href: `/admin/shows/${showId}?row=seg-${segment}` }] },
      { link: "Reference.toId", target: 'version "Invented words"', count: 1, places: [{ name: 'person "Invented Helper"', href: `/admin/people/${h.person}` }] },
    ]);
    const words = 'The work "Invented Song" cannot be deleted: 1 row plays it (Invented Song, 1979-05-04); 1 mention on another record names version "Invented words" (person "Invented Helper"). Move them to another record or delete them first.';
    expect(plan.refusal).toBe(words);
    expect(await deleteRecord({ type: "Work", id, rev: plan.rev, evidence: own }, asAdmin)).toEqual({ status: "blocked", messages: [words] });
    await agentRefused("Work", id, words);
    expect(await snapshot()).toEqual(before);
  });

  it("a person, band, place or source that another record points at is refused, named by where that record is", async () => {
    const h = await helpers();
    const person = await richPerson(h);
    await db.citation.create({ data: { entityId: h.work, sourceId: h.book, contributorId: person } });
    expect((await recordDeletePlan("Person", person))!.refusal).toBe('The person "Invented Player" cannot be deleted: 1 citation was given by it (work "Invented Helper Song"). Move them to another record or delete them first.');

    const band = await richBand(h);
    const place = await richPlace(h);
    const showId = await addShow({ slug: "1980-01-02", year: 1980, month: 1, day: 2 });
    await db.show.update({ where: { id: showId }, data: { bandId: band, placeId: place } });
    const child = await entity("PLACE");
    await db.place.create({ data: { id: child, parentId: place } });
    expect((await recordDeletePlan("Band", band))!.refusal).toMatch(/^The band "Invented Band" cannot be deleted: 1 show was played by it \(/);
    const placePlan = (await recordDeletePlan("Place", place))!;
    expect(placePlan.blocks.map((g) => [g.link, g.count])).toEqual([
      ["Show.placeId", 1],
      ["Place.parentId", 1],
    ]);
    await agentRefused("Place", place, placePlan.refusal!);

    const source = await richSource(h);
    await db.citation.create({ data: { entityId: h.work, sourceId: source } });
    const sourcePlan = (await recordDeletePlan("Source", source))!;
    expect(sourcePlan.refusal).toBe('The source "Invented Tape List" cannot be deleted: 1 citation cites it (work "Invented Helper Song"). Move them to another record or delete them first.');
    expect(await deleteRecord({ type: "Source", id: source, rev: sourcePlan.rev, evidence: own }, asAdmin)).toEqual({ status: "blocked", messages: [sourcePlan.refusal] });
  });

  it("a person that credits, singers, member entries, vocal entries, tapes, versions and variants point at is refused, each named by where it is, with a link", async () => {
    const h = await helpers();
    const person = await richPerson(h);
    const { showId, segment } = await showWithRow(h, { year: 1979, month: 5, day: 4 });
    const otherBand = await entity("BAND");
    await db.band.create({ data: { id: otherBand, name: "Invented Other Band" } });
    await db.credit.create({ data: { id: await entity("CREDIT"), workId: h.work, personId: person, roleId: await roleId(), kind: "AS_CREDITED" } });
    await db.workSinger.create({ data: { id: await entity("WORK_SINGER"), workId: h.work, personId: person } });
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), personId: person, segmentId: segment } });
    await db.lineupEntry.create({ data: { id: await entity("LINEUP_ENTRY"), personId: person, bandId: otherBand } });
    await db.vocalEntry.create({ data: { id: await entity("VOCAL_ENTRY"), segmentId: segment, personId: person } });
    await db.recording.create({ data: { id: await entity("RECORDING"), showId, taperId: person } });
    // A version of the helper work: a credit of it, a first known from, and a variant that comes from the person.
    const version = await entity("VERSION");
    await db.version.create({ data: { id: version, workId: h.work, name: "Invented helper words", firstKnownFromId: person } });
    await db.credit.create({ data: { id: await entity("CREDIT"), versionId: version, personId: person, roleId: await roleId(), kind: "ATTRIBUTED" } });
    const variant = await entity("VARIANT");
    await db.variant.create({ data: { id: variant, versionId: version, name: "Invented helper variant", originId: person } });
    // A mention that a passage of the helper work makes.
    const passage = await entity("PASSAGE");
    await db.passage.create({ data: { id: passage, workId: h.work, label: "verse 9", role: "VERSE" } });
    await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: passage, toId: person, referenceKindId: await mentionKind() } });

    const plan = await blockedPlan("Person", person);
    expect(plan.blocks.map((g) => `${g.link}:${g.count}`).sort()).toEqual(
      ["Credit.personId:2", "LineupEntry.personId:2", "Recording.taperId:1", "Reference.toId:1", "Variant.originId:1", "Version.firstKnownFromId:1", "VocalEntry.personId:1", "WorkSinger.personId:1"].sort(),
    );
    const places = placesOf(plan);
    const work = { name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` };
    const lyrics = `/admin/works/${h.work}/lyrics`;
    // A credit reads by its work or its version; a usual singer by its work.
    expect(places["Credit.personId"]).toEqual([work, { name: 'version "Invented helper words"', href: lyrics }]);
    expect(places["WorkSinger.personId"]).toEqual([work]);
    // A member entry reads through its row and show, or its band; a vocal entry through its row.
    expect(places["LineupEntry.personId"].map((p) => p.href)).toEqual([`/admin/shows/${showId}`, `/admin/bands/${otherBand}`]);
    expect(places["VocalEntry.personId"][0].href).toBe(`/admin/shows/${showId}`);
    expect(places["Recording.taperId"][0].href).toBe(`/admin/shows/${showId}`);
    // A version, a variant and a passage link to the lyric page of their work.
    expect(places["Version.firstKnownFromId"]).toEqual([{ name: 'version "Invented helper words"', href: lyrics }]);
    expect(places["Variant.originId"]).toEqual([{ name: 'variant "Invented helper variant"', href: lyrics }]);
    expect(places["Reference.toId"]).toEqual([{ name: 'passage "verse 9"', href: lyrics }]);
    await agentRefused("Person", person, plan.refusal!);
  });

  it("a work that rows take its words or tune from, a row covers a passage of, or ticks a variant of, is refused, each row linked to its show", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const passage = (await db.passage.findFirstOrThrow({ where: { workId: id } })).id;
    const variant = (await db.variant.findFirstOrThrow({ where: { version: { workId: id } } })).id;
    const date = { year: 1979, month: 5, day: 4 };
    const first = await showWithRow(h, date, "a");
    const second = await addSegment(first.setId, "b", { workId: h.work });
    const third = await addSegment(first.setId, "c", { workId: h.work });
    const fourth = await addSegment(first.setId, "d", { workId: h.work });
    const fifth = await addSegment(first.setId, "e", { workId: h.work });
    await db.segment.update({ where: { id: first.segment }, data: { wordsFromWorkId: id } });
    await db.segment.update({ where: { id: second }, data: { tuneFromWorkId: id } });
    await db.portionEntry.create({ data: { id: await entity("PORTION_ENTRY"), segmentId: third, position: 1, passageId: passage } });
    await db.segmentVariant.create({ data: { id: await entity("SEGMENT_VARIANT"), segmentId: fourth, variantId: variant } });
    await db.segment.update({ where: { id: fifth }, data: { wordsVersionId: (await db.version.findFirstOrThrow({ where: { workId: id, name: "Invented words" } })).id } });

    const plan = await blockedPlan("Work", id);
    expect(plan.blocks.map((g) => `${g.link}:${g.target}`).sort()).toEqual(
      [
        "Segment.wordsFromWorkId:it",
        "Segment.tuneFromWorkId:it",
        'PortionEntry.passageId:passage "verse 1"',
        'SegmentVariant.variantId:variant "Invented variant"',
        'Segment.wordsVersionId:version "Invented words"',
      ].sort(),
    );
    for (const group of plan.blocks) expect(group.places[0].href, group.link).toMatch(new RegExp(`^/admin/shows/${first.showId}\\?row=seg-\\d+$`));
    await agentRefused("Work", id, plan.refusal!);
  });

  it("a band that a set or a bill row points at is refused, and a place that a show's name or a work's place written points at", async () => {
    const h = await helpers();
    const band = await richBand(h);
    const { showId, setId } = await showWithRow(h, { year: 1979, month: 5, day: 4 });
    await db.set.update({ where: { id: setId }, data: { bandId: band } });
    await db.billEntry.create({ data: { id: await entity("BILL_ENTRY"), showId, actBandId: band, role: "OPENER", position: 1 } });
    const bandPlan = await blockedPlan("Band", band);
    expect(placesOf(bandPlan)["Set.bandId"]).toEqual([{ name: "1979-05-04, set 1", href: `/admin/shows/${showId}#set-${setId}` }]);
    expect(placesOf(bandPlan)["BillEntry.actBandId"][0].href).toBe(`/admin/shows/${showId}`);

    const place = await richPlace(h);
    const hall = (await db.placeName.findFirstOrThrow({ where: { placeId: place, position: 1 } })).id;
    // A show that uses the place's name and holds no place of its own, and a work written at the place.
    const named = await addShow({ slug: "invented-named", year: 1980, month: 2, day: 3 });
    await db.show.update({ where: { id: named }, data: { placeNameId: hall } });
    await db.work.update({ where: { id: h.work }, data: { placeWrittenId: place } });
    const placePlan = await blockedPlan("Place", place);
    expect(placePlan.blocks.map((g) => `${g.link}:${g.target}`).sort()).toEqual(['Show.placeNameId:place name "Invented Hall"', "Work.placeWrittenId:it"].sort());
    expect(placesOf(placePlan)["Work.placeWrittenId"]).toEqual([{ name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` }]);
    expect(placesOf(placePlan)["Show.placeNameId"][0].href).toBe(`/admin/shows/${named}`);
  });

  it("a source that a version takes its words from is refused, the version linked to its lyric page", async () => {
    const h = await helpers();
    const source = await richSource(h);
    const version = await entity("VERSION");
    await db.version.create({ data: { id: version, workId: h.work, name: "Invented book words", wordsSourceId: source } });
    const plan = await blockedPlan("Source", source);
    expect(placesOf(plan)["Version.wordsSourceId"]).toEqual([{ name: 'version "Invented book words"', href: `/admin/works/${h.work}/lyrics` }]);
    await agentRefused("Source", source, plan.refusal!);
  });

  it("a source that a citation names as its via (item 201) is refused, on both routes, with the citation's record linked", async () => {
    const h = await helpers();
    const source = await richSource(h);
    await db.citation.create({ data: { entityId: h.work, sourceId: h.book, viaSourceId: source } });
    const plan = await blockedPlan("Source", source);
    expect(plan.refusal).toBe('The source "Invented Tape List" cannot be deleted: 1 citation names it as the source that led to its source (work "Invented Helper Song"). Move them to another record or delete them first.');
    expect(placesOf(plan)["Citation.viaSourceId"]).toEqual([{ name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` }]);
    await agentRefused("Source", source, plan.refusal!);
  });

  it("a person or a source that a saved change names as its evidence cannot be deleted: the words say so and suggest a merge", async () => {
    const h = await helpers();
    const person = await richPerson(h);
    const source = await richSource(h);
    const base = { userId: ctx.agentId, path: "MCP" as const, status: "APPLIED" as const, summary: "Invented change" };
    const byPerson = await db.changeset.create({ data: { ...base, contributorId: person } });
    const bySource = await db.changeset.create({ data: { ...base, sourceId: source } });
    const personPlan = await blockedPlan("Person", person);
    expect(personPlan.refusal).toBe(`The person "Invented Player" cannot be deleted: 1 saved change has it as its evidence (change ${byPerson.id}). The change history names it, so it cannot be deleted. Merge it into another record instead.`);
    expect(personPlan.blocks[0].places).toEqual([{ name: `change ${byPerson.id}`, href: `/admin/changes?change=${byPerson.id}` }]);
    const sourcePlan = await blockedPlan("Source", source);
    expect(sourcePlan.refusal).toContain("The change history names it, so it cannot be deleted. Merge it into another record instead.");
    expect(sourcePlan.blocks[0].places[0].name).toBe(`change ${bySource.id}`);
    await agentRefused("Person", person, personPlan.refusal!);
  });

  it("a link between two records, and a wikilink, do not block: the review names the other record, the delete goes and the Undo restores both", async () => {
    const h = await helpers();
    const id = await richWork(h);
    // A version of the helper work is based on a version of this work.
    const basis = (await db.version.findFirstOrThrow({ where: { workId: id, name: "Invented words" } })).id;
    const other = await entity("VERSION");
    await db.version.create({ data: { id: other, workId: h.work, name: "Invented helper words" } });
    await db.versionBasis.create({ data: { id: await entity("VERSION_BASIS"), versionId: other, basedOnId: basis } });
    const before = await snapshot();
    const plan = (await recordDeletePlan("Work", id))!;
    expect(plan.refusal).toBeNull();
    const lyrics = `/admin/works/${h.work}/lyrics`;
    expect(plan.losses.links).toEqual([
      { other: { name: 'work "Invented Helper Song"', href: `/admin/works/${h.work}` }, tail: 'loses its part work "Invented Song"' },
      { other: { name: 'source "Invented Book"', href: `/admin/sources/${h.book}` }, tail: 'loses its link to work "Invented Song"' },
      { other: { name: 'version "Invented helper words"', href: lyrics }, tail: 'loses its basis version "Invented words"' },
    ]);
    expect(plan.losses.wikilinks).toEqual({ notes: 1, pages: 0, places: [{ name: 'note on work "Invented Helper Song"', href: `/admin/works/${h.work}` }] });
    const result = await deleteRecord({ type: "Work", id, rev: plan.rev, evidence: own }, asAdmin);
    if (result.status !== "saved") throw new Error(`not saved: ${JSON.stringify(result)}`);
    expect((await undoAsAdmin(ctx.admin, result.changesetId)).status).toBe("undone");
    expect(await snapshot()).toEqual(before);
  });

  it("the same call may delete the record that mentions the work, or the mention itself, and the delete goes", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const version = (await db.version.findFirstOrThrow({ where: { workId: id, name: "Invented words" } })).id;
    const person = await richPerson(h);
    const mention = await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: person, toId: version, referenceKindId: await mentionKind() } });
    const refused = 'The work "Invented Song" cannot be deleted: 1 mention on another record names version "Invented words" (person "Invented Player"). Move them to another record or delete them first.';
    await agentRefused("Work", id, refused);
    // The mention's own record is deleted in the same call: nothing stays to lose it.
    const withPerson = [...(await buildActionEdits({ action: "delete_with_parts", type: "Person", id: person })), ...(await buildActionEdits({ action: "delete_with_parts", type: "Work", id }))];
    await previewChanges(ctx.agentId, { evidence: own, edits: withPerson });
    // The mention is deleted in the same call, and its record stays.
    const withMention = [{ op: "delete", type: "Reference", id: mention.id, rev: mention.rev }, ...(await buildActionEdits({ action: "delete_with_parts", type: "Work", id }))];
    expect((await applyChanges(ctx.agentId, (await previewChanges(ctx.agentId, { evidence: own, edits: withMention })).token as string)).ok).toBe(true);
    expect(await db.work.count({ where: { id } })).toBe(0);
    expect(await db.person.count({ where: { id: person } })).toBe(1);
  });

  it("an update in the same call ends the block only if it moves the pointer off the record", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const { segment } = await showWithRow(h, { year: 1979, month: 5, day: 4 });
    await db.segment.update({ where: { id: segment }, data: { workId: id } });
    const rev = (await db.segment.findUniqueOrThrow({ where: { id: segment } })).rev;
    const deleteWork = await buildActionEdits({ action: "delete_with_parts", type: "Work", id });
    // The update does not touch the work: the row still plays it, so the delete is refused.
    await expect(previewChanges(ctx.agentId, { evidence: own, edits: [{ op: "update", type: "Segment", id: segment, rev, fields: { summary: "Invented talk" } }, ...deleteWork] })).rejects.toMatchObject({
      code: "invalid_input",
      message: expect.stringContaining("1 row plays it"),
    });
    // The update points the row at another work that this call deletes too: it still plays a deleted work.
    await expect(previewChanges(ctx.agentId, { evidence: own, edits: [{ op: "update", type: "Segment", id: segment, rev, fields: { workId: id } }, ...deleteWork] })).rejects.toMatchObject({ code: "invalid_input" });
    // The update moves the row to the helper work: the delete goes.
    const moved = await previewChanges(ctx.agentId, { evidence: own, edits: [{ op: "update", type: "Segment", id: segment, rev, fields: { workId: h.work } }, ...deleteWork] });
    expect((await applyChanges(ctx.agentId, moved.token as string)).ok).toBe(true);
  });

  it("the agent may move the rows first and delete the work in the same call", async () => {
    const h = await helpers();
    const id = await richWork(h);
    const showId = await addShow({ slug: "1979-05-04", year: 1979, month: 5, day: 4 });
    const setId = await addSet(showId, (await db.setType.findUniqueOrThrow({ where: { name: "Set" } })).id);
    const segment = await addSegment(setId, "m", { workId: id });
    const rev = (await db.segment.findUniqueOrThrow({ where: { id: segment } })).rev;
    const edits = [{ op: "update", type: "Segment", id: segment, rev, fields: { workId: h.work } }, ...(await buildActionEdits({ action: "delete_with_parts", type: "Work", id }))];
    const preview = await previewChanges(ctx.agentId, { evidence: own, edits });
    expect((await applyChanges(ctx.agentId, preview.token as string)).ok).toBe(true);
    expect(await db.work.count({ where: { id } })).toBe(0);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segment } })).workId).toBe(h.work);
  });

  it("Robert Hunter's person record can never be deleted, with its parts or without, on any route", async () => {
    const h = await helpers();
    const hunter = await richPerson(h, HUNTER_KEY);
    const before = await snapshot();
    const plan = (await recordDeletePlan("Person", hunter))!;
    expect(plan).toMatchObject({ refusal: HUNTER_DELETE_WORDS, goes: [], blocks: [] });
    expect(await deleteRecord({ type: "Person", id: hunter, rev: plan.rev, evidence: own }, asAdmin)).toEqual({ status: "blocked", messages: [HUNTER_DELETE_WORDS] });
    await agentRefused("Person", hunter, HUNTER_DELETE_WORDS);
    // A plain delete, with the parts removed by hand first, is refused by the save itself.
    await expect(previewChanges(ctx.agentId, { evidence: own, edits: [{ op: "delete", type: "Person", id: hunter, rev: plan.rev }] })).rejects.toMatchObject({ message: expect.stringContaining(HUNTER_DELETE_WORDS) });
    expect(await snapshot()).toEqual(before);
  });

  it("a citation or a mention on a row with no name of its own blocks, and the row reads through its owner with a link", async () => {
    const h = await helpers();
    const source = await richSource(h);
    const credit = await entity("CREDIT");
    await db.credit.create({ data: { id: credit, workId: h.work, personId: h.person, roleId: await roleId(), kind: "AS_CREDITED" } });
    // A citation of the source, given on a credit; and a mention made on that credit.
    await db.citation.create({ data: { entityId: credit, sourceId: source } });
    const plan = await blockedPlan("Source", source);
    expect(placesOf(plan)["Citation.sourceId"]).toEqual([{ name: 'Credit of work "Invented Helper Song"', href: `/admin/works/${h.work}` }]);
    await agentRefused("Source", source, plan.refusal!);

    const person = await richPerson(h);
    await db.reference.create({ data: { id: await entity("REFERENCE"), fromId: credit, toId: person, referenceKindId: await mentionKind() } });
    const personPlan = await blockedPlan("Person", person);
    expect(placesOf(personPlan)["Reference.toId"]).toEqual([{ name: 'Credit of work "Invented Helper Song"', href: `/admin/works/${h.work}` }]);
  });

  it("a citation on a mention blocks a source delete, and the mention reads \"mention on work …\" with the link of the work", async () => {
    const h = await helpers();
    const source = await richSource(h);
    const mention = await entity("REFERENCE");
    await db.reference.create({ data: { id: mention, fromId: h.work, toId: h.person, referenceKindId: await mentionKind() } });
    await db.citation.create({ data: { entityId: mention, sourceId: source } });
    const plan = await blockedPlan("Source", source);
    expect(placesOf(plan)["Citation.sourceId"]).toEqual([{ name: 'mention on work "Invented Helper Song"', href: `/admin/works/${h.work}` }]);
    await agentRefused("Source", source, plan.refusal!);
  });
});
