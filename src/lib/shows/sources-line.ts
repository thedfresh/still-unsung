/**
 * The one sources line at the foot of the Show view (user, 2026-12-01; data-model item 29):
 * "Sources: audience recording, listened · poster · contributor's report · full sources ›".
 * It is worked out from the citations' kinds only. Pure: no database, no React.
 */
import type { PublicCitationKind } from "@/lib/data/public/show-types";

/** The words for one citation's kind of evidence. */
export function evidenceLabel(citation: PublicCitationKind): string {
  if (citation.recordingType !== null) {
    const recording = citation.recordingType ? `${citation.recordingType} recording` : "recording";
    return citation.hasContributor ? `${recording}, listened` : recording;
  }
  if (citation.sourceKind !== null) return citation.sourceKind || "source";
  return "contributor's report";
}

/** The distinct kinds of evidence, in the order the citations first give them. Empty when there is no citation. */
export function sourcesLine(citations: PublicCitationKind[]): string[] {
  return [...new Set(citations.map(evidenceLabel))];
}
