import type { BillLines } from "@/lib/bills/lines";
import type { PublicBill } from "./band-types";
import type { PublicShowLabel } from "./work-types";

/** The bill lines of a page with the label of each shared show. A show with no label (a private one) is left out. */
export function buildBill(lines: BillLines, labelOf: (showId: number) => PublicShowLabel | null): PublicBill {
  const opened = new Set(lines.openedForShowIds);
  return {
    shared: lines.shared,
    openedFor: lines.openedFor,
    shows: lines.sharedShowIds.flatMap((id) => {
      const show = labelOf(id);
      return show ? [{ show, openedFor: opened.has(id) }] : [];
    }),
  };
}
