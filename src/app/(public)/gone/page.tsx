import type { Metadata } from "next";
import { ErrorBody } from "@/components/ui/error-body";
import { SITE_NAME } from "@/lib/site-config";

export const metadata: Metadata = { title: `Page removed – ${SITE_NAME}`, robots: { index: false } };

/**
 * The removed page (architecture P22): what an address of a deleted record shows. The proxy
 * reads this page and sends it with the status 410 (`goneResponse` in `src/proxy.ts`).
 */
export default function GonePage() {
  return (
    <ErrorBody title="This page was removed">
      <p className="text-body">The record at this address was removed from the archive.</p>
    </ErrorBody>
  );
}
