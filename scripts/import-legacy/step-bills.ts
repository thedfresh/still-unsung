import type { Ctx } from "./context.ts";
import { bulk, newEntities, uniqueKey } from "./context.ts";
import { actKey, type BillAct, type BillRow } from "./name-fixes.ts";
import { billedGroupName, normalizeName, num, slugify, str, type Row } from "./rules.ts";

// Data-model items 82, 145a and 147: who else was on the bill moves out of the old billing text
// and notes into bill rows on the show. A festival edition gives its shows an event name and
// kind, and its lineup is the bill of its show. Runs after shows, bands and people exist.

export { actKey };

/** The comment part of an old private note, where "Comfort opened for…" usually sits. */
function sentences(text: string): string[] {
  return text.split(/(?<=[.;)])\s+|\n+/).map((s) => s.replace(/^[(\s]+|[)\s]+$/g, "").trim()).filter(Boolean);
}

/**
 * The bill the old text describes, in bill order, or null when it describes none. Reads the
 * billing field first, then the notes (some shows have the words only in the notes):
 * - "Opened for X [and Y]": X (and Y) headline, the show's act opens.
 * - "Performed between X sets": X headlines, the show's act plays the set break.
 * - "performed between X and Y's sets": X and Y headline around the show's act (set break).
 * - "X [and Y] opened": the show's act headlines, X (and Y) open.
 */
export function readBill(billing: string | null, notes: string | null): BillRow[] | null {
  const texts = [billing, ...sentences(notes ?? "")].filter((t): t is string => !!t);
  // The most precise wording wins wherever it sits: notes can say "between X and Y's sets" where
  // the billing field only says "Opened for Y".
  for (const text of texts) {
    const around = /performed between (.+?) and (.+?)['’]s sets/i.exec(text);
    if (around) {
      return [
        { act: actKey(around[1]), role: "HEADLINER" },
        { act: "show", role: "SET_BREAK" },
        { act: actKey(around[2]), role: "HEADLINER" },
      ];
    }
  }
  for (const text of texts) {
    const between = /performed between (?:sets for )?(.+?)(?: sets)?$/i.exec(text);
    if (between) return [{ act: actKey(between[1]), role: "HEADLINER" }, { act: "show", role: "SET_BREAK" }];
    const opened = /\bopened for (.+?)(?:\s+at the\s+".*")?(?:[.(]|$)/i.exec(text);
    if (opened) {
      const heads = opened[1].split(/\s+and\s+/i).map(actKey);
      return [...heads.map((act) => ({ act, role: "HEADLINER" as const })), { act: "show", role: "OPENER" }];
    }
  }
  // "X opened", "X and Y opened": the show's act headlines.
  for (const text of texts) {
    const opener = /([A-Z][\w.'’&]*(?:\s+(?:&|and|[A-Z][\w.'’&]*))*)\s+opened\b(?!\s+for)/.exec(text);
    if (opener) {
      const acts = opener[1].replace(/^Comments:\s*/, "").split(/\s+and\s+/).map(actKey);
      // "The show opened with…" names no act.
      if (acts.includes("show")) continue;
      return [{ act: "show", role: "HEADLINER" }, ...acts.map((act) => ({ act, role: "OPENER" as const }))];
    }
  }
  return null;
}

/** Finds or makes the band or person for an act. */
async function actRecord(ctx: Ctx, act: BillAct, made: Map<string, { band?: number; person?: number }>): Promise<{ band?: number; person?: number }> {
  const key = `${act.kind}:${normalizeName(act.name)}`;
  const known = made.get(key);
  if (known) return known;
  let found: { band?: number; person?: number };
  if (act.kind === "band") {
    const band = await ctx.db.band.findFirst({ where: { name: { equals: act.name, mode: "insensitive" } }, select: { id: true } });
    if (band) found = { band: band.id };
    else {
      const [id] = await newEntities(ctx.db, "BAND", [true]);
      await ctx.db.band.create({ data: { id, name: act.name, isHunterBand: false, legacyId: "name-fixes:bill" } });
      ctx.line("Bands made for bills (reviewed list)", `band ${id}: ${act.name}`);
      found = { band: id };
    }
  } else {
    const personId = ctx.personByName.get(normalizeName(act.name));
    if (personId !== undefined) found = { person: personId };
    else {
      const [id] = await newEntities(ctx.db, "PERSON", [true]);
      await ctx.db.person.create({ data: { id, name: act.name, key: uniqueKey(ctx, slugify(act.name)), legacyId: "name-fixes:bill" } });
      ctx.personByName.set(normalizeName(act.name), id);
      ctx.line("People made for bills (reviewed list)", `person ${id}: ${act.name}`);
      found = { person: id };
    }
  }
  made.set(key, found);
  return found;
}

/** The show's own band: its band in the old data, or Robert Hunter's. */
function ownBandOf(ctx: Ctx, row: Row, hunterBand: number | undefined): number | undefined {
  return ctx.bandByBand.get(num(row, "primary_band_id") ?? -1) ?? hunterBand;
}

/** The show's own act on its bill (item 82): its band, or Robert Hunter himself. */
function ownActOf(ctx: Ctx, ownBand: number | undefined): { band?: number; person?: number } {
  return ownBand !== undefined ? { band: ownBand } : { person: ctx.fixedPerson.hunter };
}

interface PendingBillRow {
  showId: number;
  band?: number;
  person?: number;
  role: BillRow["role"];
  position: number;
  certainty: "CONFIRMED" | "PROBABLE";
}

export async function importBills(ctx: Ctx): Promise<void> {
  const made = new Map<string, { band?: number; person?: number }>();
  const rows: PendingBillRow[] = [];
  const handled = new Set<number>();
  const hunterBand = (await ctx.db.band.findFirst({ where: { name: "Robert Hunter" }, select: { id: true } }))?.id;

  for (const [oldId, row] of ctx.eventRow) {
    const showId = ctx.showByEvent.get(oldId);
    if (showId === undefined) continue;
    const notes = [str(row, "public_notes"), str(row, "private_notes")].filter(Boolean).join("\n");
    const bill = ctx.settings.nameFixes.billOverrides.get(oldId) ?? readBill(str(row, "billing"), notes);
    if (!bill) continue;
    const unknown = bill.filter((r) => r.act !== "show" && !ctx.settings.nameFixes.billActs.has(r.act));
    if (unknown.length > 0) {
      ctx.line("Bills with an act not on the reviewed list (no bill made)", `events:${oldId}: ${unknown.map((r) => r.act).join(", ")}`);
      continue;
    }
    const ownBand = ownBandOf(ctx, row, hunterBand);
    // A set Hunter sat in on with the headliner itself (its notes can repeat "Opened for X" from
    // his own set that night) gets no bill.
    const heads = await Promise.all(bill.filter((r) => r.act !== "show").map((r) => actRecord(ctx, ctx.settings.nameFixes.billActs.get(r.act) as BillAct, made)));
    if (ownBand !== undefined && heads.some((h) => h.band === ownBand)) {
      ctx.line("Bills not made: the show's own band is on its bill (a sat-in set)", `events:${oldId}`);
      continue;
    }
    for (const [index, entry] of bill.entries()) {
      const act = entry.act === "show" ? ownActOf(ctx, ownBand) : await actRecord(ctx, ctx.settings.nameFixes.billActs.get(entry.act) as BillAct, made);
      rows.push({ showId, ...act, role: entry.role, position: index + 1, certainty: "CONFIRMED" });
    }
    handled.add(showId);
    ctx.line("Bills made from the billing text and notes", `events:${oldId}: ${bill.map((r) => `${r.act} ${r.role.toLowerCase()}`).join(", ")}`);
  }

  await importEditions(ctx, { rows, handled, made, hunterBand });

  await bulk(ctx, "BILL_ENTRY", rows, async (batch) => {
    await ctx.db.billEntry.createMany({
      data: batch.map(({ item, id }) => ({
        id,
        showId: item.showId,
        actBandId: item.band ?? null,
        actPersonId: item.person ?? null,
        role: item.role,
        position: item.position,
        certainty: item.certainty,
      })),
    });
  });

  // Billed-as names that only the notes give (from ads).
  for (const [oldId, billedAs] of ctx.settings.nameFixes.billedAs) {
    const showId = ctx.showByEvent.get(oldId);
    if (showId === undefined) continue;
    ctx.useFix("BILLED_AS", oldId);
    await ctx.db.show.update({ where: { id: showId }, data: { billedAs } });
    handled.add(showId);
    ctx.line("Billed-as names from the notes (reviewed list)", `events:${oldId}: ${billedAs}`);
  }

  // The bill list keeps only the shows this step did not settle.
  const list = ctx.proposals.get("01-bill");
  if (list) {
    const left = list.filter((r) => !handled.has(Number(r.showId)));
    list.splice(0, list.length, ...left);
  }
}

interface BillState {
  rows: PendingBillRow[];
  handled: Set<number>;
  made: Map<string, { band?: number; person?: number }>;
  hunterBand: number | undefined;
}

/**
 * Festival editions (reviewed list; item 147): each edition's name and kind go onto its shows. Its
 * lineup becomes the bill of its show, with the show's own act as a co-bill too (item 82). A bill
 * the billing text already made keeps its rows: the edition adds the acts it lacks, after them.
 * The lineup of an edition with several shows belongs to no one show, so no rows are made.
 */
async function importEditions(ctx: Ctx, state: BillState): Promise<void> {
  for (const [name, edition] of ctx.settings.nameFixes.festivalEditions) {
    const eventName = edition.name ?? billedGroupName(name);
    const shows = edition.events.flatMap((oldId) => {
      const showId = ctx.showByEvent.get(oldId);
      return showId === undefined ? [] : [{ oldId, showId }];
    });
    if (shows.length > 0) ctx.useFix("FESTIVAL_EDITIONS", name);
    const showIds = shows.map((show) => show.showId);
    const named = await ctx.db.show.findMany({ where: { id: { in: showIds }, eventName: { not: null } }, select: { id: true, eventName: true } });
    for (const show of named.filter((one) => one.eventName !== eventName)) {
      ctx.line("Event names replaced by the reviewed list", `show ${show.id}: "${show.eventName}" becomes "${eventName}"`);
    }
    await ctx.db.show.updateMany({ where: { id: { in: showIds } }, data: { eventName, eventKindId: ctx.list.eventKind.get(edition.kind) as number } });
    ctx.line("Festival editions (reviewed list)", `${name}: "${eventName}" (${edition.kind}) on ${shows.length} show(s)`);
    if (!edition.bill?.length) continue;
    if (shows.length !== 1) {
      ctx.line("Edition bills not placed: the edition has no show or several", `${name}: ${shows.length} show(s)`);
      continue;
    }
    const [{ oldId, showId }] = shows;
    const ownBand = ownBandOf(ctx, ctx.eventRow.get(oldId) ?? {}, state.hunterBand);
    const acts = [...(await Promise.all(edition.bill.map((key) => actRecord(ctx, ctx.settings.nameFixes.billActs.get(key) as BillAct, state.made)))), ownActOf(ctx, ownBand)];
    const fromText = state.rows.filter((row) => row.showId === showId).length;
    // An act is on a bill once: the text bill's rows and the rows added here are both checked.
    const has = (act: { band?: number; person?: number }) => state.rows.some((row) => row.showId === showId && row.band === act.band && row.person === act.person);
    let position = fromText;
    for (const act of acts) {
      if (has(act)) continue;
      position += 1;
      state.rows.push({ showId, ...act, role: "CO_BILL", position, certainty: edition.certainty ?? "CONFIRMED" });
    }
    if (fromText > 0) ctx.line("Edition bills added to a bill from the billing text", `events:${oldId}: ${name}`);
    state.handled.add(showId);
  }
}
