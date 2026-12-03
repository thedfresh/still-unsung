/**
 * The slug of a record (HSA-299, architecture 2.6, Q17): the one rule, used by the save and by
 * the legacy import. Pure: no database and no `@/` import, because the import runs under Node.
 *
 * - A show's slug follows its date and time label: `1980-02-28-late`. An unknown date part reads
 *   `xx`: `1961-07-xx`. Nothing else goes in it.
 * - Every other record's slug follows its name.
 * - A slug that is taken gets a tie-breaker. A show adds, where the holder differs: its band
 *   (`1980-02-28-late-jerry-garcia-band`; never for Robert Hunter), then its city and region
 *   (`1978-05-04-ithaca-ny`), then its venue (`1979-05-09-wbru-fm-studio`). Anything still tied
 *   (the same venue) adds `-2`, `-3` and so on.
 * - A band's slug follows its display name when it has one, else its name.
 * - A slug is never typed by hand.
 */

/** The record types whose slug follows its rule. A guide page keeps its fixed slug (`/about`). */
export const SLUG_KINDS = ["Show", "Work", "Place", "Band", "Person", "Source"] as const;

export type SlugKind = (typeof SLUG_KINDS)[number];

/** True when a record of this type gets its slug from the rule, never from an edit. */
export function followsSlugRule(type: string): type is SlugKind {
  return (SLUG_KINDS as readonly string[]).includes(type);
}

/** The band slug of Robert Hunter. His shows never take a band suffix. */
export const HUNTER_BAND = "robert-hunter";

/** The city of a show's place, and its region (both slugs), from the place chain. */
export interface ShowCity {
  slug: string;
  region: string | null;
}

/** What breaks a tie between shows, after the date and label: band, then city, then venue. */
export interface ShowTie {
  band: string | null;
  city: ShowCity | null;
  /** The slug of the show's own place. */
  venue: string | null;
}

/** What a show's slug follows. The tie-breakers (`band`: the band's slug or name) are used only on a tie. */
export interface ShowSlugFacts extends Partial<Omit<ShowTie, "band">> {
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

/**
 * Robert Hunter shows first, the rest in their order (a stable sort). A Hunter show never takes a
 * band suffix, so on a tie it must come first to hold the plain slug, whatever the import order.
 */
export function hunterFirst<T extends { facts: SlugFacts }>(records: T[]): T[] {
  const rank = (record: T) => (record.facts.kind === "Show" && slugify(record.facts.band ?? "") === HUNTER_BAND ? 0 : 1);
  return [...records].sort((a, b) => rank(a) - rank(b));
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
  /** What the show that holds a slug has, as a slug or as an old address. Undefined when unknown. */
  holderOf?: (slug: string) => ShowTie | undefined | Promise<ShowTie | undefined>,
): Promise<string | null> {
  const base = baseSlug(facts);
  if (base === null) return null;
  if (!(await isTaken(base))) return base;
  let stem = base;
  if (facts.kind === "Show") {
    // The tie-breakers say what is different from the holder, in order: band, city, venue.
    let holder = holderOf ? await holderOf(base) : undefined;
    const band = slugify(facts.band ?? "");
    // A Robert Hunter show never takes a band suffix. The same band tells nothing.
    if (band && band !== HUNTER_BAND && (holder === undefined || holder.band !== facts.band)) {
      const withBand = `${base}-${band}`;
      if (!(await isTaken(withBand))) return withBand;
      stem = withBand;
      holder = (holderOf ? await holderOf(stem) : undefined) ?? holder;
    }
    if (holder !== undefined) {
      const { city, venue } = facts;
      if (city && holder.city && holder.city.slug !== city.slug) {
        const withCity = `${stem}-${city.slug}${city.region ? `-${city.region}` : ""}`;
        if (!(await isTaken(withCity))) return withCity;
      }
      if (venue && holder.venue !== venue) {
        const withVenue = `${stem}-${venue}`;
        if (!(await isTaken(withVenue))) return withVenue;
      }
    }
  }
  for (let n = 2; ; n += 1) {
    const slug = `${stem}-${n}`;
    if (!(await isTaken(slug))) return slug;
  }
}
