import type { PublicDateParts, PublicCertainty } from "@/lib/data/public/show-types";
import type { PublicShowLabel } from "@/lib/data/public/work-types";
import { placeNameUsed, type ShowPlaceFacts } from "./place-name";

/** What a show label reads from a show row (select `SHOW_LINE`, `src/lib/data/public/selects.ts`). */
export type ShowLabelFacts = ShowPlaceFacts &
  PublicDateParts & {
    id: number;
    slug: string | null;
    placeCertainty: PublicCertainty;
  };

/** A show as a label: its date, the name it used for its place and its address. The one builder for every list that names a show. */
export function showLabelOf(row: ShowLabelFacts): PublicShowLabel {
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
    placeName: placeNameUsed(row),
    placeCertainty: row.placeCertainty,
  };
}
