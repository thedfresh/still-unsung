/**
 * Citations in words, for the Sources view of a show (HSA-260). Pure: no database, no React. A
 * citation's excerpt is private and is never in the input. Nothing is called "verified" (item 29).
 */
import type { PublicCertainty, PublicCitation } from "@/lib/data/public/show-types";
import { publicCertaintyWords } from "./dates";
import { capitalize, recordingName as recordingTitle } from "./review";

/** The claim a citation's aspect supports, in words. */
const ASPECT: Record<string, string> = {
  SHOW_DATE: "the date",
  SHOW_TIME: "the time",
  SHOW_PLACE: "the place",
  SHOW_STATUS: "that it took place",
  SHOW_SETLIST: "the setlist",
  SHOW_LINEUP: "the lineup",
  SHOW_BILLING: "the billing",
  SHOW_HUNTER_PERFORMED: "whether Hunter performed",
  SET_TYPE: "the set type",
  SET_BAND: "the band of the set",
  SET_INCOMPLETE_REASON: "why the setlist is incomplete",
  SEGMENT_IDENTIFICATION: "which song it is",
  SEGMENT_PLAYED: "that it was played",
  SEGMENT_WORDS: "the words",
  SEGMENT_EXTENT: "how much was played",
  SEGMENT_CUT_MARKS: "the cuts in the recording",
  SEGMENT_VERSION: "the version",
  SEGMENT_JOIN: "how it runs into the next",
  SEGMENT_VOCALS: "who sang",
  SEGMENT_DELIVERED_BY: "who spoke or performed it",
  WORK_CREDIT: "the credit",
  WORK_DATE: "the date of the work",
  VERSION_WORDING: "the wording",
  VERSION_FIRST_KNOWN_FROM: "first known from",
  VERSION_CHANGED_BY: "who changed it",
  VARIANT_FIRST_KNOWN_FROM: "first known from",
  VARIANT_ORIGIN: "its origin",
  RENDITION_FIRST_KNOWN_FROM: "first known from",
  RENDITION_ORIGIN: "its origin",
};

export function aspectWords(aspect: string | null): string | null {
  return aspect ? (ASPECT[aspect] ?? aspect.toLowerCase().replaceAll("_", " ")) : null;
}

/**
 * A fact of a named record, where "<words> of <record>" reads badly (HSA-364): "that the show took
 * place", not "that it took place of the show". Any other aspect reads "<words> of <record>".
 */
const FACT_OF: Record<string, (name: string) => string> = {
  SHOW_STATUS: (n) => `that ${n} took place`,
  SHOW_HUNTER_PERFORMED: (n) => `whether Hunter performed at ${n}`,
  SET_BAND: (n) => `the band of ${n}`,
  SET_INCOMPLETE_REASON: (n) => `why the setlist of ${n} is incomplete`,
  SEGMENT_IDENTIFICATION: (n) => `which song ${n} is`,
  SEGMENT_PLAYED: (n) => `that ${n} was played`,
  SEGMENT_EXTENT: (n) => `how much of ${n} was played`,
  SEGMENT_CUT_MARKS: (n) => `the cuts in the recording of ${n}`,
  SEGMENT_JOIN: (n) => `how ${n} runs into the next`,
  SEGMENT_VOCALS: (n) => `the vocals of ${n}`,
  SEGMENT_DELIVERED_BY: (n) => `who spoke or performed ${n}`,
  WORK_DATE: (n) => `the date of ${n}`,
  VERSION_FIRST_KNOWN_FROM: (n) => `where ${n} is first known from`,
  VERSION_CHANGED_BY: (n) => `who changed ${n}`,
  VARIANT_FIRST_KNOWN_FROM: (n) => `where ${n} is first known from`,
  VARIANT_ORIGIN: (n) => `the origin of ${n}`,
  RENDITION_FIRST_KNOWN_FROM: (n) => `where ${n} is first known from`,
  RENDITION_ORIGIN: (n) => `the origin of ${n}`,
};

/** One fact of a named record in words: "the date of the show", "the band of set 1", "the whole of set 2" (aspect null). */
export function factOfRecord(aspect: string | null, name: string): string {
  if (aspect === null) return `the whole of ${name}`;
  const phrase = FACT_OF[aspect];
  return phrase ? phrase(name) : `${aspectWords(aspect)} of ${name}`;
}

function sentence(text: string): string {
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}

export function recordingHeading(type: string | null): string {
  return capitalize(recordingTitle(type));
}

/**
 * One line of a footnote of the Sources view. Plain words are generated. A line with a `note` holds
 * the curator's own note on the citation: Markdown, shown through `PublicText`.
 */
export type SourceLine = string | { text: string; note: string };

/** One citation in words: the source or the recording, its place, the contributor and the date. The curator's note is not in it. */
function citationFacts(c: PublicCitation): string {
  const parts: string[] = [];
  if (c.source) parts.push(`${c.source.title}${c.source.kind ? ` (${c.source.kind})` : ""}`);
  if (c.recording) parts.push(recordingHeading(c.recording.type));
  let text = parts.length > 0 ? parts.join(", ") : `Report by ${c.contributor ?? "a contributor"}`;
  if (c.place) text += `, at ${c.place}`;
  if (parts.length > 0 && c.hasContributor) {
    text += `${c.recording ? ": listened by" : "; reported by"} ${c.contributor ?? "a contributor"}`;
  }
  if (c.citedOn) text += `, on ${c.citedOn}`;
  return sentence(text);
}

/** One citation as a footnote line: its facts, and the curator's note kept apart. */
export function citationText(c: PublicCitation): SourceLine {
  const note = c.note?.trim();
  return note ? { text: citationFacts(c), note: sentence(note) } : citationFacts(c);
}

/** A citation line with its claim in front, when the footnote holds more than one claim. */
export function citedLine(c: PublicCitation, prefix: string | null): SourceLine {
  const line = citationText(c);
  if (!prefix) return line;
  const head = `${capitalize(prefix)}: `;
  return typeof line === "string" ? `${head}${line}` : { ...line, text: `${head}${line.text}` };
}

/** "Which song it is: possible, judged from the sources in this note." Null for a confirmed claim. */
export function certaintyLine(what: string, certainty: PublicCertainty, cited: boolean): string | null {
  const words = publicCertaintyWords(certainty);
  if (!words) return null;
  const who = cited ? "judged from the sources in this note" : "the curator's judgment; no source is recorded";
  return `${capitalize(what)}: ${words}, ${who}.`;
}

/** The entries a citation adds to the full source list: its source, its recording, or its contributor. */
export function sourceKeys(c: PublicCitation): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  if (c.source) out.push({ key: `source-${c.source.id}`, label: `${c.source.title}${c.source.kind ? ` (${c.source.kind})` : ""}` });
  if (c.recording) out.push({ key: `recording-${c.recording.id}`, label: recordingHeading(c.recording.type) });
  if (!c.source && !c.recording) {
    out.push({ key: `contributor-${c.contributor ?? ""}`, label: c.contributor ? `Report by ${c.contributor}` : "Report by a contributor who is not named" });
  }
  return out;
}
