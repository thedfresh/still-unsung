import { describe, expect, it } from "vitest";
import { createPageStore, MAX_STORED_PAGES, SETTLE_MS } from "@/public-server/stored-pages";

/** A store on a clock the test moves, and a drawing that counts its calls. */
function setup(start = 1_000_000) {
  let clock = start;
  let changed: Date | null = null;
  let draws = 0;
  const store = createPageStore(() => clock);
  const draw = async () => {
    draws += 1;
    return Buffer.from(`page ${draws}`);
  };
  return {
    store,
    page: (key = "/shows") => store.page(key, async () => changed, draw).then((html) => html?.toString()),
    draws: () => draws,
    change: (at: number) => (changed = new Date(at)),
    move: (to: number) => (clock = to),
  };
}

describe("the stored pages", () => {
  it("draws a page once and sends it again while nothing changes", async () => {
    const one = setup();
    expect(await one.page()).toBe("page 1");
    expect(await one.page()).toBe("page 1");
    expect(one.draws()).toBe(1);
    expect(one.store.bytes()).toBe("page 1".length);
  });

  it("draws the page again after a change", async () => {
    const one = setup();
    await one.page();
    one.change(500);
    expect(await one.page()).toBe("page 2");
    expect(await one.page()).toBe("page 2");
    expect(one.draws()).toBe(2);
  });

  it("draws a page made soon after a change once more when the settle time ends, then keeps it", async () => {
    const one = setup();
    one.change(1_000_000);
    one.move(1_000_000 + 1_000);
    expect(await one.page()).toBe("page 1");
    one.move(1_000_000 + SETTLE_MS - 1);
    expect(await one.page()).toBe("page 1");
    one.move(1_000_000 + SETTLE_MS);
    expect(await one.page()).toBe("page 2");
    one.move(1_000_000 + 10 * SETTLE_MS);
    expect(await one.page()).toBe("page 2");
    expect(one.draws()).toBe(2);
  });

  it("draws once for requests that come at the same moment", async () => {
    const one = setup();
    const pages = await Promise.all([one.page(), one.page(), one.page()]);
    expect(pages).toEqual(["page 1", "page 1", "page 1"]);
    expect(one.draws()).toBe(1);
  });

  it("keeps one page per address, at most a fixed number, and drops the one sent least recently", async () => {
    const one = setup();
    await one.page("/shows");
    for (let n = 1; n < MAX_STORED_PAGES; n++) await one.page(`/shows?rec=${n}`);
    expect(one.draws()).toBe(MAX_STORED_PAGES);
    await one.page("/shows");
    await one.page("/shows?band=new");
    expect(one.draws()).toBe(MAX_STORED_PAGES + 1);
    await one.page("/shows");
    expect(one.draws()).toBe(MAX_STORED_PAGES + 1);
    await one.page("/shows?rec=1");
    expect(one.draws()).toBe(MAX_STORED_PAGES + 2);
  });

  it("stores nothing when the route does not serve the address, and lets a failed drawing go", async () => {
    const store = createPageStore();
    expect(await store.page("/x", async () => null, async () => null)).toBeNull();
    await expect(store.page("/x", async () => null, async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect((await store.page("/x", async () => null, async () => Buffer.from("ok")))?.toString()).toBe("ok");
    expect(store.bytes()).toBe(2);
  });
});
