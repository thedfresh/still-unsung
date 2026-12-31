import { island } from "@/components/ui/island";
import { PageStyle } from "@/components/ui/show/cards-style";
import { lineSections, ShowLineList } from "@/components/ui/show/show-line-list";
import type { PublicShowDate, PublicTimelineCard } from "@/lib/data/public/card-types";
import type { PublicPlaceLink } from "@/lib/data/public/place-types";
import { filteredShows, type RecordFilters } from "@/lib/shows/record-bars";
import { publicHref } from "@/lib/record-links";
import { packFlags, type CardSection, type ShowFlags } from "@/lib/shows/show-filters";
import { SHOW_PICK_WORDS } from "@/lib/shows/show-list";
import { DateList, dateSections, type DateNote } from "./date-list";
import { FilteredLines } from "./filtered-lines";

/** The filter row, an island: the rows stay server HTML after it (HSA-606). */
const PillRow = island("filtered-lines", FilteredLines);

/** A record page's listed shows, with their facts and the ends of their years. A list of dates needs no setlist (`PublicShowDate`). */
export interface RecordShows<Show extends PublicShowDate = PublicTimelineCard> {
  rows: readonly Show[];
  flags: readonly ShowFlags[];
  span: { first: number; last: number } | null;
}

/** The filter row over a record page's shows, the ones that the server's filters left (`flags`). `shows` is every show of the record. */
function recordRow(shows: RecordShows<PublicShowDate>, flags: readonly ShowFlags[], filters: RecordFilters, groups: CardSection[]) {
  return <PillRow packed={packFlags(flags)} span={shows.span} total={shows.rows.length} groups={groups} bar={filters.bar} links={filters.links} />;
}

/** A song page's line under its filter row: what its listed shows are when some do not count. Server text. */
function countLine(words: string | null) {
  return words && <p className="text-small text-body">{words}</p>;
}

/**
 * A place's list of dates under the filter row (HSA-676; drawing `SanFrancisco`): the "Shows" tab of
 * a town, region or country. The pills hide dates, entries and years in place (`dateSections`); a
 * pick in Band or player, Venue or Song loads the page with the shows it leaves. With no
 * JavaScript a plain list of links to the venues stands in for the Venue button. A song page gives
 * its gaps (`note`) and the line under the row (`countNote`, `uncountedRowsText`).
 */
export function FilteredDates({ shows, filters, venues = [], note, countNote = null, id = "place-years" }: { shows: RecordShows<PublicShowDate>; filters: RecordFilters; venues?: readonly PublicPlaceLink[]; note?: DateNote; countNote?: string | null; id?: string }) {
  const { rows, flags } = filteredShows(shows, filters);
  // The list's key has its own space above it, which the gap takes the place of. The "!" is needed:
  // the key's own rule is in no cascade layer, so it wins over a plain utility.
  return (
    <div className="flex flex-col gap-4 [&_.date-key]:mt-0!">
      {recordRow(shows, flags, filters, dateSections(rows, note !== undefined))}
      {countLine(countNote)}
      {venues.length > 0 && (
        <noscript>
          <ul role="list" aria-label={SHOW_PICK_WORDS.venue} className="flex flex-wrap gap-x-4 gap-y-1 py-2 text-small">
            {venues.map((venue) => (
              <li key={venue.id}>
                <a href={publicHref("Place", venue.slug) ?? undefined} className="list-link">
                  {venue.name}
                </a>{" "}
                <span className="text-body">({venue.shows})</span>
              </li>
            ))}
          </ul>
        </noscript>
      )}
      <DateList cards={rows} withBand id={id} note={note} />
    </div>
  );
}

/**
 * A record page's shows with their setlists (HSA-675): the show list's rows (`ShowLineList`), with
 * the filter row over them when the page has one (`filters`: the "Full setlists" tab; drawing
 * `ComfortSetlists`). A page of one band leaves the band out of the rows (`ofOneBand`). A
 * song page marks its song in each setlist (`mark`, `songPageMarkStyle`): server CSS, so it holds
 * with JavaScript off too.
 */
export function FullSetlists({ shows, filters, ofOneBand, countNote = null, mark = null }: { shows: RecordShows; filters: RecordFilters | null; ofOneBand: boolean; countNote?: string | null; mark?: string | null }) {
  const { rows, flags } = filteredShows(shows, filters);
  return (
    <div className="flex flex-col gap-4">
      {filters && recordRow(shows, flags, filters, lineSections(rows))}
      {countLine(countNote)}
      {mark && <PageStyle css={mark} />}
      {rows.length > 0 && <ShowLineList cards={rows} withBand={!ofOneBand} />}
    </div>
  );
}
