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

/** The reason a record that is the evidence of earlier changes is not deleted: the save and the editor say it the same way (HSA-360). */
export const evidenceRefusalWords = (count: number): string => `is the evidence for ${count} ${count === 1 ? "change" : "changes"} and cannot be deleted`;

/**
 * Why a recording cannot be deleted, in words; null when nothing blocks it. A citation that names
 * it can go first. A change that names it as evidence stays, so the words differ (HSA-360).
 */
export function recordingInUseWords(uses: { citedAt: string[]; evidenceOf: number }): string | null {
  const n = uses.citedAt.length;
  const cited = n === 0 ? null : `${n} ${n === 1 ? "citation names" : "citations name"} it (${uses.citedAt.join("; ")})`;
  if (cited === null) return uses.evidenceOf === 0 ? null : `This recording ${evidenceRefusalWords(uses.evidenceOf)}.`;
  if (uses.evidenceOf === 0) return `This recording cannot be deleted: ${cited}. Remove the citations first.`;
  return `This recording cannot be deleted: ${cited}. It is also the evidence for ${uses.evidenceOf} ${uses.evidenceOf === 1 ? "change" : "changes"}, so it stays.`;
}
