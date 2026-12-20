import { act, cleanup } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { afterEach, beforeEach, expect, vi } from "vitest";
import type { IslandKind } from "@/components/ui/island";
import { hydrateIslands } from "@/public-server/browser/hydrate";
import { pageLoads } from "@/public-server/browser/page-address";
import { inRequest } from "@/public-server/request-context";

// For tests only: the parts that the island tests of the plain public server share (HSA-610,
// HSA-611). A page as the plain server sends it, and the browser's page loads watched, never
// made. A test file still mocks the router parts and the link itself (`vi.mock` works only in the
// test file).

/** Watch the page loads of every test in the file, and empty the document after each. */
export function watchPageLoads(): void {
  beforeEach(() => {
    vi.spyOn(pageLoads, "assign").mockImplementation(() => {});
    vi.spyOn(pageLoads, "replace").mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });
}

/** Put the HTML the plain server sends for one island at `address` in the document. */
export async function serverPage(html: () => Promise<string>, kind: string, address: string): Promise<void> {
  window.history.replaceState(null, "", address);
  const text = await inRequest(new URL(`http://localhost${address}`), new Headers(), html, { [kind]: [`/_public/islands/${kind}.abc.js`] });
  document.body.innerHTML = `<main>${text}</main>`;
}

/** The HTML of a node, as the plain server renders it. */
export async function prerender(node: ReactNode): Promise<string> {
  const { prelude } = await prerenderToNodeStream(node);
  let text = "";
  for await (const chunk of prelude) text += chunk;
  return text;
}

/** Hydrate the one island of a kind on the page, and fail on any hydration error. */
export async function startIsland<P extends object>(kind: IslandKind, Component: ComponentType<P>): Promise<void> {
  const errors = vi.spyOn(console, "error");
  let started = 0;
  await act(async () => void (started = hydrateIslands(kind, Component)));
  expect(started).toBe(1);
  expect(errors).not.toHaveBeenCalled();
}

/** An invented, confirmed show date in 1980, on the first of `month`. */
export function inventedDate(month: number) {
  return { dateYear: 1980, dateMonth: month, dateDay: 1, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" as const };
}
