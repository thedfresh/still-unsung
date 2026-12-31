import { Fragment, type ReactNode } from "react";
import { PARTIAL_MARK, SETLIST_KEY_WORDS, TAPE_CUT_MARK } from "@/lib/data/wording";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { KEY_STYLES, keyStylesOf, type KeyStyle } from "@/lib/shows/setlist-key";
import type { SetlistSet } from "@/lib/shows/setlist";

/** How each style looks in the key: drawn in the style it explains. */
const SAMPLES: Record<KeyStyle, ReactNode> = {
  otherSinger: <span className="text-band-sing">Colored title</span>,
  fromMemory: <i className="text-ink">Italics</i>,
  tapeCut: <span className="font-semibold text-ink">{TAPE_CUT_MARK}</span>,
  partial: <span className="font-semibold text-ink">{PARTIAL_MARK}</span>,
};

/** One quiet line that says what each of these styles means. */
function KeyLine({ styles, of, className = "" }: { styles: readonly KeyStyle[]; of: "show" | "list"; className?: string }) {
  return (
    <p data-setlist-key={of} className={`text-small text-body ${className}`.trim()}>
      <span className="sr-only">Key: </span>
      {styles.map((style, i) => (
        <Fragment key={style}>
          {i > 0 && " · "}
          <span className="inline-block">
            {SAMPLES[style]}
            {`: ${SETLIST_KEY_WORDS[style]}`}
          </span>
        </Fragment>
      ))}
    </p>
  );
}

/** The key under a show's sets (HSA-638): only the styles they use. A setlist with none of them has no key. */
export function SetlistKey({ sets, className }: { sets: readonly SetlistSet[]; className?: string }) {
  const styles = keyStylesOf(sets);
  return styles.length > 0 ? <KeyLine styles={styles} of="show" className={className} /> : null;
}

/**
 * The one key above a list of show cards: every style, whatever the cards use (item 204), so it
 * reads the same on every list. The cards have none of their own. A list with no setlist has no key.
 * `className` can be a band's theme: the "Colored title" is then in the band's colour.
 */
export function CardListKey({ cards, className }: { cards: readonly PublicTimelineCard[]; className?: string }) {
  return cards.some((card) => card.listed) ? <KeyLine styles={KEY_STYLES} of="list" className={className} /> : null;
}
