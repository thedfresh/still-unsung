import { GONE_METADATA, GoneBody } from "@/components/ui/text-pages/gone-page";

export const metadata = GONE_METADATA;

/**
 * The removed page: what an address of a deleted record shows. The proxy
 * reads this page and sends it with the status 410 (`goneResponse` in `src/proxy.ts`).
 */
export default function GonePage() {
  return <GoneBody />;
}
