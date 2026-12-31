/**
 * The query string of a public list or record page. Each
 * list reads and checks its parameters in one schema. A bad value falls back to the default.
 * Pure: no database, no React.
 */
import { z } from "zod";

/** A page's `searchParams`: a key may be missing, given once or given more than once. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** The fields of an address, as the address parser reads them: each key with every value it has. */
export function paramsOf(entries: Iterable<[string, string]>): SearchParams {
  // No prototype: "constructor" and "__proto__" are names like any other in an address.
  const params = Object.create(null) as Record<string, string[]>;
  for (const [name, value] of entries) (params[name] ??= []).push(value);
  return params;
}

/** The page number of a long list: a whole number from 1. Any other value is page 1. */
export const pageParam = z.coerce.number().int().min(1).max(10_000).catch(1);

/** The direction of a list's sort: "asc", "desc", or "" for the sort's own first direction. */
export const dirParam = z.enum(["asc", "desc"]).or(z.literal("")).catch("");

/** The text of a search box: trimmed, at most 100 characters. */
export const searchParam = z.string().trim().max(100).catch("");

/** The first value of a query parameter that may be given more than once. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Parse a page's `searchParams` with a schema, taking the first value of each key. */
export function parseQuery<T extends z.ZodType>(schema: T, params: SearchParams): z.infer<T> {
  return schema.parse(Object.fromEntries(Object.entries(params).map(([key, value]) => [key, first(value)])));
}
