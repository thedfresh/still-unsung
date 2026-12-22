/**
 * The slug of a record (HSA-299): the one rule, used by the save and by
 * the legacy import. Pure: no database and no `@/` import, because the import runs under Node.
 *
 * - A show's slug follows its date and time label: `1980-02-28-late`. An unknown date part reads
 *   `xx`: `1961-07-xx`. Nothing else goes in it.
 * - Every other record's slug follows its name. Of the sources, only an album has a slug (item 208):
 *   `isAlbumKind` in `@/lib/data/sources/album`.
 * - A slug that is taken gets a tie-breaker. A show adds, where the holder differs: its band
 *   (`1980-02-28-late-jerry-garcia-band`; never for Robert Hunter), then its city and region
 *   (`1978-05-04-ithaca-ny`), then its venue (`1979-05-09-wbru-fm-studio`). Anything still tied
 *   (the same venue) adds `-2`, `-3` and so on.
 * - A band's slug follows its display name when it has one, else its name.
 * - Punctuation is removed, not turned into a dash (item 175, HSA-479): `Idiot's Delight` gives
 *   `idiots-delight` and `Jaaz #3` gives `jaaz-3`, as the old site did.
 * - Works that share a title (item 188, which amends item 175): Hunter's song keeps the bare
 *   slug, and his work of another kind adds its kind (`eagle-mall-suite`). A work by others adds
 *   its first writer's last name (`talkin-blues-melton`) or "traditional"; a work with no writer
 *   adds its kind. `sharedTitleSlugWords` in `@/lib/data/labels/work-title` decides the words.
 *   When a second work takes a title, the first is set again too. Hunter's work may take the bare
 *   title back from a sharer's old address. A shared title never takes a number: on a tie the save
 *   refuses, and the curator types the slug.
 * - A curator or an agent may type the slug of a work, person, place, band or album (item 175,
 *   which amends HSA-299). `slugProblem` checks its form, the save checks that it is free, and a
 *   change keeps the old address. A show's slug is never typed.
 * - A person's key (data-model item 152) is made the same way, from the name, when an editor makes
 *   the person: `Gus Smith` gives `gus-smith`; if it is taken, the first free number is added
 *   (`gus-smith-2`). `keyFor` is that rule. It is not a slug: the person editor may change it later.
 *   A source made with no key gets one from its title by the same rule (HSA-401).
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
  /** The venue's own name slugged, not its full place slug (`wbru-fm-studio`, not `…-providence-ri`). */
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
  /** A work only: the words its slug adds when another work shares its title (item 188): `Melton`, `Suite`. */
  suffix?: string | null;
}

export type SlugFacts = ShowSlugFacts | NameSlugFacts;

/** The record types whose slug a curator or an agent may type (item 175). Never a show. Of the sources, the save takes one for an album only. */
export const TYPED_SLUG_KINDS = ["Work", "Person", "Place", "Band", "Source"] as const;

/** True when the slug of a record of this type may be typed. */
export const slugMayBeTyped = (type: string): boolean => (TYPED_SLUG_KINDS as readonly string[]).includes(type);

/** The form of a slug: lowercase a-z, 0-9 and single dashes, none at either end. */
const SLUG_FORM = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A plain sentence when a typed slug has the wrong form, else null. */
export function slugProblem(slug: string): string | null {
  return SLUG_FORM.test(slug) ? null : "A slug uses lowercase letters a-z, digits 0-9 and single dashes, and does not start or end with a dash.";
}

/**
 * "Idiot's Delight" becomes "idiots-delight": no accents, no case, punctuation removed, and a
 * dash for each run of spaces or dashes. A slash, an en dash or an em dash between words counts as
 * a space: "Hunter/Melton Band" gives "hunter-melton-band".
 */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[/–—]/g, " ")
    .replace(/[^a-z0-9\s-]+/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** A show of a tie group: its id and what its slug follows. */
export interface TieShow {
  id: number;
  facts: ShowSlugFacts;
}

/** The members of a list by key, in order of first appearance. */
function groupBy<T>(items: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return groups;
}

/** The first show takes `stem`, the next `stem-2`, then `stem-3`. */
function numbered(members: TieShow[], stem: string, out: Map<number, string>): void {
  members.forEach((member, index) => out.set(member.id, index === 0 ? stem : `${stem}-${index + 1}`));
}

/** Shows still tied: where the venues differ each takes its venue; else the same venue adds -2, -3. */
function byVenue(members: TieShow[], stem: string, out: Map<number, string>): void {
  const venues = groupBy(members, (member) => member.facts.venue ?? "");
  if (members.length === 1 || venues.size === 1) return numbered(members, stem, out);
  for (const [venue, group] of venues) numbered(group, venue ? `${stem}-${venue}` : stem, out);
}

/** Shows tied: where the cities differ each takes its city and region; the rest go on to the venue. */
function byCity(members: TieShow[], stem: string, out: Map<number, string>): void {
  const key = (member: TieShow) => (member.facts.city ? `${member.facts.city.slug}${member.facts.city.region ? `-${member.facts.city.region}` : ""}` : "");
  const cities = groupBy(members, key);
  if (members.length === 1 || cities.size === 1) return byVenue(members, stem, out);
  for (const [city, group] of cities) byVenue(group, city ? `${stem}-${city}` : stem, out);
}

/**
 * The slugs of the shows that share one base slug (the import sets them together, so the order of
 * the import decides nothing). A Robert Hunter show never takes a band suffix, so the Hunter shows
 * hold the plain slug. Of the other bands, the first holds it, and each other band adds its slug.
 * Inside one band, when the cities or the venues differ, every show takes its suffix and none
 * stays bare. Only shows at the same venue add -2, -3.
 */
export function planTies(base: string, shows: TieShow[]): Map<number, string> {
  const out = new Map<number, string>();
  const bands = groupBy(shows, (show) => slugify(show.facts.band ?? ""));
  const hunter = bands.get(HUNTER_BAND) ?? [];
  if (hunter.length > 0) byCity(hunter, base, out);
  let plain = hunter.length === 0;
  for (const [band, members] of bands) {
    if (band === HUNTER_BAND) continue;
    byCity(members, plain || !band ? base : `${base}-${band}`, out);
    plain = false;
  }
  return out;
}

/**
 * The types whose key the save makes from another field when a create sends none (item 152): a
 * person from its name, and a source from its title (HSA-401).
 */
export const KEY_MADE_FROM: Readonly<Record<string, string>> = { Person: "name", Source: "title" };

/** True for the key field of a type whose key the save makes: a create may leave it out. */
export const keyMadeBySave = (type: string, field: string): boolean => Object.hasOwn(KEY_MADE_FROM, type) && field === "key";

/**
 * The key of a new person or source (item 152): the name as a slug, made free with the first free
 * number. `isTaken` says whether a key belongs to another record of the type. The save calls it
 * for a record made with no key, so the lineup, credits and bill editors and the admin's "New …"
 * buttons all follow one rule.
 */
export async function keyFor(name: string, isTaken: (key: string) => boolean | Promise<boolean>): Promise<string> {
  // The same base and numbering as a person's slug, so the two rules cannot drift apart.
  const key = await slugFor({ kind: "Person", name }, isTaken);
  if (key === null) throw new Error("A new record needs a name to make its key.");
  return key;
}

/** A date part with zeros in front, or `xx`(`xxxx` for a year) when it is unknown. */
function datePart(value: number | null, width: number): string {
  return value === null ? "x".repeat(width) : String(value).padStart(width, "0");
}

/**
 * The slug a record's facts give before any tie-breaker. Null for a record with no name yet (a
 * new place before its first name): it gets its slug from the save that names it.
 */
export function baseSlug(facts: SlugFacts, slugifyWith: (text: string) => string = slugify): string | null {
  if (facts.kind === "Show") {
    const date = `${datePart(facts.dateYear, 4)}-${datePart(facts.dateMonth, 2)}-${datePart(facts.dateDay, 2)}`;
    const label = slugifyWith(facts.timeLabel ?? "");
    return label ? `${date}-${label}` : date;
  }
  if (facts.name === null || facts.name.trim() === "") return null;
  const stem = slugifyWith(facts.name) || "untitled";
  const suffix = facts.suffix ? slugifyWith(facts.suffix) : "";
  return suffix ? `${stem}-${suffix}` : stem;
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
