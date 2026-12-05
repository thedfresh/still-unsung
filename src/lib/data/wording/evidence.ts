/**
 * The evidence of a change, and the support of a citation, in words: `source "Title", recording
 * #3, contributor Name, at p. 4`. One phrasing for both. Pure: no database.
 */

export interface EvidenceWordsInput {
  ownKnowledge?: boolean;
  source: { title: string } | null;
  /** A source the page knows only by its ID. */
  sourceId?: number | null;
  recordingId: number | null;
  contributor: { name: string } | null;
  /** A contributor the page knows only by its ID. */
  contributorId?: number | null;
  place: string | null;
}

export function evidenceWords(row: EvidenceWordsInput): string {
  const parts: string[] = [];
  if (row.ownKnowledge) parts.push("own knowledge");
  if (row.source) parts.push(`source "${row.source.title}"`);
  else if (row.sourceId) parts.push(`source #${row.sourceId}`);
  if (row.recordingId !== null) parts.push(`recording #${row.recordingId}`);
  if (row.contributor) parts.push(`contributor ${row.contributor.name}`);
  else if (row.contributorId) parts.push(`contributor #${row.contributorId}`);
  if (row.place) parts.push(`at ${row.place}`);
  return parts.join(", ") || "none";
}
