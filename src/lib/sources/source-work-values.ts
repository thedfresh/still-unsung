import { orNull } from "@/lib/records/edit-values";

/**
 * The columns of one `SourceWork` row (a work on a source, with its place), as the shared save
 * names them. The source editor's Contents and the work editor's "Appears on" both call this, so
 * one link is one row whichever side edits it (HSA-409). Pure: no database, no React.
 */
export function sourceWorkColumns(row: { sourceId: number; workId: number | { ref: string }; versionId: number | null; place: string }, position?: number | null): Record<string, unknown> {
  return { sourceId: row.sourceId, workId: row.workId, versionId: row.versionId, place: orNull(row.place), ...(position === undefined ? {} : { position }) };
}
