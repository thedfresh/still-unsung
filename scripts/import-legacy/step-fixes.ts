import type { Ctx } from "./context.ts";
import { newEntities } from "./context.ts";
import { personForName } from "./step-works.ts";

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
  // Shows Hunter did not perform at: kept, with Hunter absent (item 125). Public or private stays
  // as on the old site until the user decides.
  for (const [oldEvent, why] of ctx.settings.nameFixes.showsWithoutHunter) {
    const showId = ctx.showByEvent.get(oldEvent);
    if (showId === undefined) continue;
    ctx.useFix("SHOWS_WITHOUT_HUNTER", oldEvent);
    const [id] = await newEntities(ctx.db, "LINEUP_ENTRY", [true]);
    await ctx.db.lineupEntry.create({ data: { id, showId, personId: ctx.fixedPerson.hunter, absent: true, legacyId: `events:${oldEvent}:hunterAbsent` } });
    ctx.line("Shows without Hunter, listed (reviewed list)", `events:${oldEvent}: ${why}`);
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
