import { describe, expect, it } from "vitest";
import { allScriptFiles, moduleImports, scriptAddresses } from "./page-scripts";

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

describe("every script file a page loads (HSA-619)", () => {
  it("finds a module's static imports of files, minified or not, and no dynamic import or package", () => {
    const code = [
      'import{a as e,b as t}from"./hydrate.B2.js";',
      'import"./side-effect.C3.js";',
      "export { x } from '../shared/react.D4.js';",
      'import * as all from "/_public/islands/all.E5.js";',
      'const later=import("./later.F6.js");',
      'import React from "react";',
    ].join("\n");
    expect(moduleImports(code)).toEqual(["./hydrate.B2.js", "./side-effect.C3.js", "../shared/react.D4.js", "/_public/islands/all.E5.js"]);
  });

  it("counts the page's own files and each file they import, once each", async () => {
    const code: Record<string, string> = {
      "http://plain.test/_public/islands/edit-link.A.js": 'import{a}from"./hydrate.B.js";import"./viewer.C.js";',
      "http://plain.test/_public/islands/search-box.D.js": 'import{a}from"./hydrate.B.js";',
      "http://plain.test/_public/islands/hydrate.B.js": 'import{r}from"./react.E.js";',
      "http://plain.test/_public/islands/viewer.C.js": 'import{r}from"./react.E.js";',
      "http://plain.test/_public/islands/react.E.js": "export const r=1;",
    };
    const html = '<script type="module" src="/_public/islands/search-box.D.js"></script><script type="module" src="/_public/islands/edit-link.A.js"></script>';
    const read = async (url: string) => code[url] ?? "";
    expect(await allScriptFiles(html, "http://plain.test/shows/x", read)).toEqual([
      "http://plain.test/_public/islands/search-box.D.js",
      "http://plain.test/_public/islands/edit-link.A.js",
      "http://plain.test/_public/islands/hydrate.B.js",
      "http://plain.test/_public/islands/viewer.C.js",
      "http://plain.test/_public/islands/react.E.js",
    ]);
  });
});
