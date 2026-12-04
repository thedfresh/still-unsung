import { parsePartialDate } from "@/lib/partial-date";
import type { Change, DraftDoc } from "./draft";
import { isNewPerson, newPersonChangeKey, newPersonEdit, personValue } from "@/lib/people/new-person";
import { lineupChanges, newPeopleInDraft, segmentPlaces } from "./draft-lineup";
import { vocalChanges } from "./draft-vocals";
import { positionsOf } from "./draft-positions";
import { setChanges } from "./draft-segments";
import { diffLines, word } from "./draft-words";
import { textOrNull, type Edit, type ShowDraft } from "./edit-edits";
import type { EditChoice } from "./edit-types";

const dateText = (f: ShowDraft) => [f.year, f.month, f.day].map((p) => p.trim()).filter(Boolean).join("-") || null;
const nobody = { year: null, month: null, day: null };

/** The show's own fields: one update with the fields that changed. */
function showChange(base: DraftDoc, work: DraftDoc): Change | null {
  const [b, w] = [base.show, work.show];
  const lines = diffLines([
    ["Date", dateText(b.fields), dateText(w.fields)],
    ["Date as written", textOrNull(b.fields.dateAsWritten), textOrNull(w.fields.dateAsWritten)],
    ["Place", b.fields.placeId === null ? null : b.placeLabel, w.fields.placeId === null ? null : w.placeLabel],
    ["Place name", b.placeNames.find((n) => n.id === b.fields.placeNameId)?.label ?? null, w.placeNames.find((n) => n.id === w.fields.placeNameId)?.label ?? null],
    ["Billed as", textOrNull(b.fields.billedAs), textOrNull(w.fields.billedAs)],
    ["Band", b.fields.bandId === null ? null : b.bandLabel, w.fields.bandId === null ? null : w.bandLabel],
    ["Status", word(b.fields.status), word(w.fields.status)],
  ]);
  if (lines.length === 0 && JSON.stringify(b.fields) === JSON.stringify(w.fields)) return null;
  const change: Change = { key: "show", kind: "changed", title: "The show", lines, edits: [], needs: [] };
  const parsed = parsePartialDate(w.fields.year, w.fields.month, w.fields.day);
  if (!parsed.ok) return { ...change, error: parsed.error };
  if (w.fields.placeId !== b.fields.placeId && w.fields.placeId !== null && w.fields.placeNameId === null) {
    return { ...change, error: "Pick one of the place's names." };
  }
  const baseParsed = parsePartialDate(b.fields.year, b.fields.month, b.fields.day);
  const values = (f: ShowDraft, date: { year: number | null; month: number | null; day: number | null }): Record<string, unknown> => ({
    dateYear: date.year,
    dateMonth: date.month,
    dateDay: date.day,
    dateAsWritten: textOrNull(f.dateAsWritten),
    placeId: f.placeId,
    placeNameId: f.placeId === null ? null : f.placeNameId,
    billedAs: textOrNull(f.billedAs),
    bandId: f.bandId,
    status: f.status,
  });
  const next = values(w.fields, parsed.date);
  const old = values(b.fields, baseParsed.ok ? baseParsed.date : nobody);
  const fields = Object.fromEntries(Object.entries(next).filter(([name, value]) => value !== old[name]));
  if (Object.keys(fields).length === 0) return null;
  return { ...change, edits: [{ op: "update", type: "Show", id: work.showId, rev: base.showRev, fields }] };
}

/**
 * The people the draft makes (item 152): one change for each, first in the list, so the lineup
 * entries and bill entries that use them need it. A person whose only row was dropped is gone.
 */
function newPersonChanges(work: DraftDoc): Change[] {
  return newPeopleInDraft(work).map((person) => ({
    key: newPersonChangeKey(person.id),
    kind: "new",
    title: `New person: ${person.label}`,
    lines: [{ field: "Name", before: null, after: person.label }],
    edits: [newPersonEdit(person)],
    needs: [],
  }));
}

function billChanges(base: DraftDoc, work: DraftDoc): Change[] {
  const baseOf = new Map(base.bill.map((e) => [e.key, e]));
  const kept = work.bill.filter((e) => !e.removed);
  const positions = positionsOf(kept);
  const index = new Map(kept.map((e, i) => [e.key, i + 1]));
  const baseIndex = new Map(base.bill.map((e, i) => [e.key, i + 1]));
  const out: Change[] = [];
  for (const entry of work.bill) {
    const old = baseOf.get(entry.key);
    const title = `Bill: ${entry.actName || "new act"}`;
    if (entry.id === null) {
      const act = entry.act;
      const actField = act ? (act.kind === "band" ? { actBandId: act.id } : { actPersonId: personValue(act.id) }) : {};
      const needs = act?.kind === "person" && isNewPerson(act.id) ? [newPersonChangeKey(act.id)] : [];
      const edit: Edit = {
        op: "create",
        type: "BillEntry",
        fields: { showId: work.showId, position: positions.get(entry.key), role: entry.role, certainty: entry.certainty, ...actField },
      };
      const lines = [
        { field: "Act", before: null, after: entry.actName },
        { field: "Role", before: null, after: word(entry.role) },
        { field: "Certainty", before: null, after: word(entry.certainty) },
      ];
      out.push({ key: entry.key, kind: "new", title, lines, edits: [edit], needs, ...(act ? {} : { error: "Pick the act: a band or a person." }) });
      continue;
    }
    if (!old) continue;
    if (entry.removed) {
      const lines = [{ field: "Act", before: entry.actName, after: null }];
      out.push({ key: entry.key, kind: "removed", title, lines, edits: [{ op: "delete", type: "BillEntry", id: entry.id, rev: old.rev }], needs: [] });
      continue;
    }
    const fields: Record<string, unknown> = {};
    if (entry.role !== old.role) fields.role = entry.role;
    if (entry.certainty !== old.certainty) fields.certainty = entry.certainty;
    const position = positions.get(entry.key)!;
    if (position !== old.position) fields.position = position;
    if (Object.keys(fields).length === 0) continue;
    const lines = diffLines([
      ["Role", word(old.role), word(entry.role)],
      ["Certainty", word(old.certainty), word(entry.certainty)],
      ["Place on the bill", String(baseIndex.get(entry.key)), String(index.get(entry.key))],
    ]);
    out.push({ key: entry.key, kind: "changed", title, lines, edits: [{ op: "update", type: "BillEntry", id: entry.id, rev: old.rev, fields }], needs: [] });
  }
  return out;
}

const who = (isPublic: boolean) => (isPublic ? "Public" : "Private");

function noteChanges(base: DraftDoc, work: DraftDoc): Change[] {
  const baseOf = new Map(base.notes.map((n) => [n.key, n]));
  const out: Change[] = [];
  work.notes.forEach((note, at) => {
    const title = `Note ${at + 1}`;
    const old = baseOf.get(note.key);
    const problem = note.body.trim() === "" ? { error: "Write the note text." } : {};
    if (note.noteId === null) {
      const lines = [
        { field: "Text", before: null, after: note.body.trim() },
        { field: "Who sees it", before: null, after: who(note.isPublic) },
      ];
      const edits: Edit[] = [
        { op: "create", type: "Note", ref: note.key, fields: { body: note.body.trim(), isPublic: note.isPublic } },
        { op: "create", type: "NoteAttachment", fields: { noteId: { ref: note.key }, entityId: work.showId } },
      ];
      out.push({ key: note.key, kind: "new", title, lines, edits, needs: [], ...problem });
      return;
    }
    if (!old) return;
    if (note.removed) {
      // A note that no other record uses goes too, so no orphan note stays.
      const edits: Edit[] = [{ op: "delete", type: "NoteAttachment", id: old.attachmentId! }];
      if (old.alsoAttachedTo === 0) edits.push({ op: "delete", type: "Note", id: old.noteId!, rev: old.noteRev });
      out.push({ key: note.key, kind: "removed", title, lines: [{ field: "Text", before: old.body, after: null }], edits, needs: [] });
      return;
    }
    const fields: Record<string, unknown> = {};
    if (note.body.trim() !== old.body) fields.body = note.body.trim();
    if (note.isPublic !== old.isPublic) fields.isPublic = note.isPublic;
    if (Object.keys(fields).length === 0) return;
    const lines = diffLines([
      ["Text", old.body, note.body.trim()],
      ["Who sees it", who(old.isPublic), who(note.isPublic)],
    ]);
    out.push({ key: note.key, kind: "changed", title, lines, edits: [{ op: "update", type: "Note", id: note.noteId, rev: old.noteRev, fields }], needs: [], ...problem });
  });
  return out;
}

/**
 * Every change the draft makes, in the order the edits must run: the show, the bill, the sets
 * with their segments, the lineup entries, the notes. An empty list means the working copy equals the base.
 */
export function buildChanges(base: DraftDoc, work: DraftDoc, setTypes: EditChoice[], workKindId: number | null = null, reasons: EditChoice[] = [], instruments: EditChoice[] = []): Change[] {
  const show = showChange(base, work);
  const vocals = vocalChanges(base, work, segmentPlaces(work));
  const rest = [...(show ? [show] : []), ...billChanges(base, work), ...setChanges(base, work, setTypes, workKindId, reasons), ...lineupChanges(base, work, instruments), ...vocals, ...noteChanges(base, work)];
  // A new person is made only when a saved row uses them (a blank song row saves no entries).
  const wanted = newPersonChanges(work).filter((person) => rest.some((change) => change.needs.includes(person.key)));
  return [...wanted, ...rest];
}
