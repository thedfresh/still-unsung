import { adminJob, adminJobOf } from "@/lib/admin-nav";
import { entityListParamsSchema } from "@/lib/entity-lists";
import { showListParamsSchema } from "@/lib/validation/shows";

/**
 * The addresses between an admin index and the records it opens (HSA-502). An index keeps its
 * filters, sort and page in the address. A record opened from it carries the same params, so the
 * record knows the index's result order, and "Back to <list>" opens the index as it was. `at`
 * names the record last opened: the index scrolls to its row.
 */
export const INDEX_AT = "at";

/** The params of the Shows index. Every other param of a show's address is the show page's own. */
const SHOW_INDEX_PARAMS: readonly string[] = Object.keys(showListParamsSchema.shape).filter((name) => name !== "deleted");

/** The params of a catalogue index (songs, people, bands, places, sources). */
const ENTITY_INDEX_PARAMS: readonly string[] = Object.keys(entityListParamsSchema.shape);

/** The params that belong to the index at `index` (`/admin/shows`, `/admin/works` …). */
export function indexParamsOf(index: string): readonly string[] {
  return index === "/admin/shows" ? SHOW_INDEX_PARAMS : ENTITY_INDEX_PARAMS;
}

const RECORD_PATH = /^(\/admin\/(?:shows|works|people|bands|places|sources))\/(\d+)(?:\/lyrics)?$/;

/** The index of a record's admin path and the record's ID (`/admin/works/5/lyrics` → `/admin/works`, 5), or null. */
export function recordIndexOf(pathname: string): { index: string; id: number } | null {
  const match = RECORD_PATH.exec(pathname);
  return match ? { index: match[1], id: Number(match[2]) } : null;
}

/** Only the params of `index`, in their order in `params`. */
export function indexParams(index: string, params: URLSearchParams): URLSearchParams {
  const names = indexParamsOf(index);
  return new URLSearchParams([...params].filter(([name, value]) => names.includes(name) && value !== ""));
}

/** The address of a record opened from its index: the record path and the index's own params. */
export function recordFromIndexHref(recordPath: string, index: string, params: URLSearchParams): string {
  const text = indexParams(index, params).toString();
  return text ? `${recordPath}?${text}` : recordPath;
}

/**
 * "Back to <list>" of a record page: the index with the filters, sort and page that the record's
 * address carries, and `at` set to the record, so the index scrolls to its row. Null when the path
 * is not a record of an index.
 */
export function backToIndex(pathname: string, params: URLSearchParams): { href: string; label: string } | null {
  const record = recordIndexOf(pathname);
  if (!record) return null;
  const job = adminJobOf(record.index);
  const query = indexParams(record.index, params);
  query.set(INDEX_AT, String(record.id));
  return { href: `${record.index}?${query}`, label: `Back to ${job ? adminJob(job).label : "the list"}` };
}
