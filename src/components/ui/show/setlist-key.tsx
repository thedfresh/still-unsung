import { Fragment, type ReactNode } from "react";
import { PARTIAL_MARK, SETLIST_KEY_WORDS, TAPE_CUT_MARK } from "@/lib/data/wording";
import type { PublicTimelineCard } from "@/lib/data/public/card-types";
import { keyStylesOf, type KeyStyle } from "@/lib/shows/setlist-key";
import type { SetlistSet } from "@/lib/shows/setlist";

/** How each style looks in the key: drawn in the style it explains. */
const SAMPLES: Record<KeyStyle, ReactNode> = {
  otherSinger: <span className="text-band-sing">Colored title</span>,
  fromMemory: <i className="text-ink">Italics</i>,
  tapeCut: <span className="font-semibold text-ink">{TAPE_CUT_MARK}</span>,
  partial: <span className="font-semibold text-ink">{PARTIAL_MARK}</span>,
};

/**
 * The key of a setlist (HSA-638): one quiet line that says what each style it uses means. A setlist
 * with none of them has no key.
 */
export function SetlistKey({ sets, className = "" }: { sets: readonly SetlistSet[]; className?: string }) {
  const styles = keyStylesOf(sets);
  if (styles.length === 0) return null;
  return (
    <p data-setlist-key="" className={`text-small text-body ${className}`.trim()}>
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

/** The one key above a list of show cards: every style its cards use. The cards have none of their own. */
export function CardListKey({ cards }: { cards: readonly PublicTimelineCard[] }) {
  return <SetlistKey sets={cards.flatMap((card) => card.lines.sets)} />;
}
