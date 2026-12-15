import type { PrismaClient } from "@/generated/prisma/client";
import { bandThemeClass } from "@/lib/band-theme";
import { getPrisma } from "@/lib/db";
import { listEntities, placeTypeOptions, sourceTypeOptions } from "@/lib/data/entity-lists";
import { deletedRecordLine } from "@/lib/data/records/delete-record";
import { NOT_PUBLIC_TAG } from "@/lib/data/wording";
import { DEFAULT_PLACE_TYPE, NO_LIST_FILTER, type EntityKind, type ListPaneData, type ListPaneRow } from "@/lib/entity-lists";
import { typeOfAdminPath } from "@/lib/record-links";

export interface ListPaneQuery {
  kind: EntityKind;
  /** The change of a record just deleted, for the "Deleted … Undo" line; null for none. */
  deleted: number | null;
}

/** The kind chip's choices and the choice the address leaves out: places and sources have one. */
export async function kindChoices(kind: EntityKind, db: PrismaClient = getPrisma()): Promise<{ options: Array<{ value: string; label: string }>; fallback: string } | null> {
  if (kind === "sources") return { options: await sourceTypeOptions(db), fallback: "" };
  if (kind !== "places") return null;
  const options = await placeTypeOptions(db);
  // Venues by default; if the kind list has no "venue" (an unseeded database), all places.
  return { options, fallback: options.some((o) => o.value === DEFAULT_PLACE_TYPE) ? DEFAULT_PLACE_TYPE : "all" };
}

/**
 * Every record of a catalogue list as the grid gets it (HSA-548): what each row shows, and what the
 * grid's chips, search and sort read. Every kind of place and source: the kind chip is the grid's.
 */
export async function listPaneRows(kind: EntityKind, db: PrismaClient = getPrisma()): Promise<ListPaneRow[]> {
  // Every work too: the kind chip ("Hunter songs", "All works") is the grid's.
  const list = await listEntities(kind, "", "name", kind === "places" ? "all" : "", db, false, { ...NO_LIST_FILTER, allKinds: true });
  return list.rows.map(({ id, name, names, updatedAt, shows, band, hidden, song, facts, works }) => ({
    id,
    name,
    shows,
    theme: band ? bandThemeClass(band) : undefined,
    tags: hidden ? [NOT_PUBLIC_TAG] : [],
    ...(song ? { song } : {}),
    ...(facts ? { facts } : {}),
    grid: {
      names: names ?? [name],
      changed: updatedAt.getTime(),
      hidden,
      ...(kind === "places" || kind === "sources" ? { kind: facts?.kind ? facts.kind.toLowerCase() : "none" } : {}),
      ...works,
    },
  }));
}

/** Every record of a catalogue list for the list pane (HSA-435, HSA-548), with the kind chip's choices and the deleted line. */
export async function readListPane(query: ListPaneQuery, db: PrismaClient = getPrisma()): Promise<ListPaneData> {
  const [choices, rows] = await Promise.all([kindChoices(query.kind, db), listPaneRows(query.kind, db)]);
  const recordType = typeOfAdminPath(query.kind);
  const line = query.deleted !== null && recordType ? await deletedRecordLine(recordType, query.deleted) : null;
  return {
    rows,
    total: rows.length,
    types: choices ? { options: choices.options, value: choices.fallback, defaultValue: choices.fallback } : null,
    deleted: line ? { ...line, name: `the ${line.name}` } : null,
  };
}
