import { createElement } from "react";
import { vi } from "vitest";
import { EveryShowCards } from "@/components/ui/show/shows-page";
import type { EveryShowCard } from "@/lib/data/public/show-list-types";
import { renderPage } from "@/public-server/render";
import { inRequest } from "@/public-server/request-context";

// The plain server's stand-ins for the Next-only imports, as in `plain-servers.ts`: a test that
// imports this module draws the shows page as the plain server does. Vitest lifts these calls
// above the imports.
vi.mock("next/link", () => import("@/public-server/stubs/next-link"));
vi.mock("next/navigation", () => import("@/public-server/stubs/next-navigation"));
vi.mock("next/headers", () => import("@/public-server/stubs/next-headers"));
vi.mock("@/components/ui/island", () => import("@/public-server/stubs/island"));

const ISLANDS = { "filtered-cards": ["/_public/islands/filtered-cards.js"] };

/**
 * The plain server's whole `/shows` page for this list, as React draws it (HSA-622, HSA-630); at a
 * date address (`path`, HSA-631) the same list with that period's style.
 */
export function plainShowsHtml(list: EveryShowCard, path = "/shows"): Promise<Buffer> {
  return inRequest(new URL(`http://localhost${path}`), new Headers(), () => renderPage(createElement(EveryShowCards, { list })), ISLANDS);
}
