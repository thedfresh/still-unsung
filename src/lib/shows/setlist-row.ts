import { entryRole } from "@/lib/membership/members";
import type { DraftSegment } from "./draft";
import { isWholeRow, scopeWords } from "./draft-vocals";
import { certaintyNote } from "@/lib/data/wording/dates";
import type { SegmentDraft } from "./edit-edits";
import { liveRenditions, lyricsOf } from "./draft-lyrics";
import { renditionCountWords } from "@/lib/data/wording/passages";

/**
 * What one setlist row shows, worked out from its draft segment. Pure functions: no database,
 * no React. A row is in one of six states:
 * - `blank`: a new row with nothing typed yet. It saves nothing.
 * - `unresolved`: a title is typed, or was cleared, and no work, talk or unknown song is chosen.
 * - `work`: a work of the catalogue is picked.
 * - `newWork`: a work to make in the same save, named by the title.
 * - `talk`: a spoken segment with no work.
 * - `unknown`: a song with no work (the unknown-song choice, never a fake work).
 */
export type RowState = "blank" | "unresolved" | "work" | "newWork" | "talk" | "unknown";

export const DELIVERY_WORDS: Record<string, string> = {
  SUNG: "sung",
  SUNG_A_CAPPELLA: "sung a cappella",
  PLAYED: "played, no words",
  SPOKEN: "spoken",
  RECORDING_PLAYED: "a recording played",
};

export function rowState(segment: DraftSegment): RowState {
  if (segment.typed !== undefined) return segment.id === null && segment.typed.trim() === "" ? "blank" : "unresolved";
  if (segment.newWork) return "newWork";
  if (segment.values.workId !== null) return "work";
  return segment.values.delivery === "SPOKEN" ? "talk" : "unknown";
}

/** The text of the title field. */
export function titleText(segment: DraftSegment): string {
  switch (rowState(segment)) {
    case "blank":
    case "unresolved":
      return segment.typed ?? "";
    case "talk":
      return "Talk";
    case "unknown":
      return "Unknown song";
    default:
      return segment.workLabel ?? "";
  }
}

/** A title that no work, talk or unknown song takes yet. */
export const isUnresolved = (segment: DraftSegment) => rowState(segment) === "unresolved";
export const isBlankRow = (segment: DraftSegment) => rowState(segment) === "blank";

/**
 * The exceptions of who played and sang, from the draft: "+ name" for a guest, "name sings" for a
 * guest who sings, "− name" for a person not on this song, "lead: name" for a lead vocal, with its
 * passage or description when it leads only part of the song ("lead: name (passage: bridge)"). A guest
 * or a member comes from `entryRole` of the membership module. The plain lineup gives no chip.
 */
export function whoChips(segment: DraftSegment, memberIds: ReadonlySet<number>): string[] {
  const entries = (segment.lineup ?? []).filter((entry) => !entry.removed);
  const guests = entries.filter((entry) => entryRole({ personId: entry.personId, absent: entry.absent, memberOverride: entry.memberOverride ?? null }, memberIds) === "guest");
  const lead = (segment.vocals ?? []).filter((vocal) => !vocal.removed && vocal.role === "LEAD");
  return [
    ...guests.map((entry) => `+ ${entry.personLabel}`),
    ...guests.filter((entry) => entry.sings).map((entry) => `${entry.personLabel} sings`),
    ...entries.filter((entry) => entry.absent).map((entry) => `− ${entry.personLabel}`),
    ...lead.map((vocal) => `lead: ${vocal.personLabel ?? "unknown"}${isWholeRow(vocal) ? "" : ` (${scopeWords(vocal)})`}`),
  ];
}

/** The group of the segment panel that holds a tag's fact (HSA-503): a click on the tag opens the panel there. */
export type PanelGroup = "words" | "how" | "who" | "notes";

/** The tone of a tag: plain, amber for a doubt, grey for a row readers cannot see (the colour roles). */
export type TagTone = "plain" | "doubt" | "notpublic";

/** One tag of a setlist row: what differs from the default, in words, with its panel group and tone. */
export interface RowTag {
  label: string;
  group: PanelGroup;
  tone: TagTone;
}

const tag = (label: string, group: PanelGroup, tone: TagTone = "plain"): RowTag => ({ label, group, tone });

/** A fact with its how sure: amber when how sure is not "confirmed". */
const sureTag = (label: string, certainty: string, group: PanelGroup): RowTag => tag(`${label}${certaintyNote(certainty)}`, group, certainty === "CONFIRMED" ? "plain" : "doubt");

/**
 * The tags of how sure, where the words and tune come from, and who spoke it (HSA-229). The row
 * names the speaker only when it is not Robert Hunter, the default: no person, or Hunter named.
 */
function detailTags(values: SegmentDraft, hasWork: boolean, hunterId: number | null): RowTag[] {
  const tags: RowTag[] = [];
  if (values.playedCertainty !== "CONFIRMED") tags.push(sureTag("played", values.playedCertainty, "how"));
  if (hasWork && values.workCertainty !== "CONFIRMED") tags.push(sureTag("work", values.workCertainty, "words"));
  if (values.wordsFrom) tags.push(sureTag(`words from ${values.wordsFrom.label}`, values.wordsFromCertainty, "words"));
  if (values.tuneFrom) tags.push(sureTag(`tune from ${values.tuneFrom.label}`, values.tuneFromCertainty, "words"));
  const by = values.delivery === "SPOKEN" ? "spoken by" : "by";
  const speaker = values.deliveredBy && values.deliveredBy.id !== hunterId ? values.deliveredBy : null;
  if (speaker) tags.push(sureTag(`${by} ${speaker.label}`, values.deliveredByCertainty, "who"));
  else if (values.deliveredByCertainty !== "CONFIRMED") tags.push(sureTag("speaker", values.deliveredByCertainty, "who"));
  return tags;
}

/**
 * The tags of a row (HSA-503): only what differs from the default, each with the segment panel's
 * group that holds it. A delivery other than the work's default (a work with none is sung), an
 * extent other than complete (talk has none), a cut at the start or end, gaps, how sure when not
 * confirmed (amber), where the words and tune come from, a speaker other than Hunter, who played
 * and sang when it differs (`whoChips`), the count of its renditions (HSA-372), and "not public"
 * (grey) when readers cannot see the row. The rest of the facts are in the segment panel.
 */
export function rowTags(segment: DraftSegment, memberIds: ReadonlySet<number> = new Set(), hunterId: number | null = null): RowTag[] {
  const state = rowState(segment);
  if (state === "blank" || state === "unresolved") return [];
  const { values } = segment;
  const hasWork = state === "work" || state === "newWork";
  const fallback = hasWork ? (segment.workDefaultDelivery ?? "SUNG") : null;
  const tags: RowTag[] = [];
  if (hasWork && values.delivery !== "" && values.delivery !== fallback) tags.push(tag(DELIVERY_WORDS[values.delivery] ?? values.delivery.toLowerCase(), "how"));
  if (state !== "talk" && values.extent !== "COMPLETE") tags.push(tag(values.extent.toLowerCase(), "how"));
  if (values.cutAtStart) tags.push(tag("cut at start", "how"));
  if (values.cutAtEnd) tags.push(tag("cut at end", "how"));
  if (values.hasGaps) tags.push(tag("gaps", "how"));
  tags.push(...detailTags(values, hasWork, hunterId));
  tags.push(...whoChips(segment, memberIds).map((label) => tag(label, "who")));
  // HSA-372: the renditions of this row, counted ("1 rendition"); nothing else about the words shows on the line.
  const renditions = liveRenditions(segment).length;
  if (renditions > 0) tags.push(tag(renditionCountWords(renditions), "words"));
  if (!values.publicMark) tags.push(tag(NOT_PUBLIC_TAG, "notes", "notpublic"));
  return tags;
}

/**
 * The change mark of a setlist row (HSA-534): its own, else "changed" when one of its words-sung
 * records changed (a passage covered, a variant tick, a rendition), so the words-sung switch turns
 * that row green and no other. A citation of the row added, edited or taken off marks it too
 * (HSA-539): a one-tap cite with a source in hand turns its row green.
 */
export function rowMark<K extends string>(segment: DraftSegment, marks: ReadonlyMap<string, K>, changed: K, citations: readonly { key: string }[] = []): K | undefined {
  const own = marks.get(segment.key);
  if (own) return own;
  const lyrics = lyricsOf(segment);
  return [...lyrics.portion, ...lyrics.ticks, ...lyrics.renditions, ...citations].some((record) => marks.has(record.key)) ? changed : undefined;
}

/** The tag of a row that readers cannot see (HSA-351). */
export const NOT_PUBLIC_TAG = "not public";

/** The words of a row's tags that differ from the default facts: every tag but "not public". */
export function chipsOf(segment: DraftSegment, memberIds: ReadonlySet<number> = new Set(), hunterId: number | null = null): string[] {
  return rowTags(segment, memberIds, hunterId)
    .filter((one) => one.tone !== "notpublic")
    .map((one) => one.label);
}
