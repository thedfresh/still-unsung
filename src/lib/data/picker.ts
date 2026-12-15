import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { matchNames, type NameHit, type NameKind } from "@/lib/data/search/names";
import { sortByName } from "@/lib/order/names";
import { mainPlaceName } from "@/lib/data/labels/main-place-name";
import { MAIN_PLACE_NAME } from "@/lib/data/places/main-name";
import type { EditChoice, EditPassage, EditVersion, EditVersionLyrics, EditWorkPassages } from "@/lib/shows/edit-types";
import { versionLabel } from "./shows/edit-segments";

export const PICKER_KINDS = ["work", "place", "band", "person", "source"] as const;
export type PickerKind = (typeof PICKER_KINDS)[number];

/** One result of a record search, for a picker. */
export interface PickerChoice {
  id: number;
  label: string;
  /** A short line under the label: a work's variants, a place's other names. */
  hint: string | null;
  /** For a place: its names in position order, so the show can pick one. */
  names?: EditChoice[];
  /** For a place: its main name (item 194), the name a show takes when it moves to the place. */
  mainNameId?: number | null;
  /** For a person: the default instruments, by instrument ID. */
  instrumentIds?: number[];
}

const LIMIT = 15;

/** Put the rows in the order of the IDs. */
function inIdOrder<T extends { id: number }>(ids: number[], rows: T[]): T[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** A work's variant names, each once, in the one name sort: the picker's and the suggestions' hint. */
export function variantNames(versions: { variants: { name: string }[] }[]): string[] {
  return sortByName([...new Set(versions.flatMap((version) => version.variants.map((variant) => variant.name)))], (name) => name);
}

/** The most variant names shown with a work: enough to tell works apart, not a list. */
const VARIANT_LIMIT = 6;

/**
 * The IDs of the first `limit` records of one kind whose name holds the text, in the one name
 * sort. The match is the search module's (`matchNames`, the admin sees every record and every
 * name, match spellings included); this file only reads the rows to show.
 */
export async function idsByName(db: PrismaClient, kind: NameKind, text: string, limit: number): Promise<number[]> {
  return (await hitsByName(db, kind, text, limit)).map((hit) => hit.id);
}

/** The same match as `idsByName`, with each hit's label: a work's title adds its slug's words (or its kind) when another work shares it. */
function hitsByName(db: PrismaClient, kind: NameKind, text: string, limit: number): Promise<NameHit[]> {
  return matchNames(db, { text, kinds: [kind], viewer: "admin", scope: "all", limit, order: "name" });
}

/**
 * Search records by name for a picker (works by title or other name; places by any name; bands
 * and people by name; sources by title or other name). At most 15 results, the first in the one name sort. The caller has already
 * checked the sign-in.
 */
export async function searchPicker(kind: PickerKind, q: string, db: PrismaClient = getPrisma()): Promise<PickerChoice[]> {
  const hits = await hitsByName(db, kind, q, LIMIT);
  // A source's label is its title, as the search reads it (HSA-230: the cite form finds a source).
  if (kind === "source") return hits.map((hit) => ({ id: hit.id, label: hit.label, hint: null }));
  const ids = hits.map((hit) => hit.id);
  if (kind === "work") {
    const titles = new Map(hits.map((hit) => [hit.id, hit.label]));
    const rows = await db.work.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true, versions: { select: { variants: { select: { name: true } } } } },
    });
    return inIdOrder(ids, rows).map((row) => {
      const variants = variantNames(row.versions);
      const shown = variants.slice(0, VARIANT_LIMIT).join(", ");
      return {
        id: row.id,
        label: titles.get(row.id) ?? row.title,
        hint: variants.length === 0 ? null : `Variants: ${shown}${variants.length > VARIANT_LIMIT ? ", …" : ""}`,
      };
    });
  }
  if (kind === "place") {
    // A place's label is its main name (item 194); its other names are the hint.
    const rows = await db.place.findMany({ where: { id: { in: ids } }, select: { id: true, ...MAIN_PLACE_NAME } });
    return inIdOrder(ids, rows).map((row) => {
      const main = mainPlaceName(row.names, row.mainNameId);
      const others = row.names.filter((n) => n !== main);
      return {
        id: row.id,
        label: main?.name ?? `Place ${row.id}`,
        hint: others.length > 0 ? `Also: ${others.map((n) => n.name).join(", ")}` : null,
        names: row.names.map((n) => ({ id: n.id, label: n.name })),
        mainNameId: main?.id ?? null,
      };
    });
  }
  if (kind === "person") {
    // A person's default instruments, so a lineup entry can start with them.
    const rows = await db.person.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, defaultInstruments: { orderBy: { id: "asc" }, select: { instrumentId: true } } } });
    return inIdOrder(ids, rows).map((row) => ({ id: row.id, label: row.name, hint: null, instrumentIds: row.defaultInstruments.map((item) => item.instrumentId) }));
  }
  const rows = await db.band.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  return inIdOrder(ids, rows).map((row) => ({ id: row.id, label: row.name, hint: null }));
}

/**
 * The versions of some works, for the opened row's version choices (HSA-229): each with its
 * work, whether it is a version of the words or the tune, and its label (the display name where
 * it has one). In the one name sort. One query. The caller has already checked the sign-in.
 */
export async function workVersions(workIds: number[], db: PrismaClient = getPrisma()): Promise<EditVersion[]> {
  if (workIds.length === 0) return [];
  const rows = await db.version.findMany({ where: { workId: { in: workIds } }, select: { id: true, workId: true, versionOf: true, name: true, displayName: true } });
  const versions = rows.map((row) => ({ id: row.id, workId: row.workId, versionOf: row.versionOf, label: versionLabel(row) }));
  return sortByName(versions, (version) => version.label);
}

/**
 * The passages of a work, for a singer's scope and the passages covered in the opened row (HSA-353,
 * HSA-372): each by its stored label, with its role, in the one name sort. A motif is not a part of
 * the song a singer sings, so it is not among them; its label comes apart, so a new passage made
 * in the row does not take it (rule 34, HSA-394). One query. The caller has already checked the sign-in.
 */
export async function workPassages(workId: number, db: PrismaClient = getPrisma()): Promise<EditWorkPassages> {
  const rows = await db.passage.findMany({ where: { workId }, select: { id: true, workId: true, label: true, role: true, kind: true } });
  const passages = rows.filter((row) => row.kind === "FIXED").map((row): EditPassage => ({ id: row.id, workId: row.workId, label: row.label, role: row.role }));
  return {
    passages: sortByName(passages, (passage) => passage.label),
    motifs: rows.filter((row) => row.kind === "MOTIF").map((row) => ({ label: row.label, role: row.role })),
  };
}

/**
 * What the opened row reads of its words version (HSA-372): the variants a row may tick (rule 28),
 * in the one name sort, and the passage at each place in order, for "Fill in from the words
 * version". Two queries. The caller has already checked the sign-in.
 */
export async function versionLyrics(versionId: number, db: PrismaClient = getPrisma()): Promise<EditVersionLyrics> {
  const [variants, places] = await Promise.all([
    db.variant.findMany({ where: { versionId }, select: { id: true, name: true } }),
    db.versionPassage.findMany({ where: { versionId }, orderBy: { position: "asc" }, select: { passageId: true, passage: { select: { label: true } } } }),
  ]);
  return {
    variants: sortByName(variants.map((variant) => ({ id: variant.id, label: variant.name })), (variant) => variant.label),
    places: places.map((place) => ({ id: place.passageId, label: place.passage.label })),
  };
}

/** Whether a source is still stored: the source in hand (HSA-501) may be deleted or merged after it was kept. */
export async function sourceExists(sourceId: number, db: PrismaClient = getPrisma()): Promise<boolean> {
  return (await db.source.count({ where: { id: sourceId } })) > 0;
}
