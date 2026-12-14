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
  /**
   * True for a change the code makes only because of the user's other changes (the passage labels
   * proposed after a move, HSA-528): the review lists it and the save writes it, but the save
   * bar's count leaves it out (`countedChanges`).
   */
  follows?: true;
}

/** The lines whose before and after differ. */
export function diffLines(rows: Array<[string, string | null, string | null]>): ChangeLine[] {
  return rows.filter(([, before, after]) => before !== after).map(([field, before, after]) => ({ field, before, after }));
}

/** Plain words for the values in a review: `word` turns a stored value into them. */
const WORDS: Record<string, string> = {
  TOOK_PLACE: "Took place",
  CANCELED: "Canceled",
  SPURIOUS: "Spurious (never happened)",
  UNKNOWN: "Not known",
  HEADLINER: "Headliner",
  OPENER: "Opener",
  CO_BILL: "Co-bill",
  CONFIRMED: "Confirmed",
  PROBABLE: "Probable",
  POSSIBLE: "Possible",
  SUNG: "Sung",
  SUNG_A_CAPPELLA: "Sung a cappella",
  PLAYED: "Played, no words",
  SPOKEN: "Spoken",
  RECORDING_PLAYED: "A recording played",
  COMPLETE: "Complete",
  PARTIAL: "Partial",
  FRAGMENT: "Fragment",
  ABORTED: "Aborted",
};

export const word = (value: string | null | undefined): string | null => (value === null || value === undefined || value === "" ? null : (WORDS[value] ?? value));
export const yesNo = (value: boolean) => (value ? "Yes" : "No");
/** Who sees a record, for its public mark: "Public" or "Private". */
export const whoSees = (publicMark: boolean) => (publicMark ? "Public" : "Private");
/** Words of several lines, cut to their first line for the review: "line one …"; null for none. */
export const wordsLine = (wording: string): string | null => {
  const lines = wording.trim().split("\n");
  return lines[0] === "" ? null : lines.length > 1 ? `${lines[0]} …` : lines[0];
};
/** The review lines of a record's page text and public mark, in the order of its record footer. */
export const pageRows = (fields: { pageText: string; publicMark: boolean }): Array<[string, string | null]> => [
  ["Page text", fields.pageText.trim() === "" ? null : fields.pageText.trim()],
  ["Who sees it", whoSees(fields.publicMark)],
];
