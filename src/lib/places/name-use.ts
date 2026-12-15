/**
 * When each name of a place is in use, from the shows at the place itself (item 81, HSA-245). The
 * one rule for the public place page and the place editor: a show with no name of its own shows
 * the main name (item 194, `mainPlaceName`), so it counts under the main name. Pure: no database,
 * no React, and no date order (the caller gives the rows in show order).
 */
import { mainPlaceName } from "@/lib/data/labels/main-place-name";

export interface NameUseRow {
  showId: number;
  /** The name the show carries; null for a show with no name of its own. */
  placeNameId: number | null;
  /** The show's year, when the caller needs the years; absent or null for none. */
  dateYear?: number | null;
}

export interface NameUse {
  nameId: number;
  /** True for the main name: the default for new shows, and the name an unnamed show takes. */
  main: boolean;
  /** Every show that has the name, and for the main name every show with no name of its own. */
  shows: number;
  /** Of `shows`, the ones with no name of their own. Never more than `shows`; 0 unless the name is the main name. */
  unnamed: number;
  /** The first and the last of those shows in the order given; null for none. */
  firstShowId: number | null;
  lastShowId: number | null;
  /** The earliest and the latest year among them; null when none has a year. */
  firstYear: number | null;
  lastYear: number | null;
}

/** `nameIds` are the place's names, oldest first. `rows` are its shows, in show order. `mainNameId` is the place's mark (item 194). */
export function nameUse(nameIds: readonly number[], rows: readonly NameUseRow[], mainNameId: number | null = null): NameUse[] {
  const mainId = mainPlaceName(nameIds.map((id) => ({ id })), mainNameId)?.id ?? null;
  return nameIds.map((nameId) => {
    const shows = rows.filter((row) => (row.placeNameId ?? mainId) === nameId);
    const years = shows.flatMap((row) => (row.dateYear == null ? [] : [row.dateYear]));
    return {
      nameId,
      main: nameId === mainId,
      shows: shows.length,
      unnamed: shows.filter((row) => row.placeNameId === null).length,
      firstShowId: shows[0]?.showId ?? null,
      lastShowId: shows.at(-1)?.showId ?? null,
      firstYear: years.length === 0 ? null : Math.min(...years),
      lastYear: years.length === 0 ? null : Math.max(...years),
    };
  });
}
