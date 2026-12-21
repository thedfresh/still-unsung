// Stand-in for "next/link" in the plain public server: a plain `<a href>`. A script never takes
// over moving between pages (CONVENTIONS section 7), so the props of Next's client router go.
import type { AnchorHTMLAttributes, ReactNode, Ref } from "react";
import { format, type UrlObject } from "node:url";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | UrlObject;
  ref?: Ref<HTMLAnchorElement>;
  children?: ReactNode;
  // Next.js router props: they have no meaning without its router.
  prefetch?: unknown;
  replace?: unknown;
  scroll?: unknown;
  shallow?: unknown;
  passHref?: unknown;
  legacyBehavior?: unknown;
  locale?: unknown;
  onNavigate?: unknown;
  transitionTypes?: unknown;
};

export default function Link({ href, prefetch, replace, scroll, shallow, passHref, legacyBehavior, locale, onNavigate, transitionTypes, ...rest }: Props) {
  void [prefetch, replace, scroll, shallow, passHref, legacyBehavior, locale, onNavigate, transitionTypes];
  // `href` after the other props, as Next.js's link writes it: the two servers' HTML is the same.
  return <a {...rest} href={typeof href === "string" ? href : format(href)} />;
}

/** Never pending: the browser follows the link, and the public loading bar watches the tap itself. */
export function useLinkStatus(): { pending: boolean } {
  return { pending: false };
}
