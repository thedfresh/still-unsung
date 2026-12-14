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
 * The address of the record at `position` (from 0) in an index's results, for a record's previous
 * and next links (HSA-516). It keeps the index's params, with the page that holds the record, so
 * "Back to <list>" opens that page.
 */
export function stepHref(recordPath: string, index: string, params: URLSearchParams, position: number, perPage: number): string {
  const kept = indexParams(index, params);
  const page = Math.floor(position / perPage) + 1;
  if (page > 1) kept.set("page", String(page));
  else kept.delete("page");
  const text = kept.toString();
  return text ? `${recordPath}?${text}` : recordPath;
}

/** `?play=<segment ID>`: the performance of a song open in the song's panel (HSA-535). */
export const PLAY_PARAM = "play";

/**
 * The song's address with one of its performances open in the panel, or with none ("About this
 * song"). The record's other params (the index it came from) stay, so ‹ › and Back still work.
 */
export function performanceHref(recordPath: string, params: URLSearchParams, segmentId: number | null): string {
  const kept = new URLSearchParams(params);
  if (segmentId === null) kept.delete(PLAY_PARAM);
  else kept.set(PLAY_PARAM, String(segmentId));
  const text = kept.toString();
  return text ? `${recordPath}?${text}` : recordPath;
}

/** A page's search params as `URLSearchParams`: a param given twice keeps its first value. */
export function searchParamsOf(query: Record<string, string | string[] | undefined>): URLSearchParams {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(name, first);
  }
  return params;
}

/**
 * "Back to <list>" of a record page: the index with the filters, sort and page that the record's
 * address carries, and `at` set to the record, so the index scrolls to its row. Null when the path
 * is not a record of an index.
 */
export function backToIndex(pathname: string, params: URLSearchParams): { href: string; label: string } | null {
  const record = recordIndexOf(pathname);
  if (!record) return null;
  const query = indexParams(record.index, params);
  query.set(INDEX_AT, String(record.id));
  return { href: `${record.index}?${query}`, label: `Back to ${indexLabel(record.index)}` };
}

/** The top bar's word for an index ("Shows", "Songs"), or "the list". */
export function indexLabel(index: string): string {
  const job = adminJobOf(index);
  return job ? adminJob(job).label : "the list";
}

/** The name of a record's previous and next links (HSA-516): they step through this index's results. */
export function stepsLabel(index: string): string {
  return `${indexLabel(index)} in this list`;
}
