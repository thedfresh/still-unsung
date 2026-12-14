import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import { indexParams, recordIndexOf, stepHref } from "@/lib/admin-index";
import { entityIndexRows, placeTypeOf } from "@/lib/data/entity-lists";
import { adminShowNames } from "@/lib/data/shows/edit-neighbours";
import { SHOWS_PER_PAGE, showIndexIds } from "@/lib/data/shows/list";
import { ENTITIES_PER_PAGE, entityKindOf, entityListParamsSchema, listFilterOf } from "@/lib/entity-lists";
import { showListParamsSchema, showsFilterOf } from "@/lib/validation/shows";

/** A record before or after this one in the index: its address and its name. */
export interface IndexStep {
  href: string;
  label: string;
}

/** The records just before and after one record in the index it was opened from; null at an end. */
export interface IndexSteps {
  previous: IndexStep | null;
  next: IndexStep | null;
}

const NO_STEPS: IndexSteps = { previous: null, next: null };

/** The results of one index, in its order over all its pages, and the name of each record. */
interface Results {
  ids: number[];
  perPage: number;
  names: (ids: number[]) => Promise<Map<number, string>>;
}

/** The Shows index with these params: the same filters and sort as the index. */
async function showResults(params: URLSearchParams, db: PrismaClient): Promise<Results> {
  const query = showListParamsSchema.parse(Object.fromEntries(params));
  const ids = await showIndexIds(query.q, query.sort, showsFilterOf(query), db);
  return { ids, perPage: SHOWS_PER_PAGE, names: (wanted) => adminShowNames(db, wanted) };
}

/** A catalogue index with these params: the same rows, filters and sort as the index. */
async function entityResults(index: string, params: URLSearchParams, db: PrismaClient): Promise<Results | null> {
  const kind = entityKindOf(index.slice("/admin/".length));
  if (!kind) return null;
  const query = entityListParamsSchema.parse(Object.fromEntries(params));
  const rows = await entityIndexRows(kind, { q: query.q, sort: query.sort, type: query.type, notPublic: query.notPublic === "1", filter: listFilterOf(query) }, db);
  const byId = new Map(rows.map((row) => [row.id, row.name]));
  return { ids: rows.map((row) => row.id), perPage: ENTITIES_PER_PAGE, names: async (wanted) => new Map(wanted.map((id) => [id, byId.get(id) ?? ""])) };
}

/**
 * The params to try, in turn, until the record is in the results: the index it was opened from;
 * then the index as it opens, when the record is not in those results (it was opened from a link,
 * or a save moved it out); then, for a place the default kind filter hides (a city), the index of
 * its own kind, and for a work the default kind choice hides (a poem), the list of all works.
 */
async function* tries(index: string, id: number, asked: URLSearchParams, db: PrismaClient): AsyncGenerator<URLSearchParams> {
  yield asked;
  if (asked.size > 0) yield new URLSearchParams();
  if (index === "/admin/places" && !asked.has("type")) yield new URLSearchParams({ type: await placeTypeOf(id, db) });
  // A work that is not a Hunter song (a poem) is only in the song list of all works (HSA-531).
  if (index === "/admin/works" && !asked.has("works")) yield new URLSearchParams({ works: "all" });
}

/**
 * The previous and next record of a record page (HSA-516), through the results of the index it was
 * opened from: the filters, sort and page that its address carries (HSA-502). Each link carries
 * them on, with the page that holds its record. The lyric page of a work steps to the lyric page
 * of the next work. Every editor's previous and next links read this, never a second sort.
 */
export async function indexSteps(path: string, search: URLSearchParams, db: PrismaClient = getPrisma()): Promise<IndexSteps> {
  const record = recordIndexOf(path);
  if (!record) return NO_STEPS;
  const suffix = path.slice(`${record.index}/${record.id}`.length);
  for await (const params of tries(record.index, record.id, indexParams(record.index, search), db)) {
    const results = record.index === "/admin/shows" ? await showResults(params, db) : await entityResults(record.index, params, db);
    if (!results) return NO_STEPS;
    const at = results.ids.indexOf(record.id);
    if (at < 0) continue;
    const around = [at - 1, at + 1].map((position) => ({ position, id: results.ids[position] ?? null }));
    const names = await results.names(around.flatMap((one) => (one.id === null ? [] : [one.id])));
    const [previous, next] = around.map(({ position, id }) =>
      id === null ? null : { href: stepHref(`${record.index}/${id}${suffix}`, record.index, params, position, results.perPage), label: names.get(id) ?? "" },
    );
    return { previous, next };
  }
  return NO_STEPS;
}
