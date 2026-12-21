// Stand-in for "next/link" in the islands' browser bundles (HSA-606): a plain `<a href>`, as the
// plain server draws it (`src/public-server/stubs/next-link.tsx`), so hydration finds the same
// HTML. The browser follows the link; no script takes over (CONVENTIONS section 7). An island's
// links are strings: the server's stand-in formats an address object with `node:url`, which a
// browser has not.
import type { AnchorHTMLAttributes, ReactNode, Ref } from "react";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
  ref?: Ref<HTMLAnchorElement>;
  children?: ReactNode;
  // Next.js router props: they have no meaning without its router.
  prefetch?: unknown;
  replace?: unknown;
  scroll?: unknown;
};

export default function Link({ href, prefetch, replace, scroll, ...rest }: Props) {
  void [prefetch, replace, scroll];
  return <a {...rest} href={href} />;
}

/** Never pending: the browser follows the link, and the public loading bar watches the tap itself. */
export function useLinkStatus(): { pending: boolean } {
  return { pending: false };
}
