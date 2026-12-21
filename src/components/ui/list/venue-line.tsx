import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { QUIET_LINK, SMALL_LINK } from "@/components/ui/styles";
// The card module itself, not the labels index: the index reads the database, and this line is
// drawn in the browser too (the song page's performances table, HSA-609).
import { recordCard } from "@/lib/data/labels/card";
import type { PlaceLinePart } from "@/lib/data/labels";
import { publicCertaintyWords } from "@/lib/data/wording";
import { UncertainMark } from "@/components/ui/uncertain-mark";

/**
 * A show's place line: "Venue, Town, ST" (`placeLine`). Each part is its own link to its place page,
 * when the place has one. A doubt follows the venue as a "?" mark (`UncertainMark`). Nothing
 * renders for an empty line. The sans by default; `display` is the serif of a heading. A show
 * card draws its line with `cardPlaceLine`.
 */
export function VenueLine({
  line,
  certainty,
  display = false,
  className = "",
  currentSlug,
  quietDoubt = false,
  quietLinks = false,
}: {
  line: readonly PlaceLinePart[];
  certainty?: string | null;
  display?: boolean;
  className?: string;
  /** The slug of the place page this line is on: that part is plain text, not a link to the same page. */
  currentSlug?: string;
  /** The doubt as the quiet words "(not certain)", not the "?" mark (the show page's header). */
  quietDoubt?: boolean;
  /** Links in the text colour with a faint underline, not gold (the show page's header, HSA-572). */
  quietLinks?: boolean;
}) {
  if (line.length === 0) return null;
  const note = <UncertainMark doubt={publicCertaintyWords(certainty)} quiet={quietDoubt} />;
  return (
    <span className={`${display ? "font-display" : ""} ${className}`.trim() || undefined}>
      {line.map((part, index) => {
        const card = recordCard("Place", { label: part.name, slug: part.slug });
        return (
          <Fragment key={`${index}-${part.name}`}>
            {index > 0 && ", "}
            {card.href && part.slug !== currentSlug ? (
              <Link href={card.href} className={quietLinks ? QUIET_LINK : SMALL_LINK}>
                {card.label}
              </Link>
            ) : (
              card.label
            )}
            {index === 0 && note}
          </Fragment>
        );
      })}
    </span>
  );
}

/**
 * A show card's place line (HSA-590, HSA-600, HSA-630): the parts of `VenueLine` as a flat list,
 * for the card's own line element to hold, with no element around them. Each part with a page is a
 * plain `<a>` with no class: a card in a list of hundreds styles them from its strip. A doubt
 * follows the venue in the quiet words "(not certain)". A plain function, not a component: a list
 * draws one per card.
 */
export function cardPlaceLine(line: readonly PlaceLinePart[], certainty: string | null | undefined): ReactNode[] {
  const out: ReactNode[] = [];
  // Words next to words join into one string, so the HTML has no marker between them.
  const words = (text: string) => {
    const last = out.length - 1;
    if (typeof out[last] === "string") out[last] = `${out[last]}${text}`;
    else out.push(text);
  };
  const doubt = publicCertaintyWords(certainty);
  line.forEach((part, index) => {
    const card = recordCard("Place", { label: part.name, slug: part.slug });
    if (index > 0) words(", ");
    if (card.href)
      out.push(
        <a key={`p${index}`} href={card.href}>
          {card.label}
        </a>,
      );
    else words(card.label);
    if (index === 0 && doubt) out.push(<UncertainMark key="doubt" doubt={doubt} quiet />);
  });
  return out;
}
