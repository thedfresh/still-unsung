import { describe, expect, it } from "vitest";
import { keyBetween } from "@/lib/sort-key";

describe("keyBetween", () => {
  it("keeps order over many inserts at random positions", () => {
    let seed = 12345;
    const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const keys = ["a0", "a1", "a2", "b0"];
    for (let i = 0; i < 500; i += 1) {
      const slot = Math.floor(random() * (keys.length + 1));
      const key = keyBetween(keys[slot - 1] ?? null, keys[slot] ?? null);
      keys.splice(slot, 0, key);
    }
    expect(keys).toEqual([...keys].sort());
    expect(new Set(keys).size).toBe(keys.length);
  });
});
