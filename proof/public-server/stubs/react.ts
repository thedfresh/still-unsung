// Proof B: React with a per-request `cache` (Next.js gives this to server components; plain React does not).
import { AsyncLocalStorage } from "node:async_hooks";
export * from "react-real";
import * as React from "react-real";
export default React;
export const requestStore = new AsyncLocalStorage<Map<unknown, Map<string, unknown>>>();
const ids = new WeakMap<object, number>();
let next = 0;
const keyOf = (args: unknown[]) => args.map((a) => (a && typeof a === "object" ? `#${ids.get(a) ?? (ids.set(a, ++next), next)}` : JSON.stringify(a))).join("|");
export function cache<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  return (...args: A) => {
    const store = requestStore.getStore();
    if (!store) return fn(...args);
    let memo = store.get(fn) as Map<string, R> | undefined;
    if (!memo) store.set(fn, (memo = new Map()));
    const key = keyOf(args);
    if (!memo.has(key)) memo.set(key, fn(...args));
    return memo.get(key) as R;
  };
}
