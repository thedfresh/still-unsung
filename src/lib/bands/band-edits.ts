import type { Edit } from "@/lib/shows/edit-edits";
import { slugValue } from "@/lib/records/slug-edit";
import { citationEdits, panelValues } from "@/lib/records/panel-edits";
import { onceEach, panelEdits } from "@/lib/records/record-edits";
import { changedFields, dateParts, orNull, type BuiltEdits } from "@/lib/records/edit-values";
import { entryCreateEdits, entryUpdateEdits } from "@/lib/records/lineup-entry-edits";
import { newPeopleOf, newPersonEdit, newPersonRef, personValue } from "@/lib/people/new-person";
import { showsTouched, type BandContext, type BandShowFact, type MemberFact } from "@/lib/membership/band-checks";
import { lineupChangeWords } from "@/lib/data/wording/bands";
import { itemName, itemNamesByKey } from "@/lib/data/labels/item-label";
import type { BandDraft, MemberRow } from "./edit-types";

/** The years of a membership in words: "1977–1978", "1977", "until 1978", or "" with no year. */
const memberYears = (date: MemberRow["date"]): string => {
  const start = date.year.trim();
  const end = date.endYear.trim();
  if (start && end && end !== start) return `${start}–${end}`;
  return start || (end ? `until ${end}` : "");
};

/**
 * A member's row after its person is picked (HSA-553). A new member starts with the person's
 * default instruments, while its picks are empty or still the last person's defaults. A stored
 * member keeps its instruments.
 */
export function pickMember(row: MemberRow, person: { personId: number | null; personLabel: string }, defaults: Readonly<Record<number, number[]>>): MemberRow {
  const picked = { ...row, ...person };
  if (row.id !== null) return picked;
  const ids = (personId: number | null) => (personId === null ? [] : (defaults[personId] ?? []));
  const had = ids(row.personId);
  const untouched = row.instruments.length === had.length && row.instruments.every((pick) => had.includes(pick.instrumentId));
  return untouched ? { ...picked, instruments: ids(person.personId).map((instrumentId) => ({ instrumentId, id: null })) } : picked;
}

/**
 * The name of each kept member, by the person ("Robert Hunter"), as the Members card shows it. One
 * person who is a member twice is told apart by the years ("Robert Hunter (1977–1978)", HSA-541);
 * "no. 1", "no. 2" only when the years read alike too. `dateOf` gives the dates to name by: the
 * Members card passes the saved ones, so a label holds still while a year is typed.
 */
export function memberNames(rows: readonly MemberRow[], dateOf: (row: MemberRow) => MemberRow["date"] = (row) => row.date) {
  const kept = rows.filter((row) => !row.removed);
  const same = (row: MemberRow) => row.personLabel.trim().toLowerCase();
  const total = new Map<string, number>();
  for (const row of kept) total.set(same(row), (total.get(same(row)) ?? 0) + 1);
  return itemNamesByKey(
    kept,
    (row) => {
      const years = memberYears(dateOf(row));
      return row.personLabel.trim() !== "" && (total.get(same(row)) ?? 0) > 1 && years !== "" ? `${row.personLabel.trim()} (${years})` : row.personLabel;
    },
    "member",
  );
}

/**
 * The edits that turn the stored band (`base`) into the form's draft: one `update` of the band,
 * and a create, update or delete for each member (a lineup entry at band level) with its
 * instruments and its own citations. A person made in a member row is created first, in the same
 * save. The review says how many shows a change of members touches. The edits have the shape of
 * the shared save (docs/CONVENTIONS.md, section 12). Pure: no database, no React.
 */

/** What the review counts on: the band's shows and Robert Hunter's ID. */
export interface BandCheckInput {
  shows: readonly BandShowFact[];
  hunterId: number | null;
}

function bandValues(draft: BandDraft, problems: string[]): Record<string, unknown> {
  const { fields } = draft;
  if (fields.name.trim() === "") problems.push("Enter the name.");
  return { ...slugValue(fields, problems), name: fields.name.trim(), displayName: orNull(fields.displayName), isHunterBand: fields.isHunterBand, ...panelValues(fields) };
}

/** The columns of a member's lineup entry that the form edits. A message goes to `problems` for a member with no person. */
function memberValues(bandId: number, row: MemberRow, name: string, problems: string[]): Record<string, unknown> | null {
  if (row.personId === null) {
    problems.push("Every member needs a person.");
    return null;
  }
  return { bandId, personId: personValue(row.personId), ...dateParts(row.date, problems, `The membership of ${name}`), certainty: row.certainty, sings: row.sings };
}

/** A removed member goes with all that hangs from it (instruments, citations, notes, outside IDs, links), in one delete; a new member and its instruments save together. */
function memberEdits(bandId: number, base: BandDraft, draft: BandDraft, problems: string[]): Edit[] {
  const baseOf = new Map(base.members.map((row) => [row.key, row]));
  const names = memberNames(draft.members);
  const edits: Edit[] = [];
  draft.members.forEach((row) => {
    const old = baseOf.get(row.key);
    const name = names.get(row.key) ?? itemName(row.personLabel, "member");
    if (row.id === null) {
      if (row.removed) return;
      const fields = memberValues(bandId, row, name, problems);
      if (!fields) return;
      edits.push(...entryCreateEdits(row.key, fields, row.instruments));
    } else if (old && row.removed) {
      edits.push({ op: "delete", type: "LineupEntry", id: row.id, rev: old.rev, withParts: true });
    } else if (old) {
      const fields = changedFields(memberValues(bandId, row, name, problems) ?? {}, memberValues(bandId, old, name, []) ?? {});
      edits.push(...entryUpdateEdits(row.id, old.rev, fields, old.instruments, row.instruments), ...citationEdits(row.id, old, row, problems));
    }
  });
  return edits;
}

/** A person made in a member row is created first, once for each name, when a row uses them. */
function newPersonEdits(draft: BandDraft, memberEditList: Edit[]): Edit[] {
  const refs = new Set(memberEditList.flatMap((edit) => ((edit.fields?.personId as { ref?: string } | undefined)?.ref ?? [])));
  return newPeopleOf(draft.members.filter((row) => !row.removed).map((row) => ({ id: row.personId, label: row.personLabel })))
    .filter((person) => refs.has(newPersonRef(person.id)))
    .map(newPersonEdit);
}

/** The members as the facts the membership rules read: the kept rows, with their dates. */
export function memberFacts(rows: readonly MemberRow[]): MemberFact[] {
  return rows
    .filter((row) => !row.removed && row.personId !== null)
    .map((row) => {
      const { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay } = dateParts(row.date, [], "");
      return { personId: row.personId as number, dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay };
    });
}

/** The review line for the shows a change touches, or none. */
function touchedNotes(base: BandDraft, draft: BandDraft, check: BandCheckInput | undefined): string[] {
  if (!check || check.shows.length === 0) return [];
  const context = (d: BandDraft): BandContext => ({ isHunterBand: d.fields.isHunterBand, hunterId: check.hunterId });
  const touched = showsTouched(check.shows, memberFacts(base.members), memberFacts(draft.members), context(base), context(draft));
  return touched > 0 ? [lineupChangeWords(touched)] : [];
}

/** Every edit of one save. `check` is what the review counts on; with none, the review has no count. */
export function buildBandEdits(bandId: number, rev: number, base: BandDraft, draft: BandDraft, check?: BandCheckInput): BuiltEdits {
  const problems: string[] = [];
  const fields = changedFields(bandValues(draft, problems), bandValues(base, []));
  const band: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Band", id: bandId, rev, fields }];
  const members = memberEdits(bandId, base, draft, problems);
  const panel = panelEdits(bandId, base, draft, problems, draft.members.map((row) => row.citations));
  // A person made in a member row and one made in a citation may be the same new person: one create.
  const edits = onceEach([...panel.filter((edit) => edit.op === "create" && edit.ref), ...newPersonEdits(draft, members), ...band, ...members, ...panel.filter((edit) => !(edit.op === "create" && edit.ref))]);
  const notes = touchedNotes(base, draft, check);
  return { edits, problems: [...new Set(problems)], ...(notes.length === 0 ? {} : { notes }) };
}
