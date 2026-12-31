import { describe, expect, it } from "vitest";
import { parseShowListQuery } from "@/lib/validation/show-list";
import { PLAIN_SHOW_LIST } from "@/lib/shows/show-list";
import { paramsOf } from "./query";

describe("paramsOf", () => {
  it("keeps every value of a key", () => {
    expect({ ...paramsOf(new URLSearchParams("band=a&band=b&q=x")) }).toEqual({ band: ["a", "b"], q: ["x"] });
  });

  it("reads a name that every object has as a name like any other", () => {
    const params = paramsOf(new URLSearchParams("constructor=1&__proto__=2&toString=3"));
    expect(Object.entries(params)).toEqual([["constructor", ["1"]], ["__proto__", ["2"]], ["toString", ["3"]]]);
    expect(parseShowListQuery(params)).toEqual(PLAIN_SHOW_LIST);
  });
});
