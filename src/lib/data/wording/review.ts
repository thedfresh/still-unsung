/** Plain words for the admin and the show review page. Pure functions: no database, no React. */

const DELIVERY: Record<string, string> = {
  SUNG: "sung",
  SUNG_A_CAPPELLA: "sung a cappella",
  PLAYED: "played, no words",
  SPOKEN: "spoken",
  RECORDING_PLAYED: "recording played",
};

/** The delivery in words. An empty delivery is the work's default and shows as nothing. */
export function deliveryWords(value: string | null | undefined): string | null {
  return value ? (DELIVERY[value] ?? value.toLowerCase()) : null;
}

const SHOW_STATUS: Record<string, string> = {
  TOOK_PLACE: "took place",
  CANCELED: "canceled",
  SPURIOUS: "spurious (the show never happened)",
  UNKNOWN: "not known",
};

/**
 * The show statuses as a choice list, in the editor's words: the show editor's status field and
 * the admin show list's status filter (HSA-404).
 */
export const SHOW_STATUS_OPTIONS = [
  { value: "TOOK_PLACE", label: "Took place" },
  { value: "CANCELED", label: "Canceled" },
  { value: "SPURIOUS", label: "Spurious (never happened)" },
  { value: "UNKNOWN", label: "Not known" },
] as const;

export type ShowStatusValue = (typeof SHOW_STATUS_OPTIONS)[number]["value"];

/** The stored status values, for a schema that reads one. */
export const SHOW_STATUS_VALUES = SHOW_STATUS_OPTIONS.map((option) => option.value) as [ShowStatusValue, ...ShowStatusValue[]];

export function showStatusWords(value: string): string {
  return SHOW_STATUS[value] ?? value.toLowerCase();
}

/**
 * A show card's status line: "Canceled", "Spurious (probable)". Null for a show that took place
 * and is confirmed: the card says nothing.
 */
export function cardStatusWords(status: string, certainty: string): string | null {
  if (status === "TOOK_PLACE" && certainty === "CONFIRMED") return null;
  const words = showStatusWords(status);
  return `${capitalize(words)}${certainty === "CONFIRMED" ? "" : ` (${certainty.toLowerCase()})`}`;
}

/** The extent in words. COMPLETE is the presumed default and shows as nothing. */
export function extentWords(value: string): string | null {
  return value === "COMPLETE" ? null : value.toLowerCase();
}

/** An enum value as lower-case words: `SEGMENT_CUT_MARKS` becomes "segment cut marks". */
export function enumWords(value: string): string {
  return value.toLowerCase().replace(/_/g, " ");
}

/** The mark after a segment that runs into the next one. */
export function joinMark(value: string): string | null {
  return value === "RUNS_INTO" ? ">" : null;
}

/** The cut marks of a segment in words: only what is set. */
export function cutWords(row: { cutAtStart: boolean; cutAtEnd: boolean; hasGaps: boolean }): string[] {
  const out: string[] = [];
  if (row.cutAtStart) out.push("cut at the start");
  if (row.cutAtEnd) out.push("cut at the end");
  if (row.hasGaps) out.push("has gaps");
  return out;
}

export interface OriginInput {
  path: "ADMIN" | "MCP" | "IMPORT" | string;
  role: string;
  when: Date;
  ownKnowledge: boolean;
  sourceTitle: string | null;
  recordingName: string | null;
  contributorName: string | null;
  place: string | null;
  /** Set when the recording is of the show that the page is about: no show date is repeated. */
  ownShowRecording?: { type: string | null } | null;
}

/** A recording named by its type, as it has no description (item 139): "SBD recording of …", or "SBD recording". */
export function recordingName(type: string | null, of?: string): string {
  return `${type ? `${type} ` : ""}recording${of ? ` ${of}` : ""}`;
}

/** A recording of the show being edited, by type and ID: "SBD recording #12", or "SBD recording (new)" before it is saved. */
export function recordingRef(type: string | null, id: number | null): string {
  return `${recordingName(type)}${id === null ? " (new)" : ` #${id}`}`;
}

/** The first letter in capitals. */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * One short line that says where a record came from, for example
 * `Added by the agent on 2026-11-25 from the FM recording of the show on 1990-01-02`.
 */
export function describeOrigin(input: OriginInput): string {
  const who = input.path === "IMPORT" ? "the import" : input.role === "AGENT" ? "the agent" : "an admin";
  const evidence: string[] = [];
  if (input.sourceTitle) evidence.push(`the source "${input.sourceTitle}"`);
  if (input.ownShowRecording) {
    evidence.push(`this show's ${input.ownShowRecording.type ? `${input.ownShowRecording.type} ` : ""}recording`);
  } else if (input.recordingName) evidence.push(`the ${input.recordingName}`);
  if (input.contributorName) evidence.push(`${input.contributorName}`);
  if (input.ownKnowledge) evidence.push("own knowledge");
  let line = `Added by ${who} on ${input.when.toISOString().slice(0, 10)}`;
  if (evidence.length > 0) line += ` from ${evidence.join(" and ")}`;
  if (input.place) line += ` (${input.place})`;
  return line;
}
