import { describe, expect, it } from "vitest";
import { scriptAddresses } from "./page-scripts";

describe("the script files of a page (HSA-606)", () => {
  it("lists each script file and module preload once, and no inline script or stylesheet", () => {
    const html = [
      '<link rel="stylesheet" href="/_public/styles.css">',
      '<link rel="modulepreload" href="/_next/a.js">',
      '<script src="/_next/a.js" async=""></script>',
      '<script type="module" defer="" src="/_public/islands/x.abc.js"></script>',
      '<script type="application/ld+json">{"@context":"https://schema.org"}</script>',
      "<script>self.__next_f.push([1])</script>",
      '<script src="/_next/b.js?v=1&amp;x=2"></script>',
    ].join("");
    expect(scriptAddresses(html)).toEqual(["/_next/a.js", "/_public/islands/x.abc.js", "/_next/b.js?v=1&x=2"]);
  });

  it("finds none in a page with no script file", () => {
    expect(scriptAddresses('<html><head><script type="application/ld+json">{}</script></head></html>')).toEqual([]);
  });
});
