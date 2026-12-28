import type { Metadata } from "next";
import { ErrorBody } from "@/components/ui/error-body";
import { SiteFrame } from "@/components/ui/site-frame";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = { title: `Page not found – ${SITE_NAME}`, robots: { index: false } };

/**
 * The 404 page, in the site frame with its search box. The status comes from the proxy or Next.js.
 * It holds no traffic script (HSA-54): a signed-in admin's bad address under `/admin` ends here, and
 * Umami must never receive an admin path.
 */
export default function NotFound() {
  return (
    <SiteFrame counted={false}>
      <ErrorBody title="Page not found">
        <p className="text-body">There is no page at this address. The record may be private, or the address may be mistyped.</p>
      </ErrorBody>
    </SiteFrame>
  );
}
