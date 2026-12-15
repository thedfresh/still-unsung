import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PillList } from "@/components/ui/pill";
import { VenueLine } from "@/components/ui/list/venue-line";
import { SMALL_LABEL, TITLE_LINK } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import type { PublicShowCard } from "@/lib/data/public/card-types";
import { publicHref } from "@/lib/record-links";
import { publicCertaintyWords, countSentence, incompleteNote, listDateText, partialDateNote, placeLineText, showBillText } from "@/lib/data/wording";
import { SetLines } from "./show-card";

/** The date column: the ISO date as far as it is known, its doubt in words, and the band. */
function DateColumn({ card }: { card: PublicShowCard }) {
  const href = publicHref("Show", card.slug);
  const iso = listDateText(card.date) ?? "Date not known";
  const place = placeLineText(card.placeLine, card.placeCertainty);
  const doubt = [publicCertaintyWords(card.date.dateCertainty), partialDateNote(card.date)].filter(Boolean).join(", ");
  return (
    <div className="flex shrink-0 flex-col gap-0.5 sm:w-36">
      <h3 className="font-display text-lead font-semibold text-ink">
        {href ? (
          <Link href={href} className={TITLE_LINK}>
            {iso}
            {place && <span className="sr-only">, {place}</span>}
          </Link>
        ) : (
          iso
        )}
      </h3>
      {doubt && <p className="text-small text-body">({doubt})</p>}
      {card.timeText && <p className="text-small text-body">{card.timeText}</p>}
      {card.band && <p className={`${SMALL_LABEL} text-band-ink`}>{card.band.name}</p>}
    </div>
  );
}

/**
 * One show on the year list's timeline (HSA-385): a card with a left rule in its band's colour.
 * The date and band, then the venue line with its town, the bill line, the compact setlist, the
 * song count, the first line of the show's note and why a setlist is incomplete. Every value
 * comes worded from the data layer and the wording module; the card counts nothing.
 */
export function TimelineCard({ card }: { card: PublicShowCard }) {
  const bill = showBillText(card.bill);
  const count = countSentence(card.count);
  const incomplete = card.incompleteReasons.flatMap((reason) => {
    const words = incompleteNote(reason);
    return words ? [{ key: reason, content: words, band: true }] : [];
  });
  return (
    <Card as="li" stripe className={`${bandThemeClass(card.band)} flex flex-col gap-2 sm:flex-row sm:gap-5`}>
      <DateColumn card={card} />
      <div className="flex min-w-0 flex-col gap-1">
        {card.placeLine.length > 0 ? (
          <p className="text-lead text-ink">
            <VenueLine line={card.placeLine} certainty={card.placeCertainty} display />
          </p>
        ) : (
          <p className="text-small italic text-body">Venue not known</p>
        )}
        {bill && <p className="text-small italic text-body">{bill}</p>}
        {card.billedAs && <p className="text-small italic text-body">Billed as {card.billedAs}</p>}
        {card.kind && <p className="text-small font-semibold text-ink">{card.kind}</p>}
        {card.statusWords && <p className="text-small font-semibold text-ink">{card.statusWords}</p>}
        <SetLines card={card} />
        {count && <p className="text-small text-body">{count}</p>}
        {card.noteLead && (
          <p className="text-small text-body">
            <span className="font-semibold text-ink">Notes</span> {card.noteLead}
          </p>
        )}
        <PillList label="Setlist notes" items={incomplete} />
      </div>
    </Card>
  );
}
