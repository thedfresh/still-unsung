import type { PublicDateParts, PublicCertainty } from "@/lib/data/public/show-types";
import type { PublicShowLabel } from "@/lib/data/public/work-types";
import { isShown } from "@/lib/data/visibility";
import { timeText, type ShowTime } from "@/lib/data/wording";
import { placeLine, type PlaceLinePart } from "./place-line";
import { placeNameUsed, type ShowPlaceFacts } from "./place-name";

/** What a show label reads from a show row (select `SHOW_LINE`, `src/lib/data/public/selects.ts`). */
export type ShowLabelFacts = Omit<ShowPlaceFacts, "place"> &
  PublicDateParts &
  ShowTime & {
    id: number;
    slug: string | null;
    placeId: number | null;
    placeCertainty: PublicCertainty;
    place: (NonNullable<ShowPlaceFacts["place"]> & { slug: string | null }) | null;
  };

/** What `placeLinesFor` reads from a show. */
export interface PlaceLineShow {
  id: number;
  /** The show's place, or null when the place is not public. */
  placeId: number | null;
  /** The public name the show used for its place (`placeNameUsed`). */
  placeName: string | null;
  /** The address of the place's page, or null when the place is not public. */
  placeSlug: string | null;
}

/** A show row as `placeLinesFor` reads it. A private place gives nulls, so no line names it. */
export function placeLineShowOf(row: ShowLabelFacts): PlaceLineShow {
  const shown = isShown(row.place);
  return { id: row.id, placeId: shown ? row.placeId : null, placeName: placeNameUsed(row), placeSlug: shown ? (row.place?.slug ?? null) : null };
}

/**
 * A show as a label: its date, the name it used for its place, its place line and its address. The
 * one builder for every list that names a show. `line` is the show's place line from
 * `placeLinesFor`; without it the line holds the name used only, with no town.
 */
export function showLabelOf(row: ShowLabelFacts, line?: PlaceLinePart[]): PublicShowLabel {
  const place = placeLineShowOf(row);
  return {
    id: row.id,
    slug: row.slug,
    date: {
      dateYear: row.dateYear,
      dateMonth: row.dateMonth,
      dateDay: row.dateDay,
      dateEndYear: row.dateEndYear,
      dateEndMonth: row.dateEndMonth,
      dateEndDay: row.dateEndDay,
      dateAsWritten: row.dateAsWritten,
      dateCertainty: row.dateCertainty,
    },
    placeName: place.placeName,
    placeLine: line ?? placeLine(place.placeName, place.placeSlug, []),
    placeCertainty: row.placeCertainty,
    timeText: timeText(row),
  };
}
