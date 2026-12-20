import Link from "next/link";
import { Fragment } from "react";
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
 * renders for an empty line. The sans by default; `display` is the serif of a heading.
 */
export function VenueLine({
  line,
  certainty,
  display = false,
  className = "",
  currentSlug,
  quietDoubt = false,
  quietLinks = false,
  plainLinks = false,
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
  /** Plain `<a>` links with no class, not `Link`: a show card in a list of hundreds styles them from its strip (HSA-590, HSA-600). */
  plainLinks?: boolean;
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
              plainLinks ? (
                <a href={card.href}>{card.label}</a>
              ) : (
                <Link href={card.href} className={quietLinks ? QUIET_LINK : SMALL_LINK}>
                  {card.label}
                </Link>
              )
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
