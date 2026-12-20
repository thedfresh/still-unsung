import type { PublicPersonList, PublicPersonRow } from "@/lib/data/public/band-types";
import { matchCountText } from "@/lib/data/wording";
import { PEOPLE_LIST } from "@/lib/people/person-list";
import type { PersonListQuery } from "@/lib/validation/people-list";
import { ShowsCount } from "@/components/ui/list/count-link";
import { ListRow, ListView } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";

/** One person: the count of shows, the instruments and the bands. */
function Row({ row }: { row: PublicPersonRow }) {
  return (
    <ListRow name={<RecordName kind="Person" name={row.name} slug={row.slug} />}>
      <ShowsCount kind="Person" slug={row.slug} shows={row.shows} opens={`the list of shows with ${row.name}`} />
      {row.instruments.length > 0 && <span>{row.instruments.join(", ")}</span>}
      {row.bands.length > 0 && (
        <span>
          {row.bands.map((band, i) => (
            <span key={band.id}>
              {i > 0 && ", "}
              <RecordName kind="Band" name={band.name} slug={band.slug} small />
            </span>
          ))}
        </span>
      )}
    </ListRow>
  );
}

/** The people list (A5.3): one row per person, with instruments, bands and the count of shows. */
export function PersonListView({ query, list }: { query: PersonListQuery; list: PublicPersonList }) {
  return (
    <ListView
      count={matchCountText(list.total, "person", "people")}
      list={list}
      row={(row) => <Row row={row} />}
      address={PEOPLE_LIST}
      query={query}
      label="Pages of people"
    />
  );
}
