// The plain-browser version of "@/components/ui/page-address" (HSA-606), for the islands' browser
// bundles of the plain public server. There is no client router: the address is `location`, the
// filter writes it with `history.replaceState` (`useAddressFilter`), and going to another page is
// a plain page load.
import { useMemo, useSyncExternalStore } from "react";
import type { AddressQuery } from "@/components/ui/page-address";

/**
 * Tell the loading bar that a script loads a page: it sees no tap on a link. An event, not an
 * import, because the bar's bundle must stay one file (`loading-bar.ts`).
 */
const announce = () => window.dispatchEvent(new Event("pageloadstart"));

/** The browser's page loads, in one object so a test can watch them. */
export const pageLoads = {
  assign: (href: string) => {
    announce();
    window.location.assign(href);
  },
  replace: (href: string) => {
    announce();
    window.location.replace(href);
  },
};

/**
 * Back and Forward inside this page (an entry a `#` link made, say): tell the island, which takes
 * the address's filter. The path may change too: the show list writes its date span as the path
 * (HSA-631). A step to another page is a page load, which the browser does itself.
 */
function onHistory(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

const search = () => window.location.search;
const path = () => window.location.pathname;

/** The query of the page's address. The server drew the island from the same address. */
export function useAddressQuery(): AddressQuery {
  const text = useSyncExternalStore(onHistory, search, search);
  return useMemo(() => new URLSearchParams(text), [text]);
}

/** The path of the page's address. */
export function useAddressPath(): string {
  return useSyncExternalStore(onHistory, path, path);
}

/** Go to another page: the browser loads it. */
export function useGoTo(): (href: string) => void {
  return pageLoads.assign;
}

/** Read this page again at another query: the browser loads it in place of the current step of the history. */
export function useReloadAt(): (href: string) => void {
  return pageLoads.replace;
}
