import type { Metadata } from "next";
import { NotFoundBody } from "@/components/ui/not-found-body";
import { SiteFrame } from "@/components/ui/site-frame";
import { SITE_NAME } from "@/lib/site-config";
import { quoteFont } from "./quote-font";

export const metadata: Metadata = { title: `Page not found – ${SITE_NAME}`, robots: { index: false } };

/** The 404 page, in the site frame with its search box. The status comes from the proxy or Next.js. */
export default function NotFound() {
  return (
    <SiteFrame>
      <NotFoundBody quoteClass={quoteFont.className} />
    </SiteFrame>
  );
}
