import { sourceTypeOf, tidyName, type ArchiveFields, type SourceType } from "./proposals.ts";

// HSA-213 (data-model item 155): the shape of the private recordings data file, and the rules that
// build it from what the Live Music Archive and Relisten say about each item. Pure logic, no
// network: `fetch-items.ts` fetches and calls this. The import (HSA-465) reads the file.
//
// The file itself is private (still-unsung-private `data/recordings/`). It lists every item of the
// archive's `RobertHunter` collection. Data from Relisten and the Live Music Archive: credit both
// wherever it shows.

/** One archive item: one transfer of one source. */
export interface ArchiveItemEntry {
  /** The archive.org identifier: the item's address is https://archive.org/details/<identifier>. */
  identifier: string;
  /** The item's date as the archive gives it: YYYY-MM-DD, or shorter when partial. */
  date: string;
  /** "early" or "late" when the item's name or title says which show of the night it is. */
  timeOfDay: "early" | "late" | null;
  /** True when the name says it covers more than one show of the night ("pre-early-late"). */
  coversSeveralShows: boolean;
  title: string | null;
  type: SourceType | null;
  taper: string | null;
  transferrer: string | null;
  /** The source and lineage, as the archive's uploader wrote them. */
  source: string | null;
  lineage: string | null;
  /** The text for the recording's source description: source and lineage, one per line. */
  sourceDescription: string | null;
  /** The etree source number (db.etree.org/shn/<shnId>), from the item's name. */
  shnId: string | null;
  /** 16 or 24, from Relisten's FLAC type, the item's name or its file formats. */
  bitDepth: 16 | 24 | null;
  /** On a 24-bit item: the 16-bit item of the same source. That item is the recording; this one is its extra link. */
  copyOf: string | null;
  /** Running time in seconds, from Relisten or the item's files. */
  lengthSeconds: number | null;
  /** True when Relisten lists the item. */
  inRelisten: boolean;
  /** When the item was added to the archive (YYYY-MM-DD). */
  addedDate: string | null;
}

/** A date with 16-bit and 24-bit items that could not be paired: the user decides. */
export interface UndecidedPair {
  date: string;
  timeOfDay: "early" | "late" | null;
  identifiers: string[];
  reason: string;
}

export interface RecordingsFile {
  credit: string;
  /** How many items the archive's search reported; equals items.length. */
  collectionCount: number;
  items: ArchiveItemEntry[];
  undecidedPairs: UndecidedPair[];
  /** shn IDs that more than one item's name gives. */
  sharedShnIds: Array<{ shnId: string; identifiers: string[] }>;
}

export const CREDIT = "Recording data from the Live Music Archive (archive.org) and Relisten (relisten.net).";

/** What the fetch script gathered for one item, from the archive's metadata and Relisten. */
export interface RawItem {
  identifier: string;
  archive: ArchiveFields;
  /** Relisten's source for this item, when it lists one. */
  relisten?: {
    source?: string;
    lineage?: string;
    taper?: string;
    transferrer?: string;
    flac_type?: string;
    is_soundboard?: boolean;
    duration?: number;
  };
  /** Running time from the item's files, when Relisten gives none. */
  filesLengthSeconds?: number | null;
}

const clean = (text: string | undefined): string | null => {
  const value = (text ?? "").trim().replace(/[ \t]+/g, " ");
  return value && !/^(unknown|n\/?a|none|\?)$/i.test(value) ? value : null;
};

/** The etree source number in an item's name: a part of only digits, 4 to 7 long ("rh1978-09-29.98438.sbd"). */
export function shnIdOf(identifier: string): string | null {
  const parts = identifier.split(".").slice(1);
  const found = parts.filter((part) => /^\d{4,7}$/.test(part));
  return found.length === 1 ? found[0] : null;
}

/** 16 or 24 bits: Relisten's FLAC type first, then the name, then the file formats. */
export function bitDepthOf(identifier: string, flacType?: string, formats: string[] = []): 16 | 24 | null {
  if (flacType === "Flac24Bit") return 24;
  if (flacType === "Flac16Bit") return 16;
  const name = identifier.toLowerCase();
  if (/flac24|24bit|(^|\.)24(44|48|88|96)(\.|$)|\.2496(\.|$)/.test(name)) return 24;
  if (/flac16|16bit|(^|\.)16(44|48)(\.|$)/.test(name)) return 16;
  if (formats.includes("24bit Flac")) return 24;
  if (formats.includes("Flac")) return 16;
  return null;
}

/** Which show of the night: "early", "late", or several when the name says both ("pre-early-late"). */
export function timeOfDayFrom(identifier: string, title?: string): { timeOfDay: "early" | "late" | null; coversSeveralShows: boolean } {
  const text = `${identifier} ${title ?? ""}`.toLowerCase();
  const early = /(^|[^a-z])early/.test(text);
  const late = /(^|[^a-z])late(show)?([^a-z]|$)/.test(text);
  if (early && late) return { timeOfDay: null, coversSeveralShows: true };
  return { timeOfDay: early ? "early" : late ? "late" : null, coversSeveralShows: false };
}

/** Source and lineage, one per line; a lineage that repeats the source is not repeated. */
export function sourceDescriptionOf(source: string | null, lineage: string | null): string | null {
  const lines: string[] = [];
  if (source) lines.push(`Source: ${source}`);
  if (lineage && lineage !== source) lines.push(`Lineage: ${lineage}`);
  return lines.length > 0 ? lines.join("\n") : null;
}

/** One entry of the file from what was fetched. Relisten's fields win; the archive's fill gaps. */
export function entryOf(raw: RawItem): ArchiveItemEntry {
  const r = raw.relisten;
  const a = raw.archive;
  const source = clean(r?.source) ?? clean(a.source);
  const lineage = clean(r?.lineage) ?? clean(a.lineage);
  const { timeOfDay, coversSeveralShows } = timeOfDayFrom(raw.identifier, a.title);
  const type = sourceTypeOf({ identifier: raw.identifier, source: source ?? undefined, lineage: lineage ?? undefined }) ?? (r?.is_soundboard ? "SBD" : null);
  const seconds = r?.duration && r.duration > 0 ? Math.round(r.duration) : (raw.filesLengthSeconds ?? null);
  return {
    identifier: raw.identifier,
    date: (a.date ?? "").slice(0, 10),
    timeOfDay,
    coversSeveralShows,
    title: clean(a.title),
    type,
    taper: tidyName(r?.taper ?? undefined) ?? tidyName(a.taper),
    transferrer: tidyName(r?.transferrer ?? undefined) ?? tidyName(a.transferer),
    source,
    lineage,
    sourceDescription: sourceDescriptionOf(source, lineage),
    shnId: shnIdOf(raw.identifier),
    bitDepth: bitDepthOf(raw.identifier, r?.flac_type, a.format),
    copyOf: null,
    lengthSeconds: seconds,
    inRelisten: Boolean(r),
    addedDate: clean(a.addeddate)?.slice(0, 10) ?? null,
  };
}

const squash = (text: string | null) => (text ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** An item's name without its shn ID and its FLAC tag: two transfers of one source often share it. */
export function nameStem(identifier: string): string {
  return identifier
    .toLowerCase()
    .split(".")
    .filter((part) => !/^\d{4,7}$/.test(part) && !/^flac\w*$/.test(part) && !/^(16|24)(44|48|88|96)$|^(16|24)bit$/.test(part))
    .join(".");
}

/**
 * How strongly two items look like transfers of one source: "strong" for the same full lineage, or
 * the same name stem or consecutive shn IDs with running times within 2%; "weak" for only the same
 * taper and running time; null otherwise.
 */
export function sourceMatch(a: ArchiveItemEntry, b: ArchiveItemEntry): "strong" | "weak" | null {
  if (a.type !== null && b.type !== null && a.type !== b.type) return null;
  // A lineage this short is a placeholder ("see text file", "Various"), not evidence.
  if (a.lineage && b.lineage && squash(a.lineage).length >= 20 && squash(a.lineage) === squash(b.lineage)) return "strong";
  const closeLength = a.lengthSeconds !== null && b.lengthSeconds !== null && Math.abs(a.lengthSeconds - b.lengthSeconds) <= Math.max(a.lengthSeconds, b.lengthSeconds) * 0.02;
  if (!closeLength) return null;
  const consecutive = a.shnId !== null && b.shnId !== null && Math.abs(Number(a.shnId) - Number(b.shnId)) === 1;
  if (consecutive || nameStem(a.identifier) === nameStem(b.identifier)) return "strong";
  return a.taper !== null && squash(a.taper) === squash(b.taper) ? "weak" : null;
}

/**
 * Pairs each 24-bit item with the 16-bit item of the same source on its date and show of the night
 * (item 155). A pair is made only when exactly one 16-bit item matches (strong matches first); other cases on a date where
 * an unpaired 16-bit and an unpaired 24-bit item remain are listed for the user.
 */
export function pairCopies(items: ArchiveItemEntry[]): { items: ArchiveItemEntry[]; undecided: UndecidedPair[] } {
  const out = items.map((item) => ({ ...item, copyOf: null as string | null }));
  const groups = new Map<string, ArchiveItemEntry[]>();
  for (const item of out) {
    const key = `${item.date}|${item.timeOfDay ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const undecided: UndecidedPair[] = [];
  for (const group of groups.values()) {
    const sixteen = group.filter((item) => item.bitDepth === 16);
    const taken = new Set<string>();
    for (const item of group.filter((i) => i.bitDepth === 24)) {
      const open = sixteen.filter((other) => !taken.has(other.identifier));
      const strong = open.filter((other) => sourceMatch(item, other) === "strong");
      const matches = strong.length > 0 ? strong : open.filter((other) => sourceMatch(item, other) === "weak");
      if (matches.length !== 1) continue;
      item.copyOf = matches[0].identifier;
      taken.add(matches[0].identifier);
    }
    const loose24 = group.filter((i) => i.bitDepth === 24 && i.copyOf === null);
    const loose16 = sixteen.filter((i) => !taken.has(i.identifier));
    if (loose24.length > 0 && loose16.length > 0) {
      undecided.push({
        date: group[0].date,
        timeOfDay: group[0].timeOfDay,
        identifiers: [...loose16, ...loose24].map((i) => i.identifier).sort(),
        reason: "16-bit and 24-bit items on one date that do not clearly share a source",
      });
    }
  }
  return { items: out, undecided };
}

/** The whole file, in a fixed order (by date, then identifier), so a refresh diffs cleanly. */
export function buildFile(raws: RawItem[], collectionCount: number): RecordingsFile {
  const { items, undecided } = pairCopies(raws.map(entryOf));
  items.sort((a, b) => a.date.localeCompare(b.date) || a.identifier.localeCompare(b.identifier));
  undecided.sort((a, b) => a.date.localeCompare(b.date) || (a.timeOfDay ?? "").localeCompare(b.timeOfDay ?? ""));
  const byShn = new Map<string, string[]>();
  for (const item of items) if (item.shnId) byShn.set(item.shnId, [...(byShn.get(item.shnId) ?? []), item.identifier]);
  const sharedShnIds = [...byShn].filter(([, ids]) => ids.length > 1).map(([shnId, identifiers]) => ({ shnId, identifiers }));
  return { credit: CREDIT, collectionCount, items, undecidedPairs: undecided, sharedShnIds };
}
