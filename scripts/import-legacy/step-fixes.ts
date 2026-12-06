import type { Ctx } from "./context.ts";
import { newEntities, writeReferences } from "./context.ts";
import { personForName } from "./step-works.ts";

/** A seeded source's ID by its list key. Stops the import when the reviewed list names no such source. */
function sourceOf(ctx: Ctx, key: string, where: string): number {
  const id = ctx.list.source.get(key);
  if (id === undefined) throw new Error(`${where}: "${key}" is not a seeded source`);
  return id;
}

/**
 * HSA-330: references from a segment to a song's work, an outside work or a suite, written as the
 * stage-talk references are. A target that has no work is listed, not made.
 */
async function importSegmentReferences(ctx: Ctx): Promise<void> {
  const wanted: Array<{ fromId: number; toId: number; kind: string; legacyId: string }> = [];
  // A reference the segment has already (same from, to and kind) is not written again.
  const kindNames = new Map([...ctx.list.referenceKind].map(([name, id]) => [id, name]));
  const fromIds = [...ctx.settings.nameFixes.segmentReferences.keys()].flatMap((id) => ctx.segmentByPerformance.get(id) ?? []);
  const have = new Set(
    (await ctx.db.reference.findMany({ where: { fromId: { in: fromIds } }, select: { fromId: true, toId: true, referenceKindId: true } }))
      .map((r) => `${r.fromId}:${r.toId}:${kindNames.get(r.referenceKindId)}`),
  );
  for (const [performanceId, references] of ctx.settings.nameFixes.segmentReferences) {
    const segmentId = ctx.segmentByPerformance.get(performanceId);
    if (segmentId === undefined) continue;
    for (const [index, reference] of references.entries()) {
      const legacyId = `performances:${performanceId}:reference:${index + 1}`;
      let target: string;
      let toId: number | undefined;
      if (reference.song !== undefined) {
        target = `songs:${reference.song}`;
        toId = ctx.workBySong.get(reference.song);
      } else if (reference.work !== undefined) {
        target = `outside-works:${reference.work}`;
        toId = ctx.workByOutsideKey.get(reference.work);
      } else {
        target = `suite:${reference.suite}`;
        toId = ctx.suiteWorkByTitle.get(reference.suite as string);
        if (toId === undefined) throw new Error(`SEGMENT_REFERENCES ${performanceId}: "${reference.suite}" is not a suite the import made`);
      }
      if (toId === undefined) {
        ctx.line("Segment references to works not migrated (reviewed list)", `${legacyId}: ${target}`);
        continue;
      }
      // The entry counts as used only when one of its references is applied or is already there.
      ctx.useFix("SEGMENT_REFERENCES", performanceId);
      const key = `${segmentId}:${toId}:${reference.kind}`;
      if (have.has(key)) {
        ctx.line("Segment references already there (reviewed list)", `${legacyId}: ${reference.kind} ${target}`);
        continue;
      }
      have.add(key);
      wanted.push({ fromId: segmentId, toId, kind: reference.kind, legacyId });
      ctx.line("Segment references (reviewed list)", `${legacyId}: ${reference.kind} ${target}`);
    }
  }
  await writeReferences(ctx, wanted);
}

// Segment fixes the user made from the review lists (reviewed list). Runs after segments exist.
export async function importSegmentFixes(ctx: Ctx): Promise<void> {
  for (const [performanceId, fix] of ctx.settings.nameFixes.segmentFixes) {
    const segmentId = ctx.segmentByPerformance.get(performanceId);
    if (segmentId === undefined) continue;
    ctx.useFix("SEGMENT_FIXES", performanceId);
    const legacyId = `performances:${performanceId}`;
    if (fix.hunterAbsent) {
      // An absent lineup entry for Hunter on the segment (item 84; item 125 for why it stays).
      const [id] = await newEntities(ctx.db, "LINEUP_ENTRY", [true]);
      await ctx.db.lineupEntry.create({ data: { id, segmentId, personId: ctx.fixedPerson.hunter, absent: true, legacyId: `${legacyId}:hunterAbsent` } });
      ctx.line("Segment fixes from the review lists (reviewed list)", `${legacyId}: Hunter absent`);
    }
    if (fix.playedCertainty) {
      await ctx.db.segment.update({ where: { id: segmentId }, data: { playedCertainty: fix.playedCertainty } });
      ctx.line("Segment fixes from the review lists (reviewed list)", `${legacyId}: played ${fix.playedCertainty}`);
    }
    if (fix.workCertainty) {
      await ctx.db.segment.update({ where: { id: segmentId }, data: { workCertainty: fix.workCertainty } });
      ctx.line("Segment fixes from the review lists (reviewed list)", `${legacyId}: work ${fix.workCertainty}`);
    }
    if (fix.delivery) {
      await ctx.db.segment.update({ where: { id: segmentId }, data: { delivery: fix.delivery } });
      ctx.line("Segment fixes from the review lists (reviewed list)", `${legacyId}: delivery ${fix.delivery}`);
    }
    // HSA-328: a private curator note on the segment.
    if (fix.privateNote !== undefined) {
      ctx.note(segmentId, fix.privateNote, false, `${legacyId}:privateNote`);
      ctx.line("Segment fixes from the review lists (reviewed list)", `${legacyId}: private note added`);
    }
    // HSA-328: a citation on the segment's "played" fact (item 126), to a seeded source.
    if (fix.playedCitation) {
      const sourceId = sourceOf(ctx, fix.playedCitation.source, `SEGMENT_FIXES ${performanceId}`);
      await ctx.db.citation.create({ data: { entityId: segmentId, aspect: "SEGMENT_PLAYED", sourceId, note: fix.playedCitation.note, legacyId: `${legacyId}:playedCitation` } });
      ctx.line("Segment fixes from the review lists (reviewed list)", `${legacyId}: played cited to ${fix.playedCitation.source}`);
    }
    // The row leaves every list it was on, except the one a refile names (added there if missing).
    const target = fix.refile ? ctx.proposals.get(fix.refile) : undefined;
    const alreadyThere = target?.some((r) => r.legacyId === legacyId) ?? false;
    for (const [name, rows] of ctx.proposals) {
      if (name === fix.refile) continue;
      const here = rows.filter((r) => r.legacyId === legacyId);
      if (here.length === 0) continue;
      rows.splice(0, rows.length, ...rows.filter((r) => r.legacyId !== legacyId));
      if (target && !alreadyThere) for (const row of here) target.push({ ...row, refiledFrom: name });
    }
  }
  await importSegmentReferences(ctx);
  // HSA-328: a citation on every credit of a work, to a seeded source (after the credits exist).
  for (const [songId, citation] of ctx.settings.nameFixes.creditCitations) {
    const workId = ctx.workBySong.get(songId);
    if (workId === undefined) continue;
    const credits = await ctx.db.credit.findMany({ where: { workId }, orderBy: { id: "asc" }, select: { id: true, legacyId: true } });
    // A work with no credits leaves the entry unused, so the report lists it.
    if (credits.length === 0) continue;
    ctx.useFix("CREDIT_CITATIONS", songId);
    const sourceId = sourceOf(ctx, citation.source, `CREDIT_CITATIONS ${songId}`);
    for (const credit of credits) {
      await ctx.db.citation.create({
        data: { entityId: credit.id, aspect: "WORK_CREDIT", sourceId, place: citation.place ?? null, note: citation.note ?? null, legacyId: `${credit.legacyId}:citation` },
      });
    }
    ctx.line("Credit citations (reviewed list)", `songs:${songId}: ${credits.length} credits cited to ${citation.source}`);
  }
  // Show certainties from list 15 (item 129): the doubt moves to the fact its note names.
  for (const [oldEvent, fix] of ctx.settings.nameFixes.showCertainty) {
    const showId = ctx.showByEvent.get(oldEvent);
    if (showId === undefined) continue;
    ctx.useFix("SHOW_CERTAINTY", oldEvent);
    const data = {
      ...(fix.status && { statusCertainty: fix.status }),
      ...(fix.date && { dateCertainty: fix.date }),
      ...(fix.place && { placeCertainty: fix.place }),
    };
    await ctx.db.show.update({ where: { id: showId }, data });
    const legacyId = `events:${oldEvent}`;
    const said = Object.entries(fix).map(([fact, level]) => `${fact} ${level}`).join(", ");
    ctx.line("Show certainties from the review lists (reviewed list)", `${legacyId}: ${said}`);
    const rows = ctx.proposals.get("15-old-uncertain-flags");
    if (rows) rows.splice(0, rows.length, ...rows.filter((r) => r.legacyId !== legacyId));
  }
  // Shows Hunter did not perform at: kept, with Hunter absent (item 125), and public, whatever the
  // old site said (item 127). The absent entry keeps the show out of every count, not its flag.
  // Its public note, credited to its source, comes from SHOW_FIXES like any other show's.
  for (const [oldEvent, why] of ctx.settings.nameFixes.showsWithoutHunter) {
    const showId = ctx.showByEvent.get(oldEvent);
    if (showId === undefined) continue;
    ctx.useFix("SHOWS_WITHOUT_HUNTER", oldEvent);
    const [id] = await newEntities(ctx.db, "LINEUP_ENTRY", [true]);
    await ctx.db.lineupEntry.create({ data: { id, showId, personId: ctx.fixedPerson.hunter, absent: true, legacyId: `events:${oldEvent}:hunterAbsent` } });
    await ctx.db.entity.update({ where: { id: showId }, data: { isPublic: true } });
    ctx.line("Shows without Hunter, listed and made public (reviewed list)", `events:${oldEvent}: ${why}`);
  }
  // Guests a source reports but the setlist does not confirm: a show-level lineup entry with its
  // certainty (item 129, HSA-211).
  for (const [oldEvent, guests] of ctx.settings.nameFixes.showGuests) {
    const showId = ctx.showByEvent.get(oldEvent);
    if (showId === undefined) continue;
    ctx.useFix("SHOW_GUESTS", oldEvent);
    const ids = await newEntities(ctx.db, "LINEUP_ENTRY", guests.map(() => true));
    for (const [index, guest] of guests.entries()) {
      const legacyId = `events:${oldEvent}:guest:${index + 1}`;
      const personId = await personForName(ctx, guest.name, legacyId);
      await ctx.db.lineupEntry.create({ data: { id: ids[index], showId, personId, certainty: guest.certainty, legacyId } });
    }
    ctx.line("Reported guests (reviewed list)", `events:${oldEvent}: ${guests.map((g) => `${g.name} (${g.certainty.toLowerCase()})`).join(", ")}`);
  }
  // Public notes on sets, such as a placeholder set Hunter did not play.
  for (const [oldSet, body] of ctx.settings.nameFixes.setNotes) {
    const setId = ctx.setBySet.get(oldSet);
    if (setId === undefined) continue;
    ctx.useFix("SET_NOTES", oldSet);
    ctx.note(setId, body, true, `name-fixes:set:${oldSet}`);
    ctx.line("Set notes (reviewed list)", `sets:${oldSet}: ${body}`);
  }
  // Rows the user settled with no data change leave their list.
  for (const [name, settled] of ctx.settings.nameFixes.reviewedRows) {
    const rows = ctx.proposals.get(name as Parameters<typeof ctx.proposals.get>[0]);
    if (!rows) continue;
    for (const [legacyId, why] of settled) {
      if (!rows.some((r) => r.legacyId === legacyId)) continue;
      ctx.useFix("REVIEWED_ROWS", `${name} ${legacyId}`);
      ctx.line("Review-list rows settled with no data change (reviewed list)", `${name} ${legacyId}: ${why}`);
    }
    rows.splice(0, rows.length, ...rows.filter((r) => !settled.has(String(r.legacyId))));
  }
}
