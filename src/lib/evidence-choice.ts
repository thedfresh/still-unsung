import type { Evidence } from "@/lib/validation/content";

/** What the user picked in the evidence picker. The picker and the save share this shape. */
export type EvidenceChoice =
  | { kind: "own" }
  /** A recent choice, kept as the evidence itself: a refresh that reorders the list cannot change it. */
  | { kind: "recent"; evidence: Evidence }
  /** `id` is the picked record's ID as text, "" before a pick. `label` is its name, for the picker (HSA-454: nobody types an ID). */
  | { kind: "other"; type: "source" | "recording" | "contributor"; id: string; place: string; label?: string };

/** The default choice: "my own knowledge" is the quick one. */
export const OWN_KNOWLEDGE: EvidenceChoice = { kind: "own" };

const ID_FIELD = { source: "sourceId", recording: "recordingId", contributor: "contributorId" } as const;

export const OTHER_LABEL = { source: "Source", recording: "Recording", contributor: "Contributor" } as const;

/** The evidence a changeset stores, as its columns hold it. */
export interface StoredEvidence {
  ownKnowledge: boolean;
  sourceId: number | null;
  recordingId: number | null;
  contributorId: number | null;
  place: string | null;
}

/**
 * The picker's choice for a stored evidence (HSA-395: an agent's proposal copied into a draft
 * keeps the agent's evidence). One source, recording or contributor is the "other" choice, so the
 * picker shows it; own knowledge is the quick choice; anything else is kept as it is.
 */
export function choiceOfEvidence(stored: StoredEvidence): EvidenceChoice {
  const named = (["source", "recording", "contributor"] as const).filter((type) => stored[ID_FIELD[type]] !== null);
  if (stored.ownKnowledge && named.length === 0) return OWN_KNOWLEDGE;
  if (!stored.ownKnowledge && named.length === 1) return { kind: "other", type: named[0], id: String(stored[ID_FIELD[named[0]]]), place: stored.place ?? "" };
  const evidence: Evidence = {
    ...(stored.ownKnowledge ? { ownKnowledge: true } : {}),
    ...Object.fromEntries(named.map((type) => [ID_FIELD[type], stored[ID_FIELD[type]]])),
    ...(stored.place ? { place: stored.place } : {}),
  };
  return { kind: "recent", evidence };
}

/**
 * Turn the choice into the evidence of a save, or into a message for the form. The server checks
 * it again: this only keeps an obvious mistake from costing a round trip.
 */
export function evidenceOf(choice: EvidenceChoice): { evidence: Evidence } | { error: string } {
  if (choice.kind === "own") return { evidence: { ownKnowledge: true } };
  if (choice.kind === "recent") return { evidence: choice.evidence };
  const id = Number(choice.id.trim());
  if (!Number.isInteger(id) || id <= 0) return { error: `Pick the ${OTHER_LABEL[choice.type].toLowerCase()} of the evidence.` };
  const place = choice.place.trim();
  return { evidence: { [ID_FIELD[choice.type]]: id, ...(place ? { place } : {}) } };
}

/** The choice in full words, for a conflict the curator settles: which source, recording or contributor, and the place. */
export function evidenceWords(choice: EvidenceChoice): string {
  if (choice.kind === "own") return "my own knowledge";
  const evidence = choice.kind === "recent" ? choice.evidence : (evidenceOf(choice) as { evidence?: Evidence }).evidence;
  if (!evidence) return `${OTHER_LABEL[(choice as { type: "source" | "recording" | "contributor" }).type].toLowerCase()} ${(choice as { id: string }).id}`;
  const named = (["source", "recording", "contributor"] as const).filter((type) => evidence[ID_FIELD[type]] !== undefined).map((type) => `${type} ${String(evidence[ID_FIELD[type]])}`);
  return [...(evidence.ownKnowledge ? ["my own knowledge"] : []), ...named].join(", ") + (evidence.place ? ` (${evidence.place})` : "");
}
