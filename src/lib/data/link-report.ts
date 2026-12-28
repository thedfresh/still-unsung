import { getPrisma } from "@/lib/db";
import type { LinkReport } from "@/lib/link-check/report";
import { buildLinkReport } from "./link-check/report";

/** The broken-links list of the admin (HSA-657). Admin pages only: it names records that may be private. */
export function getLinkReport(): Promise<LinkReport> {
  return buildLinkReport(getPrisma());
}
