import type { Metadata } from "next";
import { ErrorBody } from "@/components/ui/error-body";
import { SITE_NAME } from "@/lib/site-config";

// The removed page, as one module that both servers draw (HSA-612): the Next.js route
// (`src/app/(public)/gone/page.tsx`) and the plain public server (`src/public-server/`).

/** The removed page's metadata. */
export const GONE_METADATA: Metadata = { title: `Page removed – ${SITE_NAME}`, robots: { index: false } };

/** The body of the removed page: what an address of a deleted record shows. */
export function GoneBody() {
  return (
    <ErrorBody title="This page was removed">
      <p className="text-body">The record at this address was removed from the archive.</p>
    </ErrorBody>
  );
}
