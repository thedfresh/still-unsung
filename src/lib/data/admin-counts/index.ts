import { countKeptDrafts } from "@/lib/data/drafts";
import { countOpenPreviews } from "@/lib/data/changes/pending";
import type { Actor } from "@/lib/roles";

/** What waits for the admin: the open previews and the admin's own kept drafts. */
export interface AdminCounts {
  previews: number;
  drafts: number;
  /** The sum. The Changes count on the top bar's menu shows it. Rule breaks are not in it: the rule check runs only on request. */
  total: number;
}

/**
 * The one place that counts what waits for the admin (HSA-438): one query for the open previews
 * and one for the kept drafts of this admin. The Changes count reads it, and the admin home will read
 * the same function, so the number is calculated once.
 */
export async function adminCounts(actor: Actor): Promise<AdminCounts> {
  const [previews, drafts] = await Promise.all([countOpenPreviews(), countKeptDrafts(actor)]);
  return { previews, drafts, total: previews + drafts };
}
