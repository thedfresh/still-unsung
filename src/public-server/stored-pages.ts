/**
 * The plain server's stored pages (HSA-614): the finished HTML of a page that is slow to draw and
 * the same for every visitor (`/shows`), kept in memory and sent again until the archive changes.
 * The rule "no page is cached" (CONVENTIONS section 5) has this one exception, by the plan log of
 * 2026-12-20. A signed-in visitor never gets a stored page, and the page drawn for one is never
 * stored: the server decides that before it asks the store.
 */

/**
 * How long after a change the stored page is drawn once more. A save stamps its changeset when it
 * applies, then commits: a slow save can commit after a later one, with an older stamp that the
 * newest-change signal does not show. A page drawn this long after the newest change sees every
 * save that took less than this.
 */
export const SETTLE_MS = 30_000;

/** The most pages kept. A filter address has its own page; the least recently sent goes first. */
export const MAX_STORED_PAGES = 16;

interface Entry {
  /** The newest change when the page was drawn (ms; 0 when nothing ever changed). */
  version: number;
  /** When the drawing started (ms). */
  drawnAt: number;
  html: Buffer;
}

export interface PageStore {
  /**
   * The page at `key`: the stored one while nothing has changed, else `draw` makes it and the store
   * keeps it. Requests that come while a page is drawn wait for that one drawing. `draw` gives
   * null when the route does not serve the address: nothing is stored, and the caller passes the
   * request on.
   */
  page(key: string, version: () => Promise<Date | null>, draw: () => Promise<Buffer | null>): Promise<Buffer | null>;
  /** The bytes of HTML the store holds, for the log and the PR's memory figure. */
  bytes(): number;
}

/** A store, with its own clock for tests. */
export function createPageStore(now: () => number = Date.now): PageStore {
  const entries = new Map<string, Entry>();
  const drawing = new Map<string, Promise<Buffer | null>>();

  /** True when the stored page still shows the archive as it is. */
  function fresh(entry: Entry, version: number): boolean {
    if (entry.version !== version) return false;
    // Drawn soon after the change: keep it until the settle time, then draw it once more.
    return entry.drawnAt - version >= SETTLE_MS || now() - version < SETTLE_MS;
  }

  function keep(key: string, entry: Entry): void {
    entries.delete(key);
    entries.set(key, entry);
    while (entries.size > MAX_STORED_PAGES) entries.delete(entries.keys().next().value as string);
  }

  async function drawOnce(key: string, version: number, draw: () => Promise<Buffer | null>): Promise<Buffer | null> {
    const drawnAt = now();
    const html = await draw();
    if (html) keep(key, { version, drawnAt, html });
    return html;
  }

  return {
    async page(key, readVersion, draw) {
      const version = (await readVersion())?.getTime() ?? 0;
      const entry = entries.get(key);
      if (entry && fresh(entry, version)) {
        keep(key, entry);
        return entry.html;
      }
      // One drawing per page at a time: a request that comes meanwhile gets its result.
      const running = drawing.get(key);
      if (running) return running;
      const started = drawOnce(key, version, draw).finally(() => drawing.delete(key));
      drawing.set(key, started);
      return started;
    },
    bytes() {
      let total = 0;
      for (const entry of entries.values()) total += entry.html.length;
      return total;
    },
  };
}
