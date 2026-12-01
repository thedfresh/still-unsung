/**
 * The old site's archive of a show (`Show.legacyData`, item 120), as labelled read-only parts for
 * the show editor. The stored JSON has no fixed schema, so this reads each known key with care and
 * skips anything else. A show with nothing to show gives null, so the editor draws no box.
 */
export interface LegacyPart {
  label: string;
  /** Text shown as written, with line breaks kept. */
  text?: string;
  /** One line per item. */
  lines?: string[];
}

const asText = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = typeof value === "string" ? value : typeof value === "number" ? String(value) : JSON.stringify(value, null, 2);
  return text.trim() === "" ? null : text;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A raw entry. An object gives one "key: value" line per key, in stored order; a nested value is compact JSON. */
function rawText(value: unknown): string | null {
  if (!isObject(value)) return asText(value);
  const lines = Object.entries(value).flatMap(([key, item]) => {
    if (item === null || item === undefined) return [];
    const shown = typeof item === "string" || typeof item === "number" || typeof item === "boolean" ? String(item) : JSON.stringify(item);
    return shown.trim() === "" ? [] : [`${key}: ${shown}`];
  });
  return lines.length > 0 ? lines.join("\n") : null;
}

function contributorLine(item: unknown): string | null {
  if (typeof item === "string") return asText(item);
  if (typeof item !== "object" || item === null) return null;
  const row = item as Record<string, unknown>;
  const name = asText(row.name) ?? "Unnamed contributor";
  const extras = [asText(row.description), asText(row.privateNotes)].filter((x): x is string => x !== null);
  return extras.length > 0 ? `${name}: ${extras.join(" · ")}` : name;
}

const linesOf = (value: unknown, one: (item: unknown) => string | null): string[] =>
  Array.isArray(value) ? value.map(one).filter((x): x is string => x !== null) : [];

export function legacyParts(data: unknown): LegacyPart[] | null {
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const json = data as Record<string, unknown>;
  const parts: LegacyPart[] = [];
  const credits = linesOf(json.contributors, contributorLine);
  if (credits.length > 0) parts.push({ label: "Contributor credits", lines: credits });
  const text = (label: string, value: unknown, read = asText) => {
    const found = read(value);
    if (found !== null) parts.push({ label, text: found });
  };
  text("Raw entry", json.rawData, rawText);
  text("Raw entry from GDSets", json.rawDataGdsets, rawText);
  text("Old private notes", json.privateNotes);
  text("Original billing text", json.billing);
  const lines = linesOf(json.contributorLinesInPublicNotes, asText);
  if (lines.length > 0) parts.push({ label: "Contributor lines moved out of the public notes", lines });
  text("etree show ID", json.etreeShowId);
  return parts.length > 0 ? parts : null;
}
