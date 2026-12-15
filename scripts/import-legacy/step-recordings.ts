import { bandGroup } from "../../src/lib/band-group.ts";
import { ARCHIVE_LINK_SYSTEM as ARCHIVE, ETREE_LINK_SYSTEM as ETREE } from "../../src/lib/recordings/archive-links.ts";
import { CREDIT, type RecordingsFile } from "../recordings/archive-items.ts";
import { planRecordings, timeOfDayOfLabel, type ShowForItems } from "../recordings/import-plan.ts";
import type { Ctx } from "./context.ts";
import { newEntities, uniqueKey } from "./context.ts";
import { normalizeName, slugify } from "./rules.ts";

// HSA-465 (data-model item 155): the recordings of the Live Music Archive items in the private data
// file (IMPORT_RECORDINGS_FILE). The plan is in `scripts/recordings/import-plan.ts`; this step loads
// the shows, finds the tapers and writes. Runs after the shows and the people exist.

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The shows an item can attach to. A show that did not take place takes no recording, and nor does
 * a show that a reviewed action merges away later in the run (its survivor takes the recording).
 */
async function loadShows(ctx: Ctx): Promise<ShowForItems[]> {
  const mergedAway = [...ctx.settings.nameFixes.reviewedActions.values()].flatMap((action) => {
    const loser = action.kind === "merge-show" ? ctx.showByEvent.get(action.loser) : undefined;
    return loser === undefined ? [] : [loser];
  });
  const rows = await ctx.db.show.findMany({
    where: { status: { in: ["TOOK_PLACE", "UNKNOWN"] }, dateYear: { not: null }, id: { notIn: mergedAway } },
    select: { id: true, legacyId: true, dateYear: true, dateMonth: true, dateDay: true, timeLabel: true, band: { select: { slug: true, isHunterBand: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    legacyId: row.legacyId,
    date: [row.dateYear, row.dateMonth, row.dateDay].filter((part): part is number => part !== null).map((part, i) => (i === 0 ? String(part) : pad(part))).join("-"),
    timeOfDay: timeOfDayOfLabel(row.timeLabel),
    dinosaurs: bandGroup(row.band) === "dinosaurs",
    guest: bandGroup(row.band) === "guest-appearances",
  }));
}

/** The person for a taper's name: an existing one by name, else a new one. Null for a name two people hold. */
async function taperOf(ctx: Ctx, name: string, made: string[]): Promise<number | null> {
  const norm = normalizeName(name);
  if (ctx.ambiguousNames.has(norm)) return null;
  const known = ctx.personByName.get(norm);
  if (known !== undefined) return known;
  const [id] = await newEntities(ctx.db, "PERSON", [true]);
  await ctx.db.person.create({ data: { id, name, key: uniqueKey(ctx, slugify(name)), legacyId: "recordings-file:taper" } });
  ctx.personByName.set(norm, id);
  made.push(`person ${id}: ${name}`);
  return id;
}

export async function importArchiveRecordings(ctx: Ctx, file: RecordingsFile | null | undefined): Promise<void> {
  const section = "Recordings from the archive items (IMPORT_RECORDINGS_FILE)";
  if (!file) {
    ctx.line(section, "IMPORT_RECORDINGS_FILE is not set: no recording is made");
    return;
  }
  const plan = planRecordings(file, await loadShows(ctx));
  const typeId = (name: string | null) => (name === null ? null : (ctx.list.recordingType.get(normalizeName(name)) ?? null));
  const ids = await newEntities(ctx.db, "RECORDING", plan.recordings.map(() => true));
  const taperMade: string[] = [];
  const taperLeft: string[] = [];
  const data = [];
  for (const [index, recording] of plan.recordings.entries()) {
    // One taper column: a recording with several named tapers keeps none, and the report lists it.
    let taperId: number | null = null;
    if (recording.tapers.length === 1) {
      taperId = await taperOf(ctx, recording.tapers[0], taperMade);
      if (taperId === null) taperLeft.push(`${recording.identifiers[0]}: two people hold the name "${recording.tapers[0]}"`);
    } else if (recording.tapers.length > 1) taperLeft.push(`${recording.identifiers[0]}: ${recording.tapers.length} tapers named`);
    data.push({ id: ids[index], showId: recording.showId, recordingTypeId: typeId(recording.type), taperId, source: recording.source, legacyId: `archive:${recording.identifiers[0]}` });
  }
  await ctx.db.recording.createMany({ data });

  const archiveId = ctx.list.linkSystem.get(ARCHIVE);
  const etreeId = ctx.list.linkSystem.get(ETREE);
  if (archiveId === undefined || etreeId === undefined) throw new Error(`The link systems "${ARCHIVE}" and "${ETREE}" are not in the list.`);
  const links = plan.recordings.flatMap((recording, index) => [
    ...recording.identifiers.map((identifier) => ({ entityId: ids[index], linkSystemId: archiveId, value: identifier, legacyId: `archive:${identifier}` })),
    ...recording.shnIds.map((shnId) => ({ entityId: ids[index], linkSystemId: etreeId, value: shnId, legacyId: `archive:${recording.identifiers[0]}:etree` })),
  ]);
  await ctx.db.externalId.createMany({ data: links });

  const byCollection = new Map<string, number>();
  for (const recording of plan.recordings) byCollection.set(recording.collection, (byCollection.get(recording.collection) ?? 0) + 1);
  const etreeLinks = links.filter((link) => link.linkSystemId === etreeId).length;
  ctx.line(section, `${plan.recordings.length} recordings made (${[...byCollection].map(([name, count]) => `${name} ${count}`).join(", ") || "none"})`);
  ctx.line(section, `${new Set(plan.recordings.map((r) => r.showId)).size} shows now have a recording`);
  ctx.line(section, `${links.length - etreeLinks} archive links and ${etreeLinks} etree links made`);
  ctx.line(section, `${plan.recordings.filter((r) => r.identifiers.length > 1).length} recordings hold a 16-bit and a 24-bit item as two links`);
  const showsPerItem = new Map<string, number>();
  for (const recording of plan.recordings) showsPerItem.set(recording.identifiers[0], (showsPerItem.get(recording.identifiers[0]) ?? 0) + 1);
  ctx.line(section, `${[...showsPerItem.values()].filter((count) => count > 1).length} items cover several shows of the night: one recording on each`);
  ctx.line(section, `${file.items.filter((item) => item.shows.length > 0).length} items name the shows they cover`);
  ctx.line(section, CREDIT);
  for (const line of taperMade) ctx.line("People made for tapers (recordings file)", line);
  for (const line of taperLeft) ctx.line("Recordings with no taper set (recordings file; check)", line);
  for (const item of plan.noShow) ctx.line("Archive items whose date matches no show (no recording made)", `${item.identifier} (${item.date})`);
  for (const { item, reason } of plan.unplaced) ctx.line("Archive items not placed on a date with several shows (no recording made)", `${item.identifier} (${item.date}): ${reason}`);
  for (const item of plan.nameDate) ctx.line("Archive items whose name gives another date (check)", `${item.identifier}: dated ${item.date}, the name says ${item.nameDate}`);
}
