import { describe, expect, it, vi } from "vitest";
import { EditLink } from "@/components/ui/edit-link";
import { PlainDocument } from "@/public-server/plain-document";
import { renderPage } from "@/public-server/render";
import { inRequest } from "@/public-server/request-context";
import { island } from "@/public-server/stubs/island";

// A page of the plain server lists every file of its island bundles in the head (HSA-619), so the
// browser fetches them at once, and loads the loading bar's script. The site header's search box
// is an island on every page.
vi.mock("@/components/ui/island", () => import("@/public-server/stubs/island"));
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/stubs/next-link"));
vi.mock("next/server", () => import("@/public-server/stubs/next-server"));

const FILES = {
  "search-box": ["/_public/islands/search-box.a.js", "/_public/islands/hydrate.c.js", "/_public/islands/react.d.js"],
  "edit-link": ["/_public/islands/edit-link.b.js", "/_public/islands/hydrate.c.js", "/_public/islands/react.d.js", "/_public/islands/viewer.e.js"],
};
const BAR = "/_public/islands/loading-bar.f.js";
const Edit = island("edit-link", EditLink);

/** The plain server's page at `/songs/invented-song` with `body` in its main part. */
async function page(body: React.ReactNode): Promise<Document> {
  const html = await inRequest(
    new URL("http://localhost/songs/invented-song"),
    new Headers(),
    () =>
      renderPage(
        <PlainDocument metadata={{ title: "Invented Song" }} frame={{ stylesheet: "/_public/s.css", nav: [], loadingBar: BAR }} pathname="/songs/invented-song">
          {body}
        </PlainDocument>,
      ),
    FILES,
  );
  return new DOMParser().parseFromString(html.toString("utf8"), "text/html");
}

const preloads = (doc: Document) => [...doc.querySelectorAll('link[rel="modulepreload"]')];
const moduleScripts = (doc: Document, where: "head" | "body") => [...doc.querySelectorAll(`${where} script[type="module"]`)].map((script) => script.getAttribute("src"));

describe("the plain page's script files", () => {
  it("lists each file of the page's island bundles once as a module preload in the head, in the build's order", async () => {
    const doc = await page(
      <>
        <Edit type="Work" id={3} />
        <Edit type="Work" id={4} />
      </>,
    );
    expect(preloads(doc).every((link) => link.parentElement === doc.head)).toBe(true);
    expect(preloads(doc).map((link) => link.getAttribute("href"))).toEqual([...new Set([...FILES["search-box"], ...FILES["edit-link"]])]);
    // Each island still loads its own file; the browser takes it from the preload.
    expect(moduleScripts(doc, "body")).toEqual([FILES["search-box"][0], FILES["edit-link"][0], FILES["edit-link"][0]]);
    expect(moduleScripts(doc, "head")).toEqual([BAR]);
  });

  it("lists only the header search box's files on a page with no other island", async () => {
    const doc = await page(<p>Plain text.</p>);
    expect(preloads(doc).map((link) => link.getAttribute("href"))).toEqual(FILES["search-box"]);
    expect(moduleScripts(doc, "head")).toEqual([BAR]);
  });
});
