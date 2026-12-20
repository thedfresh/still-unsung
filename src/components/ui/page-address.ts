"use client";

import { useRouter, useSearchParams } from "next/navigation";

// The router parts that the pill row takes (HSA-606), in one module. The Next.js build gives them
// from `next/navigation`. The plain public server's browser bundles give plain-browser versions
// (`src/public-server/browser/page-address.ts`), and its server bundle gives the request's address
// (`src/public-server/stubs/next-navigation.ts`). Import this module, not `next/navigation`, in a
// component that is an island.

/** The query of the page's address: what a filter reads. Read again after each navigation. */
export type AddressQuery = Pick<URLSearchParams, "entries" | "toString">;

/** The query of the page's address. */
export function useAddressQuery(): AddressQuery {
  return useSearchParams();
}

/** Go to another page (a link the browser follows, with no history trick). */
export function useGoTo(): (href: string) => void {
  const router = useRouter();
  return (href) => router.push(href);
}
