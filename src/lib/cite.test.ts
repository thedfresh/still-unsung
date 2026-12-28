import { describe, expect, it } from "vitest";
import { copyEnd } from "@/lib/markdown/copy-ends";
import { dayIso, dayWords, quotedTitle, SERVER_ZONE, siteCitation } from "./cite";

const PAGE = { title: "Ripple", url: "https://example.test/songs/ripple", siteName: "StillUnsung", accessedIso: "2026-12-27" };
const FORM = '"Ripple." StillUnsung. https://example.test/songs/ripple. Accessed December 27, 2026.';

describe("the site's one citation form", () => {
  it("is the title in quotes, the site, the address and the access day", () => {
    expect(siteCitation(PAGE)).toBe(FORM);
  });

  it("is the same in the markdown copy's end", () => {
    const end = copyEnd({ title: "Ripple", url: PAGE.url, accessed: new Date("2026-12-27T15:00:00Z") });
    expect(end.at(-1)).toBe(`Cite as: ${FORM}`);
  });

  it("uses single quotes for double quotes inside the title", () => {
    expect(quotedTitle('The "Big" Show')).toBe(`"The 'Big' Show."`);
    expect(quotedTitle("“Curly” one")).toBe(`"'Curly' one."`);
  });

  it("does not double a closing mark", () => {
    expect(quotedTitle("Why?")).toBe('"Why?"');
  });
});

describe("days", () => {
  it("reads the server's day in US Eastern", () => {
    expect(dayIso(new Date("2026-12-28T03:00:00Z"), SERVER_ZONE)).toBe("2026-12-27");
    expect(dayIso(new Date("2026-12-28T03:00:00Z"), "UTC")).toBe("2026-12-28");
  });

  it("writes an ISO day in words", () => {
    expect(dayWords("2026-01-02")).toBe("January 2, 2026");
  });
});
