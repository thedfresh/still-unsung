import { globSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PAGES } from "@/public-server/pages";

// Every public page is drawn by the plain server. A page with no route here would come from
// Next.js, without what the plain server does for each page, such as Back keeping the place.

/** Internal routes with no address of their own. `/years/<period>` is what `/shows/<period>` is drawn from. */
const INTERNAL = ["/years/a-name"];

const root = "src/app/(public)";
const addresses = globSync(`${root}/**/page.tsx`)
  .map((file) => file.slice(root.length, -"/page.tsx".length).replace(/\[[^\]]+\]/g, "a-name") || "/")
  .filter((address) => !INTERNAL.includes(address));

describe("the plain server's pages", () => {
  it("finds the public pages", () => expect(addresses).toContain("/shows/a-name"));

  it.each(addresses)("serves %s", (address) => {
    expect(PAGES.some((route) => route.pattern.test(address))).toBe(true);
  });
});
