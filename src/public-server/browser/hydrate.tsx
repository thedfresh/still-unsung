// The start of an island in the browser (HSA-606): each kind's bundle calls `hydrateIslands` once.
import type { ComponentType } from "react";
import { hydrateRoot } from "react-dom/client";
import type { IslandKind } from "@/components/ui/island";
import { reportBrowserErrorsLazily } from "@/lib/reporting/lazy-browser";

/**
 * Report uncaught errors of the browser from the pages that load an island bundle (HSA-27). A page
 * with no island loads only the loading bar's script and reports nothing, so it stays light. The
 * reporter itself loads on the first error. With no key in the build, this adds nothing.
 */
let reportingStarted = false;
function startReporting(): void {
  if (reportingStarted) return;
  reportingStarted = true;
  reportBrowserErrorsLazily(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT);
}

/**
 * Hydrate every island of `kind` on the page: each element the plain server marked
 * (`data-island`), with the JSON props after it. Only those elements become React; the rest of
 * the page stays the server's HTML. Returns the number of islands started.
 */
export function hydrateIslands<P extends object>(kind: IslandKind, Component: ComponentType<P>): number {
  startReporting();
  let started = 0;
  for (const root of document.querySelectorAll(`[data-island="${kind}"]`)) {
    const json = root.nextElementSibling;
    if (!json?.matches(`script[data-island-props="${kind}"]`)) continue;
    hydrateRoot(root, <Component {...(JSON.parse(json.textContent ?? "{}") as P)} />);
    started += 1;
  }
  return started;
}
