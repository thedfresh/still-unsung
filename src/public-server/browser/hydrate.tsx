// The start of an island in the browser (HSA-606): each kind's bundle calls `hydrateIslands` once.
import type { ComponentType } from "react";
import { hydrateRoot } from "react-dom/client";
import type { IslandKind } from "@/components/ui/island";

/**
 * Hydrate every island of `kind` on the page: each element the plain server marked
 * (`data-island`), with the JSON props after it. Only those elements become React; the rest of
 * the page stays the server's HTML. Returns the number of islands started.
 */
export function hydrateIslands<P extends object>(kind: IslandKind, Component: ComponentType<P>): number {
  let started = 0;
  for (const root of document.querySelectorAll(`[data-island="${kind}"]`)) {
    const json = root.nextElementSibling;
    if (!json?.matches(`script[data-island-props="${kind}"]`)) continue;
    hydrateRoot(root, <Component {...(JSON.parse(json.textContent ?? "{}") as P)} />);
    started += 1;
  }
  return started;
}
