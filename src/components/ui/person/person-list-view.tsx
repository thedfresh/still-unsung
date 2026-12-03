import Link from "next/link";
import type { PublicPersonLink, PublicPersonList, PublicPersonRow } from "@/lib/data/public/band-types";
import { personListHref } from "@/lib/people/person-list";
import { showsText } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";
import type { PersonListQuery } from "@/lib/validation/people-list";
import { BandName } from "../band/band-list-view";
import { Pager } from "../song/performances";
import { LINK, SMALL_LINK } from "../song/song-sections";

const CONTROL = "min-h-11 rounded-control border border-line bg-paper px-3 py-2 text-ink";
const FIELD = "flex flex-col gap-1 text-small font-medium text-ink";

const SORT_LABELS: Record<PersonListQuery["sort"], string> = { name: "Name", shows: "Most shows" };
const WHO_LABELS: Record<PersonListQuery["who"], string> = { musicians: "Musicians", all: "Everyone" };

/** The search, the sort and the group: a plain GET form, so every view is an address and works with no JavaScript. */
export function PersonListForm({ query }: { query: PersonListQuery }) {
  return (
    <form action="/people" method="get" role="search" aria-label="People" className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
      <div className={FIELD}>
        <label htmlFor="person-search">Search names, instruments and bands</label>
        <input id="person-search" type="search" name="q" defaultValue={query.q} maxLength={100} className={CONTROL} />
      </div>
      <div className={FIELD}>
        <label htmlFor="person-who">Show</label>
        <select id="person-who" name="who" defaultValue={query.who} className={CONTROL}>
          {Object.entries(WHO_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className={FIELD}>
        <label htmlFor="person-sort">Sort by</label>
        <select id="person-sort" name="sort" defaultValue={query.sort} className={CONTROL}>
          {Object.entries(SORT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className="min-h-11 rounded-control bg-gold-darker px-4 py-2 font-semibold text-paper hover:bg-ink">
        Show people
      </button>
    </form>
  );
}

/** A person's name as a link to the page, or plain text when the person has none yet. */
export function PersonName({ person, small = false }: { person: Pick<PublicPersonLink, "name" | "slug">; small?: boolean }) {
  const href = publicHref("Person", person.slug);
  return href ? (
    <Link href={href} className={small ? SMALL_LINK : LINK}>
      {person.name}
    </Link>
  ) : (
    <span>{person.name}</span>
  );
}

/** A count of shows is a link to the list of those shows on the person's page (CONVENTIONS section 14). */
function ShowsCount({ person }: { person: PublicPersonRow }) {
  const href = publicHref("Person", person.slug);
  if (person.shows === 0 || !href) return <span>{showsText(person.shows)}</span>;
  return (
    <Link href={`${href}#shows-section`} className={SMALL_LINK}>
      {showsText(person.shows)}
      <span className="sr-only">, open the list of shows with {person.name}</span>
    </Link>
  );
}

function Row({ row }: { row: PublicPersonRow }) {
  return (
    <li className="flex flex-col gap-0.5 border-b border-line py-2">
      <span className="font-medium text-ink">
        <PersonName person={row} />
      </span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-body">
        <ShowsCount person={row} />
        {row.instruments.length > 0 && <span>{row.instruments.join(", ")}</span>}
        {row.bands.length > 0 && (
          <span>
            {row.bands.map((band, i) => (
              <span key={band.id}>
                {i > 0 && ", "}
                <BandName band={band} small />
              </span>
            ))}
          </span>
        )}
      </span>
    </li>
  );
}

/** The people list (A5.3): one row per person, with instruments, bands and the count of shows. */
export function PersonListView({ query, list }: { query: PersonListQuery; list: PublicPersonList }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-body">
        {list.total === 0 ? "No person matches." : `${list.total} ${list.total === 1 ? "person" : "people"}.`} The counts are provisional:
        some counting rules are still open.
      </p>
      {list.rows.length > 0 && (
        <ol role="list">
          {list.rows.map((row) => (
            <Row key={row.id} row={row} />
          ))}
        </ol>
      )}
      <Pager page={list.page} pages={list.pages} href={(page) => personListHref({ ...query, page })} label="Pages of people" />
    </div>
  );
}
