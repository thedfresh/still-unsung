import { publicMarkOf } from "@/lib/data/visibility/filters";
import { storedDateText } from "@/lib/data/wording/dates";
import type { DateRangeParts } from "@/lib/people/appearances";
import { citedByLabel } from "@/lib/citations/cite";
import type { CitationRow, DateText, ExternalIdRow, NoteRow, Stored } from "./edit-types";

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
      viaSourceId: number | null;
      viaSource: { title: string | null; key: string } | null;
    }
  >,
): CitationRow[] =>
  rows.map((c) => {
    const sourceTitle = c.source ? (c.source.title ?? c.source.key) : null;
    const viaSourceTitle = c.viaSource ? (c.viaSource.title ?? c.viaSource.key) : null;
    return {
      key: `cite-${c.id}`,
      id: c.id,
      rev: c.rev,
      removed: false,
      aspect: c.aspect,
      sourceId: c.sourceId,
      recordingId: c.recordingId,
      contributorId: c.contributorId,
      viaSourceId: c.viaSourceId,
      label: citedByLabel({ ...c, source: sourceTitle, via: viaSourceTitle, contributor: c.contributor?.name }),
      sourceTitle,
      contributorName: c.contributor?.name ?? null,
      viaSourceTitle,
      place: c.place ?? "",
      citedOn: storedDateText(c.citedOn) ?? "",
      excerpt: c.excerpt ?? "",
      note: c.note ?? "",
    };
  });

export const externalIdRows = (rows: Array<Stored2 & { linkSystemId: number; value: string }>): ExternalIdRow[] =>
  rows.map((e) => ({ ...storedRow("external", e), linkSystemId: e.linkSystemId, value: e.value }));
