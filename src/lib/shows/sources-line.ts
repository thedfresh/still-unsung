/**
 * The one sources line of the Show view (user, 2026-12-01; data-model item 29):
 * "Sources: audience recording, listened · poster · contributor's report".
 * It is worked out from the citations' kinds only (`getPublicShowEvidence`, the Verbose and Sources
 * views). The Complete view has the Sources box instead (`src/lib/shows/sources-box.ts`, HSA-634).
 * Pure: no database, no React.
 */
import type { PublicCitationKind } from "@/lib/data/public/show-types";
import { contributorCredit, recordingTypeName } from "@/lib/data/wording";

/** The words for one citation's kind of evidence. */
export function evidenceLabel(citation: PublicCitationKind): string {
  if (citation.recordingType !== null) {
    const recording = citation.recordingType ? recordingTypeName(citation.recordingType) : "recording";
    return citation.hasContributor ? `${recording}, listened` : recording;
  }
  if (citation.sourceKind !== null) return citation.sourceKind || "source";
  return "contributor's report";
}

/** The distinct kinds of evidence, in the order the citations first give them. Empty when there is no citation. */
export function sourcesLine(citations: PublicCitationKind[]): string[] {
  return [...new Set(citations.map(evidenceLabel))];
}

/** The title of the citation's source when the source is public: none or one. Both lists below read it. */
function titleOf(citation: PublicCitationKind): string[] {
  return citation.sourceTitle ? [citation.sourceTitle] : [];
}

/**
 * The title of each public source the citations name, once each, in the order the citations first
 * give them: the source list of the show's JSON-LD. The Sources and credits card names the same
 * titles (`sourceCredits`).
 */
export function sourceTitles(citations: PublicCitationKind[]): string[] {
  return [...new Set(citations.flatMap(titleOf))];
}

/**
 * The names behind the citations: each public source's title, and "From Jane Doe" for each public
 * contributor. Each once, in the order the citations first give them. A private source or person
 * is never named.
 */
export function sourceCredits(citations: PublicCitationKind[]): string[] {
  const out = citations.flatMap((citation) => [
    ...titleOf(citation),
    ...(citation.contributor ? [contributorCredit(citation.contributor)] : []),
  ]);
  return [...new Set(out)];
}
