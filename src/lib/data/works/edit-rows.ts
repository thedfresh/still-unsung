import { publicMarkOf } from "@/lib/data/visibility/filters";
import type { DateRangeParts } from "@/lib/people/appearances";
import type { CitationRow, CreditRow, DateText, NameRow, NoteRow, ReferenceRow, SingerRow } from "@/lib/works/edit-types";

/** The work editor's rows, from what the database returns. Pure: no query here. */

const dateText = (n: number | null) => (n === null ? "" : String(n));

export function dateOf(work: DateRangeParts & { dateAsWritten: string | null; dateCertainty: string }): DateText {
  return {
    year: dateText(work.dateYear),
    month: dateText(work.dateMonth),
    day: dateText(work.dateDay),
    endYear: dateText(work.dateEndYear),
    endMonth: dateText(work.dateEndMonth),
    endDay: dateText(work.dateEndDay),
    asWritten: work.dateAsWritten ?? "",
    certainty: work.dateCertainty,
  };
}

/** The one list of names: shown first, then search only, then the private match spellings. */
export function nameRows(work: { otherNames: string[]; shownOtherNames: string[]; matchSpellings: string[] }): NameRow[] {
  const shown = work.otherNames.filter((name) => work.shownOtherNames.includes(name));
  const searchOnly = work.otherNames.filter((name) => !work.shownOtherNames.includes(name));
  return [
    ...shown.map((text) => ({ text, mark: "shown" as const })),
    ...searchOnly.map((text) => ({ text, mark: "search" as const })),
    ...work.matchSpellings.map((text) => ({ text, mark: "spelling" as const })),
  ];
}

type Stored = { id: number; rev: number };

export const creditRows = (rows: Array<Stored & { personId: number; person: { name: string }; roleId: number; kind: string; certainty: string }>): CreditRow[] =>
  rows.map((c) => ({ key: `credit-${c.id}`, id: c.id, rev: c.rev, removed: false, personId: c.personId, personLabel: c.person.name, roleId: c.roleId, kind: c.kind, certainty: c.certainty }));

export const singerRows = (rows: Array<Stored & { personId: number | null; person: { name: string } | null }>): SingerRow[] =>
  rows.map((s) => ({ key: `singer-${s.id}`, id: s.id, rev: s.rev, removed: false, personId: s.personId, personLabel: s.person?.name ?? "" }));

export const noteRows = (rows: Array<{ id: number; noteId: number; note: Stored & Parameters<typeof publicMarkOf>[0] & { body: string; _count: { attachments: number } } }>): NoteRow[] =>
  rows.map((a) => ({
    key: `note-${a.id}`,
    id: a.noteId,
    rev: a.note.rev,
    removed: false,
    attachmentId: a.id,
    body: a.note.body,
    publicMark: publicMarkOf(a.note),
    alsoAttachedTo: a.note._count.attachments - 1,
  }));

export const citationRows = (
  rows: Array<Stored & { aspect: string | null; sourceId: number | null; recordingId: number | null; contributorId: number | null; place: string | null; note: string | null; source: { title: string | null; key: string } | null; contributor: { name: string } | null }>,
): CitationRow[] =>
  rows.map((c) => {
    const kind = c.sourceId !== null ? "source" : c.recordingId !== null ? "recording" : "contributor";
    const label = c.source ? (c.source.title ?? c.source.key) : c.contributor ? c.contributor.name : `Recording ${c.recordingId}`;
    return { key: `citation-${c.id}`, id: c.id, rev: c.rev, removed: false, aspect: c.aspect ?? "", kind, target: String(c.sourceId ?? c.recordingId ?? c.contributorId), targetLabel: label, place: c.place ?? "", note: c.note ?? "" };
  });

export const referenceRows = (rows: Array<Stored & { toId: number; to: { kind: string }; referenceKindId: number; certainty: string; note: string | null }>): ReferenceRow[] =>
  rows.map((r) => ({
    key: `reference-${r.id}`,
    id: r.id,
    rev: r.rev,
    removed: false,
    target: String(r.toId),
    targetLabel: `${r.to.kind.toLowerCase().replaceAll("_", " ")} ${r.toId}`,
    referenceKindId: r.referenceKindId,
    certainty: r.certainty,
    note: r.note ?? "",
  }));
