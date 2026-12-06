/**
 * The shapes every editor's draft builds its changes in: one edit in the shape of the shared save
 * and the MCP tools, and one change, the unit of the review. The show draft and the lyrics draft
 * both build on them, so neither imports the other (HSA-369). Pure: no database, no React.
 */

/** One edit, in the shape of the shared admin save and the MCP tool (docs/CONVENTIONS.md, section 12). */
export interface Edit {
  op: "create" | "update" | "delete";
  type: string;
  id?: number;
  rev?: number;
  ref?: string;
  fields?: Record<string, unknown>;
  /** A delete that takes everything that hangs from the record: the save expands it (`expandEdits`). */
  withParts?: true;
}

export type ChangeKind = "new" | "changed" | "removed";

export interface ChangeLine {
  field: string;
  before: string | null;
  after: string | null;
}

/** One record that the draft adds, changes or removes. The unit of the review. */
export interface Change {
  /** The key of the record in the draft: `show`, or the key of a bill entry, set, segment, version or note. */
  key: string;
  kind: ChangeKind;
  title: string;
  lines: ChangeLine[];
  edits: Edit[];
  /** The keys of the changes that must save first, for example the new set of a new segment. */
  needs: string[];
  /** A problem that stops this change from saving, in words. */
  error?: string;
}

/** The lines whose before and after differ. */
export function diffLines(rows: Array<[string, string | null, string | null]>): ChangeLine[] {
  return rows.filter(([, before, after]) => before !== after).map(([field, before, after]) => ({ field, before, after }));
}
