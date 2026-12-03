// Pure mapping rules of the legacy import (HSA-37). No database, no I/O: each rule is a plain
// function, so a unit test can check it with synthetic values.

import { defaultMinutes } from "../../src/lib/data/shows/show-times.ts";

/** One row of an old table, as the `pg` driver returns it. */
export type Row = Record<string, unknown>;

export function str(row: Row, key: string): string | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  const text = String(value);
  return text.trim() === "" ? null : text;
}

export function num(row: Row, key: string): number | null {
  const value = row[key];
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function bool(row: Row, key: string): boolean {
  const value = row[key];
  return value === true || value === 1 || value === "t" || value === "true";
}

export function dateOf(row: Row, key: string): Date | null {
  const value = row[key];
  if (value instanceof Date) return value;
  if (typeof value === "string" && value !== "") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export function normalizeName(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** "Bill Gallagher" becomes "bill-gallagher" (item 42). The one rule is the addresses module's (HSA-299). */
export { slugify } from "../../src/lib/data/addresses/slugs.ts";

// ---------------------------------------------------------------------------------------------
// Credits (item 98)

const NOT_A_NAME = /(traditional|trad\.|unknown|anonymous|public domain|various|\d|\bby\b|[()"?])/i;

/**
 * Split credit text into names. Return null when any part does not look like a plain name:
 * the caller then keeps the text and lists the song for review. A wrong split is worse than
 * none (the script never classifies).
 */
export function splitCredit(text: string): string[] | null {
  const parts = text
    .split(/\s*(?:\/|;|&|\+|,|\band\b)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (NOT_A_NAME.test(part)) return null;
    const words = part.split(/\s+/);
    if (words.length > 4) return null;
    if (words.length === 1 && (part.length < 4 || part.includes("."))) return null;
  }
  return parts;
}

/** A name in credit text, and whether a "?" marks it as uncertain. */
export interface CreditPart {
  name: string;
  possible: boolean;
}

const DOUBT_MARK = /\s*(?:\(\?\)|\?)$/;

/**
 * Review list 08 (user, 2026-11-29): a "?" after a name means the credit is uncertain, so the name
 * is credited as possible. The mark is taken off before the usual split; null as for splitCredit.
 */
export function splitMarkedCredit(text: string): CreditPart[] | null {
  const raw = text.split(/\s*(?:\/|;|&|\+|,|\band\b)\s*/i).map((part) => part.trim()).filter(Boolean);
  const parts = raw.map((part) => ({ name: part.replace(DOUBT_MARK, ""), possible: DOUBT_MARK.test(part) }));
  const names = splitCredit(parts.map((part) => part.name).join(" / "));
  return names && names.length === parts.length ? parts : null;
}

// ---------------------------------------------------------------------------------------------
// Contributor lines (item 102)

export interface ContributorLines {
  /** Ids of the matched contributors, one per line. */
  matched: number[];
  /** Lines that start with "Contributor:" and match no person. They stay in the note. */
  unmatched: number;
  /** The note without the lines that became citations. Null when nothing is left. */
  remaining: string | null;
}

/**
 * Take the lines that start with "Contributor:" out of a note. A line is removed only when its
 * name matches a person (`resolve` returns an id); every other line stays as written.
 */
export function takeContributorLines(
  note: string,
  resolve: (name: string) => number | null,
): ContributorLines {
  const matched: number[] = [];
  let unmatched = 0;
  const kept: string[] = [];
  for (const line of note.split(/\r?\n/)) {
    const found = /^\s*contributors?\s*:\s*(.+?)\s*$/i.exec(line);
    if (!found) {
      kept.push(line);
      continue;
    }
    const id = resolve(found[1]);
    if (id === null) {
      unmatched += 1;
      kept.push(line);
    } else {
      matched.push(id);
    }
  }
  const remaining = kept.join("\n").trim();
  return { matched, unmatched, remaining: remaining === "" ? null : remaining };
}

/** The name after "Contributor:" in a raw legacy entry, or null. */
export function contributorNamedIn(raw: string): string | null {
  const found = /contributors?\s*:\s*([^\r\n]+)/i.exec(raw);
  return found ? found[1].trim() : null;
}

// ---------------------------------------------------------------------------------------------
// Dates (items 57, 93, 95)

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

export function dateParts(date: Date | null): { year: number | null; month: number | null; day: number | null } {
  if (!date) return { year: null, month: null, day: null };
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function squash(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** True when the old display date says only what the date parts say (no "as written" needed). */
export function displayDateMatches(
  display: string,
  year: number | null,
  month: number | null,
  day: number | null,
): boolean {
  const target = squash(display);
  const candidates: string[] = [];
  const mm = month === null ? "" : String(month).padStart(2, "0");
  const dd = day === null ? "" : String(day).padStart(2, "0");
  if (year !== null && month !== null && day !== null) {
    const name = MONTHS[month - 1];
    for (const m of [name, name.slice(0, 3)]) {
      candidates.push(`${m}${day}${year}`, `${day}${m}${year}`);
    }
    candidates.push(`${year}${mm}${dd}`, `${month}${day}${year}`, `${mm}${dd}${year}`);
  } else if (year !== null && month !== null) {
    const name = MONTHS[month - 1];
    candidates.push(`${name}${year}`, `${name.slice(0, 3)}${year}`, `${year}${mm}`, `${month}${year}`);
  } else if (year !== null) {
    candidates.push(String(year));
  }
  return candidates.includes(target);
}

export interface TimingInput {
  id: number;
  year: number | null;
  month: number | null;
  day: number | null;
  timing: string | null;
  /** A time of day from the written date ("Afternoon"), when the timing text has none. */
  label: string | null;
  /** The show's band is one of Hunter's, or the show has no band. */
  hunterBand: boolean;
  /** The old site's sort date, as a number; null when it had none. */
  oldOrder: number | null;
}

export interface TimingResult {
  timeLabel: string | null;
  /** "HH:MM:SS"; "24:00:00" is midnight at the end of the date (user, 2026-11-24). */
  scheduledTime: string | null;
  /** A clock time from the source is confirmed; a label's default time is possible (item 95, amended). */
  scheduledTimeCertainty: "CONFIRMED" | "POSSIBLE";
  orderOnDate: number | null;
  /** A lone "Early" or "Late" show: listed in the report (item 95). */
  unpaired: boolean;
  /** The timing text holds digits, but no clock time can be read from it: listed, time left empty. */
  ambiguousTime: boolean;
  /** "1980-02-28" when the show ties with another on its date and time, so the import gave it an order. */
  orderedOn: string | null;
}

/**
 * A clock time in minutes after midnight, or null. A time with no "am" or "pm" is read only
 * when it is plainly a 24-hour time (hour 13 or later): "8:00" alone could be morning or
 * evening, and the script does not guess (item 95).
 */
function clockMinutes(text: string): number | null {
  const lower = text.toLowerCase();
  if (lower.includes("midnight")) return 1440;
  const found = /(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/.exec(lower);
  if (!found || (found[2] === undefined && found[3] === undefined)) return null;
  let hour = Number(found[1]);
  const minute = found[2] === undefined ? 0 : Number(found[2]);
  const suffix = found[3]?.[0];
  if (hour > 24 || minute > 59) return null;
  if (suffix === undefined && hour < 13) return null;
  if (suffix === "p" && hour < 12) hour += 12;
  if (suffix === "a" && hour === 12) hour = 0;
  const total = hour * 60 + minute;
  return total === 0 ? 1440 : total;
}

function timeText(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  return `${String(hour).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;
}

/** The label and time of one show; the time in minutes too, for the order on its date. */
function showTime(show: TimingInput): Pick<TimingResult, "timeLabel" | "scheduledTime" | "scheduledTimeCertainty" | "ambiguousTime"> & {
  minutes: number | null;
  bareMidnight: boolean;
} {
  const lower = (show.timing ?? "").trim().toLowerCase();
  const clock = lower === "" ? null : clockMinutes(lower);
  // The word "Midnight" with no digits is the label; it is a clock time only beside real clock
  // times on its date (1978-07-22: 8pm, 10pm, midnight), which `assignShowTiming` checks.
  const bareMidnight = clock === 1440 && !/\d/.test(lower);
  let timeLabel: string | null = null;
  if (lower === "early") timeLabel = "Early";
  else if (lower === "late") timeLabel = "Late";
  else if (clock === 1440) timeLabel = "Midnight";
  else if (lower !== "" && clock === null) timeLabel = show.timing?.trim() ?? null;
  timeLabel ??= show.label;
  // A clock time from the source is confirmed; with none, the label's default time is possible.
  const minutes = clock ?? defaultMinutes(timeLabel);
  return {
    timeLabel,
    minutes,
    bareMidnight,
    scheduledTime: minutes === null ? null : timeText(minutes),
    scheduledTimeCertainty: (clock === null || bareMidnight) && minutes !== null ? "POSSIBLE" : "CONFIRMED",
    ambiguousTime: lower !== "" && lower !== "early" && lower !== "late" && clock === null && /\d/.test(lower),
  };
}

/**
 * Item 95 (amended, HSA-284). "Early" and "Late" become the label as written, and a label gets
 * its default time, marked possible (Afternoon 14:00, Early 20:00, Late 22:00, Midnight 24:00). A
 * clock time from the source is the scheduled time, confirmed. The time sorts the shows of a
 * date. Only a show that still ties with another on its date and time gets an order on the date:
 * its place among the date's shows, Hunter's own show before the show of the act he opened for,
 * then the old site's order, then the old ID. `orderedOn` names the date, for the report.
 */
export function assignShowTiming(shows: TimingInput[]): Map<number, TimingResult> {
  const result = new Map<number, TimingResult>();
  const minutesOf = new Map<number, number | null>();
  const bare = new Set<number>();
  const groups = new Map<string, TimingInput[]>();
  for (const show of shows) {
    const { minutes, bareMidnight, ...time } = showTime(show);
    minutesOf.set(show.id, minutes);
    if (bareMidnight) bare.add(show.id);
    result.set(show.id, { ...time, orderOnDate: null, unpaired: false, orderedOn: null });
    if (show.year !== null && show.month !== null && show.day !== null) {
      const key = `${show.year}-${String(show.month).padStart(2, "0")}-${String(show.day).padStart(2, "0")}`;
      groups.set(key, [...(groups.get(key) ?? []), show]);
    }
  }
  const timeOf = (show: TimingInput) => minutesOf.get(show.id) ?? null;
  // A show with no time sorts after every time of its date; two shows with no time are equal.
  const compareTimes = (a: TimingInput, b: TimingInput) => {
    const x = timeOf(a);
    const y = timeOf(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return x - y;
  };
  for (const [date, group] of groups) {
    // A bare "Midnight" beside a real clock time on its date is a clock time from the source.
    const clocked = group.some((show) => timeOf(show) !== null && !bare.has(show.id) && result.get(show.id)?.scheduledTimeCertainty === "CONFIRMED");
    for (const show of group) if (clocked && bare.has(show.id)) (result.get(show.id) as TimingResult).scheduledTimeCertainty = "CONFIRMED";
    if (group.length === 1) {
      const lower = (group[0].timing ?? "").trim().toLowerCase();
      if (lower === "early" || lower === "late") (result.get(group[0].id) as TimingResult).unpaired = true;
      continue;
    }
    const ties = (show: TimingInput) => group.some((other) => other.id !== show.id && timeOf(other) === timeOf(show));
    if (!group.some(ties)) continue;
    const placed = [...group].sort(
      (a, b) => compareTimes(a, b) || Number(b.hunterBand) - Number(a.hunterBand) || (a.oldOrder ?? 0) - (b.oldOrder ?? 0) || a.id - b.id,
    );
    placed.forEach((show, index) => {
      if (!ties(show)) return;
      const entry = result.get(show.id) as TimingResult;
      entry.orderOnDate = index + 1;
      entry.orderedOn = date;
    });
  }
  return result;
}

// ---------------------------------------------------------------------------------------------
// Segment order (section 8: a fractional-index key)

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/**
 * `count` keys in byte order, in the format of the fractional-indexing integer part: "a0"
 * to "az", then "b00" to "bzz". An insert later goes between two keys without a renumber.
 */
export function sortKeys(count: number): string[] {
  if (count > 62 + 62 * 62) throw new Error(`Too many siblings for a sort key: ${count}`);
  const keys: string[] = [];
  for (let i = 0; i < count; i += 1) {
    if (i < 62) keys.push(`a${DIGITS[i]}`);
    else {
      const n = i - 62;
      keys.push(`b${DIGITS[Math.floor(n / 62)]}${DIGITS[n % 62]}`);
    }
  }
  return keys;
}

// ---------------------------------------------------------------------------------------------
// Smaller rules

export type VocalRoleName = "LEAD" | "HARMONY" | "BACKING";

/**
 * The old vocal role is free text. Return a role only when the text names exactly one. Any
 * other text (empty, unknown, or naming two roles) gives "UNKNOWN": the caller reports the row
 * and does not guess a role (items 33 and 83).
 */
export function vocalRoleOf(text: string | null): VocalRoleName | "UNKNOWN" {
  const lower = (text ?? "").toLowerCase();
  // Item 33: the old default value "default" means a lead singer.
  if (lower.trim() === "default") return "LEAD";
  const found: VocalRoleName[] = [];
  if (/lead/.test(lower)) found.push("LEAD");
  if (/harm/.test(lower)) found.push("HARMONY");
  if (/back/.test(lower)) found.push("BACKING");
  return found.length === 1 ? found[0] : "UNKNOWN";
}

export function isUnknownName(name: string): boolean {
  return normalizeName(name) === "unknown";
}

export const SUITES = [
  { match: "alligator moon", title: "Alligator Moon", structure: "FIXED", album: true },
  { match: "terrapin", title: "Terrapin", structure: "VARIABLE", album: false },
  { match: "eagle mall", title: "Eagle Mall", structure: "FIXED", album: false },
  // Item 121: a concept album is both an album source and a suite work (variable).
  { match: "amagamalin", title: "Amagamalin Street", structure: "VARIABLE", album: true },
] as const;

/**
 * The suite a tag names (items 35, 121), or null. The old tags use hyphens ("eagle-mall-suite"),
 * so hyphens and spaces count the same. Dylan and Beatles tags are dropped elsewhere.
 */
export function suiteForTag(tagName: string): (typeof SUITES)[number] | null {
  const lower = normalizeName(tagName).replace(/[^a-z0-9]+/g, " ");
  return SUITES.find((suite) => lower.includes(suite.match)) ?? null;
}

export function isDroppedTag(tagName: string): boolean {
  return /dylan|beatles/i.test(tagName);
}

// The import and the save read links with one reader (item 52).
export { findUrls } from "../../src/lib/wikilinks.ts";

export function sameSet<T>(a: Iterable<T>, b: Iterable<T>): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((x) => right.has(x));
}

export type Purpose = "LISTEN" | "WATCH" | "READ" | "IDENTIFY";

export interface LinkTarget {
  system: string;
  purpose: Purpose;
}

/** Link systems of plan section 3, with the purpose each one serves (item 54). */
export const LINK_SYSTEMS: Array<LinkTarget & { urlTemplate: string | null }> = [
  { system: "Live Music Archive", purpose: "LISTEN", urlTemplate: "https://archive.org/details/{value}" },
  { system: "EtreeDB", purpose: "IDENTIFY", urlTemplate: "https://db.etree.org/shn/{value}" },
  { system: "Lossless Legs", purpose: "LISTEN", urlTemplate: null },
  { system: "SHN", purpose: "LISTEN", urlTemplate: null },
  { system: "YouTube", purpose: "WATCH", urlTemplate: "https://www.youtube.com/watch?v={value}" },
  { system: "Vimeo", purpose: "WATCH", urlTemplate: null },
  { system: "Audio", purpose: "LISTEN", urlTemplate: null },
  { system: "Video", purpose: "WATCH", urlTemplate: null },
  { system: "Spotify", purpose: "LISTEN", urlTemplate: null },
  { system: "Wikipedia", purpose: "IDENTIFY", urlTemplate: null },
  { system: "Official Site", purpose: "READ", urlTemplate: null },
  { system: "Zotero", purpose: "READ", urlTemplate: null },
  { system: "Discogs", purpose: "IDENTIFY", urlTemplate: null },
  { system: "Wikidata", purpose: "IDENTIFY", urlTemplate: null },
  { system: "MusicBrainz", purpose: "IDENTIFY", urlTemplate: null },
  // Item 121: reading links on songs, shown as "lyrics and notes on Whitegum". Not citations.
  { system: "Whitegum", purpose: "READ", urlTemplate: "https://www.whitegum.com/~acsa/songfile/{value}" },
];

export type LinkRoute =
  | { kind: "whitegum" }
  | { kind: "report"; reason: string }
  | { kind: "external"; system: string };

/** Decide where an old link goes (migration plan, "Other tables", Link). */
export function routeLink(url: string, typeName: string | null): LinkRoute {
  if (/whitegum/i.test(url)) return { kind: "whitegum" };
  const type = normalizeName(typeName ?? "");
  const byType: Array<[RegExp, string]> = [
    [/live music archive|^lma$|archive\.org/, "Live Music Archive"],
    [/etree/, "EtreeDB"],
    [/lossless/, "Lossless Legs"],
    [/^shn$/, "SHN"],
    [/youtube/, "YouTube"],
    [/vimeo/, "Vimeo"],
    [/^audio$/, "Audio"],
    [/^video$/, "Video"],
    [/spotify/, "Spotify"],
    [/wikipedia/, "Wikipedia"],
    [/official/, "Official Site"],
    [/zotero/, "Zotero"],
    [/discogs/, "Discogs"],
    [/wikidata/, "Wikidata"],
    [/musicbrainz/, "MusicBrainz"],
  ];
  for (const [pattern, system] of byType) {
    if (pattern.test(type)) return { kind: "external", system };
  }
  if (/blog|newspaper/.test(type)) return { kind: "report", reason: "blog or newspaper: add to Zotero" };
  return { kind: "report", reason: "link type has no link system" };
}

/** The identifier inside a URL, when the link system has a template that takes one. */
export function externalValue(system: string, url: string): string {
  if (system === "Live Music Archive") {
    const found = /archive\.org\/details\/([^/?#]+)/i.exec(url);
    if (found) return found[1];
  }
  if (system === "YouTube") {
    const found = /[?&]v=([\w-]{6,})|youtu\.be\/([\w-]{6,})/i.exec(url);
    if (found) return found[1] ?? found[2];
  }
  return url;
}

export type NoteHint = "a-cappella" | "guest" | "bill" | "quote-or-tease" | "reported" | "hunter-absent" | "from-album";

/**
 * HSA-190 (user, 2026-11-30): every word of a work's title starts with a capital, as the old site
 * and Whitegum write them ("Lady With A Fan"). Only a word's first letter changes, so "McDonald",
 * "'49" and "H-Bomb" stay as they are.
 */
export function capitalizeTitle(title: string): string {
  return title.replace(/(^|[\s(\[/"“])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/**
 * HSA-191 (user, 2026-11-30): an event is named as billed, with no year; the year comes from its
 * shows' dates (item 147). A festival edition's key in the reviewed list keeps its year, so two
 * editions of one event have distinct keys: the name drops the trailing year.
 */
export function billedGroupName(key: string): string {
  return key.replace(/\s+\d{4}$/, "");
}

/**
 * Item 97, HSA-193 (user, 2026-11-30): why a set's setlist is incomplete, from the show's and the
 * set's notes and whether a recording is listed. A review gives "reported"; a recording or a note
 * about the tape gives "inferred from the tape"; anything else is "assumed".
 */
export function incompleteReasonFor(notes: string, hasRecording: boolean): "reported" | "inferred from the tape" | "assumed" {
  if (/\breview\b/i.test(notes)) return "reported";
  if (hasRecording || /\b(tapes?|recordings?|circulat\w*|cuts?)\b/i.test(notes)) return "inferred from the tape";
  return "assumed";
}

/**
 * Hints settled by rule, so no review list gets their rows. Review list 21 (user, 2026-11-30): a
 * note that a song is from another artist's album stays a note; the archive makes no album
 * source for a record that is not Hunter's (item 121).
 */
export const SETTLED_HINTS: ReadonlySet<NoteHint> = new Set(["from-album"]);

const HINT_PATTERNS: Record<NoteHint, RegExp> = {
  "a-cappella": /a\s*cappella|acapella/i,
  guest: /\b(guests?|joined by|sits? in|sat in|sitting in)\b/i,
  bill: /\b(opening act|opened by|opener|openers|supporting act|on the bill|also appearing|bill:)/i,
  // Item 64: another song quoted or teased inside a segment.
  "quote-or-tease": /\b(quotes?|quoting|quoted|teases?|teasing|teased)\b/i,
  // Item 97: a song that witnesses report but that is not on the tape.
  reported: /\b(reportedly|reported(ly)? played|not on (the )?(tape|recording))\b/i,
  // Hunter is in the lineup but does not play on this song.
  "hunter-absent": /\b(hunter (does not|doesn'?t|did not|didn'?t) (play|perform|appear)|without hunter|hunter (is )?not (playing|on (this|the) (song|track)))/i,
  // "From X's album": the song's source is an album.
  // Also with the title between: From Barry Melton's "Level With Me" album.
  "from-album": /\bfrom [\w'’. -]{1,60}['’]s (?:["“][^"”]{1,80}["”] )?(album|record|lp)\b|\bfrom the album\b/i,
};

const FOOTNOTE_PATTERNS: Record<FootnoteKind, RegExp> = {
  portion: /\b(first|second|third|last|final|opening|closing)\s+(verse|chorus|stanza|refrain)s?\b|\bverses?\s+\d/i,
  instrumental: /\binstrumental\b/i,
  "lead-in": /\b(lead-?in|leads? into|segues? from|from the end of)\b/i,
};

/** Words that make a note a candidate for one of the review lists (section 5, items 1, 13, 14). */
export function noteHints(text: string): NoteHint[] {
  return (Object.keys(HINT_PATTERNS) as NoteHint[]).filter((hint) => HINT_PATTERNS[hint].test(text));
}

export type FootnoteKind = "portion" | "instrumental" | "lead-in";

/** Footnotes a rule can type (section 5, item 4). The rest stay notes. */
export function footnoteKinds(text: string): FootnoteKind[] {
  return (Object.keys(FOOTNOTE_PATTERNS) as FootnoteKind[]).filter((kind) => FOOTNOTE_PATTERNS[kind].test(text));
}

// ---------------------------------------------------------------------------------------------
// Items 118 to 121 (audit of 2026-11-25)

/**
 * The page name of a Whitegum song link, with any `#anchor` (item 121). The page may sit in the
 * path (`/songfile/Ripple.htm`) or in a query (`introjs.htm?/songfile/STAGGERL.HTM`). Returns null
 * for a page outside `/songfile/`: the URL template cannot build its address, so the caller lists it.
 */
export function whitegumValue(url: string): string | null {
  const hashAt = url.indexOf("#");
  const hash = hashAt >= 0 ? url.slice(hashAt) : "";
  const base = (hashAt >= 0 ? url.slice(0, hashAt) : url).replace(/\/+$/, "");
  const found = /\/songfile\/([^?#]+)/i.exec(base);
  if (!found) return null;
  return `${found[1].replace(/\/+$/, "")}${hash}`;
}

function splitNames(text: string): string[] {
  return text
    .split(/\s*(?:\/|;|&|\+|,|\band\b)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

export interface TraditionalCredit {
  /** Names after "arr.": they get an arrangement credit. */
  arrangers: string[];
  /** Names that stand next to "Traditional" ("Traditional/Arthur Smith"): they get the song's credit. */
  authors: string[];
}

/**
 * Item 121: "Traditional" is a marker on the work, not a credit. Returns null for any other text.
 * "Traditional, arr. X" adds an arrangement credit for X; "Traditional/Y, arr. X" also credits Y.
 */
export function parseTraditional(text: string): TraditionalCredit | null {
  const t = text.trim();
  // "Tradititional" is a typing slip in the old data: it means "Traditional".
  const trad = String.raw`trad(?:it)+ional`;
  if (new RegExp(String.raw`^${trad}\.?$`, "i").test(t)) return { arrangers: [], authors: [] };
  const arr = String.raw`arr(?:\.|anged)?(?:\s+by)?`;
  const both = new RegExp(String.raw`^${trad}\s*\/\s*(.+?)\s*[,(]\s*${arr}\s+(.+?)\)?$`, "i").exec(t);
  if (both) return { authors: splitNames(both[1]), arrangers: splitNames(both[2]) };
  const only = new RegExp(String.raw`^${trad}\s*[,(\/;]?\s*${arr}\s+(.+?)\)?$`, "i").exec(t);
  if (only) return { authors: [], arrangers: splitNames(only[1]) };
  // "Traditional (Hunter)": a name alone in brackets is the arranger, when it looks like a name.
  const bracket = new RegExp(String.raw`^${trad}\s*\(\s*([^()]+?)\s*\)$`, "i").exec(t);
  if (bracket && splitCredit(bracket[1]) !== null) return { authors: [], arrangers: splitNames(bracket[1]) };
  return null;
}

/** Credit texts that go on the review list and get no credit (item 121). Compared in normal form. */
const REVIEW_CREDITS = new Set(["grateful dead", "elias mcdaniel (bo diddley)"]);

export function isReviewCredit(text: string): boolean {
  return REVIEW_CREDITS.has(normalizeName(text));
}

/** The last word of a name when it has two words or more, normalized; otherwise null. */
export function surnameOf(name: string): string | null {
  const words = normalizeName(name).split(" ");
  return words.length > 1 ? words[words.length - 1] : null;
}

/**
 * Item 15: only a true billed name of Hunter's act goes to `billedAs`. A text that says who opened
 * for whom, a co-headline, a rally or a festival does not, wherever those words sit in the text.
 */
export function isBilledName(text: string): boolean {
  return !/\b((opened|opening)\s+for|(performed|played)\s+(between|before|after)|co-?headline|rally|festival)\b/i.test(text);
}

/**
 * Item 8: an old album title that repeats its own first words ("X X 50th Anniversary Bonus Disc").
 * Returns the title without the first copy, or the title as it is.
 */
export function fixDoubledTitle(title: string): string {
  // The whole title is one text written twice, with no space between the copies
  // ("…bonus discTales Of…") or with one.
  const whole = title.trim();
  for (const gap of [0, 1]) {
    const half = (whole.length - gap) / 2;
    if (Number.isInteger(half) && half >= 8 && whole.slice(0, half).toLowerCase() === whole.slice(half + gap).toLowerCase()) {
      return whole.slice(half + gap);
    }
  }
  const tokens = title.split(/\s+/).filter(Boolean);
  const norm = tokens.map((token) => normalizeName(token).replace(/[^a-z0-9]/g, ""));
  const real = norm.map((value, index) => (value === "" ? -1 : index)).filter((index) => index >= 0);
  for (let k = Math.floor(real.length / 2); k >= 2; k -= 1) {
    const same = real.slice(0, k).every((at, offset) => norm[at] === norm[real[k + offset]]);
    if (same) return tokens.slice(real[k]).join(" ");
  }
  return title;
}

/** Old albums that are books: they wait for the book import (item 121). */
export function isBookTitle(title: string): boolean {
  const name = normalizeName(title);
  return /^a box of rain\b/.test(name) || /^sentinel\b/.test(name) || /duino elegies/.test(name);
}

const US_STATES: Array<[string, string]> = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"],
  ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"],
  ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"],
  ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"],
  ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"],
  ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
  ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"],
  ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"],
  ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"],
  ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
];
const US_STATE_FORMS = new Set(US_STATES.flatMap(([abbreviation, name]) => [normalizeName(abbreviation), normalizeName(name)]));

export function isUsState(region: string): boolean {
  return US_STATE_FORMS.has(normalizeName(region).replace(/\./g, ""));
}

/**
 * Item 121: the country of a venue. "USA" and its forms are "United States", and a venue with a US
 * state and no country sits under the United States.
 */
export function countryOf(country: string | null, region: string | null): string | null {
  if (country !== null) return /^(usa|u\.?s\.?a?\.?|united states( of america)?)$/i.test(country.trim()) ? "United States" : country;
  return region !== null && isUsState(region) ? "United States" : null;
}

/** Festivals the old data names in a venue's name or context (items 21, 121). */
export function isFestivalName(text: string): boolean {
  return /festival|fete des leus|songwriters hall of fame/.test(normalizeName(text));
}

/** A venue the old data does not know: the show sits at its town (item 121). */
export function isUnknownVenue(name: string): boolean {
  return /^unknown (venue|studio)( location)?$/.test(normalizeName(name));
}

/** "Unknown Song" and "Unknown Instrumental" get no work (item 121). */
export function isUnknownSong(title: string): boolean {
  return /^unknown (song|instrumental)\b/.test(normalizeName(title));
}

/** "Summer 1976": the date is a season, so the month and day stay empty and the text stays (item 22). */
export function isSeasonDate(display: string | null): boolean {
  return display !== null && /^\s*(spring|summer|fall|autumn|winter)\b/i.test(display);
}

/** "(Afternoon)" in a display date is a time label (item 22). Returns the date without it. */
export function splitTimeOfDay(display: string | null): { display: string | null; label: string | null } {
  if (display === null) return { display, label: null };
  const found = /\(\s*(afternoon|morning|evening|matinee)\s*\)/i.exec(display);
  if (!found) return { display, label: null };
  const word = found[1].toLowerCase();
  const rest = display.replace(found[0], "").replace(/\s+/g, " ").trim();
  return { display: rest === "" ? null : rest, label: `${word[0].toUpperCase()}${word.slice(1)}` };
}

/** Item 23: old internal song links become wikilinks (item 52). Unknown slugs stay as written. */
export function rewriteSongLinks(body: string, titleBySlug: Map<string, string>): { text: string; changed: number; unresolved: number } {
  let changed = 0;
  let unresolved = 0;
  const text = body.replace(/\[([^\]]*)\]\(\/song\/([^)\s#?]+)(?:[#?][^)\s]*)?\)/g, (whole, label: string, slug: string) => {
    let decoded = slug;
    try {
      decoded = decodeURIComponent(slug);
    } catch {
      // Keep the slug as written.
    }
    const title = titleBySlug.get(decoded);
    if (title === undefined || /[[\]|]/.test(title)) {
      unresolved += 1;
      return whole;
    }
    changed += 1;
    const shown = label.trim();
    return shown === "" || shown === title ? `[[song:${title}]]` : `[[song:${title}|${shown}]]`;
  });
  return { text, changed, unresolved };
}

/** One CSV line. A value with a comma, a quote or a line break is quoted. */
export function csvLine(values: Array<string | number | boolean | null | undefined>): string {
  return values
    .map((value) => {
      const text = value === null || value === undefined ? "" : String(value);
      return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    })
    .join(",");
}

/** The words of a note that triggered a hint or a footnote kind, with a little text around them. */
export function matchedText(text: string, trigger: NoteHint | FootnoteKind): string {
  const pattern = trigger in HINT_PATTERNS ? HINT_PATTERNS[trigger as NoteHint] : FOOTNOTE_PATTERNS[trigger as FootnoteKind];
  const found = pattern.exec(text);
  if (!found) return "";
  const start = Math.max(0, found.index - 40);
  const end = Math.min(text.length, found.index + found[0].length + 40);
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}
