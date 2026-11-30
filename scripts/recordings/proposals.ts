// HSA-213 (data-model item 118): from the archive items and videos that may be recordings of a show,
// propose its recordings: one per distinct source, each linked to its one best item. Pure logic,
// no network: `propose.ts` fetches the metadata and calls this. The user reviews the proposals
// (HSA-214); approved ones go into RECORDINGS in the private reviewed list.

/** What archive.org's metadata API returns for an item, the fields used here. Empty when the item is gone. */
export interface ArchiveItem {
  identifier: string;
  date?: string;
  title?: string;
  source?: string;
  lineage?: string;
  taper?: string;
  transferer?: string;
  addeddate?: string;
  format?: string[];
  /** Why this item is a candidate: an old link names it, or a search by the show's date found it. */
  foundBy: "old link" | "date search";
  /** False when the archive has no such item (a dead link). */
  exists: boolean;
  /** The item's track titles, from its files (read only on a date with two shows). */
  tracks?: string[];
  /** On a date with two shows: the shows the item's tracks place it at (old event IDs). */
  placedAt?: number[];
  /** The old site's description of the recording this item was linked to. */
  oldDescription?: string;
  /** The old site's taper and length for that recording. */
  oldTaper?: string;
  oldLengthMinutes?: number;
  /** The item's running time, from its audio files' lengths. */
  lengthSeconds?: number;
}

/** A YouTube video named by an old link. `title` is empty when the video is gone. */
export interface Video {
  id: string;
  title: string;
  exists: boolean;
}

/** An old recording with no link that the old site knew only from a report (user, 2026-11-30). */
export interface ReportedRecording {
  type: SourceType | null;
  /** The old site's text: it becomes the note. */
  text: string;
  /** False unless the text says it circulates. */
  inCirculation: boolean;
}

export interface ShowCandidates {
  /** Old event ID: the key of RECORDINGS in the reviewed list. */
  eventId: number;
  /** The show's date as YYYY-MM-DD, or a shorter partial date ("1977-03", "1975"). */
  date: string;
  label: string;
  /** The type the old site gave the show's recordings, if any ("SBD", "Aud"). */
  oldTypes: string[];
  /** "early" or "late" when another show shares the date; null when the show is alone on it. */
  timeOfDay?: "early" | "late" | null;
  /** True when another show has the same date. */
  sharesDate?: boolean;
  items: ArchiveItem[];
  videos: Video[];
  reported?: ReportedRecording[];
}

export type SourceType = "SBD" | "Aud" | "FM" | "Matrix" | "Video";

export interface ProposedRecording {
  type: SourceType | null;
  taper: string | null;
  /** Null for a recording known only from a report. */
  link: { system: "Live Music Archive" | "YouTube"; value: string } | null;
  inCirculation: boolean;
  lengthMinutes: number | null;
  /** The other items that look like copies of the same source, not linked. */
  copies: string[];
  /** True when the old site already linked this item: kept unless the user says no (2026-11-30). */
  fromOldLink: boolean;
  /** The source in a short line ("Soundboard > cassette"); null when only the type is known. */
  description: string | null;
  /** Remarks, judgements and coverage from the old site's description ("early & late shows"). */
  note: string | null;
}

export interface Proposal {
  eventId: number;
  date: string;
  label: string;
  group: "clean" | "needs a look";
  reasons: string[];
  recordings: ProposedRecording[];
}

const TYPE_PATTERNS: Array<[SourceType, RegExp]> = [
  ["Matrix", /matrix|\bmtx\b/i],
  ["FM", /\bfm\b|broadcast|\bradio\b|pre-?fm/i],
  ["SBD", /\bsbd\b|soundboard|sound board|\bboard\b|\bdsbd\b/i],
  ["Aud", /\baud\b|audience|\bmics?\b|schoeps|neumann|akg|sennheiser|nakamichi cm|sony ecm|\bcm-?300\b/i],
];

/** The kind of source an item is, from its source and lineage fields and its identifier. */
export function sourceTypeOf(item: Pick<ArchiveItem, "identifier" | "source" | "lineage">): SourceType | null {
  // The identifier's own tag ("rh1980-09-01.sbd.late") is the most deliberate; then the source field.
  const tag = item.identifier.toLowerCase().split(/[._-]/);
  for (const [type, pattern] of TYPE_PATTERNS) if (tag.some((part) => pattern.test(part))) return type;
  for (const text of [item.source, item.lineage]) {
    if (!text) continue;
    for (const [type, pattern] of TYPE_PATTERNS) if (pattern.test(text)) return type;
  }
  return null;
}

/** True when the item is a 24-bit transfer: item 118 prefers the 16-bit copy. */
export function is24Bit(item: Pick<ArchiveItem, "identifier" | "format" | "lineage">): boolean {
  const text = [item.identifier, item.lineage ?? "", ...(item.format ?? [])].join(" ");
  return /flac24|24[- ]?bit|\b24\/(44|48|88|96|192)/i.test(text) && !/flac16|16[- ]?bit/i.test(item.identifier);
}

/** The best of several copies of one source: 16-bit over 24-bit, then the most recent transfer. */
export function bestCopy(items: ArchiveItem[]): ArchiveItem {
  return [...items].sort((a, b) => Number(is24Bit(a)) - Number(is24Bit(b)) || (b.addeddate ?? "").localeCompare(a.addeddate ?? ""))[0];
}

/** Whether an item's own date fits the show's date (a partial show date fits any day inside it). */
export function dateAgrees(itemDate: string | undefined, showDate: string): boolean {
  if (!itemDate) return false;
  return itemDate.slice(0, 10).startsWith(showDate) || showDate.startsWith(itemDate.slice(0, 10));
}

const tidy = (text: string | undefined) => {
  const value = (text ?? "").trim().replace(/\s+/g, " ");
  return /^(unknown|n\/?a|none|\?)$/i.test(value) ? "" : value;
};

/** Track lengths ("259.85" seconds or "04:19") of one audio format, summed: the item's running time. */
export function lengthFromFiles(files: Array<{ format?: string; length?: string }>): number | null {
  const toSeconds = (value: string) => value.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  for (const format of ["Flac", "24bit Flac", "Shorten", "VBR MP3", "Ogg Vorbis"]) {
    const lengths = files.filter((file) => file.format === format && file.length).map((file) => toSeconds(file.length as string));
    if (lengths.length > 0 && lengths.every((n) => Number.isFinite(n))) return Math.round(lengths.reduce((a, b) => a + b, 0));
  }
  return null;
}

/** Abbreviations and codes kept in capitals when a line written in capitals is put into normal case. */
const KEEP_CAPS = /^(SBD|DAT|FM|AKG|CD|CDR|VHS|DAP|MD|DSM|SHN|FLAC|II|III|IV|NR|DBX|AM|PA|FOB|FOH|AUD)$/;

/** A text written all in capitals ("DAVE TAMARKIN", "AUDIENCE RECORDING") is put into normal case. */
function shouting(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, "");
  return letters.length > 3 && letters === letters.toUpperCase();
}

/** A name in normal case: "DAVE TAMARKIN" and "dave tamarkin" become "Dave Tamarkin"; others stay. */
export function tidyName(text: string | undefined): string | null {
  const value = (text ?? "").trim().replace(/\s+/g, " ");
  if (!value || /^(unknown|n\/?a|none|\?)$/i.test(value)) return null;
  if (!shouting(value) && value !== value.toLowerCase()) return value;
  return value.toLowerCase().replace(/(^|[\s'(-])(mc)?([a-z])/g, (_, before: string, mc: string | undefined, letter: string) => before + (mc ? "Mc" : "") + letter.toUpperCase());
}

/** A source line written in capitals goes to lower case, keeping abbreviations and model codes. */
function unshout(line: string): string {
  if (!shouting(line)) return line;
  return line.replace(/[A-Za-z][A-Za-z0-9'-]*/g, (word) => (KEEP_CAPS.test(word) || /\d/.test(word) ? word : word.toLowerCase()));
}

/** A step that only names the type ("sbd", "Audience"): the type field already says that. */
const TYPE_ONLY = /^(d?sbd|sb|soundboard|sound board|aud|audience|fm\??|pre-?fm|mtx|matrix)$/i;

/**
 * A source line in one form (user, 2026-11-30): " > " between steps, SBD, DAT and FM always in
 * capitals, other words as written, at most 120 characters. Null when it only names the type.
 */
export function tidySource(text: string): string | null {
  const steps = text
    .replace(/\s*-+>\s*|\s*>\s*/g, " > ")
    .split(" > ")
    .map((step) => step.trim().replace(/\s+/g, " ").replace(/[,;]+$/, ""))
    .filter(Boolean)
    .map((step) => step.replace(/\b(sbd|dat|fm)\b/gi, (word) => word.toUpperCase()));
  if (steps.length === 0 || (steps.length === 1 && TYPE_ONLY.test(steps[0]))) return null;
  return unshout(steps.join(" > ")).replace(/\b(sbd|dat|fm)\b/gi, (word) => word.toUpperCase()).slice(0, 120);
}

/** Old-site words that are a remark, a judgement or coverage, not a description of the source. */
const REMARK = /nice|good|great|excellent|poor|serviceable|fine|reported|circulat|early|late|both|includ|partial|complete|version|available|upgrade|opening|set\b|patch|video of|missing|cut/i;

/** Splits an old description into a source line and a remark (one or the other, or neither). */
export function splitOldDescription(text: string | undefined): { source: string | null; remark: string | null } {
  const value = (text ?? "").trim();
  if (!value) return { source: null, remark: null };
  if (REMARK.test(value)) return { source: null, remark: value };
  return { source: tidySource(value), remark: null };
}

const songKey = (title: string) => title.toLowerCase().replace(/^\s*(?:d\d+)?t?\d+[\s.-]*/, "").replace(/[^a-z0-9]/g, "");

/**
 * On a date with two shows (user, 2026-11-30): the shows an item's tracks place it at. An item
 * that matches both setlists covers both sets, so both shows get it; one that matches one goes
 * there. A show's setlist matches when at least half its songs are among the item's tracks.
 */
export function placeBySetlist(tracks: string[], setlists: Map<number, string[]>): number[] {
  const have = new Set(tracks.map(songKey).filter(Boolean));
  const placed: number[] = [];
  for (const [eventId, songs] of setlists) {
    const keys = songs.map(songKey).filter(Boolean);
    if (keys.length === 0) continue;
    const found = keys.filter((key) => have.has(key) || [...have].some((track) => track.includes(key))).length;
    if (found / keys.length >= 0.5) placed.push(eventId);
  }
  return placed;
}

/** "early" or "late" when an item's identifier or title says which show of the night it is. */
export function timeOfDayOf(item: Pick<ArchiveItem, "identifier" | "title">): "early" | "late" | null {
  const text = `${item.identifier} ${item.title ?? ""}`.toLowerCase();
  if (/\bearly\b|[._-]early[._-]?|\bearly ?show/.test(text)) return "early";
  if (/\blate\b|[._-]late[._-]?|\blate ?show/.test(text)) return "late";
  return null;
}

/** One proposal for a show: its sources, best links and whether it can be approved in a batch. */
export function proposeForShow(show: ShowCandidates): Proposal {
  const reasons: string[] = [];
  // An item whose own notes do not say its source takes the type the old site gave the show, when
  // it gave one type (user, 2026-11-30: an existing link with a matching date comes in).
  const oldType = show.oldTypes.length === 1 ? (show.oldTypes[0] as SourceType) : null;
  const typeOf = (item: ArchiveItem): SourceType | null => sourceTypeOf(item) ?? (item.foundBy === "old link" ? oldType : null);
  // Two shows on one date: an item marked early or late goes only to that show.
  const items = show.items.filter((item) => {
    if (!show.sharesDate) return true;
    if (item.placedAt !== undefined && item.placedAt.length > 0) return item.placedAt.includes(show.eventId);
    const marked = timeOfDayOf(item);
    return !show.timeOfDay || marked === null || marked === show.timeOfDay;
  });
  if (show.sharesDate && items.some((item) => timeOfDayOf(item) === null && !(item.placedAt?.length))) {
    reasons.push("another show has the same date, and neither the item's name nor its tracks say which show it is");
  }
  const live = items.filter((item) => item.exists);
  for (const item of items) if (!item.exists) reasons.push(`archive item ${item.identifier} no longer exists`);
  for (const item of live) {
    if (!dateAgrees(item.date, show.date)) reasons.push(`archive item ${item.identifier} is dated ${item.date ?? "nothing"}, not ${show.date}`);
  }
  const found = live.filter((item) => item.foundBy === "date search");
  if (found.length > 0) reasons.push(`the archive has ${found.length} item(s) for this date that no old link names`);
  if (show.date.length < 10) reasons.push("the show has a partial date");

  // Copies of one source share a type and a taper; a different taper is a different source.
  const groups = new Map<string, ArchiveItem[]>();
  for (const item of live.filter((i) => dateAgrees(i.date, show.date))) {
    const type = typeOf(item);
    if (type === null) reasons.push(`archive item ${item.identifier}: its source type is not clear`);
    const key = `${type ?? "?"}|${tidy(item.taper).toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const recordings: ProposedRecording[] = [...groups.values()].map((items) => {
    const best = bestCopy(items);
    // One form for every recording (user, 2026-11-30): the archive's own source line, else the old
    // description when it describes the source; the old site's remarks go to the note.
    const old = splitOldDescription(items.map((item) => item.oldDescription).find(Boolean));
    // The old site's taper first (it is the name the old site showed), then the archive's.
    const oldOne = items.find((item) => item.foundBy === "old link");
    const seconds = best.lengthSeconds ?? null;
    return {
      type: typeOf(best),
      taper: tidyName(oldOne?.oldTaper) ?? tidyName(best.taper),
      lengthMinutes: seconds !== null ? Math.round(seconds / 60) : (oldOne?.oldLengthMinutes ?? null),
      link: { system: "Live Music Archive", value: best.identifier },
      copies: items.filter((item) => item !== best).map((item) => item.identifier),
      fromOldLink: best.foundBy === "old link",
      inCirculation: true,
      description: (best.source ? tidySource(best.source) : null) ?? old.source,
      note: old.remark,
    };
  });
  for (const video of show.videos) {
    if (!video.exists) {
      reasons.push(`YouTube video ${video.id} no longer exists`);
      continue;
    }
    // A video's only date check is its title: the show's year in it is enough (user, 2026-11-30).
    if (!video.title.includes(show.date.slice(0, 4))) reasons.push(`YouTube video ${video.id} ("${video.title}"): its title does not give the show's year`);
    recordings.push({ type: "Video", taper: null, link: { system: "YouTube", value: video.id }, copies: [], fromOldLink: true, inCirculation: true, lengthMinutes: null, description: null, note: null });
  }
  // A recording the old site knew only from a report comes in with no link (user, 2026-11-30).
  for (const report of show.reported ?? []) {
    recordings.push({ type: report.type, taper: null, link: null, inCirculation: report.inCirculation, lengthMinutes: null, copies: [], fromOldLink: true, description: null, note: report.text });
  }
  if (recordings.length === 0) reasons.push("no live archive item or video is left for this show");
  // Item 118: one recording per distinct source. Two of one type may be copies of one source (a
  // taper named on one copy and not the other), so a person decides; different types are distinct.
  const byType = new Map<string, number>();
  for (const recording of recordings) byType.set(recording.type ?? "?", (byType.get(recording.type ?? "?") ?? 0) + 1);
  for (const [type, count] of byType) if (count > 1 && type !== "Video") reasons.push(`${count} ${type} sources: they may be copies of one source`);
  // Newly found items are reported, but they alone do not need a look.
  const notes = found.length > 0 ? [`the archive has ${found.length} item(s) for this date that no old link names`] : [];
  const problems = reasons.filter((reason) => !notes.includes(reason));
  return { eventId: show.eventId, date: show.date, label: show.label, group: problems.length === 0 ? "clean" : "needs a look", reasons, recordings };
}
