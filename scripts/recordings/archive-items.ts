import { sourceTypeOf, tidyName, type ArchiveFields, type SourceType } from "./proposals.ts";

// HSA-213 (data-model item 155): the shape of the private recordings data file, and the rules that
// build it from what the Live Music Archive and Relisten say about each item. Pure logic, no
// network: `fetch-items.ts` fetches and calls this. The import (HSA-465) reads the file.
//
// The file itself is private (still-unsung-private `data/recordings/`). It lists every item of the
// archive's `RobertHunter` and `Dinosaurs` collections. Data from Relisten and the Live Music Archive: credit both
// wherever it shows.

/** One archive item: one transfer of one source. */
export interface ArchiveItemEntry {
  /** The archive.org identifier: the item's address is https://archive.org/details/<identifier>. */
  identifier: string;
  /**
   * The archive collection the item is in: "RobertHunter" or "Dinosaurs". On a date with shows of
   * both bands, the import picks the show of this item's band.
   */
  collection: string;
  /**
   * The item's date: the archive's, YYYY-MM-DD, or shorter when partial. Where the name has 00 or
   * xx for the month or day, the archive's "01" there is filler and is dropped ("1977-01-01" from
   * "rh1977-00-00" becomes "1977").
   */
  date: string;
  /** The full date in the item's name, when it differs from `date`: one of the two is wrong. */
  nameDate: string | null;
  /** "early" or "late" when the item's name or title says which show of the night it is. */
  timeOfDay: "early" | "late" | null;
  /**
   * True when the item covers more than one show of the night: its name says so ("pre-early-late"),
   * or the user's correction does (`timeOfDay: "both"`). The recording belongs to each of them.
   */
  coversSeveralShows: boolean;
  /**
   * The shows the item covers, by their old IDs ("events:539"), when the user's correction names
   * them; empty otherwise. When set, the import attaches the item to exactly these shows: a night
   * can have three shows, or a show and an interview, where early and late cannot say which.
   */
  shows: string[];
  title: string | null;
  type: SourceType | null;
  /** The taper as the archive gives it (tidied): may name several people or none. */
  taper: string | null;
  /** The people in `taper`, one name each; empty for "Unknown …", "Various" or a text with roles. */
  tapers: string[];
  transferrer: string | null;
  /**
   * The source as the archive's uploader wrote it: the only source text the site shows. The
   * lineage is not kept (user, 2026-12-08); the user clears a source that is confusing or wrong.
   */
  source: string | null;
  /**
   * The etree source number (db.etree.org/shn/<shnId>), from the item's name, without leading
   * zeros. Where `sharedShnIds` lists it, more than one item gives it, so at least one is wrong.
   */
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
  /** The fields the user corrected (the corrections file); empty for most items. */
  corrected: string[];
  /** The user's note from the corrections file. */
  note: string | null;
}

/**
 * The user's corrections, by archive identifier: the shape the check page exports. A private file
 * (RECORDINGS_CORRECTIONS_FILE) holds them, so a rerun keeps them. An empty string clears a value.
 */
export interface Correction {
  /** True keeps the item out of the import; `note` says why. */
  exclude?: boolean;
  note?: string;
  date?: string;
  /** "both": the item covers the early and the late show (it sets `coversSeveralShows`). */
  timeOfDay?: "early" | "late" | "both" | "";
  /** The old IDs of the shows the item covers ("events:539"); an empty list clears them. */
  shows?: string[];
  shnId?: string;
  type?: SourceType | "";
  taper?: string;
  source?: string;
}
export type Corrections = Record<string, Correction | string[]>;

/** A date with 16-bit and 24-bit items that could not be paired: the user decides. */
export interface UndecidedPair {
  date: string;
  timeOfDay: "early" | "late" | null;
  identifiers: string[];
  reason: string;
}

export interface RecordingsFile {
  credit: string;
  /** How many items the archive's searches reported, all collections; equals items.length plus excluded.length. */
  collectionCount: number;
  items: ArchiveItemEntry[];
  /** Items the user keeps out of the import, with the reason. */
  excluded: Array<{ identifier: string; date: string; reason: string }>;
  undecidedPairs: UndecidedPair[];
  /** shn IDs that more than one item's name gives: make no etree link for these; list them. */
  sharedShnIds: Array<{ shnId: string; identifiers: string[] }>;
}

export const CREDIT = "Recording data from the Live Music Archive (archive.org) and Relisten (relisten.net).";

/** What the fetch script gathered for one item, from the archive's metadata and Relisten. */
export interface RawItem {
  identifier: string;
  collection: string;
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
  // A sample-rate part ("2496", "1644") is not a number of a source.
  const found = parts.filter((part) => /^\d{4,7}$/.test(part) && !/^(16|24)(44|48|88|96)$/.test(part));
  return found.length === 1 ? String(Number(found[0])) : null;
}

/** The item's date and, when they differ, the full date its name gives. */
export function datesOf(identifier: string, archiveDate: string | undefined): { date: string; nameDate: string | null } {
  const meta = (archiveDate ?? "").slice(0, 10);
  const parts = meta.split("-");
  const zero = parts.findIndex((part, i) => i > 0 && part === "00");
  let date = zero > 0 ? parts.slice(0, zero).join("-") : meta;
  const named = /(\d{4})-(\d{2}|xx)-(\d{2}|xx)/i.exec(identifier);
  if (!named) return { date, nameDate: null };
  const [, , month, day] = named;
  const unknown = (part: string) => /^(00|xx)$/i.test(part);
  const p = date.split("-");
  if (unknown(month) && p[1] === "01") date = p[0];
  else if (unknown(day) && p[2] === "01") date = p.slice(0, 2).join("-");
  const full = unknown(month) || unknown(day) ? null : named[0];
  return { date, nameDate: full !== null && full !== date ? full : null };
}

/** The people a taper text names; none for a placeholder or a text with roles. */
export function tapersOf(taper: string | null): string[] {
  if (!taper || /^(unknown|various)\b/i.test(taper) || /[;()]|\bsbd\b|\baud\b/i.test(taper)) return [];
  return taper.split(/\s+(?:and|&)\s+/i).map((name) => name.trim()).filter(Boolean);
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

/** An entry while the file is built: the lineage helps find the type and pair copies, then goes. */
export type Candidate = ArchiveItemEntry & { lineage: string | null };

/** One entry of the file from what was fetched. Relisten's fields win; the archive's fill gaps. */
export function entryOf(raw: RawItem): Candidate {
  const r = raw.relisten;
  const a = raw.archive;
  const source = clean(r?.source) ?? clean(a.source);
  const lineage = clean(r?.lineage) ?? clean(a.lineage);
  const { timeOfDay, coversSeveralShows } = timeOfDayFrom(raw.identifier, a.title);
  const type = sourceTypeOf({ identifier: raw.identifier, source: source ?? undefined, lineage: lineage ?? undefined }) ?? (r?.is_soundboard ? "SBD" : null);
  const taper = tidyName(r?.taper ?? undefined) ?? tidyName(a.taper);
  const seconds = r?.duration && r.duration > 0 ? Math.round(r.duration) : (raw.filesLengthSeconds ?? null);
  return {
    identifier: raw.identifier,
    collection: raw.collection,
    ...datesOf(raw.identifier, a.date),
    timeOfDay,
    coversSeveralShows,
    shows: [],
    title: clean(a.title),
    type,
    taper,
    tapers: tapersOf(taper),
    transferrer: tidyName(r?.transferrer ?? undefined) ?? tidyName(a.transferer),
    source,
    lineage,
    shnId: shnIdOf(raw.identifier),
    bitDepth: bitDepthOf(raw.identifier, r?.flac_type, a.format),
    copyOf: null,
    lengthSeconds: seconds,
    inRelisten: Boolean(r),
    addedDate: clean(a.addeddate)?.slice(0, 10) ?? null,
    corrected: [],
    note: null,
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
export function sourceMatch(a: Candidate, b: Candidate): "strong" | "weak" | null {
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
export function pairCopies<T extends Candidate>(items: T[]): { items: T[]; undecided: UndecidedPair[] } {
  const out = items.map((item) => ({ ...item, copyOf: null as string | null }));
  const groups = new Map<string, T[]>();
  for (const item of out) {
    // Copies are of one band's show: never pair across collections.
    const key = `${item.collection}|${item.date}|${item.timeOfDay ?? ""}`;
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

/** An entry with the user's correction applied. */
export function corrected<T extends ArchiveItemEntry>(entry: T, c: Correction | undefined): T {
  if (!c) return entry;
  const out = { ...entry, corrected: [] as string[], note: c.note?.trim() || null };
  const orNull = (v: string) => (v.trim() === "" ? null : v.trim());
  if (c.date !== undefined) out.date = c.date.trim();
  if (c.timeOfDay !== undefined) {
    out.timeOfDay = c.timeOfDay === "" || c.timeOfDay === "both" ? null : c.timeOfDay;
    out.coversSeveralShows = c.timeOfDay === "both";
  }
  if (c.shows !== undefined) out.shows = c.shows.map((id) => id.trim()).filter((id) => id !== "");
  if (c.shnId !== undefined) out.shnId = orNull(c.shnId);
  if (c.type !== undefined) out.type = c.type === "" ? null : c.type;
  if (c.taper !== undefined) {
    out.taper = orNull(c.taper);
    out.tapers = tapersOf(out.taper);
  }
  if (c.source !== undefined) out.source = orNull(c.source);
  out.corrected = (["date", "timeOfDay", "shows", "shnId", "type", "taper", "source"] as const).filter((k) => c[k] !== undefined);
  return out;
}

/** The whole file, in a fixed order (by date, then identifier), so a refresh diffs cleanly. */
export function buildFile(raws: RawItem[], collectionCount: number, corrections: Corrections = {}): RecordingsFile {
  const known = new Set(raws.map((raw) => raw.identifier));
  const unknown = Object.keys(corrections).filter((id) => !id.startsWith("_") && !known.has(id));
  if (unknown.length > 0) throw new Error(`Corrections name items the archive does not have: ${unknown.join(", ")}`);
  // Pairing reads the archive's own taper: a corrected taper says who is a person, not which
  // items are copies of one tape. The other corrections (date, mark, type) do count.
  const pairing = raws.map((raw) => {
    const c = corrections[raw.identifier] as Correction | undefined;
    return corrected(entryOf(raw), c ? { ...c, taper: undefined } : undefined);
  });
  const correctedById = new Map(raws.map((raw) => [raw.identifier, corrected(entryOf(raw), corrections[raw.identifier] as Correction | undefined)]));
  const excluded = [...correctedById.values()]
    .filter((item) => (corrections[item.identifier] as Correction | undefined)?.exclude)
    .map((item) => ({ identifier: item.identifier, date: item.date, reason: item.note ?? "" }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.identifier.localeCompare(b.identifier));
  const gone = new Set(excluded.map((item) => item.identifier));
  const paired = pairCopies(pairing.filter((item) => !gone.has(item.identifier)));
  const items: ArchiveItemEntry[] = paired.items.map((item) => {
    const entry: Partial<Candidate> = { ...(correctedById.get(item.identifier) as Candidate), copyOf: item.copyOf };
    delete entry.lineage;
    return entry as ArchiveItemEntry;
  });
  const undecided = paired.undecided;
  items.sort((a, b) => a.date.localeCompare(b.date) || a.identifier.localeCompare(b.identifier));
  undecided.sort((a, b) => a.date.localeCompare(b.date) || (a.timeOfDay ?? "").localeCompare(b.timeOfDay ?? ""));
  const byShn = new Map<string, string[]>();
  for (const item of items) if (item.shnId) byShn.set(item.shnId, [...(byShn.get(item.shnId) ?? []), item.identifier]);
  const sharedShnIds = [...byShn].filter(([, ids]) => ids.length > 1).map(([shnId, identifiers]) => ({ shnId, identifiers }));
  return { credit: CREDIT, collectionCount, items, excluded, undecidedPairs: undecided, sharedShnIds };
}
