import type { Change, DraftDoc } from "./draft";
import { isNewPerson, newPersonChangeKey, newPersonEdit, personValue, refNewPeople } from "@/lib/people/new-person";
import { isNewRecord, newBandChangeKey, recordValue } from "@/lib/records/new-records";
import { lineupChanges, newPeopleInDraft, segmentPlaces } from "./draft-lineup";
import { newSourceChangeKey, newSourceEdit } from "@/lib/sources/new-source";
import { newSourcesInDraft, panelsChanges, rowRemoval } from "./draft-panels";
import { newRecordChanges, showChange } from "./draft-show";
import { vocalChanges } from "./draft-vocals";
import { lyricChanges } from "./draft-lyric-changes";
import { recordingChanges } from "./draft-recordings";
import { tapeWantChanges } from "./draft-tape-want";
import { positionsOf } from "./draft-positions";
import { setChanges } from "./draft-segments";
import { diffLines, word } from "@/lib/changes/draft-change";
import { pageUpdate } from "./draft-entry-page";
import type { Edit } from "./edit-edits";
import type { EditChoice, EditLineupBand } from "./edit-types";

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

/** The sources the draft's citations make (HSA-407): one change for each, first in the list. */
function newSourceChanges(work: DraftDoc): Change[] {
  return newSourcesInDraft(work).map((source) => ({
    key: newSourceChangeKey(source.id),
    kind: "new",
    title: `New source: ${source.label}`,
    lines: [{ field: "Title", before: null, after: source.label }],
    edits: [newSourceEdit(source)],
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
      const actField = act ? (act.kind === "band" ? { actBandId: recordValue("band", act.id) } : { actPersonId: personValue(act.id) }) : {};
      // A new person or a new band (HSA-354) saves in the same changeset, first.
      const needs = !act ? [] : act.kind === "person" ? (isNewPerson(act.id) ? [newPersonChangeKey(act.id)] : []) : isNewRecord(act.id) ? [newBandChangeKey(act.id)] : [];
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
    // A removed row goes with its citations, notes and mentions (HSA-346, HSA-352).
    if (entry.removed) {
      if (old) out.push(rowRemoval(base, entry.key, title, { field: "Act", before: entry.actName, after: null }, { type: "BillEntry", id: entry.id, rev: old.rev }));
      continue;
    }
    if (!old) continue;
    // The page text and public mark of the row's record footer (HSA-358) save in the same update.
    const page = pageUpdate(old, entry);
    const fields: Record<string, unknown> = { ...page.fields };
    if (entry.role !== old.role) fields.role = entry.role;
    if (entry.certainty !== old.certainty) fields.certainty = entry.certainty;
    const position = positions.get(entry.key)!;
    if (position !== old.position) fields.position = position;
    if (Object.keys(fields).length === 0) continue;
    const lines = [
      ...diffLines([
        ["Role", word(old.role), word(entry.role)],
        ["Certainty", word(old.certainty), word(entry.certainty)],
        ["Place on the bill", String(baseIndex.get(entry.key)), String(index.get(entry.key))],
      ]),
      ...page.lines,
    ];
    out.push({ key: entry.key, kind: "changed", title, lines, edits: [{ op: "update", type: "BillEntry", id: entry.id, rev: old.rev, fields }], needs: [] });
  }
  return out;
}

/**
 * Every change the draft makes, in the order the edits must run: the show, the bill, the
 * recordings, the sets with their segments, the lineup and singer entries, the lyric records of
 * each row, then the notes, mentions,
 * citations and outside IDs of each record's panel. An empty list means the working copy equals
 * the base. `referenceKinds` words a mention's kind; `linkSystems` the system of an outside ID.
 */
export function buildChanges(
  base: DraftDoc,
  work: DraftDoc,
  setTypes: EditChoice[],
  workKindId: number | null = null,
  reasons: EditChoice[] = [],
  instruments: EditChoice[] = [],
  referenceKinds: EditChoice[] = [],
  bands: readonly EditLineupBand[] = [],
  linkSystems: EditChoice[] = [],
): Change[] {
  const show = showChange(base, work);
  const places = segmentPlaces(work);
  const vocals = vocalChanges(base, work, places);
  // A new person picked in any person field saves first (HSA-513).
  const rest = refNewPeople([
    ...(show ? [show] : []),
    ...billChanges(base, work),
    ...recordingChanges(base, work),
    ...tapeWantChanges(base, work),
    ...setChanges(base, work, setTypes, workKindId, reasons),
    ...lineupChanges(base, work, instruments, bands),
    ...vocals,
    // HSA-372: the passages covered, the variants used and the renditions, after the rows they hang from.
    ...lyricChanges(base, work, places),
    ...panelsChanges(base, work, referenceKinds, linkSystems),
  ]);
  // A new person is made only when a saved row uses them (a blank song row saves no entries).
  const wanted = newPersonChanges(work).filter((person) => rest.some((change) => change.needs.includes(person.key)));
  // A new place or band comes before the show change or the bill entry that points at it.
  const records = newRecordChanges(work).filter((record) => rest.some((change) => change.needs.includes(record.key)));
  const sources = newSourceChanges(work).filter((source) => rest.some((change) => change.needs.includes(source.key)));
  return [...wanted, ...sources, ...records, ...rest];
}
