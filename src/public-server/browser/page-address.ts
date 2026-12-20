// The plain-browser version of "@/components/ui/page-address" (HSA-606), for the islands' browser
// bundles of the plain public server. There is no client router: the address is
// `location.search`, the filter writes it with `history.replaceState` (`useAddressFilter`), and
// going to another page is a plain page load.
import { useMemo, useSyncExternalStore } from "react";
import type { AddressQuery } from "@/components/ui/page-address";

/** The browser's page loads, in one object so a test can watch them. */
export const pageLoads = {
  assign: (href: string) => window.location.assign(href),
  replace: (href: string) => window.location.replace(href),
  reload: () => window.location.reload(),
};

/**
 * Back and Forward. To another path: load the page the address names. On this page (an entry a
 * `#` link made, say): tell the island, which takes the address's filter.
 */
function onHistory(onChange: () => void): () => void {
  const path = window.location.pathname;
  const listener = () => {
    if (window.location.pathname !== path) pageLoads.reload();
    else onChange();
  };
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
}

const search = () => window.location.search;

/** The query of the page's address. The server drew the island from the same address. */
export function useAddressQuery(): AddressQuery {
  const text = useSyncExternalStore(onHistory, search, search);
  return useMemo(() => new URLSearchParams(text), [text]);
}

/** The path of the page's address. Another path is another page load, so it never changes. */
export function useAddressPath(): string {
  return window.location.pathname;
}

/** Go to another page: the browser loads it. */
export function useGoTo(): (href: string) => void {
  return pageLoads.assign;
}

/** Read this page again at another query: the browser loads it in place of the current step of the history. */
export function useReloadAt(): (href: string) => void {
  return pageLoads.replace;
}
