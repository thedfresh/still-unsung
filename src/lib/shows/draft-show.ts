import { publicDate } from "@/lib/data/wording/dates";
import { orderOnDateProblem } from "@/lib/dates/validity";
import { dateTextOf, parseDateText, parsePartialDate, type DateSpan } from "@/lib/partial-date";
import { isNewRecord, NEW_RECORD_ID, newBandChangeKey, newRecordChangeKey, newRecordEdits, placeNameValue, recordValue, type NewRecordKind } from "@/lib/records/new-records";
import { panelValues } from "@/lib/records/panel-edits";
import type { Change, DraftDoc, DraftShow } from "./draft";
import { diffLines, pageDiff, word } from "./draft-words";
import { textOrNull, type ShowDraft } from "./edit-edits";

/**
 * The show's own facts in the draft (S8): the one date box and its preview, how sure the date
 * is, the time, the order on the date, place, band, show type, status, the public mark and how
 * sure Hunter's part is, and the page text. Whether Hunter performed is his show-level absent lineup entry
 * (`setAbsent` of draft-lineup.ts), so the lineup section and this part never disagree. Pure
 * functions: no database, no React.
 */

const NO_SPAN: DateSpan = { start: { year: null, month: null, day: null }, end: null };

/** The scheduled time typed in the box, as the save takes it ("20:30"), or null for none. */
export function parseClock(text: string): { ok: true; time: string | null } | { ok: false; error: string } {
  const value = text.trim();
  if (value === "") return { ok: true, time: null };
  if (/^24:00$/.test(value)) return { ok: false, error: "The save cannot store 24:00 yet. Leave the time empty and give the label Midnight." };
  const found = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!found || Number(found[1]) > 23 || Number(found[2]) > 59) return { ok: false, error: "Type the time as 20:30 (24-hour clock), or leave it empty." };
  return { ok: true, time: `${found[1].padStart(2, "0")}:${found[2]}` };
}

/** The order on the date: a whole number from 1, or null for none. */
function parseOrder(text: string): { ok: true; order: number | null } | { ok: false; error: string } {
  const value = text.trim();
  if (value === "") return { ok: true, order: null };
  // The save holds the same check (rule 26): one function decides for both.
  const problem = orderOnDateProblem(/^\d+$/.test(value) ? Number(value) : NaN);
  return problem === null ? { ok: true, order: Number(value) } : { ok: false, error: problem };
}

/** How the date box will read on the show's page (`publicDate`), or what is wrong with it. */
export function datePreview(fields: ShowDraft): { text: string } | { error: string } {
  const parsed = parseDateText(fields.date);
  if (!parsed.ok) return { error: parsed.error };
  const { start, end } = parsed.span;
  return {
    text: publicDate({
      dateYear: start.year,
      dateMonth: start.month,
      dateDay: start.day,
      dateEndYear: end?.year ?? null,
      dateEndMonth: end?.month ?? null,
      dateEndDay: end?.day ?? null,
      dateAsWritten: textOrNull(fields.dateAsWritten),
      dateCertainty: fields.dateCertainty,
    }).text,
  };
}

const spanFields = (span: DateSpan): Record<string, unknown> => ({
  dateYear: span.start.year,
  dateMonth: span.start.month,
  dateDay: span.start.day,
  dateEndYear: span.end?.year ?? null,
  dateEndMonth: span.end?.month ?? null,
  dateEndDay: span.end?.day ?? null,
});

/** The six date parts the date box writes. */
const DATE_FIELDS = Object.keys(spanFields(NO_SPAN));

/** The values the save writes for the show, from text that has been read. */
function valuesOf(f: ShowDraft, span: DateSpan, time: string | null, order: number | null): Record<string, unknown> {
  return {
    ...spanFields(span),
    dateAsWritten: textOrNull(f.dateAsWritten),
    dateCertainty: f.dateCertainty,
    timeLabel: textOrNull(f.timeLabel),
    scheduledTime: time,
    scheduledTimeCertainty: f.scheduledTimeCertainty,
    orderOnDate: order,
    placeId: recordValue("place", f.placeId),
    placeNameId: f.placeId === null ? null : placeNameValue(f.placeNameId),
    placeCertainty: f.placeCertainty,
    billedAs: textOrNull(f.billedAs),
    eventName: textOrNull(f.eventName),
    eventKindId: f.eventKindId,
    bandId: recordValue("band", f.bandId),
    showTypeId: f.showTypeId,
    status: f.status,
    statusCertainty: f.statusCertainty,
    // The public mark and the page text, named as the shared panel names them.
    ...panelValues(f),
    hunterParticipationCertainty: f.hunterCertainty,
  };
}

/** The stored values, read leniently: the base came from the database, so it is valid. */
/** The stored date as the box reads it; one the box cannot read counts as no date, on both sides. */
function storedSpan(f: ShowDraft) {
  const date = parseDateText(f.date);
  return date.ok ? date : ({ ok: true, span: NO_SPAN } as const);
}

/** The stored order on the date, read the same way. */
function storedOrder(f: ShowDraft) {
  const order = parseOrder(f.orderOnDate);
  return order.ok ? order : ({ ok: true, order: null } as const);
}

function storedValues(f: ShowDraft): Record<string, unknown> {
  return valuesOf(f, storedSpan(f).span, textOrNull(f.scheduledTime), storedOrder(f).order);
}

/** The review lines of the show: one for each field whose words differ. */
function showLines(b: DraftShow, w: DraftShow) {
  const [bf, wf] = [b.fields, w.fields];
  const dateWords = (f: ShowDraft) => {
    const parsed = parseDateText(f.date);
    return parsed.ok ? textOrNull(dateTextOf(parsed.span)) : textOrNull(f.date);
  };
  const placeName = (s: DraftShow) => s.placeNames.find((n) => n.id === s.fields.placeNameId)?.label ?? null;
  return diffLines([
    ["Date", dateWords(bf), dateWords(wf)],
    ["Date as written", textOrNull(bf.dateAsWritten), textOrNull(wf.dateAsWritten)],
    ["How sure of the date", word(bf.dateCertainty), word(wf.dateCertainty)],
    ["Time label", textOrNull(bf.timeLabel), textOrNull(wf.timeLabel)],
    ["Scheduled time", textOrNull(bf.scheduledTime), textOrNull(wf.scheduledTime)],
    ["How sure of the time", word(bf.scheduledTimeCertainty), word(wf.scheduledTimeCertainty)],
    ["Order on the date", textOrNull(bf.orderOnDate), textOrNull(wf.orderOnDate)],
    ["Place", bf.placeId === null ? null : b.placeLabel, wf.placeId === null ? null : w.placeLabel],
    ["Place name", placeName(b), placeName(w)],
    ["How sure of the place", word(bf.placeCertainty), word(wf.placeCertainty)],
    ["Billed as", textOrNull(bf.billedAs), textOrNull(wf.billedAs)],
    ["Event", textOrNull(bf.eventName), textOrNull(wf.eventName)],
    ["Event kind", bf.eventKindId === null ? null : b.eventKindLabel, wf.eventKindId === null ? null : w.eventKindLabel],
    ["Band", bf.bandId === null ? null : b.bandLabel, wf.bandId === null ? null : w.bandLabel],
    ["Show type", b.showTypeLabel, w.showTypeLabel],
    ["Status", word(bf.status), word(wf.status)],
    ["How sure of the status", word(bf.statusCertainty), word(wf.statusCertainty)],
    ["How sure of Hunter's part", word(bf.hunterCertainty), word(wf.hunterCertainty)],
    ...pageDiff(bf, wf),
  ]);
}

/**
 * The show's own fields: one update with the fields that differ from the stored show. Setting a
 * value and setting it back is no change, and neither is the same date typed another way.
 */
export function showChange(base: DraftDoc, work: DraftDoc): Change | null {
  const [b, w] = [base.show, work.show];
  const change: Change = { key: "show", kind: "changed", title: "The show", lines: showLines(b, w), edits: [], needs: [] };
  const old = storedValues(b.fields);
  // A box left as stored is read as stored, so a stored value the box cannot write back (an MCP
  // save may store one) is no change and no error while it stays as it is.
  const date = w.fields.date.trim() === b.fields.date.trim() ? storedSpan(b.fields) : parseDateText(w.fields.date);
  const order = w.fields.orderOnDate.trim() === b.fields.orderOnDate.trim() ? storedOrder(b.fields) : parseOrder(w.fields.orderOnDate);
  // A stored time the box cannot write (24:00) is fine while it stays as it is.
  const time = w.fields.scheduledTime.trim() === b.fields.scheduledTime.trim() ? ({ ok: true, time: textOrNull(b.fields.scheduledTime) } as const) : parseClock(w.fields.scheduledTime);
  const problem = !date.ok ? date.error : !time.ok ? time.error : !order.ok ? order.error : null;
  if (problem !== null) return { ...change, error: problem };
  if (w.fields.placeId !== b.fields.placeId && w.fields.placeId !== null && w.fields.placeNameId === null) {
    return { ...change, error: "Pick one of the place's names." };
  }
  const next = valuesOf(w.fields, date.ok ? date.span : NO_SPAN, time.ok ? time.time : null, order.ok ? order.order : null);
  const differs = (name: string) => next[name] !== old[name];
  // A stored value the box cannot read stands in as "none", so it is not the stored numbers: a
  // changed box then writes all six date parts, or the order, so no part of the old value stays.
  const writeDate = w.fields.date.trim() !== b.fields.date.trim() && (!parseDateText(b.fields.date).ok || DATE_FIELDS.some(differs));
  const writeOrder = w.fields.orderOnDate.trim() !== b.fields.orderOnDate.trim() && !parseOrder(b.fields.orderOnDate).ok;
  const fields = Object.fromEntries(
    Object.entries(next).filter(([name]) => differs(name) || (writeDate && DATE_FIELDS.includes(name)) || (writeOrder && name === "orderOnDate")),
  );
  if (Object.keys(fields).length === 0) return null;
  const needs = newRecordsOf(w).map((record) => newRecordChangeKey(record.kind));
  return { ...change, edits: [{ op: "update", type: "Show", id: work.showId, rev: base.showRev, fields }], needs };
}

/** The new place and the new band the show uses, with the name typed in the picker. */
function newRecordsOf(show: DraftShow): Array<{ kind: NewRecordKind; name: string }> {
  const out: Array<{ kind: NewRecordKind; name: string }> = [];
  if (isNewRecord(show.fields.placeId)) out.push({ kind: "place", name: show.placeLabel ?? "" });
  if (isNewRecord(show.fields.bandId)) out.push({ kind: "band", name: show.bandLabel ?? "" });
  return out;
}

/**
 * The records the show change makes first (HSA-335): one change for a new place, one for a new
 * band. The show change needs each, and each needs the show change, so they save together or not
 * at all. A record the show no longer uses is not in the draft, so the save makes nothing.
 */
export function newRecordChanges(work: DraftDoc): Change[] {
  const ofShow = newRecordsOf(work.show).map(({ kind, name }): Change => ({
    key: newRecordChangeKey(kind),
    kind: "new",
    title: `New ${kind}: ${name}`,
    lines: [{ field: "Name", before: null, after: name }],
    edits: newRecordEdits(kind, name),
    needs: ["show"],
  }));
  // A new band only the bill names (HSA-354): the bill entry needs it, as a new person.
  const ofBill = newBandsInDraft(work)
    .filter((band) => !(band.id === NEW_RECORD_ID && isNewRecord(work.show.fields.bandId)))
    .map((band): Change => ({
      key: newBandChangeKey(band.id),
      kind: "new",
      title: `New band: ${band.label}`,
      lines: [{ field: "Name", before: null, after: band.label }],
      edits: newRecordEdits("band", band.label, band.id),
      needs: [],
    }));
  return [...ofShow, ...ofBill];
}

/**
 * The new bands the draft holds, each once: the show's own, then the new acts of the bill. One
 * typed name gives one band (`newBandNamed`); the bill-section picker calls this.
 */
export function newBandsInDraft(doc: DraftDoc): Array<{ id: number; label: string }> {
  const out = new Map<number, { id: number; label: string }>();
  if (isNewRecord(doc.show.fields.bandId)) out.set(doc.show.fields.bandId, { id: doc.show.fields.bandId, label: doc.show.bandLabel ?? "" });
  for (const entry of doc.bill) {
    const act = entry.act;
    if (entry.id === null && !entry.removed && act?.kind === "band" && isNewRecord(act.id) && !out.has(act.id)) out.set(act.id, { id: act.id, label: entry.actName });
  }
  return [...out.values()];
}

/**
 * The show part of the working copy after its change saved: a new place or band that the save
 * made is now the stored one, so the draft points at it and does not make it again.
 */
export function settleNewRecords(work: DraftShow, stored: DraftShow): DraftShow {
  let show = work;
  if (isNewRecord(show.fields.placeId)) {
    const { placeId, placeNameId } = stored.fields;
    show = { ...show, placeNames: stored.placeNames, placeLabel: stored.placeLabel, fields: { ...show.fields, placeId, placeNameId } };
  }
  if (isNewRecord(show.fields.bandId)) show = { ...show, bandLabel: stored.bandLabel, fields: { ...show.fields, bandId: stored.fields.bandId } };
  return show;
}

/** The show fields of a draft kept before S8: the three date boxes become the one box. */
interface OldShowFields {
  year?: string;
  month?: string;
  day?: string;
}

/** The one date box of a draft kept before it existed: the three old boxes as one. */
function oldDateText({ year = "", month = "", day = "" }: OldShowFields, stored: DraftDoc): string {
  const parsed = parsePartialDate(year, month, day);
  const typed = [year, month, day].map((part) => part.trim()).filter(Boolean).join("-");
  // The old boxes had no end: a stored range keeps its end.
  const storedSpan = parseDateText(stored.show.fields.date);
  return parsed.ok ? dateTextOf({ start: parsed.date, end: storedSpan.ok ? storedSpan.span.end : null }) : typed;
}

/**
 * Fill the show fields of a draft kept before a show field existed (the one date box, the event,
 * how sure the place and status are). The typed values stay; a field the old draft did not have
 * takes the stored value.
 */
export function fillShowFields(doc: DraftDoc, stored: DraftDoc): DraftDoc {
  const fields = doc.show.fields as Partial<ShowDraft> & OldShowFields;
  const complete = Object.keys(stored.show.fields).every((name) => name in fields) && "eventKindLabel" in doc.show;
  if (complete) return doc;
  const { year, month, day, ...rest } = fields;
  const date = typeof fields.date === "string" ? fields.date : oldDateText({ year, month, day }, stored);
  const filled: ShowDraft = { ...stored.show.fields, ...rest, date };
  return { ...doc, show: { ...stored.show, ...doc.show, showTypeLabel: doc.show.showTypeLabel ?? stored.show.showTypeLabel, fields: filled } };
}