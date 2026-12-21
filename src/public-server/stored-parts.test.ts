import { describe, expect, it } from "vitest";
import { createPartStore, SETTLE_MS } from "@/public-server/stored-parts";

/** A store on a clock the test moves, and a building that counts its calls. */
function setup(start = 1_000_000) {
  let clock = start;
  let changed: Date | null = null;
  let builds = 0;
  const store = createPartStore(() => clock);
  const build = async () => {
    builds += 1;
    return `part ${builds}`;
  };
  return {
    store,
    part: (key = "list") => store.part(key, async () => changed, build, (text) => text.length),
    builds: () => builds,
    change: (at: number) => (changed = new Date(at)),
    move: (to: number) => (clock = to),
  };
}

describe("the stored parts", () => {
  it("builds a part once and gives it again while nothing changes", async () => {
    const one = setup();
    expect(await one.part()).toBe("part 1");
    expect(await one.part()).toBe("part 1");
    expect(one.builds()).toBe(1);
    expect(one.store.bytes()).toBe("part 1".length);
  });

  it("builds the part again after a change", async () => {
    const one = setup();
    await one.part();
    one.change(500);
    expect(await one.part()).toBe("part 2");
    expect(await one.part()).toBe("part 2");
    expect(one.builds()).toBe(2);
  });

  it("builds a part made soon after a change once more when the settle time ends, then keeps it", async () => {
    const one = setup();
    one.change(1_000_000);
    one.move(1_000_000 + 1_000);
    expect(await one.part()).toBe("part 1");
    one.move(1_000_000 + SETTLE_MS - 1);
    expect(await one.part()).toBe("part 1");
    one.move(1_000_000 + SETTLE_MS);
    expect(await one.part()).toBe("part 2");
    one.move(1_000_000 + 10 * SETTLE_MS);
    expect(await one.part()).toBe("part 2");
    expect(one.builds()).toBe(2);
  });

  it("builds once for requests that come at the same moment", async () => {
    const one = setup();
    const parts = await Promise.all([one.part(), one.part(), one.part()]);
    expect(parts).toEqual(["part 1", "part 1", "part 1"]);
    expect(one.builds()).toBe(1);
  });

  it("keeps one part per key", async () => {
    const one = setup();
    expect(await one.part("a")).toBe("part 1");
    expect(await one.part("b")).toBe("part 2");
    expect(await one.part("a")).toBe("part 1");
    expect(one.builds()).toBe(2);
    expect(one.store.bytes()).toBe(12);
  });

  it("lets a failed building go, and builds again on the next request", async () => {
    const store = createPartStore();
    await expect(store.part("x", async () => null, async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect(await store.part("x", async () => null, async () => "ok")).toBe("ok");
    expect(await store.part("x", async () => null, async () => "again")).toBe("ok");
  });
});
