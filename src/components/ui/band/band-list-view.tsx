import type { PublicBandList, PublicBandRow } from "@/lib/data/public/band-types";
import { membersText } from "@/lib/data/wording";
import { ShowsCount } from "@/components/ui/list/count-link";
import { ListRow, PROVISIONAL } from "@/components/ui/list/list-view";
import { RecordName } from "@/components/ui/list/record-name";

function Group({ id, title, text, bands }: { id: string; title: string; text: string; bands: PublicBandRow[] }) {
  if (bands.length === 0) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-lead font-semibold text-band-ink">
        {title}
      </h2>
      <p className="text-small text-body">{text}</p>
      <ul role="list">
        {bands.map((band) => (
          <ListRow key={band.id} name={<RecordName kind="Band" name={band.name} slug={band.slug} />}>
            <ShowsCount kind="Band" slug={band.slug} shows={band.shows} opens={`the list of shows by ${band.name}`} />
            <span>{membersText(band.members)}</span>
          </ListRow>
        ))}
      </ul>
    </section>
  );
}

/** The band list (A5.1): Hunter's own bands, then the bands he sat in with, each with members and shows. */
export function BandListView({ list }: { list: PublicBandList }) {
  if (list.own.length === 0 && list.sitIn.length === 0) return <p className="italic text-body">The archive has no band page yet.</p>;
  return (
    <>
      <Group id="own-bands" title="Hunter's own bands" text="The bands Robert Hunter led or played in." bands={list.own} />
      <Group id="sit-in-bands" title="Bands he sat in with" text="Other bands that he played with as a guest." bands={list.sitIn} />
      <p className="text-small text-body">{PROVISIONAL}</p>
    </>
  );
}
