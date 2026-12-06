import { readFile } from "node:fs/promises";
import { partialDateProblem } from "../../src/lib/dates/validity.ts";
import { passageLabelKey } from "../../src/lib/lyrics/labels.ts";
import { isTrimmedText } from "../../src/lib/records/stored-text.ts";

// HSA-396: the private lyrics file (IMPORT_LYRICS_FILE). It holds the book versions of the words,
// their passages and places. The texts are private: the file lives outside this repository, and
// no message here quotes a wording. Pure: no database. The import step is `step-lyrics.ts`.

export const PASSAGE_ROLES = ["VERSE", "CHORUS", "REFRAIN", "BRIDGE", "OTHER"] as const;
export type LyricsPassageRole = (typeof PASSAGE_ROLES)[number];

/** A book the words are taken from. It becomes a Source record. */
export interface LyricsSource {
  key: string;
  title: string;
  year: number;
  zoteroKey?: string;
}

export interface LyricsCredit {
  /** A person the archive has, matched by name as the import matches people. */
  person: string;
  /** A credit role's name: "words", "music" … */
  role: string;
}

/** An old work by its legacy ID ("songs:123"), or a work the file makes. */
export type LyricsWorkRef = { legacyId: string } | { new: { title: string; credits: LyricsCredit[]; note?: string } };

export interface LyricsPassage {
  label: string;
  role: LyricsPassageRole;
  note?: string;
}

export interface LyricsPlace {
  /** The label of one of the work's passages. */
  passage: string;
  /** The words at this place; null when the place repeats the passage's words. */
  wording: string | null;
  /** Goes on the version as a private note. */
  note?: string;
}

export interface LyricsVersion {
  name: string;
  /** A `key` of `sources`. */
  source: string;
  page?: string;
  default: boolean;
  reviewed: boolean;
  places: LyricsPlace[];
  note?: string;
}

export interface LyricsWork {
  work: LyricsWorkRef;
  passages: LyricsPassage[];
  versions: LyricsVersion[];
  note?: string;
}

export interface LyricsFile {
  sources: LyricsSource[];
  works: LyricsWork[];
}

const SOURCE_KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/;

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj => typeof value === "object" && value !== null && !Array.isArray(value);

/** Text as the save stores it: trimmed when the save trims that field of that record type. */
const stored = (type: string, field: string, text: string): string => (isTrimmedText(type, field) ? text.trim() : text);

/**
 * The file's mistakes, each with where it is ("works[2].versions[0]"), or none. A message names
 * positions, keys and labels, never a wording.
 */
export function lyricsFileProblems(value: unknown): string[] {
  const problems: string[] = [];
  const text = (obj: Obj, field: string, at: string, optional = false): string | undefined => {
    const got = obj[field];
    if (got === undefined && optional) return undefined;
    if (typeof got !== "string" || got.trim() === "") {
      problems.push(`${at}.${field} must be ${optional ? "absent or " : ""}a text that is not empty.`);
      return undefined;
    }
    return got;
  };
  const list = (obj: Obj, field: string, at: string): unknown[] => {
    const got = obj[field];
    if (Array.isArray(got)) return got;
    problems.push(`${at}.${field} must be a list.`);
    return [];
  };
  const flag = (obj: Obj, field: string, at: string): void => {
    if (typeof obj[field] !== "boolean") problems.push(`${at}.${field} must be true or false.`);
  };

  if (!isObj(value)) return ["The file must hold one JSON object with \"sources\" and \"works\"."];
  const sourceKeys = new Set<string>();
  const zoteroKeys = new Set<string>();
  list(value, "sources", "file").forEach((source, index) => {
    const at = `sources[${index}]`;
    if (!isObj(source)) return void problems.push(`${at} must be an object.`);
    const key = text(source, "key", at);
    // A source's key is a short slug ("gallagher-list"), so a version names it exactly.
    if (key !== undefined && !SOURCE_KEY.test(key)) problems.push(`${at}.key "${key}" must be lower-case letters and digits, joined by single hyphens.`);
    if (key !== undefined && sourceKeys.has(key)) problems.push(`${at}.key "${key}" is used by another source.`);
    if (key !== undefined) sourceKeys.add(key);
    text(source, "title", at);
    const year = source.year;
    if (typeof year !== "number" || partialDateProblem({ year, month: null, day: null }) !== null) problems.push(`${at}.year must be a whole number from 1 to 9999.`);
    const zotero = text(source, "zoteroKey", at, true);
    if (zotero !== undefined && zoteroKeys.has(zotero)) problems.push(`${at}.zoteroKey "${zotero}" is used by another source.`);
    if (zotero !== undefined) zoteroKeys.add(zotero);
  });

  list(value, "works", "file").forEach((work, index) => {
    const at = `works[${index}]`;
    if (!isObj(work)) return void problems.push(`${at} must be an object.`);
    text(work, "note", at, true);
    const ref = work.work;
    if (!isObj(ref) || ("legacyId" in ref) === ("new" in ref)) {
      problems.push(`${at}.work must be { "legacyId": … } or { "new": … }, not both.`);
    } else if ("legacyId" in ref) {
      text(ref, "legacyId", `${at}.work`);
    } else if (!isObj(ref.new)) {
      problems.push(`${at}.work.new must be an object.`);
    } else {
      text(ref.new, "title", `${at}.work.new`);
      text(ref.new, "note", `${at}.work.new`, true);
      list(ref.new, "credits", `${at}.work.new`).forEach((credit, n) => {
        const cat = `${at}.work.new.credits[${n}]`;
        if (!isObj(credit)) return void problems.push(`${cat} must be an object.`);
        text(credit, "person", cat);
        text(credit, "role", cat);
      });
    }

    // Rule 34: the labels of one work's passages differ, compared trimmed and ignoring case.
    const labels = new Set<string>();
    list(work, "passages", at).forEach((passage, n) => {
      const pat = `${at}.passages[${n}]`;
      if (!isObj(passage)) return void problems.push(`${pat} must be an object.`);
      const label = text(passage, "label", pat);
      if (label !== undefined && labels.has(passageLabelKey(label))) problems.push(`${pat}.label "${label.trim()}" is the label of another passage of this work.`);
      if (label !== undefined) labels.add(passageLabelKey(label));
      if (!PASSAGE_ROLES.includes(passage.role as LyricsPassageRole)) problems.push(`${pat}.role must be one of ${PASSAGE_ROLES.join(", ")}.`);
      text(passage, "note", pat, true);
    });

    let defaults = 0;
    list(work, "versions", at).forEach((version, n) => {
      const vat = `${at}.versions[${n}]`;
      if (!isObj(version)) return void problems.push(`${vat} must be an object.`);
      text(version, "name", vat);
      const source = text(version, "source", vat);
      if (source !== undefined && !sourceKeys.has(source)) problems.push(`${vat}.source "${source}" is not a key of "sources".`);
      text(version, "page", vat, true);
      text(version, "note", vat, true);
      flag(version, "default", vat);
      flag(version, "reviewed", vat);
      if (version.default === true) defaults += 1;
      list(version, "places", vat).forEach((place, p) => {
        const plat = `${vat}.places[${p}]`;
        if (!isObj(place)) return void problems.push(`${plat} must be an object.`);
        const label = text(place, "passage", plat);
        if (label !== undefined && !labels.has(passageLabelKey(label))) problems.push(`${plat}.passage "${label.trim()}" names no passage of this work.`);
        if (place.wording !== null && (typeof place.wording !== "string" || place.wording.trim() === "")) {
          problems.push(`${plat}.wording must be a text that is not empty, or null when the place repeats the passage's words.`);
        }
        text(place, "note", plat, true);
      });
    });
    if (defaults > 1) problems.push(`${at} has ${defaults} default versions. Mark one only.`);
  });
  return problems;
}

/** The file as the import writes it: checked, with the text the save trims trimmed. Throws on a mistake. */
export function parseLyricsFile(value: unknown, file = "the lyrics file"): LyricsFile {
  const problems = lyricsFileProblems(value);
  if (problems.length > 0) throw new Error(`IMPORT_LYRICS_FILE (${file}) has mistakes:\n- ${problems.join("\n- ")}`);
  const raw = value as LyricsFile;
  const note = (body: string | undefined) => (body === undefined ? {} : { note: stored("Note", "body", body) });
  return {
    sources: raw.sources.map((source) => ({
      key: source.key,
      title: stored("Source", "title", source.title),
      year: source.year,
      ...(source.zoteroKey === undefined ? {} : { zoteroKey: source.zoteroKey.trim() }),
    })),
    works: raw.works.map((work) => ({
      work:
        "legacyId" in work.work
          ? { legacyId: work.work.legacyId.trim() }
          : {
              new: {
                title: stored("Work", "title", work.work.new.title),
                credits: work.work.new.credits.map((credit) => ({ person: credit.person.trim(), role: credit.role.trim() })),
                ...note(work.work.new.note),
              },
            },
      passages: work.passages.map((passage) => ({ label: passage.label.trim(), role: passage.role, ...note(passage.note) })),
      versions: work.versions.map((version) => ({
        name: stored("Version", "name", version.name),
        source: version.source,
        ...(version.page === undefined ? {} : { page: stored("Version", "wordsPlace", version.page) }),
        default: version.default,
        reviewed: version.reviewed,
        places: version.places.map((place) => ({ passage: place.passage, wording: place.wording, ...note(place.note) })),
        ...note(version.note),
      })),
      ...note(work.note),
    })),
  };
}

/** Read and check the file named by IMPORT_LYRICS_FILE, or null when it is not set. */
export async function readLyricsFile(file: string | null): Promise<LyricsFile | null> {
  if (!file) return null;
  let value: unknown;
  try {
    value = JSON.parse(await readFile(file, "utf8"));
  } catch (err) {
    throw new Error(`IMPORT_LYRICS_FILE (${file}) is not readable JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
  return parseLyricsFile(value, file);
}

/** What the import already has, to match the file's names against. */
export interface LyricsLookup {
  /** The work with this legacy ID ("songs:123"), or undefined. */
  work(legacyId: string): number | undefined;
  /** The person with this name, "ambiguous" when several people hold it, or undefined. Never makes a person. */
  person(name: string): number | "ambiguous" | undefined;
  /** The credit role with this name, or undefined. */
  creditRole(name: string): number | undefined;
  /** True when a source already holds this key or Zotero key. */
  sourceTaken(key: string, zoteroKey: string | undefined): boolean;
}

/**
 * The failures that need the archive: a legacy ID that matches no work (or a work listed twice),
 * an unknown person or credit role, a source key already in use. The import stops on any of them,
 * as on a reviewed fix that matched nothing: no silent skips.
 */
export function lyricsLookupProblems(file: LyricsFile, lookup: LyricsLookup): string[] {
  const problems: string[] = [];
  file.sources.forEach((source, index) => {
    if (lookup.sourceTaken(source.key, source.zoteroKey)) problems.push(`sources[${index}]: the key or Zotero key is already used by a source of the archive.`);
  });
  const matched = new Map<number, number>();
  file.works.forEach(({ work }, index) => {
    const at = `works[${index}]`;
    if ("legacyId" in work) {
      const workId = lookup.work(work.legacyId);
      if (workId === undefined) return void problems.push(`${at}.work.legacyId "${work.legacyId}" matches no work.`);
      const first = matched.get(workId);
      if (first !== undefined) problems.push(`${at}.work.legacyId "${work.legacyId}" names the same work as works[${first}].`);
      else matched.set(workId, index);
      return;
    }
    work.new.credits.forEach((credit, n) => {
      const person = lookup.person(credit.person);
      if (person === undefined) problems.push(`${at}.work.new.credits[${n}].person "${credit.person}" is not a person the archive has.`);
      else if (person === "ambiguous") problems.push(`${at}.work.new.credits[${n}].person "${credit.person}" names several people.`);
      if (lookup.creditRole(credit.role) === undefined) problems.push(`${at}.work.new.credits[${n}].role "${credit.role}" is not a credit role.`);
    });
  });
  return problems;
}
