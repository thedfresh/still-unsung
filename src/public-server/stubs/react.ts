// Stand-in for "react" in the plain public server's bundle: React itself, with a per-request
// `cache`. Next.js gives server components a `cache` that keeps a result for one request (the
// public reads rely on it: CONVENTIONS section 5). Plain React's `cache` keeps nothing outside
// server components, so the reads would run once per caller. The build resolves "react" in this
// file to the real package.
import React from "react";
import { currentRequest } from "@/public-server/request-context";

// @ts-expect-error -- React's types use `export =`, which `export *` cannot name; at run time React is an ES module's named exports. Importers check against React's own types.
export * from "react";
export default React;

const ids = new WeakMap<object, number>();
let lastId = 0;

/** One key for a list of arguments: an object by its identity, any other value by its JSON. */
function keyOf(args: unknown[]): string {
  return args
    .map((arg) => {
      if (arg !== null && (typeof arg === "object" || typeof arg === "function")) {
        let id = ids.get(arg);
        if (id === undefined) ids.set(arg, (id = ++lastId));
        return `#${id}`;
      }
      return JSON.stringify(arg) ?? "undefined";
    })
    .join("|");
}

/** `fn` with its results kept for the request that runs now; outside a request, `fn` itself. */
export function cache<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  return (...args: A) => {
    const request = currentRequest();
    if (!request) return fn(...args);
    let memo = request.memo.get(fn);
    if (!memo) request.memo.set(fn, (memo = new Map()));
    const key = keyOf(args);
    if (!memo.has(key)) memo.set(key, fn(...args));
    return memo.get(key) as R;
  };
}
