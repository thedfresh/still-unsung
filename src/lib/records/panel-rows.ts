import { publicMarkOf } from "@/lib/data/visibility/filters";
import { storedDateText } from "@/lib/data/wording/dates";
import type { DateRangeParts } from "@/lib/people/appearances";
import type { CitationRow, DateText, ExternalIdRow, NoteRow, ReferenceRow, Stored } from "./edit-types";

/** The shared panel's rows, and a partial date, from what the database returns. Pure: no query here. */

type Stored2 = { id: number; rev: number };

const dateText = (n: number | null) => (n === null ? "" : String(n));

/** A record's partial date, as the text of the form. */
export function dateTextOf(row: DateRangeParts & { dateAsWritten: string | null; dateCertainty: string }): DateText {
  return {
    year: dateText(row.dateYear),
    month: dateText(row.dateMonth),
    day: dateText(row.dateDay),
    endYear: dateText(row.dateEndYear),
    endMonth: dateText(row.dateEndMonth),
    endDay: dateText(row.dateEndDay),
    asWritten: row.dateAsWritten ?? "",
    certainty: row.dateCertainty,
  };
}

/** The fields every stored row of a form list has. */
export const storedRow = (prefix: string, row: Stored2): Stored => ({ key: `${prefix}-${row.id}`, id: row.id, rev: row.rev, removed: false });

export const noteRows = (rows: Array<{ id: number; noteId: number; note: Stored2 & Parameters<typeof publicMarkOf>[0] & { body: string; _count: { attachments: number } } }>): NoteRow[] =>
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
  rows: Array<
    Stored2 & {
      aspect: string | null;
      sourceId: number | null;
      recordingId: number | null;
      contributorId: number | null;
      place: string | null;
      citedOn: Date | null;
      excerpt: string | null;
      note: string | null;
      source: { title: string | null; key: string } | null;
      contributor: { name: string } | null;
    }
  >,
): CitationRow[] =>
  rows.map((c) => {
    const kind = c.sourceId !== null ? "source" : c.recordingId !== null ? "recording" : "contributor";
    const label = c.source ? (c.source.title ?? c.source.key) : c.contributor ? c.contributor.name : `Recording ${c.recordingId}`;
    return {
      ...storedRow("citation", c),
      aspect: c.aspect ?? "",
      kind,
      target: String(c.sourceId ?? c.recordingId ?? c.contributorId),
      targetLabel: label,
      place: c.place ?? "",
      citedOn: storedDateText(c.citedOn) ?? "",
      excerpt: c.excerpt ?? "",
      note: c.note ?? "",
    };
  });

export const externalIdRows = (rows: Array<Stored2 & { linkSystemId: number; value: string }>): ExternalIdRow[] =>
  rows.map((e) => ({ ...storedRow("external", e), linkSystemId: e.linkSystemId, value: e.value }));

export const referenceRows = (rows: Array<Stored2 & { toId: number; to: { kind: string }; referenceKindId: number; certainty: string; note: string | null }>): ReferenceRow[] =>
  rows.map((r) => ({
    ...storedRow("reference", r),
    target: String(r.toId),
    targetLabel: `${r.to.kind.toLowerCase().replaceAll("_", " ")} ${r.toId}`,
    referenceKindId: r.referenceKindId,
    certainty: r.certainty,
    note: r.note ?? "",
  }));
