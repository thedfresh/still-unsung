import Link from "next/link";
import { Fragment } from "react";
import { SMALL_LINK } from "@/components/ui/styles";
import { recordCard, type PlaceLinePart } from "@/lib/data/labels";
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
}: {
  line: readonly PlaceLinePart[];
  certainty?: string | null;
  display?: boolean;
  className?: string;
  /** The slug of the place page this line is on: that part is plain text, not a link to the same page. */
  currentSlug?: string;
  /** The doubt as the quiet words "(not certain)", not the "?" mark (the show page's header). */
  quietDoubt?: boolean;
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
              <Link href={card.href} className={SMALL_LINK}>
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
