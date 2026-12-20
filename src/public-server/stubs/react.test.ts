import { describe, expect, it } from "vitest";
import { inRequest } from "@/public-server/request-context";
import { cache } from "@/public-server/stubs/react";

const url = new URL("http://localhost/");

describe("the per-request cache", () => {
  it("runs a read once per request and arguments, and again in the next request", async () => {
    let calls = 0;
    const read = cache(async (id: number, options: object) => {
      calls += 1;
      return { id, options };
    });
    const options = {};
    await inRequest(url, new Headers(), async () => {
      const [a, b, c] = await Promise.all([read(1, options), read(1, options), read(2, options)]);
      expect(a).toBe(b);
      expect(c).not.toBe(a);
      // The same object by identity only: an equal object is another key.
      await read(1, {});
    });
    expect(calls).toBe(3);
    await inRequest(url, new Headers(), () => read(1, options));
    expect(calls).toBe(4);
  });

  it("keeps nothing outside a request", async () => {
    let calls = 0;
    const read = cache(() => ++calls);
    read();
    read();
    expect(calls).toBe(2);
  });
});
