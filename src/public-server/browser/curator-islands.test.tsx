import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EditLink } from "@/components/ui/edit-link";
import type { IslandKind } from "@/components/ui/island";
import { SearchBox } from "@/components/ui/search-box";
import { CuratorViewHint, CuratorViewTab } from "@/components/ui/show/curator-views";
import { SourcesViewLink } from "@/components/ui/show/sources-view-link";
import { hydrateIslands } from "@/public-server/browser/hydrate";
import { pageLoads } from "@/public-server/browser/page-address";
import { inRequest } from "@/public-server/request-context";
import { island } from "@/public-server/stubs/island";

// The search box and the curator's parts as islands of the plain server (HSA-607): drawn with no
// script, then hydrated in the browser, which asks `/api/viewer` and `/api/search/suggest`.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

/** The stand-in server: the viewer's role and the suggestions. */
let role: string | null = null;
const suggestions = { date: null, items: [{ kindWord: "Song", label: "Invented Song", href: "/songs/invented-song" }] };

/** Each test is a new page: the role is asked once a page (HSA-619). */
let pageNumber = 0;

beforeEach(() => {
  pageNumber += 1;
  window.history.replaceState(null, "", `/shows/page-${pageNumber}`);
  vi.spyOn(pageLoads, "assign").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => ({ ok: true, json: async () => (input.startsWith("/api/viewer") ? { role } : suggestions) })),
  );
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Put the page the plain server sends for `parts` in the document; `start` hydrates one kind. */
async function serverPage(kind: IslandKind, Component: ComponentType<never>, props: object): Promise<string> {
  const Island = island(kind, Component as ComponentType<object>);
  const html = await inRequest(new URL("http://localhost/shows/x"), new Headers(), async () => {
    const { prelude } = await prerenderToNodeStream(<Island {...props} />);
    let text = "";
    for await (const chunk of prelude) text += chunk;
    return text;
  }, { [kind]: [`/_public/islands/${kind}.abc.js`] });
  document.body.innerHTML = html;
  return html;
}

describe("the search box island", () => {
  it("is a plain form to /search with no script, and suggests as it types once hydrated", async () => {
    const html = await serverPage("search-box", SearchBox, {});
    expect(html).toContain('action="/search"');
    expect(html).toContain('data-island="search-box"');
    expect(document.querySelector("form")?.getAttribute("method")).toBe("get");
    expect(document.querySelector('input[name="q"], input[type="search"]')).not.toBeNull();

    vi.useFakeTimers();
    try {
      await act(async () => void hydrateIslands("search-box", SearchBox));
      const box = screen.getByRole("combobox");
      await act(async () => {
        fireEvent.change(box, { target: { value: "inv" } });
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(fetch).toHaveBeenCalledWith("/api/search/suggest?q=inv", expect.anything());
      const option = screen.getByRole("option", { name: /Invented Song/ });
      fireEvent.click(option);
      expect(pageLoads.assign).toHaveBeenCalledWith("/songs/invented-song");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the curator's parts as islands", () => {
  const draw = async () => {
    await serverPage("edit-link", EditLink, { type: "Show", id: 7 });
    const edit = document.body.innerHTML;
    await serverPage("sources-view-link", SourcesViewLink, { slug: "1979-04-07", kind: "inline" });
    const sources = document.body.innerHTML;
    await serverPage("curator-view-tab", CuratorViewTab, { slug: "1979-04-07", view: "sources", current: "complete" });
    const tab = document.body.innerHTML;
    await serverPage("curator-view-hint", CuratorViewHint, { view: "sources" });
    document.body.innerHTML = edit + sources + tab + document.body.innerHTML;
  };
  const start = () =>
    act(async () => {
      hydrateIslands("edit-link", EditLink);
      hydrateIslands("sources-view-link", SourcesViewLink);
      hydrateIslands("curator-view-tab", CuratorViewTab);
      hydrateIslands("curator-view-hint", CuratorViewHint);
    });

  it("show a signed-in curator the edit link, the Sources tab, its hint and the Sources link", async () => {
    role = "ADMIN";
    await draw();
    // The server draws none of them: it never reads the session.
    expect(screen.queryByRole("link")).toBeNull();
    await start();
    expect(screen.getByRole("link", { name: "Edit" }).getAttribute("href")).toMatch(/^\/admin\//);
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toContain("/shows/1979-04-07?view=sources");
    expect(document.body.textContent).toContain("Sources: each claim");
    expect(screen.getByRole("link", { name: "Sources" })).toBeTruthy();
  });

  it("show a reader nothing", async () => {
    role = null;
    await draw();
    await start();
    expect(screen.queryByRole("link")).toBeNull();
    expect(document.body.textContent).not.toContain("each claim");
    expect(fetch).toHaveBeenCalledWith("/api/viewer", expect.anything());
  });

  it("ask /api/viewer once for the whole page, however many parts need the answer (HSA-619)", async () => {
    role = "ADMIN";
    await draw();
    // Two Edit links: five parts in all share the one answer.
    document.body.innerHTML += document.body.innerHTML.slice(0, document.body.innerHTML.indexOf("</script>") + "</script>".length);
    await start();
    expect(document.querySelectorAll('[data-island="edit-link"]')).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Edit" })).toHaveLength(2);
    const asks = vi.mocked(fetch).mock.calls.filter(([input]) => String(input).startsWith("/api/viewer"));
    expect(asks).toHaveLength(1);
  });

  it("ask again on another page: a sign-out between pages is never missed", async () => {
    role = "ADMIN";
    await draw();
    await start();
    expect(screen.getByRole("link", { name: "Edit" })).toBeTruthy();
    cleanup();
    role = null;
    window.history.replaceState(null, "", "/shows/another-page");
    await draw();
    await start();
    expect(screen.queryByRole("link")).toBeNull();
    expect(vi.mocked(fetch).mock.calls.filter(([input]) => String(input).startsWith("/api/viewer"))).toHaveLength(2);
  });

  it("sends no request on a page with none of these parts", async () => {
    await serverPage("search-box", SearchBox, {});
    await act(async () => void hydrateIslands("search-box", SearchBox));
    expect(fetch).not.toHaveBeenCalled();
  });
});
