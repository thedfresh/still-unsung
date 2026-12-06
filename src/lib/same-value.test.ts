import { describe, expect, it } from "vitest";
import { canonical, same } from "./same-value";

describe("equal values (HSA-395)", () => {
  it("ignores the order of an object's keys, at any depth", () => {
    expect(same({ a: 1, b: { c: [1, { e: 1, d: 2 }] } }, { b: { c: [1, { d: 2, e: 1 }] }, a: 1 })).toBe(true);
    expect(canonical({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });

  it("keeps the order of a list, and tells different values apart", () => {
    expect(same([1, 2], [2, 1])).toBe(false);
    expect(same({ a: 1 }, { a: 2 })).toBe(false);
  });

  it("reads an undefined value as null", () => {
    expect(same(undefined, null)).toBe(true);
    expect(same({ a: undefined }, {})).toBe(true);
  });
});
