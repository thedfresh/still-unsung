import { markClass } from "@/components/admin/drafts/marks";
import type { ChangeKind } from "@/lib/shows/draft";

/**
 * The `ListRow` props a row of the record panel shares (a note, a mention): its key, the draft's
 * mark on its edge, a ⋯ menu that waits while a save runs, and Delete. A removed row has no
 * Delete: it shows Keep instead (HSA-511).
 */
export function panelRowProps(row: { key: string; removed: boolean }, mark: ChangeKind | undefined, pending: boolean, remove: () => void) {
  return {
    rowKey: row.key,
    disabled: pending,
    className: mark ? `${markClass(mark)} pl-2` : "",
    onDelete: row.removed ? undefined : remove,
  };
}
