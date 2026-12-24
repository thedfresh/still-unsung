import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { QUIET_LINK, SMALL_LINK } from "@/components/ui/styles";
// The card module itself, not the labels index: the index reads the database, and this line is
// drawn in the browser too (the song page's performances table, HSA-609).
import { placeLineHref, recordCard } from "@/lib/data/labels/card";
import type { PlaceLinePart } from "@/lib/data/labels";
import { publicCertaintyWords } from "@/lib/data/wording";
import { UncertainMark } from "@/components/ui/uncertain-mark";

/**
 * A show's place line: "Venue, Town, ST" (`placeLine`). Each part is its own link to its place page,
 * when the place has one. A doubt follows the venue as a "?" mark (`UncertainMark`). Nothing
 * renders for an empty line. The sans by default; `display` is the serif of a heading. A show
 * card draws its line with `cardPlaceLine`; a list of shows draws it as one link (`PlaceLineLink`).
 */
export function VenueLine({
  line,
  certainty,
  display = false,
  className = "",
  currentSlug,
  quietLinks = false,
}: {
  line: readonly PlaceLinePart[];
  certainty?: string | null;
  display?: boolean;
  className?: string;
  /** The slug of the place page this line is on: that part is plain text, not a link to the same page. */
  currentSlug?: string;
  /** Links in the text colour with a faint underline, not gold (the show page's header, HSA-572). */
  quietLinks?: boolean;
}) {
  if (line.length === 0) return null;
  const note = <UncertainMark doubt={publicCertaintyWords(certainty)} />;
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

/** The words of a place line with the "?" mark after a doubtful venue: what the one link of a list holds. */
function placeLineWords(line: readonly PlaceLinePart[], certainty: string | null | undefined): ReactNode[] {
  const doubt = publicCertaintyWords(certainty);
  const [venue, ...above] = line.map((part) => recordCard("Place", { label: part.name, slug: part.slug }).label);
  const rest = above.map((name) => `, ${name}`).join("");
  return doubt ? [venue, <UncertainMark key="doubt" doubt={doubt} />, rest] : [`${venue}${rest}`];
}

/**
 * A show's place line in a list of shows (user, 2026-12-23): the whole line "Venue, Town, ST" is
 * one link to the show's place (`placeLineHref`), not a link per part. A link per part stays in a
 * show page's header and a place page's header (`VenueLine`). Plain text when there is no page to
 * go to. Nothing renders for an empty line.
 */
export function PlaceLineLink({ line, certainty, currentSlug }: { line: readonly PlaceLinePart[]; certainty?: string | null; currentSlug?: string }) {
  if (line.length === 0) return null;
  const href = placeLineHref(line, currentSlug);
  const words = placeLineWords(line, certainty);
  return href ? (
    <Link href={href} prefetch={false} className={SMALL_LINK}>
      {words}
    </Link>
  ) : (
    <span>{words}</span>
  );
}

/**
 * A show card's place line (HSA-590, HSA-600, HSA-630): the line of `PlaceLineLink` as a flat
 * list, for the card's own line element to hold, with no element around it. The link is a plain
 * `<a>` with no class: a card in a list of hundreds styles it from its strip. A plain function,
 * not a component: a list draws one per card.
 */
export function cardPlaceLine(line: readonly PlaceLinePart[], certainty: string | null | undefined): ReactNode[] {
  if (line.length === 0) return [];
  const href = placeLineHref(line);
  const words = placeLineWords(line, certainty);
  return href
    ? [
        <a key="place" href={href}>
          {words}
        </a>,
      ]
    : words;
}
