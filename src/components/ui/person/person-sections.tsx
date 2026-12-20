import { island } from "@/components/ui/island";
import { FactTiles, type FactTile } from "@/components/ui/record/fact-tiles";
import { NamedLines } from "@/components/ui/record/named-lines";
import { ListSection } from "@/components/ui/list/list-section";
import { UNCOUNTED_SHOWS } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowDateLink } from "@/components/ui/list/show-date";
import type { PublicPersonPage } from "@/lib/data/public/band-types";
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
import { PersonShowTable } from "./person-show-table";

/** The shows table: an island on the plain public server (HSA-611), so it sorts in the page. */
const ShowTable = island("person-show-table", PersonShowTable);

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

/**
 * Every listed show the person played at (item 189) (round 3, HSA-388), in date order, in a full-width
 * table: the date, the band, the venue line with its town, member or guest, the instruments and
 * the songs sung there. Under 640 px each row is a block (`DataTable`). All rows come from the
 * page's one read: no query per row. Every column sorts in the browser (`PersonShowTable`, HSA-557).
 */
export function PersonShows({ person }: { person: PublicPersonPage }) {
  return (
    <ListSection
      id="shows-section"
      title={PERSON_SHOWS_TITLE}
      total={person.listedShows}
      empty="The archive records no show with this person yet."
      intro={personShowsIntro(UNCOUNTED_SHOWS)}
      table={<ShowTable rows={person.shows.rows} caption={PERSON_SHOWS_TITLE} anchor="shows-section" />}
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
