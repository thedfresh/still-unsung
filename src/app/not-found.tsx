import type { Metadata } from "next";
import { ErrorBody } from "@/components/ui/error-body";
import { SiteFrame } from "@/components/ui/site-frame";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = { title: `Page not found – ${SITE_NAME}`, robots: { index: false } };

/** The 404 page (architecture P22), in the site frame with its search box. The status comes from the proxy or Next.js. */
export default function NotFound() {
  return (
    <SiteFrame>
      <ErrorBody title="Page not found">
        <p className="text-body">There is no page at this address. The record may be private, or the address may be mistyped.</p>
      </ErrorBody>
    </SiteFrame>
  );
}
