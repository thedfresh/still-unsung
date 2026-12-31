import { PublicText } from "@/components/ui/public-text";
import { CountLink } from "@/components/ui/list/count-link";
import { DateList, VenueDateList } from "@/components/ui/list/date-list";
import { FullSetlists } from "@/components/ui/list/full-setlists";
import type { PickOption } from "@/components/ui/list/instant-parts";
import { showListTiles } from "@/components/ui/list/list-facts";
import { QUIET_LINK } from "@/components/ui/styles";
import { publicHref } from "@/lib/record-links";
import { RecordName } from "@/components/ui/list/record-name";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { ViewTabs } from "@/components/ui/record/view-tabs";
import { SectionHeading } from "@/components/ui/section-heading";
import { bandViewHref, type BandView } from "@/lib/bands/band-views";
import { placeLineInside } from "@/lib/data/labels/card";
import type { PublicPlaceLink, PublicPlaceName, PublicPlacePage, PlaceShowLine } from "@/lib/data/public/place-types";
import { LIST_FACT_LABELS, asNameText, atPlaceText, countLabel, nameNoteJoin, otherNameWords, placeShowsOpens, placesInsideHeading } from "@/lib/data/wording";
import { entrySize } from "@/lib/records/entry-size";
import { listFacts } from "@/lib/shows/show-filters";

/** The id of the shows section: a count of shows links to it. */
const SHOWS_ANCHOR = "shows-section";

/** One other name of the place, in the header (HSA-665): "Called The Door in 1981", then its public notes in the curator's words. */
function OtherNameLine({ name }: { name: PublicPlaceName }) {
  const words = otherNameWords(name);
  const line = (
    <>
      {words.before} <span className="font-semibold text-ink">{name.name}</span>
      {words.after && ` ${words.after}`}
    </>
  );
  const [first, ...rest] = name.notes;
  return (
    <div data-other-name className="text-body">
      {first ? (
        <>
          <PublicText
            source={first.body}
            leading={
              <>
                {line}
                {nameNoteJoin(first.body)}
              </>
            }
          />
          {rest.map((note) => (
            <PublicText key={note.id} source={note.body} />
          ))}
        </>
      ) : (
        <p>{line}</p>
      )}
    </div>
  );
}

/**
 * The header's lines of a place (HSA-665): the town and region line is the page's; these are the
 * other names, one line each, worked out from the shows (item 81). The main name is the title,
 * so a place with one name has no line. No Names section.
 */
export function PlaceNameLines({ names }: { names: PublicPlaceName[] }) {
  const others = names.filter((name) => !name.main);
  if (others.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {others.map((name) => (
        <OtherNameLine key={name.id} name={name} />
      ))}
    </div>
  );
}

/** The notes of a place page: the place's own, then those on its main name, which has no line of its own (HSA-665). */
export function placeNotes(place: Pick<PublicPlacePage, "notes" | "names">): PublicPlacePage["notes"] {
  return [...place.notes, ...place.names.filter((name) => name.main).flatMap((name) => name.notes)];
}

/** One place inside: its name as a link, and at the right its count of shows, a link to them (review R10). */
function InsideLine({ place }: { place: PublicPlaceLink }) {
  return (
    <li className="flex break-inside-avoid justify-between gap-3 border-b border-line py-2">
      <RecordName kind="Place" name={place.name} slug={place.slug} />
      <CountLink
        count={place.shows}
        text={String(place.shows)}
        path={publicHref("Place", place.slug)}
        section={SHOWS_ANCHOR}
        opens={placeShowsOpens(place.name)}
        className={`font-semibold text-ink ${QUIET_LINK}`}
        plainClassName="font-semibold text-ink"
      />
    </li>
  );
}

/**
 * The places directly inside this one (HSA-665): busiest first, each with its count, in up to
 * three columns. The heading gives their number: "15 venues". A town's are its venues.
 */
export function PlaceInside({ places }: { places: PublicPlaceLink[] }) {
  if (places.length === 0) return null;
  return (
    <section aria-labelledby="inside-place" className="w-full">
      <SectionHeading id="inside-place" look="band">
        {placesInsideHeading(places.map((one) => one.kind))}
      </SectionHeading>
      <ul role="list" className="gap-12 sm:columns-2 lg:columns-3">
        {places.map((child) => (
          <InsideLine key={child.id} place={child} />
        ))}
      </ul>
    </section>
  );
}

/** True when the place page has the key facts and the two tabs: by the size rule, from six shows (HSA-676). */
export function placeTabbed(place: Pick<PublicPlacePage, "totalShows">): boolean {
  return entrySize(place.totalShows) === "many";
}

/** The places inside this one where a show was: the count of the "Venues" key fact. */
export function venuesInside(place: Pick<PublicPlacePage, "id" | "shows">): number {
  return new Set(place.shows.rows.map((row) => row.placeId).filter((id) => id !== place.id)).size;
}

/**
 * The key facts of a place (HSA-676; drawings `ShadyGrove`, `SanFrancisco`), by the size rule: only
 * with six or more shows. The show list's facts (shows, setlists, with a recording), then above a
 * venue the venues inside, then the years.
 */
export function placeKeyFacts(place: PublicPlacePage): FactTile[] {
  if (!placeTabbed(place)) return [];
  const tiles = showListTiles(listFacts(place.shows.flags), place.shows.span);
  if (place.isVenue) return tiles;
  const venues = venuesInside(place);
  const tile = { label: countLabel(LIST_FACT_LABELS.venues, venues), value: venues.toLocaleString("en-US") };
  // The years are the last tile when the shows have any.
  const at = place.shows.span ? tiles.length - 1 : tiles.length;
  return [...tiles.slice(0, at), tile, ...tiles.slice(at)];
}

/** The place page's own address. */
function placePath(place: Pick<PublicPlacePage, "slug">): string {
  return publicHref("Place", place.slug) ?? "/places";
}

/** The two tabs at the foot of the tinted header: "Shows" and "Full setlists", each at its own address. */
export function PlaceViewTabs({ place, view }: { place: PublicPlacePage; view: BandView }) {
  return <ViewTabs path={placePath(place)} view={view} />;
}

/**
 * The names of the Venue button above a venue (HSA-676; drawing `SanFranciscoVenues`): each place
 * inside this one where a show was, with its count of shows, most first, then by name. A pick
 * opens the venue's page, so `value` is its address. A place with no page is left out.
 */
export function venueOptions(place: Pick<PublicPlacePage, "id" | "shows">): PickOption[] {
  const venues = new Map<number, PickOption & { count: number }>();
  for (const row of place.shows.rows) {
    const href = row.placeId === place.id ? null : publicHref("Place", row.placeLine[0]?.slug ?? null);
    if (!href) continue;
    const one = venues.get(row.placeId) ?? { value: href, label: row.placeLine[0].name, count: 0 };
    venues.set(row.placeId, { ...one, count: one.count + 1 });
  }
  return [...venues.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/**
 * The small words after a date on a venue's list: the other name the show used ("as The Door"), or
 * the place inside the venue where it was ("at the Annex").
 */
export function venueAside(row: PlaceShowLine, placeId: number): string | null {
  if (row.otherName) return asNameText(row.otherName);
  return row.placeId !== placeId && row.placeName ? atPlaceText(row.placeName) : null;
}

/**
 * Every listed show at the place and inside it (item 189), in date order (HSA-676). With tabs (six
 * or more shows), "Shows" is the list of dates: a venue's by band with the dates across
 * (`VenueDateList`), a town's, region's or country's with the venue and the band (`DateList`);
 * "Full setlists" is the same shows with their setlists under the pill row. With no tabs, the
 * shows are on the page with their setlists, with no pill row.
 */
export function PlaceShows({ place, view }: { place: PublicPlacePage; view: BandView }) {
  const { flags, span } = place.shows;
  if (place.shows.rows.length === 0) return <p className="text-body">No show here is listed yet.</p>;
  // Above a venue, a show's line names only what is inside this place.
  const here = new Set([place.slug, ...place.chain.map((one) => one.slug)]);
  const rows = place.isVenue ? place.shows.rows : place.shows.rows.map((row) => ({ ...row, placeLine: placeLineInside(row.placeLine, here) }));
  const tabbed = placeTabbed(place);
  return (
    <section id={SHOWS_ANCHOR} aria-label="Shows" className="flex w-full flex-col">
      {tabbed && view === "dates" ? (
        place.isVenue ? (
          <VenueDateList cards={rows} aside={(row) => venueAside(row, place.id)} id="place-years" />
        ) : (
          <DateList cards={rows} withBand id="place-years" />
        )
      ) : (
        <FullSetlists cards={rows} flags={flags} span={span} bar={tabbed} ofOneBand={false} clearHref={bandViewHref(placePath(place), "setlists")} venues={place.isVenue ? undefined : venueOptions(place)} />
      )}
    </section>
  );
}
