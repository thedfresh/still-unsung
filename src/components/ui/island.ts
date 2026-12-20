import type { ComponentType } from "react";

// Islands (HSA-606): the client components a public page needs in the browser. Next.js draws an
// island as any client component. The plain public server draws its HTML, marks it with its kind
// and its props as JSON, and loads one browser bundle for the kind, which hydrates only that
// element (`src/public-server/stubs/island.tsx`, `src/public-server/browser/`). A page with no
// island sends no React.

/** The kinds of island. Each has its browser entry, `src/public-server/browser/islands/<kind>.tsx`. */
export const ISLAND_KINDS = ["filtered-period", "filtered-cards", "search-box", "edit-link", "sources-view-link", "curator-view-tab", "curator-view-hint", "instant-table", "performance-table", "place-show-table", "person-show-table", "person-list-form", "home-pills", "found-shows"] as const;

export type IslandKind = (typeof ISLAND_KINDS)[number];

/**
 * Mark a client component as an island of `kind`. Its props must be plain JSON (as Next.js asks of
 * a client component's props from the server). For Next.js the island is the component itself.
 */
export function island<P extends object>(kind: IslandKind, component: ComponentType<P>): ComponentType<P> {
  void kind;
  return component;
}
