import type { PanelData, PanelDraft } from "@/lib/records/edit-types";
import type { Update } from "./controls";

/** What every section of the shared panel receives: the form's draft, a way to change it, and the stored data. */
export interface PanelProps<D extends PanelDraft> {
  draft: D;
  update: Update<D>;
  data: PanelData;
}
