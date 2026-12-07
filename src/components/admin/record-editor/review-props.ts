import type { RecentEvidence } from "@/lib/data/changes/admin-save";

/** What the delete and the merge of a record take (HSA-402, HSA-403): the record, its list, and how the review opens. */
export interface RecordReviewProps {
  /** The record type: "Work", "Person". */
  type: string;
  id: number;
  /** The kind's noun: "work", "person". */
  noun: string;
  listPath: string;
  recent: RecentEvidence[];
  /** The record frame's ⋯ menu opens the review (HSA-437): no button here, and the review is open when this mounts. */
  fromMenu?: boolean;
  /** Called when the review closes without a save. */
  onClosed?: () => void;
}
