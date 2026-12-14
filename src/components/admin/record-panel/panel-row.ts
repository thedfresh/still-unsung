import type { ChangeKind } from "@/lib/shows/draft";

/**
 * The `ListRow` props a row of the record panel shares (a note, a mention): its key, the draft's
 * mark (a new or changed row has the unsaved fill and dot, HSA-528; a removed row its red edge), a
 * ⋯ menu that waits while a save runs, and Delete. A removed row has no Delete: it shows Keep
 * instead (HSA-511).
 */
export function panelRowProps(row: { key: string; removed: boolean }, mark: ChangeKind | undefined, pending: boolean, remove: () => void) {
  return {
    rowKey: row.key,
    disabled: pending,
    change: mark,
    onDelete: row.removed ? undefined : remove,
  };
}
