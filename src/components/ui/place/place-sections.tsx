import { PublicText } from "@/components/ui/public-text";
import { ShowsCount } from "@/components/ui/list/count-link";
import { ListSection } from "@/components/ui/list/list-section";
import { UNCOUNTED_SHOWS } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowDateKind, ShowDate } from "@/components/ui/list/show-date";
import { VenueLine } from "@/components/ui/list/venue-line";
import { DataTable, type DataColumn } from "@/components/ui/data-table";
import { FactTiles, type FactTile } from "@/components/ui/record/fact-tiles";
import { HEADING } from "@/components/ui/styles";
import type { PublicPlaceLink, PublicPlaceName, PublicPlacePage } from "@/lib/data/public/place-types";
import type { PublicShowCard } from "@/lib/data/public/card-types";
import {
  PLACE_SHOW_COLUMNS,
  RECORD_FACT_LABELS,
  kindText,
  listedShowsLead,
  MAIN_NAME_MARK,
  nameUseText,
  notCountedNote,
  placeChildrenHeading,
  placeShowsCaption,
  dateWithTime,
  publicDate,
  showsText,
  songCountCell,
  yearSpanText,
} from "@/lib/data/wording";

function NameLine({ name, several }: { name: PublicPlaceName; several: boolean }) {
  const first = name.first ? dateWithTime(publicDate(name.first.date).text, name.first.timeText) : null;
  const last = name.last ? dateWithTime(publicDate(name.last.date).text, name.last.timeText) : null;
  return (
    <li className="flex flex-col gap-1">
      <span>
        <span className="font-medium text-ink">{name.name}</span>
        {several && name.main && <span className="text-small text-body"> {MAIN_NAME_MARK}</span>}
      </span>
      <span className="text-small text-body">
        {nameUseText({ name: name.name, main: name.main, shows: name.shows, first, last })}
        {name.first && name.last && name.shows > 1 && (
          <>
            {" "}
            First: <ShowDate show={name.first} />. Last: <ShowDate show={name.last} />.
          </>
        )}
        {name.first && name.shows === 1 && (
          <>
            {" "}
            <ShowDate show={name.first} />.
          </>
        )}
      </span>
      {name.notes.map((note) => (
        <PublicText key={note.id} source={note.body} />
      ))}
    </li>
  );
}

/** The names of the place in order, with when each was in use, worked out from the shows (item 81). */
export function PlaceNames({ names }: { names: PublicPlaceName[] }) {
  if (names.length === 0) return null;
  return (
    <section aria-labelledby="place-names">
      <h2 id="place-names" className={HEADING}>
        {names.length > 1 ? "Names, in order" : "Name"}
      </h2>
      {names.length > 1 && <p className="mb-2 text-small text-body">The dates come from the shows that used each name. No date is typed.</p>}
      <ol role="list" className="flex flex-col gap-3">
        {names.map((name) => (
          <NameLine key={name.id} name={name} several={names.length > 1} />
        ))}
      </ol>
    </section>
  );
}

/** A place with its kind and its count of shows: one line of the place tree. */
export function PlaceLine({ place, className }: { place: PublicPlaceLink; className: string }) {
  return (
    <li className={`flex flex-wrap items-baseline gap-x-3 border-b border-line ${className}`}>
      <span className="font-medium text-ink">
        <RecordName kind="Place" name={place.name} slug={place.slug} />
      </span>
      <span className="text-small text-body">{kindText(place.kind)}</span>
      <span className="text-small text-body">
        <ShowsCount kind="Place" slug={place.slug} shows={place.shows} opens={`the list of shows at ${place.name} and inside it`} />
      </span>
    </li>
  );
}

/** The places directly inside this one: the next level of the tree, each with its count of shows. A town's are its venues. */
export function PlaceChildren({ name, kind, places }: { name: string; kind: string | null; places: PublicPlaceLink[] }) {
  if (places.length === 0) return null;
  return (
    <section aria-labelledby="inside-place">
      <h2 id="inside-place" className={HEADING}>
        {placeChildrenHeading(name, kind)}
      </h2>
      <ul role="list" className="flex flex-col">
        {places.map((child) => (
          <PlaceLine key={child.id} place={child} className="py-1.5" />
        ))}
      </ul>
    </section>
  );
}

/**
 * The place's stat tiles: the counted shows at the place and inside it (counting module), the
 * years of the first and last show, and for a town the number of its venues.
 */
export function PlaceTiles({ place }: { place: PublicPlacePage }) {
  const tiles: FactTile[] = [{ label: RECORD_FACT_LABELS.shows, value: showsText(place.totalShows), note: notCountedNote(place.totalShows, place.listedShows) }];
  const years = yearSpanText(place.first?.date.dateYear ?? null, place.last?.date.dateYear ?? null);
  if (years) tiles.push({ label: RECORD_FACT_LABELS.years, value: years });
  if (place.venueCount > 0) tiles.push({ label: RECORD_FACT_LABELS.venues, value: String(place.venueCount) });
  return <FactTiles tiles={tiles} />;
}

/** One show as the cells of the place's table: the date, the band, the venue line and the song count. */
function cellsOf(card: PublicShowCard, slug: string) {
  return {
    date: <ShowDateKind show={card} kind={card.kind} />,
    band: card.band ? <RecordName kind="Band" name={card.band.name} slug={card.band.slug} small /> : "—",
    venue: <VenueLine line={card.placeLine} certainty={card.placeCertainty} currentSlug={slug} />,
    songs: songCountCell(card.count),
  };
}

/**
 * Every listed show at the place and inside it (item 189), in date order, in a full-width table. The
 * venue column shows only on a page above a venue (a town, a region), where the shows differ in it.
 */
export function PlaceShows({ place }: { place: PublicPlacePage }) {
  const inside = place.children.length > 0 || place.directShows !== place.totalShows ? " and inside it" : "";
  const columns: DataColumn[] = [
    { key: "date", label: PLACE_SHOW_COLUMNS.date, className: "whitespace-nowrap" },
    { key: "band", label: PLACE_SHOW_COLUMNS.band },
    ...(place.isVenue ? [] : [{ key: "venue", label: PLACE_SHOW_COLUMNS.venue }]),
    { key: "songs", label: PLACE_SHOW_COLUMNS.songs, align: "end" as const, className: "whitespace-nowrap" },
  ];
  const caption = placeShowsCaption(place.name);
  return (
    <ListSection
      id="shows-section"
      title="Shows"
      record={{ kind: "Place", slug: place.slug }}
      total={place.listedShows}
      empty="The archive records no show here yet."
      intro={`${listedShowsLead(place.totalShows, place.listedShows, `at ${place.name}${inside}`)} ${UNCOUNTED_SHOWS}`}
      table={<DataTable caption={caption} columns={columns} rows={place.shows.rows.map((card) => ({ key: String(card.id), cells: cellsOf(card, place.slug), band: card.band }))} />}
      page={place.shows.page}
      pages={place.shows.pages}
      label="Pages of shows"
    />
  );
}
