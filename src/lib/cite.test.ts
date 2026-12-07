import { describe, expect, it } from "vitest";
import { citeWords } from "./cite";

describe("citeWords", () => {
  it("keeps the title and the address as given and cuts the access date to a day", () => {
    const page = { title: "Test Hall, 1980-11-14", url: "https://example.test/shows/1980-11-14-test", accessed: new Date("2026-12-07T23:59:59Z") };
    expect(citeWords(page)).toEqual({ title: "Test Hall, 1980-11-14", url: "https://example.test/shows/1980-11-14-test", accessed: "2026-12-07" });
  });
});
