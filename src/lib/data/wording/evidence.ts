/**
 * The evidence of a change, and the support of a citation, in words: `source "Title", recording
 * #3, contributor Name, at p. 4`. One phrasing for both. Pure: no database.
 */

export interface EvidenceWordsInput {
  ownKnowledge?: boolean;
  source: { title: string } | null;
  /** A source the page knows only by its ID. */
  sourceId?: number | null;
  /** A citation's via source (item 201): the source that led to its source. */
  viaSource?: { title: string } | null;
  viaSourceId?: number | null;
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
  if (row.viaSource) parts.push(`via source "${row.viaSource.title}"`);
  else if (row.viaSourceId) parts.push(`via source #${row.viaSourceId}`);
  if (row.recordingId !== null) parts.push(`recording #${row.recordingId}`);
  if (row.contributor) parts.push(`contributor ${row.contributor.name}`);
  else if (row.contributorId) parts.push(`contributor #${row.contributorId}`);
  if (row.place) parts.push(`at ${row.place}`);
  return parts.join(", ") || "none";
}

/** The reason a record that is the evidence of earlier changes is not deleted: the save and the editor say it the same way (HSA-360). */
export const evidenceRefusalWords = (count: number): string => `is the evidence for ${count} ${count === 1 ? "change" : "changes"} and cannot be deleted`;

/** What outside a show still points at it or at a record of it (HSA-393), each named by where it is. */
export interface ShowUses {
  /** Each citation on another record that names a recording of the show: the record it is on. */
  citedAt: string[];
  /** Each mention on another record that names the show or a record of it: the record it is on. */
  mentionedOn: string[];
  /** How many saved changes name a recording of the show as their evidence. */
  evidenceOf: number;
}

/**
 * Why a show cannot be deleted with what hangs from it (HSA-393), in words; null when nothing
 * outside it points at it. `name` is the show, `showOfWords` of the labels module. A citation and
 * a mention can go first; a change that names a recording as evidence stays.
 */
export function showInUseWords(name: string, uses: ShowUses): string | null {
  const parts: string[] = [];
  const c = uses.citedAt.length;
  const m = uses.mentionedOn.length;
  if (c > 0) parts.push(`${c} ${c === 1 ? "citation names a recording" : "citations name its recordings"} of it (${uses.citedAt.join("; ")})`);
  if (m > 0) parts.push(`${m} ${m === 1 ? "mention names" : "mentions name"} it or a record of it (${uses.mentionedOn.join("; ")})`);
  const head = `${name.charAt(0).toUpperCase()}${name.slice(1)} cannot be deleted`;
  const first = parts.length === 0 ? null : `${head}: ${parts.join(", and ")}. Remove ${c + m === 1 ? "it" : "them"} first.`;
  if (uses.evidenceOf === 0) return first;
  // The save's own refusal of a delete of evidence, about the recordings.
  const evidence = `A recording of it ${evidenceRefusalWords(uses.evidenceOf)}.`;
  return first ? `${first} ${evidence}` : `${head}. ${evidence}`;
}

/** The review's line about notes that stay when a show goes (HSA-393): a record outside the show also carries them. */
export const notesStayWords = (count: number, alsoOn: string[]): string => `${count} ${count === 1 ? "note stays: it is" : "notes stay: they are"} also on ${alsoOn.join("; ")}`;

/** The review's line about the show's public address after a delete (HSA-393); null when the show has no address. */
export const showAddressWords = (slug: string | null): string | null => (slug ? `Its address /shows/${slug} will then say the page was removed.` : null);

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
