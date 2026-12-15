import { Fragment } from "react";
import { DataTable, type DataColumn } from "@/components/ui/data-table";
import { FactTiles, type FactTile } from "@/components/ui/record/fact-tiles";
import { NamedLines } from "@/components/ui/record/named-lines";
import { ListSection } from "@/components/ui/list/list-section";
import { UNCOUNTED_SHOWS } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";
import { PerformerRole } from "@/components/ui/performer-role";
import { ShowDateKind, ShowDateLink } from "@/components/ui/list/show-date";
import { VenueLine } from "@/components/ui/list/venue-line";
import type { PublicPersonPage, PublicPersonShow } from "@/lib/data/public/band-types";
import {
  PERSON_FACT_LABELS,
  PERSON_SHOW_COLUMNS,
  PERSON_SHOWS_TITLE,
  SETLIST_COUNT_NOTE,
  bandsText,
  publicCertaintyWords,
  instrumentsText,
  membershipText,
  notCountedNote,
  personRolesText,
  personShowsIntro,
  setlistsText,
  showsText,
} from "@/lib/data/wording";

/**
 * The key facts of the person page (round 3, HSA-388): shows played, the first and the last
 * appearance, and the bands. The counts come from the lineup rules of the read; the tiles only show
 * them. One show is "Only appearance", never first and last. A person with no show has no show tiles.
 */
export function PersonTiles({ person }: { person: PublicPersonPage }) {
  const tiles: FactTile[] = [];
  if (person.totalShows === 0 && person.listedShows > 0) tiles.push({ label: PERSON_FACT_LABELS.shows, value: showsText(0), note: notCountedNote(0, person.listedShows) });
  if (person.totalShows > 0 && person.first && person.last) {
    const notCounted = notCountedNote(person.totalShows, person.listedShows);
    tiles.push({ label: PERSON_FACT_LABELS.shows, value: showsText(person.totalShows), note: [personRolesText(person.asMember, person.asGuest), notCounted].filter(Boolean).join("; ") });
    if (person.totalShows === 1) tiles.push({ label: PERSON_FACT_LABELS.only, value: <ShowDateLink show={person.first} /> });
    else tiles.push({ label: PERSON_FACT_LABELS.first, value: <ShowDateLink show={person.first} /> }, { label: PERSON_FACT_LABELS.last, value: <ShowDateLink show={person.last} /> });
  }
  if (person.bandCount > 0) tiles.push({ label: PERSON_FACT_LABELS.bands, value: bandsText(person.bandCount) });
  return <FactTiles tiles={tiles} />;
}

/** The person's instruments as plain words, under the name. Nothing when none is recorded. */
export function PersonInstruments({ person }: { person: PublicPersonPage }) {
  const words = instrumentsText(person.instruments);
  if (!words) return null;
  return (
    <p className="text-body">
      <span className="font-semibold text-ink">{PERSON_SHOW_COLUMNS.instruments}:</span> {words}
    </p>
  );
}

/** The bands the person was in, with the dates, the instruments and whether they sing. */
export function PersonBands({ person }: { person: PublicPersonPage }) {
  return (
    <NamedLines
      id="person-bands"
      title="Bands"
      lines={person.bands.map((entry) => ({
        key: entry.id,
        name: <RecordName kind="Band" name={entry.band.name} slug={entry.band.slug} />,
        facts: [membershipText(entry.date), entry.instruments.join(", "), entry.sings ? "sings" : ""],
      }))}
    />
  );
}

const SHOW_COLUMNS: DataColumn[] = [
  { key: "date", label: PERSON_SHOW_COLUMNS.date, className: "whitespace-nowrap" },
  { key: "band", label: PERSON_SHOW_COLUMNS.band },
  { key: "venue", label: PERSON_SHOW_COLUMNS.venue },
  { key: "role", label: PERSON_SHOW_COLUMNS.role },
  { key: "instruments", label: PERSON_SHOW_COLUMNS.instruments },
  { key: "sang", label: PERSON_SHOW_COLUMNS.sang },
];

/** The songs sung at one show, each a link to its song page, joined by commas. Empty when none. */
function SangCell({ row }: { row: PublicPersonShow }) {
  return row.sang.map((song, i) => (
    <Fragment key={song.workId}>
      {i > 0 && ", "}
      <RecordName kind="Work" name={song.title} slug={song.slug} small />
    </Fragment>
  ));
}

/** One appearance as the cells of a table row. */
function showCells(row: PublicPersonShow) {
  return {
    date: <ShowDateKind show={row.show} kind={row.kind} />,
    band: row.band ? <RecordName kind="Band" name={row.band.name} slug={row.band.slug} small /> : "",
    venue: <VenueLine line={row.show.placeLine} certainty={row.show.placeCertainty} />,
    role: <PerformerRole role={row.role} certainty={row.certainty} capital />,
    instruments: instrumentsText(row.instruments),
    sang: row.sang.length > 0 ? <SangCell row={row} /> : "",
  };
}

/**
 * Every listed show the person played at (item 189) (round 3, HSA-388), in date order, in a full-width
 * table: the date, the band, the venue line with its town, member or guest, the instruments and
 * the songs sung there. Under 640 px each row is a block (`DataTable`). All rows come from the
 * page's one read: no query per row.
 */
export function PersonShows({ person }: { person: PublicPersonPage }) {
  return (
    <ListSection
      id="shows-section"
      title={PERSON_SHOWS_TITLE}
      record={{ kind: "Person", slug: person.slug }}
      total={person.listedShows}
      empty="The archive records no show with this person yet."
      intro={personShowsIntro(UNCOUNTED_SHOWS)}
      table={<DataTable caption={PERSON_SHOWS_TITLE} columns={SHOW_COLUMNS} rows={person.shows.rows.map((row) => ({ key: String(row.show.id), cells: showCells(row), band: row.showBand }))} />}
      page={person.shows.page}
      pages={person.shows.pages}
      label="Pages of shows"
    />
  );
}

/** The songs the person sang, with the number of shows and the part (lead, harmony or backing). */
export function PersonSang({ person }: { person: PublicPersonPage }) {
  return (
    <NamedLines
      id="person-sang"
      title="Sang"
      note={`Only the songs where the archive names the singer. Songs they sing by default are on the song pages. ${SETLIST_COUNT_NOTE}`}
      layout="inline"
      lines={person.sang.map((work) => ({
        key: work.workId,
        name: <RecordName kind="Work" name={work.title} slug={work.slug} small />,
        facts: [setlistsText(work.shows), work.roles.join(", ")],
      }))}
    />
  );
}

/** The credits of the person: the works they wrote or helped write, as credited or as attributed. */
export function PersonCredits({ person }: { person: PublicPersonPage }) {
  return (
    <NamedLines
      id="person-credits"
      title="Credits"
      layout="inline"
      lines={person.credits.map((credit) => ({
        key: credit.id,
        name: <RecordName kind="Work" name={credit.work.title} slug={credit.work.slug} small />,
        facts: [credit.role, credit.kind === "ATTRIBUTED" ? "attributed" : "as credited"],
        doubt: publicCertaintyWords(credit.certainty),
      }))}
    />
  );
}
