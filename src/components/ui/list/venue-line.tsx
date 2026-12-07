import Link from "next/link";
import { Fragment } from "react";
import { SMALL_LINK } from "@/components/ui/styles";
import { recordCard, type PlaceLinePart } from "@/lib/data/labels";
import { publicCertaintyNote } from "@/lib/data/wording";

/**
 * A show's place line: "Venue, Town, ST" (`placeLine`). Each part is its own link to its place page,
 * when the place has one. The certainty words follow the venue, as `placeText` writes them. Nothing
 * renders for an empty line. The sans by default; `display` is the serif of a heading.
 */
export function VenueLine({
  line,
  certainty,
  display = false,
  className = "",
  currentSlug,
}: {
  line: readonly PlaceLinePart[];
  certainty?: string | null;
  display?: boolean;
  className?: string;
  /** The slug of the place page this line is on: that part is plain text, not a link to the same page. */
  currentSlug?: string;
}) {
  if (line.length === 0) return null;
  const note = publicCertaintyNote(certainty);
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
