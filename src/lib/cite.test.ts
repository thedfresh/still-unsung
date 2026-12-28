import { describe, expect, it } from "vitest";
import { bandJsonLd, personJsonLd, placeJsonLd, showJsonLd, workJsonLd } from "@/lib/json-ld";
import { show } from "@/lib/shows/test-objects";
import { citeBlockWords, citeWords, lastChanged } from "./cite";

describe("citeWords", () => {
  it("keeps the title and the address as given and cuts the access date to a day", () => {
    const page = { title: "Test Hall, 1980-11-14", url: "https://example.test/shows/1980-11-14-test", accessed: new Date("2026-12-07T23:59:59Z") };
    expect(citeWords(page)).toEqual({ title: "Test Hall, 1980-11-14", url: "https://example.test/shows/1980-11-14-test", accessed: "2026-12-07" });
  });
});

describe("lastChanged", () => {
  it("reads the day in UTC, as an ISO day and in words", () => {
    expect(lastChanged(new Date("2026-12-21T23:59:59Z"))).toEqual({ iso: "2026-12-21", text: "December 21, 2026" });
    expect(lastChanged(new Date("2026-01-02T00:00:00Z"))).toEqual({ iso: "2026-01-02", text: "January 2, 2026" });
  });

  it("gives the day the structured data's dateModified holds (the words match the markup)", () => {
    const page = show({});
    expect(showJsonLd(page, "https://example.test/shows/s").dateModified).toBe(lastChanged(page.updatedAt).iso);
    const record = { updatedAt: new Date("2026-12-21T23:30:00Z"), links: [], credits: [], alsoKnownAs: [], names: [], members: [], chain: [], name: "N", title: "N" };
    for (const build of [workJsonLd, placeJsonLd, bandJsonLd, personJsonLd]) {
      expect((build as (r: never, url: string) => Record<string, unknown>)(record as never, "https://example.test/x").dateModified).toBe("2026-12-21");
    }
  });
});

describe("citeBlockWords", () => {
  const base = { title: "Hall, 1978-05-01", updatedAt: new Date("2026-12-21T10:00:00Z"), siteName: "StillUnsung" };

  it("is one line with the title, the site's name and the last change; the copy adds the address", () => {
    const words = citeBlockWords({ ...base, url: "https://example.test/shows/a" });
    expect(words.citation).toBe("“Hall, 1978-05-01”, StillUnsung. Last changed December 21, 2026.");
    expect(words.copyText).toBe(`${words.citation} https://example.test/shows/a`);
    expect(words.changed.iso).toBe("2026-12-21");
  });

  it("gives two shows on one day different citations to copy", () => {
    const one = citeBlockWords({ ...base, url: "https://example.test/shows/1978-05-01-hall-1" });
    const two = citeBlockWords({ ...base, url: "https://example.test/shows/1978-05-01-hall-2" });
    expect(one.copyText).not.toBe(two.copyText);
  });
});
