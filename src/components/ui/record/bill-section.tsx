import { ShowLine } from "@/components/ui/list/show-date";
import { HEADING } from "@/components/ui/styles";
import type { PublicBill } from "@/lib/data/public/band-types";
import { billLineText } from "@/lib/data/wording";

/** The bill lines of a band or person page: one sentence, then the shows that shared a bill with Hunter's act. */
export function BillSection({ bill, id }: { bill: PublicBill; id: string }) {
  const line = billLineText(bill);
  if (line === null) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className={HEADING}>
        On a bill with Hunter
      </h2>
      <p>{line}</p>
      <ul role="list">
        {bill.shows.map(({ show, openedFor }) => (
          <ShowLine key={show.id} show={show} extra={openedFor && <span className="text-small italic text-body">Hunter opened</span>} />
        ))}
      </ul>
    </section>
  );
}
