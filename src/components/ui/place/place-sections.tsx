import type { ReactNode } from "react";
import { PublicText } from "@/components/ui/public-text";
import { CountLink } from "@/components/ui/list/count-link";
import { ListSection } from "@/components/ui/list/list-section";
import { QUIET_LINK } from "@/components/ui/styles";
import { publicHref } from "@/lib/record-links";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowBandCell, ShowDateCell } from "@/components/ui/list/show-date";
import { PlaceLineLink } from "@/components/ui/list/venue-line";
import { island } from "@/components/ui/island";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { FeatureBlock } from "@/components/ui/record/feature-block";
import { SectionHeading } from "@/components/ui/section-heading";
import { bandThemeClass } from "@/lib/band-theme";
import { placeLineInside } from "@/lib/data/labels/card";
import type { PublicPlaceLink, PublicPlaceName, PublicPlacePage, PlaceShowLine } from "@/lib/data/public/place-types";
import {
  NO_YEAR_HEADING,
  ONE_SHOW_HEADING,
  RECORD_FACT_LABELS,
  asNameText,
  atPlaceText,
  countLabel,
  nameNoteJoin,
  otherNameWords,
  placeShowsCaption,
  placeShowsOpens,
  placesInsideHeading,
  yearShowsCaption,
  yearSpanText,
} from "@/lib/data/wording";
import { entrySize } from "@/lib/records/entry-size";
import { PlaceShowTable } from "./place-show-table";

/** The shows table of a town or region: an island on the plain public server (HSA-610), so it sorts in the page. */
const ShowTable = island("place-show-table", PlaceShowTable);

/** The id of the shows section: the no-script sort form comes back to it. */
const SHOWS_ANCHOR = "shows-section";

/** From this many shows at a venue, the years run in two columns on a wide screen (HSA-665). */
export const TWO_COLUMN_SHOWS = 20;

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

/**
 * The key facts of a place (HSA-665), by the size rule: only with six or more shows listed, the
 * shows as a bare figure and the years of the first and the last. The number of places inside is
 * the heading of their list, not a fact.
 */
export function placeKeyFacts(place: PublicPlacePage): FactTile[] {
  if (entrySize(place.shows.rows.length) !== "many") return [];
  const tiles: FactTile[] = [{ label: countLabel(RECORD_FACT_LABELS.shows, place.totalShows), value: String(place.totalShows) }];
  const years = yearSpanText(place.firstYear, place.lastYear);
  if (years) tiles.push({ label: RECORD_FACT_LABELS.years, value: years });
  return tiles;
}

/** What follows the band of a venue's show, small: the other name it used ("as The Door"), or the place inside where it was. */
function ShowAside({ row, slug }: { row: PlaceShowLine; slug: string | null }) {
  const words = row.otherName ? asNameText(row.otherName) : row.placeSlug !== slug && row.placeName ? atPlaceText(row.placeName) : null;
  return words ? <span className="text-small text-body"> {words}</span> : null;
}

/** The band of a venue's show, with an unusual show type and what follows it (`ShowAside`). */
function ShowBand({ row, slug }: { row: PlaceShowLine; slug: string | null }) {
  return (
    <>
      <span className="font-medium text-band-ink">
        <ShowBandCell band={row.band} kind={row.kind} />
      </span>
      <ShowAside row={row} slug={slug} />
    </>
  );
}

/**
 * The shows of a venue as a plain list (HSA-665): one show to a line, the date (with Early or
 * Late and the marks for a recording and for doubt) in the band's stripe, then the band. The date
 * column has room for the longest usual date with its mark: "1978-05-12 (Midnight)".
 */
function VenueShowRows({ rows, slug, caption }: { rows: readonly PlaceShowLine[]; slug: string; caption: string }) {
  return (
    <table aria-label={caption} className="w-full table-fixed">
      <tbody className="[&>tr:not(:last-child)>*]:border-b [&>tr:not(:last-child)>*]:border-b-line">
        {rows.map((row) => (
          <tr key={row.id} className={bandThemeClass(row.band)}>
            <th scope="row" className="w-54 border-l-4 border-band-bar py-1.5 pl-4 pr-3 text-left align-top font-medium">
              <ShowDateCell show={row} hasRecording={row.hasRecording ?? false} />
            </th>
            <td className="px-3 py-1.5 align-top">
              <ShowBand row={row} slug={slug} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The shows of a venue by year, in show order. A show with no year is in the last group, though the show order puts it first. */
export function showsByYear(rows: readonly PlaceShowLine[]): { year: string; rows: PlaceShowLine[] }[] {
  const groups = new Map<string, PlaceShowLine[]>();
  const dated = rows.filter((row) => row.date.dateYear !== null);
  const undated = rows.filter((row) => row.date.dateYear === null);
  for (const row of [...dated, ...undated]) {
    const year = row.date.dateYear === null ? NO_YEAR_HEADING : String(row.date.dateYear);
    groups.set(year, [...(groups.get(year) ?? []), row]);
  }
  return [...groups].map(([year, list]) => ({ year, rows: list }));
}

/** The shows section of a place: a heading with its rule, then the list. `className` gives its width. */
function ShowsSection({ title, className, children }: { title: string; className: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${SHOWS_ANCHOR}-heading`} id={SHOWS_ANCHOR} className={className}>
      <SectionHeading id={`${SHOWS_ANCHOR}-heading`} look="band">
        {title}
      </SectionHeading>
      {children}
    </section>
  );
}

/**
 * The shows of a venue with six or more (HSA-665): grouped by year, the year large at the left
 * (above its shows on a phone), one show to a line. From 20 shows the years run in two columns on
 * a wide screen; a year never breaks across them.
 */
function VenueYears({ rows, slug }: { rows: readonly PlaceShowLine[]; slug: string }) {
  const years = showsByYear(rows);
  // One year never breaks, so it would leave the second column empty.
  const two = rows.length >= TWO_COLUMN_SHOWS && years.length > 1;
  return (
    <ShowsSection title="Shows" className={two ? "w-full" : "w-xl"}>
      <div className={two ? "lg:columns-2 lg:gap-16" : undefined}>
        {years.map((group) => (
          <div key={group.year} data-year-group className="flex break-inside-avoid flex-wrap gap-x-6 gap-y-2.5 border-b border-ground-line py-4">
            <h3 className="flex-[0_0_4.75rem] font-display text-section font-semibold text-ink">{group.year}</h3>
            <div className="min-w-0 flex-[1_1_17.5rem]">
              <VenueShowRows rows={group.rows} slug={slug} caption={yearShowsCaption(group.year)} />
            </div>
          </div>
        ))}
      </div>
    </ShowsSection>
  );
}

/**
 * The one show of a place (the size rule `one`, HSA-665): the feature block under "One show",
 * with the date and the band. Above a venue (a town, a region) it names the venue first. No key
 * facts.
 */
function OneShow({ row, slug, isVenue }: { row: PlaceShowLine; slug: string; isVenue: boolean }) {
  const lines: ReactNode[] = [];
  if (!isVenue && row.placeLine.length > 0) lines.push(<PlaceLineLink line={row.placeLine} certainty={row.placeCertainty} currentSlug={slug} />);
  // Above a venue the line before names the place, so the band says no more.
  lines.push(<ShowBand row={row} slug={isVenue ? slug : row.placeSlug} />);
  return (
    <ShowsSection title={ONE_SHOW_HEADING} className="w-md">
      <FeatureBlock show={row} theme={bandThemeClass(row.band)} lines={lines} />
    </ShowsSection>
  );
}

/**
 * Every listed show at the place and inside it (item 189), in date order, by the size rule
 * (`entrySize`, HSA-665). None: the empty line. One: the feature block. A venue with two to five:
 * a plain list; with six or more, the list by year. A town or region with two or more: the table
 * that sorts (`PlaceShowTable`, HSA-557), with the venue of each show, only as wide as it needs.
 */
export function PlaceShows({ place }: { place: PublicPlacePage }) {
  // Above a venue, a show's line names only what is inside this place.
  const here = new Set([place.slug, ...place.chain.map((one) => one.slug)]);
  const rows = place.isVenue ? place.shows.rows : place.shows.rows.map((row) => ({ ...row, placeLine: placeLineInside(row.placeLine, here) }));
  const size = entrySize(rows.length);
  if (size === "one") return <OneShow row={rows[0]} slug={place.slug} isVenue={place.isVenue} />;
  if (place.isVenue && size === "few") {
    return (
      <ShowsSection title="Shows" className="w-xl">
        <VenueShowRows rows={rows} slug={place.slug} caption={placeShowsCaption(place.name)} />
      </ShowsSection>
    );
  }
  if (place.isVenue && size === "many") return <VenueYears rows={rows} slug={place.slug} />;
  return (
    <ListSection
      id={SHOWS_ANCHOR}
      title="Shows"
      total={rows.length}
      empty="No show here is listed yet."
      fit
      table={<ShowTable rows={rows} slug={place.slug} caption={placeShowsCaption(place.name)} anchor={SHOWS_ANCHOR} />}
    />
  );
}
