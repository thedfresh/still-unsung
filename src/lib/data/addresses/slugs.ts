/**
 * The slug of a record (HSA-299, architecture 2.6, Q17): the one rule, used by the save and by
 * the legacy import. Pure: no database and no `@/` import, because the import runs under Node.
 *
 * - A show's slug follows its date and time label: `1980-02-28-late`. An unknown date part reads
 *   `xx`: `1961-07-xx`. Nothing else goes in it.
 * - Every other record's slug follows its name.
 * - A slug that is taken gets a tie-breaker: a show adds its band when the holder has another band
 *   (`1980-02-28-late-jgb`), then
 *   anything still tied adds `-2`, `-3` and so on.
 * - A slug is never typed by hand.
 */

/** The record types whose slug follows its rule. A guide page keeps its fixed slug (`/about`). */
export const SLUG_KINDS = ["Show", "Work", "Place", "Band", "Person", "Source"] as const;

export type SlugKind = (typeof SLUG_KINDS)[number];

/** True when a record of this type gets its slug from the rule, never from an edit. */
export function followsSlugRule(type: string): type is SlugKind {
  return (SLUG_KINDS as readonly string[]).includes(type);
}

/** What a show's slug follows. `band` is the band's slug or name: the first tie-breaker only. */
export interface ShowSlugFacts {
  kind: "Show";
  dateYear: number | null;
  dateMonth: number | null;
  dateDay: number | null;
  timeLabel: string | null;
  band: string | null;
}

/** What any other record's slug follows: its name (a place: its latest public name). */
export interface NameSlugFacts {
  kind: Exclude<SlugKind, "Show">;
  name: string | null;
}

export type SlugFacts = ShowSlugFacts | NameSlugFacts;

/** "Reuben And Cérise" becomes "reuben-and-cerise": no accents, no case, a dash for anything else. */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** A date part with zeros in front, or `xx` (`xxxx` for a year) when it is unknown. */
function datePart(value: number | null, width: number): string {
  return value === null ? "x".repeat(width) : String(value).padStart(width, "0");
}

/**
 * The slug a record's facts give before any tie-breaker. Null for a record with no name yet (a
 * new place before its first name): it gets its slug from the save that names it.
 */
export function baseSlug(facts: SlugFacts): string | null {
  if (facts.kind === "Show") {
    const date = `${datePart(facts.dateYear, 4)}-${datePart(facts.dateMonth, 2)}-${datePart(facts.dateDay, 2)}`;
    const label = slugify(facts.timeLabel ?? "");
    return label ? `${date}-${label}` : date;
  }
  if (facts.name === null || facts.name.trim() === "") return null;
  return slugify(facts.name) || "untitled";
}

/**
 * The slug of a record: its base slug, made free with the tie-breakers. `isTaken` says whether a
 * slug belongs to another record of the family, or is an old address of another record.
 */
export async function slugFor(
  facts: SlugFacts,
  isTaken: (slug: string) => boolean | Promise<boolean>,
  /** The band (slug or name) of the show that holds a slug. Undefined when unknown. */
  holderBand?: (slug: string) => string | null | undefined | Promise<string | null | undefined>,
): Promise<string | null> {
  const base = baseSlug(facts);
  if (base === null) return null;
  if (!(await isTaken(base))) return base;
  // The band tells different bands apart. When the holder has the same band, it adds nothing.
  const holder = holderBand ? await holderBand(base) : undefined;
  const sameBand = facts.kind === "Show" && holder !== undefined && holder === (facts.band ?? null);
  const band = facts.kind === "Show" && !sameBand ? slugify(facts.band ?? "") : "";
  const stem = band ? `${base}-${band}` : base;
  if (band && !(await isTaken(stem))) return stem;
  for (let n = 2; ; n += 1) {
    const slug = `${stem}-${n}`;
    if (!(await isTaken(slug))) return slug;
  }
}
