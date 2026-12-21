/**
 * The plain server's stored parts (HSA-614, HSA-632): a part of a page that is slow to build and
 * the same for every visitor and every address that shows it, kept in memory and used again until
 * the archive changes. The one such part now is the shows' card list (`stored-list.tsx`), shared
 * by `/shows` and every date address. Each request still draws its own page around the part: the
 * head, the filter row and which cards are hidden.
 * The rule "no page is cached" (CONVENTIONS section 5) has this one exception, by the plan log of
 * 2026-12-20. A signed-in visitor never gets a stored part, and a part built for one is never
 * stored: the server gives such a request no store.
 */

/**
 * How long after a change the stored part is built once more. A save stamps its changeset when it
 * applies, then commits: a slow save can commit after a later one, with an older stamp that the
 * newest-change signal does not show. A part built this long after the newest change sees every
 * save that took less than this.
 */
export const SETTLE_MS = 30_000;

interface Entry {
  /** The newest change when the part was built (ms; 0 when nothing ever changed). */
  version: number;
  /** When the building started (ms). */
  builtAt: number;
  value: unknown;
  bytes: number;
}

/**
 * The parts a page may take from the store. The keys are fixed in the code (one per kind of part,
 * never one per address), so the store holds a fixed number of parts.
 */
export interface PartStore {
  /**
   * The part at `key`: the stored one while nothing has changed, else `build` makes it and the
   * store keeps it. Requests that come while a part is built wait for that one building. `size`
   * gives the bytes the part holds, for `bytes`.
   */
  part<T>(key: string, version: () => Promise<Date | null>, build: () => Promise<T>, size?: (value: T) => number): Promise<T>;
  /** The bytes the store holds, for the log and the PR's memory figure. */
  bytes(): number;
}

/** A store, with its own clock for tests. */
export function createPartStore(now: () => number = Date.now): PartStore {
  const entries = new Map<string, Entry>();
  const building = new Map<string, Promise<unknown>>();

  /** True when the stored part still shows the archive as it is. */
  function fresh(entry: Entry, version: number): boolean {
    if (entry.version !== version) return false;
    // Built soon after the change: keep it until the settle time, then build it once more.
    return entry.builtAt - version >= SETTLE_MS || now() - version < SETTLE_MS;
  }

  return {
    async part<T>(key: string, readVersion: () => Promise<Date | null>, build: () => Promise<T>, size: (value: T) => number = () => 0): Promise<T> {
      const version = (await readVersion())?.getTime() ?? 0;
      const entry = entries.get(key);
      if (entry && fresh(entry, version)) return entry.value as T;
      // One building per part at a time: a request that comes meanwhile gets its result.
      const running = building.get(key);
      if (running) return running as Promise<T>;
      const builtAt = now();
      const started = build()
        .then((value) => {
          entries.set(key, { version, builtAt, value, bytes: size(value) });
          return value;
        })
        .finally(() => building.delete(key));
      building.set(key, started);
      return started;
    },
    bytes() {
      let total = 0;
      for (const entry of entries.values()) total += entry.bytes;
      return total;
    },
  };
}
