import type { Prisma } from "@/generated/prisma/client";
import type { Certainty, ShowStatus } from "@/generated/prisma/enums";
import { HINT_LISTS, bulk, newEntities, type Ctx } from "./context.ts";
import { DEFAULT_SHOW_TYPE, seededSetType, seededShowType } from "./lists.ts";
import { isMainSetType } from "../../src/lib/data/rules/set-rules.ts";
import { sortByName } from "../../src/lib/order/names.ts";
import {
  SETTLED_HINTS,
  assignShowTiming,
  bool,
  dateOf,
  displayDateMatches,
  incompleteReasonFor,
  isBilledName,
  isSeasonDate,
  matchedText,
  noteHints,
  normalizeName,
  num,
  splitTimeOfDay,
  str,
  takeContributorLines,
  type Row,
  type TimingResult,
} from "./rules.ts";

// Step 4, first half (plan section 4: Event, Set): shows and sets. Segments are in
// step-segments.ts.

const TEST_RULE = "test-show-2099-12-20";

function isTestEvent(row: Row): boolean {
  return num(row, "year") === 2099 && num(row, "month") === 12 && num(row, "day") === 20;
}

function certaintyOf(flag: boolean): Certainty {
  return flag ? "POSSIBLE" : "CONFIRMED";
}

/**
 * The date of an old event (item 22). A season ("Summer 1976") clears the month and the day and
 * keeps the written date. A time of day in the written date ("(Afternoon)") becomes a time label.
 */
function eventDate(ctx: Ctx, row: Row): { year: number | null; month: number | null; day: number | null; display: string | null; label: string | null } {
  const oldId = Number(row.id);
  const split = splitTimeOfDay(str(row, "display_date"));
  const label = ctx.settings.nameFixes.showLabels.get(oldId) ?? split.label;
  const season = isSeasonDate(split.display);
  const old = { year: num(row, "year"), month: season ? null : num(row, "month"), day: season ? null : num(row, "day") };
  // The reviewed list can fix the date parts; a part it leaves out keeps the old value. The old
  // written date stays only while the date is unchanged.
  const fix = ctx.settings.nameFixes.showFixes.get(oldId);
  const year = fix?.dateYear !== undefined ? fix.dateYear : old.year;
  const month = fix?.dateMonth !== undefined ? fix.dateMonth : old.month;
  const day = fix?.dateDay !== undefined ? fix.dateDay : old.day;
  const changed = year !== old.year || month !== old.month || day !== old.day;
  return { year, month, day, display: changed ? null : split.display, label };
}

/** One old event credit: who it names and what the old row said (items 119, 120). */
interface LegacyCredit {
  name: string;
  description?: string;
  publicNotes?: string;
  privateNotes?: string;
}

/** Drop the keys that hold nothing. A show with nothing to archive gets no `legacyData`. */
function compact(data: Record<string, unknown>): Record<string, unknown> | null {
  const entries = Object.entries(data).filter(([, value]) => value !== null && value !== undefined && !(Array.isArray(value) && value.length === 0));
  return entries.length === 0 ? null : Object.fromEntries(entries);
}

/** A raw-entry column as parsed JSON when it holds JSON (text or an object), else as the text. */
function jsonOrText(row: Row, key: string, notJson?: (key: string) => void): unknown {
  const value = row[key];
  if (value !== null && typeof value === "object" && !(value instanceof Date)) return value;
  const text = str(row, key);
  if (text === null) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    notJson?.(key);
    return text;
  }
}

interface ShowPlan {
  row: Row;
  status: ShowStatus;
  showTypeId: number;
  isInterview: boolean;
  /** The public note without its "Contributor:" lines, and the names those lines held. */
  publicNote: string | null;
  lineNames: string[];
  legacyData: Record<string, unknown> | null;
}

/** The old event credits, by old event id. Each one is tallied here: mapped to the show archive. */
async function readLegacyCredits(ctx: Ctx, shown: Set<number>): Promise<Map<number, LegacyCredit[]>> {
  const names = new Map((await ctx.read("contributors")).map((row) => [Number(row.id), str(row, "name")]));
  const out = new Map<number, LegacyCredit[]>();
  for (const row of await ctx.read("event_contributors")) {
    const eventId = Number(row.event_id);
    const name = names.get(num(row, "contributor_id") ?? -1);
    if (ctx.testEvents.has(eventId)) ctx.tally.drop("event_contributors", row.id, TEST_RULE);
    else if (!shown.has(eventId) || name === undefined || name === null) ctx.tally.notMapped("event_contributors", row.id, "its show or contributor was not migrated");
    else {
      const credit: LegacyCredit = { name };
      if (name.trim() !== "") ctx.contributorNames.add(name.trim());
      const description = str(row, "description");
      const publicNotes = str(row, "public_notes");
      const privateNotes = str(row, "private_notes");
      if (description) credit.description = description;
      if (publicNotes) credit.publicNotes = publicNotes;
      if (privateNotes) credit.privateNotes = privateNotes;
      out.set(eventId, [...(out.get(eventId) ?? []), credit]);
      ctx.tally.mapped("event_contributors", row.id);
    }
  }
  return out;
}

export async function importShows(ctx: Ctx): Promise<void> {
  const events = await ctx.read("events");
  const sets = await ctx.read("sets");
  const eventTypes = new Map((await ctx.read("event_types")).map((row) => [Number(row.id), str(row, "name") ?? ""]));
  const contentTypes = new Map((await ctx.read("content_types")).map((row) => [Number(row.id), str(row, "name") ?? ""]));

  for (const row of events) if (isTestEvent(row)) ctx.testEvents.add(Number(row.id));
  for (const id of ctx.testEvents) ctx.tally.drop("events", id, TEST_RULE);
  // Shows Hunter did not play (reviewed list). They join the dropped set, so nothing hangs off them.
  for (const row of events) {
    const id = Number(row.id);
    const why = ctx.settings.nameFixes.droppedEvents.get(id);
    if (!why || ctx.testEvents.has(id)) continue;
    ctx.testEvents.add(id);
    ctx.tally.drop("events", id, "hunter-did-not-play (reviewed list)");
    ctx.line("Shows not imported: Hunter did not play (reviewed list)", `events:${id}: ${why}`);
  }
  const kept = events.filter((row) => !ctx.testEvents.has(Number(row.id)));
  const credits = await readLegacyCredits(ctx, new Set(kept.map((row) => Number(row.id))));

  // A show with an uncertain set, in 1975, gets an uncertain date as well (user, 2026-11-24).
  const eventsWithUncertainSet = new Set(sets.filter((row) => bool(row, "is_uncertain")).map((row) => Number(row.event_id)));
  // Item 95 (amended): where shows tie on date and time, Hunter's own show goes before the act's.
  const otherActs = new Set((await ctx.db.band.findMany({ where: { isHunterBand: false }, select: { id: true } })).map((band) => band.id));
  const timing = assignShowTiming(
    kept.map((row) => {
      const date = eventDate(ctx, row);
      const bandId = ctx.bandByBand.get(num(row, "primary_band_id") ?? -1);
      return {
        id: Number(row.id),
        year: date.year,
        month: date.month,
        day: date.day,
        timing: str(row, "show_timing"),
        label: date.label,
        hunterBand: bandId === undefined || !otherActs.has(bandId),
        oldOrder: dateOf(row, "sort_date")?.getTime() ?? null,
      };
    }),
  );

  const plans: ShowPlan[] = kept.map((row) => {
    const oldId = Number(row.id);
    const eventType = eventTypes.get(num(row, "event_type_id") ?? -1) ?? "";
    // The reviewed list can correct the old content type (an interview that was a concert).
    const fixedType = ctx.settings.nameFixes.contentTypes.get(oldId);
    if (fixedType !== undefined) ctx.line("Content types corrected (reviewed list)", `events:${oldId}: ${fixedType}`);
    const contentType = fixedType ?? contentTypes.get(num(row, "content_type_id") ?? -1) ?? "";
    ctx.eventContentType.set(oldId, contentType);
    const errata = [eventType, contentType].some((name) => normalizeName(name) === "errata");
    const isInterview = [eventType, contentType].some((name) => normalizeName(name) === "interview");
    // Item 96 (2026-11-30): an interview show's type is Interview; being aired is not a type. The
    // reviewed list can set a show's type outright.
    const fixedShowType = ctx.settings.nameFixes.showTypes.get(oldId);
    if (fixedShowType !== undefined) ctx.line("Show types set by the reviewed list", `events:${oldId}: ${fixedShowType}`);
    const typeName =
      fixedShowType ??
      (isInterview ? "Interview" : eventType && normalizeName(eventType) !== "errata" ? (seededShowType(eventType) ?? eventType) : null);

    // HSA-173: a raw entry that is not valid JSON is kept as text, and listed.
    const notJson = (key: string) => {
      if (str(row, key)?.trim()) ctx.line("Raw entries kept as text: not valid JSON (show archive)", `events:${oldId}:${key}`);
    };
    // Items 119, 120: a "Contributor:" line in the public note is an old-site credit. It leaves
    // the note and goes to the archive of the show, as text. No citation, no contributor record.
    const lineNames: string[] = [];
    const publicNote = str(row, "public_notes");
    const taken = publicNote
      ? takeContributorLines(publicNote, (name) => {
          lineNames.push(name);
          if (name.trim() !== "") ctx.contributorNames.add(name.trim());
          return 1;
        })
      : null;
    return {
      row,
      // The reviewed list can set a show's status outright (HSA-297).
      status: ctx.settings.nameFixes.showFixes.get(oldId)?.status ?? (errata ? "SPURIOUS" : "TOOK_PLACE"),
      showTypeId: showTypeIdOf(ctx, typeName),
      isInterview,
      publicNote: taken ? taken.remaining : null,
      lineNames,
      // Item 120: the credits, the raw entries, the old private notes, the billing text and the
      // etree show ID. Not the old "verified" flag.
      legacyData: compact({
        contributors: credits.get(oldId),
        contributorLinesInPublicNotes: lineNames,
        rawData: jsonOrText(row, "raw_data", notJson),
        rawDataGdsets: jsonOrText(row, "raw_data_gdsets", notJson),
        privateNotes: str(row, "private_notes"),
        billing: str(row, "billing"),
        etreeShowId: str(row, "etree_show_id"),
      }),
    };
  });

  const ids = await bulk(
    ctx,
    "SHOW",
    plans,
    async (batch) => {
      await ctx.db.show.createMany({ data: batch.map(({ item, id }) => showData(ctx, item, id, timing, eventsWithUncertainSet)) });
    },
    (plan) => plan.row.is_public === undefined || bool(plan.row, "is_public"),
    (plan) => dateOf(plan.row, "created_at"),
  );
  plans.forEach((plan, index) => afterShow(ctx, plan, ids[index], timing.get(Number(plan.row.id))));
  await writeScheduledTimes(ctx, kept, ids, timing);
  reportOrderedDates(ctx, timing);
  await importSets(ctx, sets, kept);
  for (const plan of plans.filter((p) => p.isInterview)) {
    ctx.interviewShows.push({ oldId: Number(plan.row.id), displayDate: str(plan.row, "display_date"), showTypeId: plan.showTypeId });
  }
  await importFestivals(ctx);
  await importCreditsPage(ctx);
}

/**
 * HSA-297 (Q6, item 119): the names of all contributors from the archived credits, names only,
 * unique and sorted, as the one list in the body of the public guide page `credits`. The curator
 * edits the list afterwards. No public page reads `legacyData`.
 */
async function importCreditsPage(ctx: Ctx): Promise<void> {
  // One line per name, whatever its case: the first spelling met stays.
  const unique = new Map<string, string>();
  for (const name of ctx.contributorNames) if (!unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
  const names = sortByName([...unique.values()], (name) => name);
  if (names.length === 0) {
    ctx.line("Credits page", "no contributors in the archived credits: no page made");
    return;
  }
  const body = names.map((name) => `- ${name.replace(/[\\`*_[\]<>#]/g, "\\$&")}`).join("\n");
  const [id] = await newEntities(ctx.db, "GUIDE_PAGE", [true]);
  await ctx.db.guidePage.create({ data: { id, slug: "credits", title: "Credits and rights", body } });
  ctx.line("Credits page", `${names.length} contributor name(s) written to the guide page "credits"`);
}

/** Q5: every show has a type. A show with no old type (the spurious shows) is a public performance. */
function showTypeIdOf(ctx: Ctx, typeName: string | null): number {
  const name = typeName ?? DEFAULT_SHOW_TYPE;
  const id = ctx.list.showType.get(name);
  if (id === undefined) throw new Error(`Show type "${name}" is not in the list`);
  return id;
}

function showData(
  ctx: Ctx,
  plan: ShowPlan,
  id: number,
  timing: ReturnType<typeof assignShowTiming>,
  uncertainSetEvents: Set<number>,
) {
  const row = plan.row;
  const oldId = Number(row.id);
  const { year, month, day, display, label } = eventDate(ctx, row);
  const venue = ctx.placeByVenue.get(num(row, "venue_id") ?? -1);
  const billing = str(row, "billing");
  const slot = timing.get(oldId);
  const uncertain = bool(row, "is_uncertain");
  // HSA-173 (user, 2026-11-30): a season ("Summer 1976") is a possible date, not a confirmed one.
  // HSA-297: the old "uncertain" flag is about the date, not the status, for a show the reviewed
  // list's SHOW_CERTAINTY does not cover. The status stays confirmed.
  const covered = ctx.settings.nameFixes.showCertainty.has(oldId);
  const dateUncertain =
    bool(row, "date_uncertain") ||
    (uncertain && !covered) ||
    (uncertain && year === 1975 && uncertainSetEvents.has(oldId)) ||
    isSeasonDate(display);
  return {
    id,
    dateYear: year,
    dateMonth: month,
    dateDay: day,
    dateAsWritten: display && !displayDateMatches(display, year, month, day) ? display : null,
    dateCertainty: certaintyOf(dateUncertain),
    timeLabel: slot?.timeLabel ?? label,
    scheduledTimeCertainty: slot?.scheduledTimeCertainty ?? "CONFIRMED",
    orderOnDate: slot?.orderOnDate ?? null,
    placeId: venue?.placeId ?? null,
    placeNameId: venue?.nameId ?? null,
    placeCertainty: certaintyOf(bool(row, "venue_uncertain")),
    // Item 15: only a true billed name. "Opened for…" and "Performed between…" go to the bill list.
    billedAs: billing !== null && isBilledName(billing) ? billing : null,
    legacyData: (plan.legacyData ?? undefined) as Prisma.InputJsonObject | undefined,
    bandId: ctx.bandByBand.get(num(row, "primary_band_id") ?? -1) ?? null,
    showTypeId: plan.showTypeId,
    status: plan.status,
    statusCertainty: covered ? certaintyOf(uncertain) : certaintyOf(false),
    hunterParticipationCertainty: certaintyOf(bool(row, "hunter_participation_uncertain")),
    slug: str(row, "slug"),
    legacyId: `events:${oldId}`,
  };
}

function afterShow(ctx: Ctx, plan: ShowPlan, showId: number, slot: TimingResult | undefined): void {
  const row = plan.row;
  const oldId = Number(row.id);
  ctx.showByEvent.set(oldId, showId);
  ctx.eventRow.set(oldId, row);
  ctx.eventPublic.set(oldId, row.is_public === undefined || bool(row, "is_public"));
  ctx.eventBand.set(oldId, num(row, "primary_band_id"));
  ctx.tally.mapped("events", oldId);
  if (slot?.unpaired) ctx.line("Unpaired Early or Late shows", `events:${oldId}`);
  if (slot?.ambiguousTime) ctx.line("Show times that cannot be read (time left empty; label kept as written)", `events:${oldId}`);
  if (slot?.scheduledTime && slot.scheduledTimeCertainty === "CONFIRMED") ctx.line("Shows with a clock time", `events:${oldId} at ${slot.scheduledTime}: cite its source`);
  if (bool(row, "verified")) ctx.fieldDrop("events.verified: not migrated (items 29, 120)");
  if (plan.legacyData) ctx.fieldDrop("shows.legacyData: filled (credits, raw entries, old private notes, billing, etree show ID)");
  if (plan.lineNames.length > 0) ctx.line("Contributor lines moved from public notes to the show archive", `events:${oldId}: ${plan.lineNames.length} line(s)`);
  if (bool(row, "is_uncertain")) {
    const covered = ctx.settings.nameFixes.showCertainty.has(oldId);
    ctx.propose("15-old-uncertain-flags", { showId, legacyId: `events:${oldId}`, flag: "isUncertain", migratedTo: covered ? "statusCertainty POSSIBLE (the reviewed list may change it)" : "dateCertainty POSSIBLE" });
  }
  if (bool(row, "date_uncertain")) ctx.propose("15-old-uncertain-flags", { showId, legacyId: `events:${oldId}`, flag: "dateUncertain", migratedTo: "dateCertainty POSSIBLE" });
  if (bool(row, "venue_uncertain")) ctx.propose("15-old-uncertain-flags", { showId, legacyId: `events:${oldId}`, flag: "venueUncertain", migratedTo: "placeCertainty POSSIBLE" });
  if (bool(row, "hunter_participation_uncertain")) ctx.propose("15-old-uncertain-flags", { showId, legacyId: `events:${oldId}`, flag: "hunterParticipationUncertain", migratedTo: "hunterParticipationCertainty POSSIBLE" });
  if (plan.status === "SPURIOUS") ctx.line("Errata shows", `events:${oldId} became status SPURIOUS: check it`);
  const billing = str(row, "billing");
  if (billing) {
    const billed = isBilledName(billing);
    ctx.propose("01-bill", {
      showId,
      legacyId: `events:${oldId}`,
      proposal: billed ? "check the billing field" : "this billing text is not a billed name: it may name acts on the bill",
      source: "billing field",
      text: billing,
    });
    if (!billed) ctx.line("Billing text kept off billedAs (bill list only)", `events:${oldId}`);
  }

  const slug = str(row, "slug");
  if (slug) {
    ctx.addresses.push({ path: `/event/${slug}`, entityId: showId, slug });
    ctx.addresses.push({ path: `/shows/${slug}`, entityId: showId, slug });
  }

  // Notes. Items 119, 120: the contributor lines and the old private notes are in the show
  // archive, not in notes or citations. The rest of the public note stays a note.
  const remaining = plan.publicNote;
  ctx.note(showId, remaining, true, `events:${oldId}:publicNotes`);
  // HSA-297: a public note from the reviewed list's SHOW_FIXES.
  const fixNote = ctx.settings.nameFixes.showFixes.get(oldId)?.publicNote;
  if (fixNote) ctx.note(showId, fixNote, true, `name-fixes:show:${oldId}`);
  for (const [field, text] of [["publicNotes", remaining], ["privateNotes (in the show archive)", str(row, "private_notes")]] as const) {
    if (!text) continue;
    const base = { showId, legacyId: `events:${oldId}`, proposal: "check this note", source: field, text };
    for (const hint of noteHints(text).filter((h) => !SETTLED_HINTS.has(h))) ctx.propose(HINT_LISTS[hint], { ...base, matchedText: matchedText(text, hint) });
  }
}

/** Item 95 (amended): every date whose tied shows the import put in order, with the shows in that order. */
function reportOrderedDates(ctx: Ctx, timing: ReturnType<typeof assignShowTiming>): void {
  const dates = new Map<string, Array<[number, number]>>();
  for (const [oldId, slot] of timing) {
    if (slot.orderedOn !== null && slot.orderOnDate !== null) dates.set(slot.orderedOn, [...(dates.get(slot.orderedOn) ?? []), [slot.orderOnDate, oldId]]);
  }
  for (const [date, shows] of [...dates].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const order = shows.sort(([a], [b]) => a - b).map(([place, oldId]) => `${place}: events:${oldId}`);
    ctx.line("Dates with shows that tie on time, ordered by the import (Hunter's own show first, then the old site's order)", `${date}: ${order.join(", ")}`);
  }
}

async function writeScheduledTimes(
  ctx: Ctx,
  kept: Row[],
  ids: number[],
  timing: ReturnType<typeof assignShowTiming>,
): Promise<void> {
  // Prisma holds a Time as a JS Date and cannot write "24:00:00", so the times go in as text.
  for (const [index, row] of kept.entries()) {
    const time = timing.get(Number(row.id))?.scheduledTime;
    if (time) await ctx.db.$executeRaw`UPDATE shows SET "scheduledTime" = ${time}::time WHERE id = ${ids[index]}`;
  }
}

/**
 * HSA-297: the position of each set. Sets keep their old positions. When two sets of one show
 * share a position, the show's sets are numbered 1, 2, 3 in this order: old position, a main set
 * before any other type, the encore last, then old ID.
 */
export function setPositions(sets: Array<{ id: number; eventId: number; position: number; typeName: string }>): Map<number, number> {
  const out = new Map<number, number>(sets.map((set) => [set.id, set.position]));
  const byShow = new Map<number, typeof sets>();
  for (const set of sets) byShow.set(set.eventId, [...(byShow.get(set.eventId) ?? []), set]);
  const rank = (typeName: string) => (isMainSetType(typeName) ? 0 : normalizeName(typeName) === "encore" ? 2 : 1);
  for (const group of byShow.values()) {
    if (new Set(group.map((set) => set.position)).size === group.length) continue;
    const ordered = [...group].sort((a, b) => a.position - b.position || rank(a.typeName) - rank(b.typeName) || a.id - b.id);
    ordered.forEach((set, index) => out.set(set.id, index + 1));
  }
  return out;
}

async function importSets(ctx: Ctx, sets: Row[], events: Row[]): Promise<void> {
  const oldTypes = new Map((await ctx.read("set_types")).map((row) => [Number(row.id), str(row, "name") ?? ""]));
  const recordings = new Set((await ctx.read("recordings")).map((row) => num(row, "event_id")));
  const eventNotes = new Map(events.map((row) => [Number(row.id), [str(row, "public_notes"), str(row, "private_notes")].filter(Boolean).join("\n")]));
  // Item 97, HSA-193: a set typed "Partial Set", or one the reviewed list names, is incomplete.
  const incompleteReason = (row: Row): string | null => {
    const id = Number(row.id);
    const given = ctx.settings.nameFixes.incompleteSets.get(id);
    const partial = normalizeName(oldTypes.get(num(row, "set_type_id") ?? -1) ?? "") === "partial set";
    if (given === undefined && !partial) return null;
    if (typeof given === "string") return given;
    const notes = [eventNotes.get(Number(row.event_id)), str(row, "public_notes"), str(row, "private_notes")].filter(Boolean).join("\n");
    return incompleteReasonFor(notes, recordings.has(Number(row.event_id)));
  };
  const kept = sets.filter((row) => {
    const id = Number(row.id);
    if (ctx.testEvents.has(Number(row.event_id))) {
      ctx.testSets.add(id);
      ctx.tally.drop("sets", id, TEST_RULE);
      return false;
    }
    const dropWhy = ctx.settings.nameFixes.droppedSets.get(id);
    if (dropWhy) {
      ctx.tally.drop("sets", id, "hunter-did-not-play (reviewed list)");
      ctx.line("Sets not imported: Hunter did not play (reviewed list)", `sets:${id}: ${dropWhy}`);
      return false;
    }
    if (!ctx.showByEvent.has(Number(row.event_id))) {
      ctx.tally.notMapped("sets", id, "its event was not migrated");
      return false;
    }
    return true;
  });
  // Item 97(a): a show's only main set is "Set", never "Set 1" (which implies a second set).
  const isMainSet = (row: (typeof kept)[number]) => {
    const oldName = oldTypes.get(num(row, "set_type_id") ?? -1);
    return isMainSetType(oldName ? (seededSetType(oldName) ?? oldName) : "Set");
  };
  const mainSets = new Map<number, number>();
  for (const row of kept) if (isMainSet(row)) mainSets.set(Number(row.event_id), (mainSets.get(Number(row.event_id)) ?? 0) + 1);
  const typeNameOf = (item: (typeof kept)[number]): string => {
    // HSA-297: the reviewed list's type wins, so set ties are ordered by the type the set will have.
    const fixed = ctx.settings.nameFixes.setFixes.get(Number(item.id))?.setType;
    if (fixed !== undefined) return fixed;
    const oldName = oldTypes.get(num(item, "set_type_id") ?? -1);
    // Item 16: the sets of a Poetry Reading show are readings.
    const reading = normalizeName(ctx.eventContentType.get(Number(item.event_id)) ?? "") === "poetry reading";
    const lone = mainSets.get(Number(item.event_id)) === 1 && isMainSet(item);
    return reading ? "Reading" : lone ? "Set" : oldName ? (seededSetType(oldName) ?? oldName) : "Set";
  };
  const positions = setPositions(
    kept.map((item) => ({ id: Number(item.id), eventId: Number(item.event_id), position: num(item, "position") ?? 1, typeName: typeNameOf(item) })),
  );
  const ids = await bulk(
    ctx,
    "SET",
    kept,
    async (batch) => {
      await ctx.db.set.createMany({
        data: batch.map(({ item, id }) => {
          // HSA-297: the reviewed list can set a set's type by name.
          const fixedType = ctx.settings.nameFixes.setFixes.get(Number(item.id))?.setType;
          if (fixedType !== undefined && !ctx.list.setType.has(fixedType)) throw new Error(`SET_FIXES sets:${item.id}: set type "${fixedType}" is not in the list`);
          const typeName = fixedType ?? typeNameOf(item);
          return {
            id,
            showId: ctx.showByEvent.get(Number(item.event_id)) as number,
            position: positions.get(Number(item.id)) as number,
            setTypeId: (ctx.list.setType.get(typeName) ?? ctx.list.setType.get("Set")) as number,
            bandId: ctx.bandByBand.get(num(item, "band_id") ?? -1) ?? null,
            incompleteReasonId: (() => {
              const reason = incompleteReason(item);
              return reason === null ? null : (ctx.list.incompleteReason.get(reason) as number);
            })(),
            legacyId: `sets:${item.id}`,
          };
        }),
      });
    },
    () => true,
    (row) => dateOf(row, "created_at"),
  );
  kept.forEach((row, index) => {
    const oldId = Number(row.id);
    ctx.setBySet.set(oldId, ids[index]);
    ctx.tally.mapped("sets", oldId);
    // HSA-297: the reviewed list can drop a set's old note field, the whole field.
    const drop = ctx.settings.nameFixes.setFixes.get(oldId)?.dropNote;
    if (drop === "public" || drop === "both") ctx.line("Set notes dropped (reviewed list)", `sets:${oldId}:publicNotes`);
    else ctx.note(ids[index], str(row, "public_notes"), true, `sets:${oldId}:publicNotes`);
    if (drop === "private" || drop === "both") ctx.line("Set notes dropped (reviewed list)", `sets:${oldId}:privateNotes`);
    else ctx.note(ids[index], str(row, "private_notes"), false, `sets:${oldId}:privateNotes`);
    if (bool(row, "is_uncertain")) ctx.line("Sets with an old uncertain flag (not stored)", `sets:${oldId}`);
    const reason = incompleteReason(row);
    if (reason !== null) ctx.line("Incomplete setlists, with their reason (HSA-193, by rule)", `sets:${oldId}: ${reason}`);
  });
}

/**
 * Item 96, amended by decision 138 (user, 2026-11-30): an interview show gets one spoken segment.
 * It has no work: an interview segment is talk, as stage talk is; only a song played or performed
 * has a work. An interview work is kept for an interview with no show (print).
 */
export async function importInterviews(ctx: Ctx): Promise<void> {
  for (const plan of ctx.interviewShows) {
    const oldId = plan.oldId;
    const showId = ctx.showByEvent.get(oldId) as number;
    // Item 96: use the show's existing set. Make one only when the show has none.
    let set = await ctx.db.set.findFirst({ where: { showId }, orderBy: { position: "asc" }, select: { id: true } });
    if (!set) {
      const [newSetId] = await newEntities(ctx.db, "SET", [true]);
      set = await ctx.db.set.create({
        data: { id: newSetId, showId, position: 1, setTypeId: ctx.list.setType.get("Set") as number, legacyId: `events:${oldId}:interview` },
        select: { id: true },
      });
    }
    // The new segment goes last in the set: its key sorts after every key already there.
    const last = await ctx.db.segment.findFirst({ where: { setId: set.id }, orderBy: { sortKey: "desc" }, select: { sortKey: true } });
    const [segmentId] = await newEntities(ctx.db, "SEGMENT", [true]);
    await ctx.db.segment.create({
      data: { id: segmentId, setId: set.id, sortKey: last ? `${last.sortKey}V` : "a0", delivery: "SPOKEN", legacyId: `events:${oldId}:interview` },
    });
    ctx.line("Interview shows", `events:${oldId}: made spoken segment ${segmentId}`);
  }
}

/**
 * A festival context gives each show at that venue its event name and kind (item 147): festival,
 * unless the reviewed list gives another kind (a ceremony) or another name.
 */
async function importFestivals(ctx: Ctx): Promise<void> {
  for (const [venueOld, oldName] of ctx.festivalByVenue) {
    // HSA-191: the reviewed list can rename the event or give it another kind (a ceremony).
    const fix = ctx.settings.nameFixes.venueGroups.get(oldName);
    const name = fix?.name ?? oldName;
    const kindName = fix?.kind ?? "festival";
    const showIds: number[] = [];
    for (const [eventOld, row] of ctx.eventRow) {
      const showId = ctx.showByEvent.get(eventOld);
      if (showId !== undefined && num(row, "venue_id") === venueOld) showIds.push(showId);
    }
    await ctx.db.show.updateMany({ where: { id: { in: showIds } }, data: { eventName: name, eventKindId: ctx.list.eventKind.get(kindName) as number } });
    ctx.line("Event names from venue contexts", `venues:${venueOld}:context: "${name}" (${kindName}) on ${showIds.length} show(s)`);
  }
}
