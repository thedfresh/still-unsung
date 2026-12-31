import { PublicText } from "@/components/ui/public-text";
import { VenueDateList } from "@/components/ui/list/date-list";
import { FilteredDates, FullSetlists } from "@/components/ui/list/full-setlists";
import { showListTiles } from "@/components/ui/list/list-facts";
import { publicHref } from "@/lib/record-links";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { ViewTabs } from "@/components/ui/record/view-tabs";
import type { BandView } from "@/lib/bands/band-views";
import { placeLineInside } from "@/lib/data/labels/card";
import type { ListedShows } from "@/lib/data/public/card-types";
import type { PlaceShowDate, PublicPlaceName, PublicPlacePage, PublicPlaceShows } from "@/lib/data/public/place-types";
import { LIST_FACT_LABELS, asNameText, atPlaceText, countLabel, nameNoteJoin, otherNameWords } from "@/lib/data/wording";
import { entrySize } from "@/lib/records/entry-size";
import { listFacts } from "@/lib/shows/show-filters";

/** The id of the shows section: a count of shows on another page links to it. */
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

/** True when the place page has the key facts and the two tabs: by the size rule, from six shows (HSA-676). */
export function placeTabbed(place: Pick<PublicPlacePage, "totalShows">): boolean {
  return entrySize(place.totalShows) === "many";
}

/**
 * The key facts of a place (HSA-676; drawings `ShadyGrove`, `SanFrancisco`), by the size rule: only
 * with six or more shows. The show list's facts (shows, setlists, with a recording), then above a
 * venue the venues inside (`showsByVenue`), then the years.
 */
export function placeKeyFacts(place: PublicPlacePage, { flags, span }: Pick<ListedShows, "flags" | "span">): FactTile[] {
  if (!placeTabbed(place)) return [];
  const tiles = showListTiles(listFacts(flags), span);
  if (place.isVenue) return tiles;
  const venues = place.venues.length;
  const tile = { label: countLabel(LIST_FACT_LABELS.venues, venues), value: venues.toLocaleString("en-US") };
  // The years are the last tile when the shows have any.
  const at = span ? tiles.length - 1 : tiles.length;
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
 * The small words after a date on a venue's list: the other name the show used ("as The Door"), or
 * the place inside the venue where it was ("at the Annex").
 */
export function venueAside(row: PlaceShowDate, placeId: number): string | null {
  if (row.otherName) return asNameText(row.otherName);
  return row.placeId !== placeId && row.placeName ? atPlaceText(row.placeName) : null;
}

/**
 * The place line of a show on this page. Above a venue it names only what is inside this place. A
 * show at the place itself has no link: it would lead to the page it is on.
 */
function lineHere(row: PlaceShowDate, place: PublicPlacePage, here: ReadonlySet<string | null>): PlaceShowDate["placeLine"] {
  if (row.placeId === place.id) return row.placeLine.map((part) => ({ ...part, slug: null }));
  return place.isVenue ? row.placeLine : placeLineInside(row.placeLine, here);
}

/**
 * Every listed show at the place and inside it (item 189), in date order (HSA-676). With tabs (six
 * or more shows), "Shows" is the list of dates: a venue's by band with the dates across
 * (`VenueDateList`), a town's, region's or country's with the venue and the band (`DateList`) under
 * the filter row; "Full setlists" is the same shows with their setlists under the filter row
 * (`placeBar`). With no tabs, the shows are on the page with their setlists, with no filter row.
 * The read chose the list (`getPublicPlaceShows`).
 */
export function PlaceShows({ place, list, filters }: { place: PublicPlacePage } & Pick<PublicPlaceShows, "list" | "filters">) {
  if (list.shows.rows.length === 0) return <p className="text-body">No show here is listed yet.</p>;
  const here = new Set([place.slug, ...place.chain.map((one) => one.slug)]);
  const inPlace = <Show extends PlaceShowDate>(shows: ListedShows<Show>) => ({ ...shows, rows: shows.rows.map((row) => ({ ...row, placeLine: lineHere(row, place, here) })) });
  return (
    <section id={SHOWS_ANCHOR} aria-label="Shows" className="flex w-full flex-col">
      {list.kind === "setlists" ? (
        <FullSetlists shows={inPlace(list.shows)} filters={filters} ofOneBand={false} />
      ) : filters ? (
        <FilteredDates shows={inPlace(list.shows)} filters={filters} venues={place.venues} />
      ) : (
        <VenueDateList cards={inPlace(list.shows).rows} aside={(row) => venueAside(row, place.id)} id="place-years" />
      )}
    </section>
  );
}
