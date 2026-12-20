import { AsyncLocalStorage } from "node:async_hooks";
import type { IncomingHttpHeaders } from "node:http";

/**
 * What one request of the plain public server knows while its page renders: the address, the
 * headers, and the memo of React `cache` (Next.js keeps both per request for server components;
 * plain React does not). The stand-ins in `stubs/` read it.
 */
export interface RequestContext {
  url: URL;
  headers: Headers;
  memo: Map<unknown, Map<string, unknown>>;
  /** The files of each island kind's browser bundle, its own file first (`AssetManifest.islands`). */
  islands: Readonly<Record<string, readonly string[]>>;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Run `work` as one request: everything it awaits sees the same context. */
export function inRequest<T>(url: URL, headers: Headers, work: () => T, islands: Readonly<Record<string, readonly string[]>> = {}): T {
  return storage.run({ url, headers, memo: new Map(), islands }, work);
}

/** The context of the request that runs now, or undefined outside one (the build, a test). */
export function currentRequest(): RequestContext | undefined {
  return storage.getStore();
}

/** Node's request headers as a Fetch `Headers` (the shape `next/headers` gives). */
export function fetchHeaders(raw: IncomingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    for (const one of Array.isArray(value) ? value : [value]) headers.append(key, one);
  }
  return headers;
}
